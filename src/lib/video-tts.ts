import crypto from "crypto";
import fs from "fs/promises";
import os from "os";
import path from "path";
import { execFile } from "child_process";
import { promisify } from "util";
import {
  DEFAULT_GEMINI_NARRATOR_VOICE,
  isGeminiNarratorVoice,
  type GeminiNarratorVoice,
} from "@/lib/video-narrator-voices";

const execFileAsync = promisify(execFile);

export type TtsProviderKind = "google" | "gemini" | "openai" | "system" | "none";
export { DEFAULT_GEMINI_NARRATOR_VOICE, isGeminiNarratorVoice, type GeminiNarratorVoice };

export type TtsConfig = {
  provider: TtsProviderKind;
  configured: boolean;
  voiceName: string;
  languageCode: string;
};

export type SynthesizedAudio = {
  buffer: Buffer;
  mimeType: "audio/mpeg" | "audio/wav";
  extension: "mp3" | "wav";
  durationSeconds: number;
  provider: Exclude<TtsProviderKind, "none">;
  model?: string;
  voiceName?: string;
};

const GEMINI_TTS_MODELS = [
  "gemini-3.8-flash-lite-tts",
  "gemini-3.8-flash-tts",
  "gemini-2.5-flash-preview-tts",
  "gemini-3.1-flash-tts-preview",
];

type SystemFallbackVoiceSpec = {
  sapiVoice: string;
  fallbackSapiVoice: string;
  rate: number;
  label: string;
};

function resolveSystemFallbackVoice(voiceOverride?: string): SystemFallbackVoiceSpec {
  const envVoice = process.env.VIDEO_TTS_VOICE?.trim();
  const normalized = isGeminiNarratorVoice(voiceOverride) ? voiceOverride : undefined;
  switch (normalized) {
    case "Kore":
      return { sapiVoice: "Microsoft Zira Desktop", fallbackSapiVoice: "Microsoft David Desktop", rate: 1, label: "Microsoft Zira Desktop (Kore)" };
    case "Charon":
      return { sapiVoice: "Microsoft David Desktop", fallbackSapiVoice: "Microsoft Zira Desktop", rate: 0, label: "Microsoft David Desktop (Charon)" };
    case "Orus":
      return { sapiVoice: "Microsoft David Desktop", fallbackSapiVoice: "Microsoft Zira Desktop", rate: 1, label: "Microsoft David Desktop (Orus)" };
    case "Fenrir":
      return { sapiVoice: "Microsoft David Desktop", fallbackSapiVoice: "Microsoft Zira Desktop", rate: 2, label: "Microsoft David Desktop (Fenrir)" };
    case "Puck":
      return { sapiVoice: "Microsoft David Desktop", fallbackSapiVoice: "Microsoft Zira Desktop", rate: 3, label: "Microsoft David Desktop (Puck)" };
    default: {
      const defaultVoice =
        (voiceOverride && !isGeminiNarratorVoice(voiceOverride) ? voiceOverride : undefined) ||
        envVoice ||
        "Microsoft Zira Desktop";
      return { sapiVoice: defaultVoice, fallbackSapiVoice: "Microsoft Zira Desktop", rate: 1, label: defaultVoice };
    }
  }
}

// In-memory model cooldowns so daily quota exhaustion or empty responses fail fast across scenes/jobs.
const modelCooldownUntil = new Map<string, number>();

function isModelCoolingDown(model: string): boolean {
  const until = modelCooldownUntil.get(model);
  if (!until) return false;
  if (Date.now() >= until) {
    modelCooldownUntil.delete(model);
    return false;
  }
  return true;
}

function markModelCooldown(model: string, durationMs: number): void {
  modelCooldownUntil.set(model, Date.now() + durationMs);
}

function canUseWindowsSpeech(): boolean {
  return process.platform === "win32" && process.env.VIDEO_TTS_DISABLE_SYSTEM !== "1";
}

export function cleanTextForSpeech(raw: string): string {
  return raw
    .replace(/\$\$([^$]+)\$\$/g, " $1 ")
    .replace(/\$([^$]+)\$/g, " $1 ")
    .replace(/\\subseteq/g, " is a subset of ")
    .replace(/\\subset/g, " is a proper subset of ")
    .replace(/\\times/g, " cross ")
    .replace(/\\rightarrow|\\to/g, " maps to ")
    .replace(/\\in/g, " in ")
    .replace(/\\notin/g, " not in ")
    .replace(/\\frac\{([^}]+)\}\{([^}]+)\}/g, " $1 over $2 ")
    .replace(/\\([a-zA-Z]+)/g, " $1 ")
    .replace(/[*_`~#|]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 4500);
}

export function getVideoTtsConfig(voiceOverride?: string): TtsConfig {
  const explicitProvider = process.env.VIDEO_TTS_PROVIDER?.trim().toLowerCase();
  const googleKey =
    process.env.GOOGLE_TTS_API_KEY?.trim() ||
    process.env.GOOGLE_CLOUD_TTS_API_KEY?.trim();
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  const openaiKey = process.env.OPENAI_API_KEY?.trim();
  const selectedGeminiVoice = isGeminiNarratorVoice(voiceOverride) && Boolean(geminiKey);
  const nonGeminiVoiceOverride = voiceOverride && !isGeminiNarratorVoice(voiceOverride)
    ? voiceOverride
    : undefined;

  if (explicitProvider === "none" || explicitProvider === "off" || explicitProvider === "disabled") {
    return {
      provider: "none",
      configured: false,
      voiceName: "subtitles-only",
      languageCode: "en-US",
    };
  }

  if (explicitProvider === "system" && canUseWindowsSpeech()) {
    const sysSpec = resolveSystemFallbackVoice(voiceOverride);
    return {
      provider: "system",
      configured: true,
      voiceName: sysSpec.label,
      languageCode: "en-US",
    };
  }

  if (!selectedGeminiVoice && (explicitProvider === "google" || !explicitProvider) && googleKey) {
    return {
      provider: "google",
      configured: true,
      voiceName: nonGeminiVoiceOverride || process.env.VIDEO_TTS_VOICE?.trim() || "en-US-Neural2-F",
      languageCode: process.env.VIDEO_TTS_LANGUAGE?.trim() || "en-US",
    };
  }

  if ((explicitProvider === "gemini" || !explicitProvider || selectedGeminiVoice) && geminiKey) {
    // If all Gemini TTS models are in quota cooldown and Windows Speech is available, report fast local fallback
    const allCoolingDown = GEMINI_TTS_MODELS.every((m) => isModelCoolingDown(m));
    if (allCoolingDown && canUseWindowsSpeech()) {
      const sysSpec = resolveSystemFallbackVoice(voiceOverride);
      return {
        provider: "system",
        configured: true,
        voiceName: sysSpec.label,
        languageCode: "en-US",
      };
    }
    const envGeminiVoice = isGeminiNarratorVoice(process.env.VIDEO_TTS_VOICE?.trim())
      ? (process.env.VIDEO_TTS_VOICE?.trim() as GeminiNarratorVoice)
      : undefined;
    return {
      provider: "gemini",
      configured: true,
      voiceName: isGeminiNarratorVoice(voiceOverride)
        ? voiceOverride
        : envGeminiVoice || DEFAULT_GEMINI_NARRATOR_VOICE,
      languageCode: process.env.VIDEO_TTS_LANGUAGE?.trim() || "en-US",
    };
  }

  if (explicitProvider === "openai" && openaiKey) {
    return {
      provider: "openai",
      configured: true,
      voiceName: nonGeminiVoiceOverride || process.env.VIDEO_TTS_VOICE?.trim() || "nova",
      languageCode: "en-US",
    };
  }

  if (canUseWindowsSpeech()) {
    const sysSpec = resolveSystemFallbackVoice(voiceOverride);
    return {
      provider: "system",
      configured: true,
      voiceName: sysSpec.label,
      languageCode: "en-US",
    };
  }

  return {
    provider: "none",
    configured: false,
    voiceName: "subtitles-only",
    languageCode: "en-US",
  };
}

/**
 * Wraps raw signed 16-bit little-endian PCM bytes in a standard RIFF/WAVE header.
 */
function wrapPcm16ToWav(pcmBuffer: Buffer, sampleRate = 24000, channels = 1): Buffer {
  const bitsPerSample = 16;
  const blockAlign = (channels * bitsPerSample) / 8;
  const byteRate = sampleRate * blockAlign;
  const dataSize = pcmBuffer.length;
  const header = Buffer.alloc(44);

  header.write("RIFF", 0, "ascii");
  header.writeUInt32LE(36 + dataSize, 4);
  header.write("WAVE", 8, "ascii");
  header.write("fmt ", 12, "ascii");
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write("data", 36, "ascii");
  header.writeUInt32LE(dataSize, 40);

  return Buffer.concat([header, pcmBuffer]);
}

/**
 * Estimates exact duration of a RIFF/WAVE file from its header byteRate and data chunk size.
 */
export function estimateWavDurationSeconds(buffer: Buffer, textFallback: string): number {
  try {
    if (
      buffer.length > 44 &&
      buffer.toString("ascii", 0, 4) === "RIFF" &&
      buffer.toString("ascii", 8, 12) === "WAVE"
    ) {
      const byteRate = buffer.readUInt32LE(28);
      let offset = 12;
      while (offset + 8 <= buffer.length) {
        const chunkId = buffer.toString("ascii", offset, offset + 4);
        const chunkSize = buffer.readUInt32LE(offset + 4);
        if (chunkId === "data" && byteRate > 0) {
          const validBytes = Math.min(chunkSize, buffer.length - (offset + 8));
          const seconds = validBytes / byteRate;
          if (seconds > 0.2) return Math.round(seconds * 10) / 10;
          break;
        }
        offset += 8 + chunkSize + (chunkSize % 2);
      }
      if (byteRate > 0) {
        return Math.round(((buffer.length - 44) / byteRate) * 10) / 10;
      }
    }
  } catch {
    // Fallback below
  }
  const words = textFallback.split(/\s+/).filter(Boolean).length;
  return Math.max(4, Math.round((words / 145) * 60 * 10) / 10);
}

/**
 * Estimates duration of an MP3 buffer from MPEG frame headers or bitrate fallback.
 */
export function estimateMp3DurationSeconds(buffer: Buffer, textFallback: string): number {
  try {
    const bitratesMpeg1L3 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 0];
    const sampleRatesMpeg1 = [44100, 48000, 32000, 0];
    const bitratesMpeg2L3 = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160, 0];
    const sampleRatesMpeg2 = [22050, 24000, 16000, 0];

    let offset = 0;
    if (buffer.length > 10 && buffer.toString("ascii", 0, 3) === "ID3") {
      const size =
        ((buffer[6] & 0x7f) << 21) |
        ((buffer[7] & 0x7f) << 14) |
        ((buffer[8] & 0x7f) << 7) |
        (buffer[9] & 0x7f);
      offset = 10 + size;
    }

    let totalDuration = 0;
    let frames = 0;
    while (offset + 4 < buffer.length) {
      if (buffer[offset] === 0xff && (buffer[offset + 1] & 0xe0) === 0xe0) {
        const versionBits = (buffer[offset + 1] >> 3) & 0x03;
        const layerBits = (buffer[offset + 1] >> 1) & 0x03;
        const bitrateIdx = (buffer[offset + 2] >> 4) & 0x0f;
        const sampleRateIdx = (buffer[offset + 2] >> 2) & 0x03;
        const padding = (buffer[offset + 2] >> 1) & 0x01;

        if (layerBits === 1 && bitrateIdx > 0 && bitrateIdx < 15 && sampleRateIdx < 3) {
          const isMpeg1 = versionBits === 3;
          const bitrate = (isMpeg1 ? bitratesMpeg1L3[bitrateIdx] : bitratesMpeg2L3[bitrateIdx]) * 1000;
          const sampleRate = isMpeg1 ? sampleRatesMpeg1[sampleRateIdx] : sampleRatesMpeg2[sampleRateIdx];
          if (bitrate > 0 && sampleRate > 0) {
            const samplesPerFrame = isMpeg1 ? 1152 : 576;
            const frameLength = Math.floor(((samplesPerFrame / 8) * bitrate) / sampleRate) + padding;
            if (frameLength > 4) {
              totalDuration += samplesPerFrame / sampleRate;
              frames += 1;
              offset += frameLength;
              continue;
            }
          }
        }
      }
      offset += 1;
    }

    if (frames > 4 && totalDuration > 0.2) {
      return Math.round(totalDuration * 10) / 10;
    }
  } catch {
    // Fall back to word-count estimation below
  }

  const words = textFallback.split(/\s+/).filter(Boolean).length;
  return Math.max(4, Math.round((words / 145) * 60 * 10) / 10);
}

type GeminiErrorDetails = {
  code?: number;
  message?: string;
  details?: Array<{
    "@type"?: string;
    retryDelay?: string;
    violations?: Array<{
      quotaId?: string;
      quotaMetric?: string;
      quotaValue?: string;
    }>;
  }>;
};

function parseGeminiRetryDelayMs(errorObj: GeminiErrorDetails | undefined, message: string): number | null {
  for (const detail of errorObj?.details ?? []) {
    if (typeof detail.retryDelay === "string") {
      const m = /^(\d+(?:\.\d+)?)s$/i.exec(detail.retryDelay.trim());
      if (m) return Math.round(Number.parseFloat(m[1]) * 1000);
    }
  }
  const msgMatch = /Please retry in\s+(?:(\d+)h)?(?:(\d+)m)?(\d+(?:\.\d+)?)s/i.exec(message);
  if (msgMatch) {
    const hours = Number(msgMatch[1] || 0);
    const mins = Number(msgMatch[2] || 0);
    const secs = Number(msgMatch[3] || 0);
    return Math.round(((hours * 3600) + (mins * 60) + secs) * 1000);
  }
  return null;
}

function isDailyQuotaExhaustion(errorObj: GeminiErrorDetails | undefined, message: string, retryDelayMs: number | null): boolean {
  const quotaIds = (errorObj?.details ?? [])
    .flatMap((d) => d.violations ?? [])
    .map((v) => v.quotaId || "")
    .join(" ");
  if (/PerDay/i.test(quotaIds) || /per day|limit:\s*0/i.test(message)) {
    return true;
  }
  if (/PerMinute/i.test(quotaIds) || /per minute/i.test(message)) {
    return false;
  }
  if (retryDelayMs !== null && retryDelayMs > 180_000) {
    return true;
  }
  return false;
}

async function synthesizeWithGeminiModel(
  text: string,
  model: string,
  voiceName: string
): Promise<SynthesizedAudio> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured.");
  }

  const maxAttempts = 4;
  let lastError = "Unknown Gemini TTS error";

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": apiKey,
          },
          body: JSON.stringify({
            contents: [
              {
                role: "user",
                parts: [{ text }],
              },
            ],
            generationConfig: {
              responseModalities: ["AUDIO"],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: {
                    voiceName,
                  },
                },
              },
            },
          }),
          signal: AbortSignal.timeout(45_000),
        }
      );

      const data = (await response.json().catch(() => null)) as {
        candidates?: Array<{
          content?: {
            parts?: Array<{
              inlineData?: { mimeType?: string; data?: string };
            }>;
          };
        }>;
        error?: GeminiErrorDetails;
      } | null;

      if (!response.ok) {
        const msg = data?.error?.message ?? `HTTP ${response.status}`;
        lastError = `${model}: ${msg}`;
        const retryDelayMs = parseGeminiRetryDelayMs(data?.error, msg);

        if (response.status === 429 && isDailyQuotaExhaustion(data?.error, msg, retryDelayMs)) {
          const cooldownMs = retryDelayMs
            ? Math.min(4 * 60 * 60 * 1000, Math.max(30 * 60 * 1000, retryDelayMs))
            : 2 * 60 * 60 * 1000;
          markModelCooldown(model, cooldownMs);
          break;
        }
        if (response.status === 404 || response.status === 400) {
          markModelCooldown(model, 30 * 60 * 1000);
          break;
        }
        if (response.status === 429 || response.status >= 500) {
          if (attempt < maxAttempts - 1) {
            // Respect Gemini's per-minute retryDelay (e.g. ~50s on 3 RPM free tier) so we keep the selected Gemini voice.
            const waitMs =
              response.status === 429 && retryDelayMs !== null
                ? Math.min(75_000, Math.max(2_000, retryDelayMs + 1_500))
                : 1_500 * (attempt + 1);
            await new Promise((r) => setTimeout(r, waitMs));
            continue;
          }
          markModelCooldown(model, 90 * 1000);
        }
        break;
      }

      const inline = data?.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data)?.inlineData;
      if (!inline?.data) {
        lastError = `${model}: returned no audio data`;
        if (attempt < maxAttempts - 1) {
          await new Promise((r) => setTimeout(r, 1000));
          continue;
        }
        markModelCooldown(model, 10 * 60 * 1000);
        break;
      }

      const rawBuffer = Buffer.from(inline.data, "base64");
      const mime = (inline.mimeType || "").toLowerCase();

      if (mime.includes("wav") || (rawBuffer.length > 12 && rawBuffer.toString("ascii", 0, 4) === "RIFF")) {
        const durationSeconds = estimateWavDurationSeconds(rawBuffer, text);
        return {
          buffer: rawBuffer,
          mimeType: "audio/wav",
          extension: "wav",
          durationSeconds,
          provider: "gemini",
          model,
          voiceName,
        };
      }

      if (mime.includes("mpeg") || mime.includes("mp3")) {
        const durationSeconds = estimateMp3DurationSeconds(rawBuffer, text);
        return {
          buffer: rawBuffer,
          mimeType: "audio/mpeg",
          extension: "mp3",
          durationSeconds,
          provider: "gemini",
          model,
          voiceName,
        };
      }

      const rateMatch = mime.match(/rate=(\d+)/);
      const channelsMatch = mime.match(/channels=(\d+)/);
      const sampleRate = rateMatch ? Number.parseInt(rateMatch[1], 10) : 24000;
      const channels = channelsMatch ? Number.parseInt(channelsMatch[1], 10) : 1;
      const wavBuffer = wrapPcm16ToWav(rawBuffer, sampleRate, channels);
      const durationSeconds = estimateWavDurationSeconds(wavBuffer, text);

      return {
        buffer: wavBuffer,
        mimeType: "audio/wav",
        extension: "wav",
        durationSeconds,
        provider: "gemini",
        model,
        voiceName,
      };
    } catch (err) {
      lastError = `${model}: ${err instanceof Error ? err.message : String(err)}`;
      if (attempt < maxAttempts - 1) {
        await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
      }
    }
  }

  throw new Error(lastError);
}

async function synthesizeWithGeminiTts(text: string, config: TtsConfig): Promise<SynthesizedAudio> {
  const preferredModel = process.env.GEMINI_TTS_MODEL?.trim();
  const candidates = Array.from(
    new Set(preferredModel ? [preferredModel, ...GEMINI_TTS_MODELS] : GEMINI_TTS_MODELS)
  ).filter((m) => !isModelCoolingDown(m));

  if (candidates.length === 0) {
    throw new Error("All Gemini TTS models are cooling down after quota limits.");
  }

  const voiceName = config.voiceName || DEFAULT_GEMINI_NARRATOR_VOICE;
  const errors: string[] = [];

  for (const model of candidates) {
    try {
      return await synthesizeWithGeminiModel(text, model, voiceName);
    } catch (err) {
      errors.push(err instanceof Error ? err.message : String(err));
    }
  }

  throw new Error(`Gemini TTS failed (${errors.join(" | ")})`);
}

async function synthesizeWithGoogleTts(text: string, config: TtsConfig): Promise<SynthesizedAudio> {
  const apiKey =
    process.env.GOOGLE_TTS_API_KEY?.trim() ||
    process.env.GOOGLE_CLOUD_TTS_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("GOOGLE_TTS_API_KEY is not configured.");
  }

  const response = await fetch("https://texttospeech.googleapis.com/v1/text:synthesize", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": apiKey,
    },
    body: JSON.stringify({
      input: { text },
      voice: {
        languageCode: config.languageCode,
        name: config.voiceName,
      },
      audioConfig: {
        audioEncoding: "MP3",
        speakingRate: 0.98,
        pitch: 0,
      },
    }),
    signal: AbortSignal.timeout(25_000),
  });

  const data = (await response.json().catch(() => null)) as {
    audioContent?: string;
    error?: { message?: string };
  } | null;

  if (!response.ok || !data?.audioContent) {
    throw new Error(data?.error?.message ?? `Google Cloud TTS failed (${response.status})`);
  }

  const buffer = Buffer.from(data.audioContent, "base64");
  const durationSeconds = estimateMp3DurationSeconds(buffer, text);
  return {
    buffer,
    mimeType: "audio/mpeg",
    extension: "mp3",
    durationSeconds,
    provider: "google",
  };
}

async function synthesizeWithOpenAiTts(text: string, config: TtsConfig): Promise<SynthesizedAudio> {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("OPENAI_API_KEY is not configured.");
  }

  const response = await fetch("https://api.openai.com/v1/audio/speech", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: "tts-1",
      input: text,
      voice: config.voiceName || "nova",
      response_format: "mp3",
      speed: 1.0,
    }),
    signal: AbortSignal.timeout(25_000),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => "");
    throw new Error(`OpenAI TTS failed (${response.status}): ${errText.slice(0, 200)}`);
  }

  const arrayBuffer = await response.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);
  const durationSeconds = estimateMp3DurationSeconds(buffer, text);
  return {
    buffer,
    mimeType: "audio/mpeg",
    extension: "mp3",
    durationSeconds,
    provider: "openai",
  };
}

/**
 * Synthesizes one or more narrations in a single Windows System.Speech CLR invocation (~1s total).
 */
async function synthesizeBatchWithWindowsSpeech(
  items: Array<{ index: number; text: string }>,
  voiceOverride?: string
): Promise<Map<number, SynthesizedAudio>> {
  const out = new Map<number, SynthesizedAudio>();
  if (!canUseWindowsSpeech() || items.length === 0) return out;

  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "studystation-tts-"));
  const manifestPath = path.join(tempDir, "jobs.json");
  const scriptPath = path.join(tempDir, "speak.ps1");

  const jobs = items.map((item) => ({
    index: item.index,
    text: item.text,
    outFile: path.join(tempDir, `scene-${item.index}.wav`),
  }));

  const voiceSpec = resolveSystemFallbackVoice(voiceOverride);
  const preferredVoice = voiceSpec.sapiVoice.replace(/'/g, "''");
  const secondaryVoice = voiceSpec.fallbackSapiVoice.replace(/'/g, "''");

  const psScript = `
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Speech
$synth = New-Object System.Speech.Synthesis.SpeechSynthesizer
$voices = $synth.GetInstalledVoices() | ForEach-Object { $_.VoiceInfo.Name }
if ($voices -contains '${preferredVoice}') {
  $synth.SelectVoice('${preferredVoice}')
} elseif ($voices -contains '${secondaryVoice}') {
  $synth.SelectVoice('${secondaryVoice}')
}
$synth.Rate = ${voiceSpec.rate}
$synth.Volume = 100
$jobs = Get-Content -LiteralPath '${manifestPath.replace(/'/g, "''")}' -Raw -Encoding UTF8 | ConvertFrom-Json
foreach ($job in $jobs) {
  $synth.SetOutputToWaveFile($job.outFile)
  $synth.Speak([string]$job.text)
}
$synth.Dispose()
`;

  try {
    await fs.writeFile(manifestPath, JSON.stringify(jobs), "utf8");
    await fs.writeFile(scriptPath, psScript, "utf8");

    await execFileAsync(
      "powershell.exe",
      ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", scriptPath],
      { timeout: 60_000, windowsHide: true }
    );

    for (const job of jobs) {
      const buffer = await fs.readFile(job.outFile).catch(() => null);
      if (buffer && buffer.length > 44) {
        out.set(job.index, {
          buffer,
          mimeType: "audio/wav",
          extension: "wav",
          durationSeconds: estimateWavDurationSeconds(buffer, job.text),
          provider: "system",
          voiceName: voiceSpec.label,
        });
      }
    }
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true }).catch(() => undefined);
  }

  return out;
}

export type SceneNarrationResult = {
  audio: SynthesizedAudio | null;
  warning?: string;
  hash: string;
};

/**
 * Synthesizes narration audio for all scenes locked strictly to ONE consistent voice:
 * 1) Probes Scene 0 once to lock a single provider + model + voiceName for the entire video
 * 2) Synthesizes all remaining scenes with that exact locked model + voiceName sequentially
 * 3) If any scene cannot be completed with the locked cloud voice, falls back UNIFORMLY for
 *    ALL scenes to the consistent local voice (or vice versa) so the voice never changes mid-video.
 */
export async function synthesizeBatchSceneNarrations(
  narrationTexts: string[],
  voiceOverride?: string
): Promise<SceneNarrationResult[]> {
  const cleaned = narrationTexts.map((t) => cleanTextForSpeech(t));
  const hashes = cleaned.map((text) =>
    crypto.createHash("sha256").update(text).digest("hex").slice(0, 16)
  );
  const results: SceneNarrationResult[] = hashes.map((hash) => ({ audio: null, hash }));
  const config = getVideoTtsConfig(voiceOverride);

  if (!config.configured || config.provider === "none") {
    return results;
  }

  const nonEmptyIndices = cleaned
    .map((text, index) => ({ index, text }))
    .filter((item) => Boolean(item.text));

  if (nonEmptyIndices.length === 0) {
    return results;
  }

  if (config.provider === "system") {
    if (canUseWindowsSpeech()) {
      const localAudio = await synthesizeBatchWithWindowsSpeech(nonEmptyIndices, voiceOverride);
      for (const item of nonEmptyIndices) {
        const audio = localAudio.get(item.index) ?? null;
        results[item.index] = {
          audio: audio ? { ...audio, model: "sapi", voiceName: audio.voiceName || config.voiceName } : null,
          hash: hashes[item.index],
        };
      }
    }
    return results;
  }

  let lockedGeminiModel: string | null = null;
  let allLockedSucceeded = true;
  const lockedVoice = config.voiceName || DEFAULT_GEMINI_NARRATOR_VOICE;

  for (let i = 0; i < nonEmptyIndices.length; i++) {
    const item = nonEmptyIndices[i];
    try {
      let audio: SynthesizedAudio;
      if (config.provider === "google") {
        audio = await synthesizeWithGoogleTts(item.text, config);
      } else if (config.provider === "openai") {
        audio = await synthesizeWithOpenAiTts(item.text, config);
      } else if (lockedGeminiModel) {
        try {
          audio = await synthesizeWithGeminiModel(item.text, lockedGeminiModel, lockedVoice);
        } catch (lockedErr) {
          // If the currently locked Gemini model hit daily quota or temporary unavailability mid-video,
          // seamlessly transition to the next available Gemini TTS model using the exact same chosen voice.
          audio = await synthesizeWithGeminiTts(item.text, { ...config, voiceName: lockedVoice });
          lockedGeminiModel = audio.model ?? lockedGeminiModel;
          const prevWarning = lockedErr instanceof Error ? lockedErr.message : String(lockedErr);
          console.warn(
            `[VideoTTS] Switched Gemini TTS model to ${lockedGeminiModel} for "${lockedVoice}" (${prevWarning}).`
          );
        }
      } else {
        audio = await synthesizeWithGeminiTts(item.text, { ...config, voiceName: lockedVoice });
        lockedGeminiModel = audio.model ?? GEMINI_TTS_MODELS[0];
      }
      results[item.index] = {
        audio: {
          ...audio,
          voiceName: audio.voiceName || config.voiceName,
          model: audio.model || lockedGeminiModel || config.provider,
        },
        hash: hashes[item.index],
      };
      // Gentle pacing prevents per-minute RPM bursts that trigger voice switching
      if (config.provider === "gemini" && nonEmptyIndices.length > 1) {
        await new Promise((r) => setTimeout(r, 400));
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      results[item.index] = { audio: null, warning: msg, hash: hashes[item.index] };
      allLockedSucceeded = false;
      break;
    }
  }

  // Never mix two different voices/providers in one video:
  // If any scene failed on the locked cloud voice, synthesize ALL scenes uniformly with Windows Speech using the matching gender/style voice.
  if (!allLockedSucceeded && canUseWindowsSpeech()) {
    try {
      const localAudio = await synthesizeBatchWithWindowsSpeech(nonEmptyIndices, voiceOverride);
      const uniformFallbackVoice = resolveSystemFallbackVoice(voiceOverride).label;
      for (const item of nonEmptyIndices) {
        const audio = localAudio.get(item.index);
        if (audio) {
          results[item.index] = {
            audio: { ...audio, model: "sapi", voiceName: audio.voiceName || uniformFallbackVoice },
            warning: results[item.index].warning
              ? `${results[item.index].warning} (switched entire video to single fallback voice)`
              : undefined,
            hash: hashes[item.index],
          };
        }
      }
    } catch (err) {
      const fallbackMsg = err instanceof Error ? err.message : String(err);
      for (const item of nonEmptyIndices) {
        if (!results[item.index].audio) {
          results[item.index].warning = [results[item.index].warning, fallbackMsg]
            .filter(Boolean)
            .join(" | ");
        }
      }
    }
  }

  return results;
}

/**
 * Synthesizes narration audio for a single scene, returning null gracefully
 * if no TTS provider is configured or if narration synthesis fails.
 */
export async function synthesizeSceneNarration(
  narrationText: string
): Promise<SceneNarrationResult> {
  const [res] = await synthesizeBatchSceneNarrations([narrationText]);
  return res ?? { audio: null, hash: "" };
}

export async function synthesizeGeminiNarratorPreview(
  voiceName: GeminiNarratorVoice
): Promise<SynthesizedAudio> {
  const text = cleanTextForSpeech(
    "Welcome to StudyStation. In this lesson, we will explore an important concept step by step."
  );
  const audio = await synthesizeWithGeminiTts(text, {
    provider: "gemini",
    configured: true,
    voiceName,
    languageCode: "en-US",
  });
  return audio;
}
