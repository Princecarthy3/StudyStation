import crypto from "crypto";
import fs from "fs/promises";
import os from "os";
import path from "path";
import { execFile } from "child_process";
import { promisify } from "util";

const execFileAsync = promisify(execFile);

export type TtsProviderKind = "google" | "gemini" | "openai" | "system" | "none";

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
};

const GEMINI_TTS_MODELS = [
  "gemini-3.8-flash-lite-tts",
  "gemini-3.8-flash-tts",
  "gemini-2.5-flash-preview-tts",
  "gemini-3.1-flash-tts-preview",
];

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

export function getVideoTtsConfig(): TtsConfig {
  const explicitProvider = process.env.VIDEO_TTS_PROVIDER?.trim().toLowerCase();
  const googleKey =
    process.env.GOOGLE_TTS_API_KEY?.trim() ||
    process.env.GOOGLE_CLOUD_TTS_API_KEY?.trim();
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  const openaiKey = process.env.OPENAI_API_KEY?.trim();

  if (explicitProvider === "none" || explicitProvider === "off" || explicitProvider === "disabled") {
    return {
      provider: "none",
      configured: false,
      voiceName: "subtitles-only",
      languageCode: "en-US",
    };
  }

  if (explicitProvider === "system" && canUseWindowsSpeech()) {
    return {
      provider: "system",
      configured: true,
      voiceName: process.env.VIDEO_TTS_VOICE?.trim() || "Microsoft Zira Desktop",
      languageCode: "en-US",
    };
  }

  if ((explicitProvider === "google" || !explicitProvider) && googleKey) {
    return {
      provider: "google",
      configured: true,
      voiceName: process.env.VIDEO_TTS_VOICE?.trim() || "en-US-Neural2-F",
      languageCode: process.env.VIDEO_TTS_LANGUAGE?.trim() || "en-US",
    };
  }

  if ((explicitProvider === "gemini" || !explicitProvider) && geminiKey) {
    // If all Gemini TTS models are in quota cooldown and Windows Speech is available, report fast local fallback
    const allCoolingDown = GEMINI_TTS_MODELS.every((m) => isModelCoolingDown(m));
    if (allCoolingDown && canUseWindowsSpeech()) {
      return {
        provider: "system",
        configured: true,
        voiceName: "Microsoft Zira Desktop",
        languageCode: "en-US",
      };
    }
    return {
      provider: "gemini",
      configured: true,
      voiceName: process.env.VIDEO_TTS_VOICE?.trim() || "Kore",
      languageCode: process.env.VIDEO_TTS_LANGUAGE?.trim() || "en-US",
    };
  }

  if (explicitProvider === "openai" && openaiKey) {
    return {
      provider: "openai",
      configured: true,
      voiceName: process.env.VIDEO_TTS_VOICE?.trim() || "nova",
      languageCode: "en-US",
    };
  }

  if (canUseWindowsSpeech()) {
    return {
      provider: "system",
      configured: true,
      voiceName: process.env.VIDEO_TTS_VOICE?.trim() || "Microsoft Zira Desktop",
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

async function synthesizeWithGeminiTts(text: string, config: TtsConfig): Promise<SynthesizedAudio> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured.");
  }

  const preferredModel = process.env.GEMINI_TTS_MODEL?.trim();
  const candidates = Array.from(
    new Set(preferredModel ? [preferredModel, ...GEMINI_TTS_MODELS] : GEMINI_TTS_MODELS)
  ).filter((m) => !isModelCoolingDown(m));

  if (candidates.length === 0) {
    throw new Error("All Gemini TTS models are cooling down after quota limits.");
  }

  const voiceName = config.voiceName || "Kore";
  const errors: string[] = [];

  for (const model of candidates) {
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
          signal: AbortSignal.timeout(18_000),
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
        error?: { message?: string };
      } | null;

      if (!response.ok) {
        const msg = data?.error?.message ?? `HTTP ${response.status}`;
        errors.push(`${model}: ${msg}`);
        if (
          response.status === 429 &&
          /free_tier_requests|limit:\s*0|per day/i.test(msg)
        ) {
          markModelCooldown(model, 2 * 60 * 60 * 1000);
        } else if (response.status === 429) {
          markModelCooldown(model, 2 * 60 * 1000);
        } else if (response.status === 404 || response.status === 400) {
          markModelCooldown(model, 30 * 60 * 1000);
        }
        continue;
      }

      const inline = data?.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data)?.inlineData;
      if (!inline?.data) {
        errors.push(`${model}: returned no audio data`);
        markModelCooldown(model, 30 * 60 * 1000);
        continue;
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
      };
    } catch (err) {
      errors.push(`${model}: ${err instanceof Error ? err.message : String(err)}`);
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
  items: Array<{ index: number; text: string }>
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

  const preferredVoice = (process.env.VIDEO_TTS_VOICE || "Microsoft Zira Desktop").replace(/'/g, "''");

  const psScript = `
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Speech
$synth = New-Object System.Speech.Synthesis.SpeechSynthesizer
$voices = $synth.GetInstalledVoices() | ForEach-Object { $_.VoiceInfo.Name }
if ($voices -contains '${preferredVoice}') {
  $synth.SelectVoice('${preferredVoice}')
} elseif ($voices -contains 'Microsoft Zira Desktop') {
  $synth.SelectVoice('Microsoft Zira Desktop')
}
$synth.Rate = 1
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
 * Synthesizes narration audio for all scenes in one coordinated pass:
 * 1) Uses configured cloud TTS (with fast quota/failure cooldowns)
 * 2) Immediately falls back to batch Windows System.Speech if any scene is unvoiced or throttled
 */
export async function synthesizeBatchSceneNarrations(
  narrationTexts: string[]
): Promise<SceneNarrationResult[]> {
  const cleaned = narrationTexts.map((t) => cleanTextForSpeech(t));
  const hashes = cleaned.map((text) =>
    crypto.createHash("sha256").update(text).digest("hex").slice(0, 16)
  );
  const results: SceneNarrationResult[] = hashes.map((hash) => ({ audio: null, hash }));
  const config = getVideoTtsConfig();

  if (!config.configured || config.provider === "none") {
    return results;
  }

  const missingForSystemFallback: Array<{ index: number; text: string }> = [];

  if (config.provider === "system") {
    for (let i = 0; i < cleaned.length; i++) {
      if (cleaned[i]) missingForSystemFallback.push({ index: i, text: cleaned[i] });
    }
  } else {
    // Cloud TTS in small concurrent batches; abort hammering cloud as soon as daily quota triggers cooldown
    for (let i = 0; i < cleaned.length; i += 3) {
      const batch = [i, i + 1, i + 2].filter((idx) => idx < cleaned.length && cleaned[idx]);
      await Promise.all(
        batch.map(async (idx) => {
          const text = cleaned[idx];
          try {
            let audio: SynthesizedAudio;
            if (config.provider === "google") {
              audio = await synthesizeWithGoogleTts(text, config);
            } else if (config.provider === "openai") {
              audio = await synthesizeWithOpenAiTts(text, config);
            } else {
              audio = await synthesizeWithGeminiTts(text, config);
            }
            results[idx] = { audio, hash: hashes[idx] };
          } catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            results[idx] = { audio: null, warning: msg, hash: hashes[idx] };
            missingForSystemFallback.push({ index: idx, text });
          }
        })
      );
    }
  }

  if (missingForSystemFallback.length > 0 && canUseWindowsSpeech()) {
    try {
      const localAudio = await synthesizeBatchWithWindowsSpeech(missingForSystemFallback);
      for (const item of missingForSystemFallback) {
        const audio = localAudio.get(item.index);
        if (audio) {
          results[item.index] = {
            audio,
            warning: results[item.index].warning
              ? `${results[item.index].warning} (used local voice fallback)`
              : undefined,
            hash: hashes[item.index],
          };
        }
      }
    } catch (err) {
      const fallbackMsg = err instanceof Error ? err.message : String(err);
      for (const item of missingForSystemFallback) {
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
