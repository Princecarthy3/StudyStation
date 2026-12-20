import assert from "node:assert/strict";
import test from "node:test";
import {
  cleanTextForSpeech,
  getVideoTtsConfig,
  synthesizeBatchSceneNarrations,
} from "../src/lib/video-tts";

test("getVideoTtsConfig honors explicit Gemini narrator voice choice", () => {
  const prevGemini = process.env.GEMINI_API_KEY;
  const prevProvider = process.env.VIDEO_TTS_PROVIDER;
  const prevGoogle = process.env.GOOGLE_TTS_API_KEY;
  try {
    process.env.GEMINI_API_KEY = "test-gemini-key";
    delete process.env.VIDEO_TTS_PROVIDER;
    delete process.env.GOOGLE_TTS_API_KEY;

    const kore = getVideoTtsConfig("Kore");
    assert.equal(kore.provider, "gemini");
    assert.equal(kore.voiceName, "Kore");

    const fenrir = getVideoTtsConfig("Fenrir");
    assert.equal(fenrir.provider, "gemini");
    assert.equal(fenrir.voiceName, "Fenrir");
  } finally {
    if (prevGemini === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = prevGemini;
    if (prevProvider === undefined) delete process.env.VIDEO_TTS_PROVIDER;
    else process.env.VIDEO_TTS_PROVIDER = prevProvider;
    if (prevGoogle === undefined) delete process.env.GOOGLE_TTS_API_KEY;
    else process.env.GOOGLE_TTS_API_KEY = prevGoogle;
  }
});

test("synthesizeBatchSceneNarrations retries per-minute 429 limits on the same Gemini voice and transitions models cleanly on daily exhaustion", async () => {
  const prevGemini = process.env.GEMINI_API_KEY;
  const prevProvider = process.env.VIDEO_TTS_PROVIDER;
  const prevDisableSys = process.env.VIDEO_TTS_DISABLE_SYSTEM;
  const origFetch = globalThis.fetch;
  const origSetTimeout = globalThis.setTimeout;

  // Minimal valid 44-byte WAV header + 24000 bytes PCM (~0.5s)
  const dummyWav = Buffer.alloc(44 + 24000);
  dummyWav.write("RIFF", 0, "ascii");
  dummyWav.writeUInt32LE(36 + 24000, 4);
  dummyWav.write("WAVE", 8, "ascii");
  dummyWav.write("fmt ", 12, "ascii");
  dummyWav.writeUInt32LE(16, 16);
  dummyWav.writeUInt16LE(1, 20);
  dummyWav.writeUInt16LE(1, 22);
  dummyWav.writeUInt32LE(24000, 24);
  dummyWav.writeUInt32LE(48000, 28);
  dummyWav.writeUInt16LE(2, 32);
  dummyWav.writeUInt16LE(16, 34);
  dummyWav.write("data", 36, "ascii");
  dummyWav.writeUInt32LE(24000, 40);
  const dummyB64 = dummyWav.toString("base64");

  const calls: Array<{ url: string; voice: string }> = [];
  let liteCallCount = 0;

  try {
    process.env.GEMINI_API_KEY = "test-gemini-key";
    delete process.env.VIDEO_TTS_PROVIDER;
    process.env.VIDEO_TTS_DISABLE_SYSTEM = "1";

    // Fast-forward long retryDelay waits in unit tests
    globalThis.setTimeout = ((fn: (...args: unknown[]) => void, _ms?: number, ...args: unknown[]) =>
      origSetTimeout(fn, 1, ...args)) as unknown as typeof setTimeout;

    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const body = JSON.parse(String(init?.body || "{}"));
      const voice = body?.generationConfig?.speechConfig?.voiceConfig?.prebuiltVoiceConfig?.voiceName || "";
      calls.push({ url, voice });

      if (url.includes("gemini-3.8-flash-lite-tts")) {
        liteCallCount += 1;
        // Scene 0..2 pass cleanly; Scene 3 hits 3-RPM rate limit once and succeeds on retry;
        // Scene 4 hits PerDay exhaustion, causing seamless failover to next Gemini model with same voice.
        if (liteCallCount === 4) {
          return new Response(
            JSON.stringify({
              error: {
                code: 429,
                message:
                  "Quota exceeded for metric: generativelanguage.googleapis.com/generate_content_free_tier_requests, limit: 3, description: Generate content requests per minute limit exceeded on Free Tier.\nPlease retry in 49.5s.",
                details: [
                  {
                    violations: [{ quotaId: "GenerateRequestsPerMinutePerProjectPerModel-FreeTier" }],
                  },
                  { retryDelay: "50s" },
                ],
              },
            }),
            { status: 429, headers: { "Content-Type": "application/json" } }
          );
        }
        if (liteCallCount >= 6) {
          return new Response(
            JSON.stringify({
              error: {
                code: 429,
                message: "Generate content requests per day limit exceeded on Free Tier.",
                details: [
                  {
                    violations: [{ quotaId: "GenerateRequestsPerDayPerProjectPerModel-FreeTier" }],
                  },
                  { retryDelay: "25000s" },
                ],
              },
            }),
            { status: 429, headers: { "Content-Type": "application/json" } }
          );
        }
      }

      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [{ inlineData: { mimeType: "audio/wav", data: dummyB64 } }],
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }) as typeof fetch;

    const results = await synthesizeBatchSceneNarrations(
      ["Scene 1 text", "Scene 2 text", "Scene 3 text", "Scene 4 text", "Scene 5 text"],
      "Kore"
    );

    assert.equal(results.length, 5);
    for (const r of results) {
      assert.ok(r.audio, "Every scene should succeed with audio");
      assert.equal(r.audio?.provider, "gemini");
      assert.equal(r.audio?.voiceName, "Kore");
    }
    assert.ok(calls.length >= 6);
    assert.ok(calls.every((c) => c.voice === "Kore"));
    assert.ok(calls.some((c) => c.url.includes("gemini-3.8-flash-tts")));
  } finally {
    globalThis.fetch = origFetch;
    globalThis.setTimeout = origSetTimeout;
    if (prevGemini === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = prevGemini;
    if (prevProvider === undefined) delete process.env.VIDEO_TTS_PROVIDER;
    else process.env.VIDEO_TTS_PROVIDER = prevProvider;
    if (prevDisableSys === undefined) delete process.env.VIDEO_TTS_DISABLE_SYSTEM;
    else process.env.VIDEO_TTS_DISABLE_SYSTEM = prevDisableSys;
  }
});

test("cleanTextForSpeech strips markdown and latex safely", () => {
  const cleaned = cleanTextForSpeech("**Force**: $F = m \\times a$ for `students`");
  assert.match(cleaned, /Force.*F = m cross a for students/);
});
