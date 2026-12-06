import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import {
  generateEducationalVideoLesson,
  type GenerateLessonInput,
  type LessonProviderAdapters,
  type LessonProviderName,
  type LessonProviderRequest,
} from "../src/lib/video-lesson-generator";

const input: GenerateLessonInput = {
  sourceType: "topic",
  topicOrTitle: "Foundations of algorithms",
  durationTier: "short",
};

const validLesson = {
  title: "Foundations of Algorithms",
  description: "An introduction to algorithmic thinking.",
  subject: "Computer Science",
  targetAudience: "University students",
  introduction: "We will learn how to describe a solution step by step.",
  learningObjectives: ["Define an algorithm", "Trace a simple process"],
  conclusion: "Clear steps make solutions easier to reason about.",
  scenes: [
    { id: "s1", type: "title_intro", title: "Algorithms", onScreenText: ["Step-by-step solutions"], visualDescription: "Title card", narration: "Welcome to the lesson.", durationSeconds: 8, visual: { tags: ["computer science"], courseLabel: "Computer Science" } },
    { id: "s2", type: "learning_objectives", title: "Goals", onScreenText: ["Define", "Trace"], visualDescription: "Objective checklist", narration: "First, define an algorithm.", durationSeconds: 12, visual: { objectives: ["Define an algorithm", "Trace a process"] } },
    { id: "s3", type: "concept_explanation", title: "What is an algorithm?", onScreenText: ["Ordered steps"], visualDescription: "Steps appear in sequence", narration: "An algorithm is a finite sequence of precise steps.", durationSeconds: 18, visual: { headline: "A precise recipe", keyDefinition: "A finite sequence of steps", bullets: [{ label: "Finite", detail: "It eventually ends." }] } },
    { id: "s4", type: "concept_explanation", title: "Trace the steps", onScreenText: ["Input → process → output"], visualDescription: "A simple process diagram", narration: "Trace each step from input to output.", durationSeconds: 18, visual: { headline: "Follow the process", keyDefinition: "Track each state", bullets: [{ label: "Trace", detail: "Record each intermediate value." }] } },
    { id: "s5", type: "recap_conclusion", title: "Review", onScreenText: ["Precise", "Finite"], visualDescription: "Takeaway cards", narration: "You can now describe and trace algorithms.", durationSeconds: 12, visual: { keyTakeaways: ["Algorithms are precise", "Algorithms terminate"] } },
  ],
};
const validJson = JSON.stringify(validLesson);

function provider(
  name: LessonProviderName,
  generate: (request: LessonProviderRequest) => Promise<{ text: string; model: string; finishReason?: string }>,
  configured = true,
) {
  return { configured, model: `${name}-test-model`, generate };
}

function adapters(overrides: Partial<LessonProviderAdapters> = {}): LessonProviderAdapters {
  const unused = (name: LessonProviderName) => provider(name, async () => { throw new Error(`${name} should not be called`); });
  return {
    gemini: overrides.gemini ?? unused("gemini"),
    openrouter: overrides.openrouter ?? unused("openrouter"),
    deepseek: overrides.deepseek ?? unused("deepseek"),
  };
}

function success(text = validJson, model?: string) {
  return async () => ({ text, model: model ?? "mock-model", finishReason: "stop" });
}

const originalWarn = console.warn;
const originalInfo = console.info;
afterEach(() => {
  console.warn = originalWarn;
  console.info = originalInfo;
});

test("Gemini success short-circuits later providers", async () => {
  let openRouterCalls = 0;
  let deepSeekCalls = 0;
  let geminiMaxTokens = 0;
  const result = await generateEducationalVideoLesson(input, adapters({
    gemini: provider("gemini", async (request) => { geminiMaxTokens = request.maxOutputTokens; return { text: validJson, model: "gemini" }; }),
    openrouter: provider("openrouter", async () => { openRouterCalls += 1; return { text: validJson, model: "or" }; }),
    deepseek: provider("deepseek", async () => { deepSeekCalls += 1; return { text: validJson, model: "ds" }; }),
  }));
  assert.equal(result.provider, "gemini");
  assert.equal(openRouterCalls, 0);
  assert.equal(deepSeekCalls, 0);
  assert.equal(geminiMaxTokens, 8192);
});

test("Gemini failure falls back to OpenRouter", async () => {
  const called: string[] = [];
  let openRouterMaxTokens = 0;
  const result = await generateEducationalVideoLesson(input, adapters({
    gemini: provider("gemini", async () => { called.push("gemini"); throw new Error("temporary outage"); }),
    openrouter: provider("openrouter", async (request) => { called.push("openrouter"); openRouterMaxTokens = request.maxOutputTokens; return { text: validJson, model: "google/gemini-3.8-flash" }; }),
    deepseek: provider("deepseek", async () => { called.push("deepseek"); return { text: validJson, model: "deepseek-flash" }; }),
  }));
  assert.equal(result.provider, "openrouter");
  assert.deepEqual(called, ["gemini", "openrouter"]);
  assert.equal(openRouterMaxTokens, 3500);
});

test("Gemini and OpenRouter failures fall back to DeepSeek", async () => {
  const called: string[] = [];
  const result = await generateEducationalVideoLesson(input, adapters({
    gemini: provider("gemini", async () => { called.push("gemini"); throw new Error("503 unavailable"); }),
    openrouter: provider("openrouter", async () => { called.push("openrouter"); throw new Error("model unavailable"); }),
    deepseek: provider("deepseek", async () => { called.push("deepseek"); return { text: validJson, model: "deepseek-flash" }; }),
  }));
  assert.equal(result.provider, "deepseek");
  assert.deepEqual(called, ["gemini", "openrouter", "deepseek"]);
});

test("OpenRouter insufficient credits still attempts direct DeepSeek", async () => {
  let deepSeekCalls = 0;
  let deepSeekMaxTokens = 0;
  const result = await generateEducationalVideoLesson(input, adapters({
    gemini: provider("gemini", async () => { throw new Error("temporary outage"); }),
    openrouter: provider("openrouter", async () => { throw new Error("Insufficient credits (HTTP 402)"); }),
    deepseek: provider("deepseek", async (request) => { deepSeekCalls += 1; deepSeekMaxTokens = request.maxOutputTokens; return { text: validJson, model: "deepseek-flash" }; }),
  }));
  assert.equal(result.provider, "deepseek");
  assert.equal(deepSeekCalls, 1);
  assert.equal(deepSeekMaxTokens, 8192);
});

test("DeepSeek insufficient balance is reported as the actionable provider failure", async () => {
  await assert.rejects(
    generateEducationalVideoLesson(input, adapters({
      gemini: provider("gemini", async () => { throw new Error("temporary outage"); }),
      openrouter: provider("openrouter", async () => { throw new Error("Insufficient credits (HTTP 402)"); }),
      deepseek: provider("deepseek", async () => { throw new Error("Insufficient Balance (HTTP 402)"); }),
    })),
    /OpenRouter: insufficient account balance or provider credits; DeepSeek: insufficient account balance or provider credits/,
  );
});

test("all provider failures produce a useful combined error", async () => {
  await assert.rejects(
    generateEducationalVideoLesson(input, adapters({
      gemini: provider("gemini", async () => { throw new Error("bad API key"); }),
      openrouter: provider("openrouter", async () => { throw new Error("Insufficient credits"); }),
      deepseek: provider("deepseek", async () => { throw new Error("request timed out"); }),
    })),
    /Gemini: authentication rejected; OpenRouter: insufficient account balance or provider credits; DeepSeek: temporarily unavailable/,
  );
});

test("malformed lesson JSON is repaired once and still schema-validated before fallback", async () => {
  let geminiCalls = 0;
  const requests: LessonProviderRequest[] = [];
  const result = await generateEducationalVideoLesson(input, adapters({
    gemini: provider("gemini", async (request) => {
      requests.push(request);
      geminiCalls += 1;
      return { text: "{invalid", model: "gemini-test", finishReason: "stop" };
    }),
    openrouter: provider("openrouter", success()),
  }));
  assert.equal(result.provider, "openrouter");
  assert.equal(geminiCalls, 2, "at most one bounded repair request is allowed");
  assert.equal(JSON.stringify(requests[0].responseJsonSchema).includes("anyOf"), true);
  assert.equal(String(requests[1].messages[0].content).includes("Repair"), true);
});

test("MAX_TOKENS output receives one bounded completion repair", async () => {
  let calls = 0;
  const result = await generateEducationalVideoLesson(input, adapters({
    gemini: provider("gemini", async () => {
      calls += 1;
      return calls === 1
        ? { text: validJson.slice(0, 300), model: "gemini-test", finishReason: "MAX_TOKENS" }
        : { text: validJson, model: "gemini-test", finishReason: "STOP" };
    }),
  }));
  assert.equal(result.provider, "gemini");
  assert.equal(calls, 2);
});

test("missing DeepSeek key is treated as an unavailable optional fallback", async () => {
  const result = await generateEducationalVideoLesson(input, adapters({
    gemini: provider("gemini", success()),
    deepseek: provider("deepseek", async () => { throw new Error("must not be called"); }, false),
  }));
  assert.equal(result.provider, "gemini");
});

test("provider secrets do not enter logs or combined client-facing errors", async () => {
  const secret = "ds_live_secret_for_test_only";
  const previousDeepSeekKey = process.env.DEEPSEEK_API_KEY;
  process.env.DEEPSEEK_API_KEY = secret;
  const logs: string[] = [];
  console.warn = (...args: unknown[]) => { logs.push(args.map(String).join(" ")); };
  console.info = (...args: unknown[]) => { logs.push(args.map(String).join(" ")); };
  let failure: Error | undefined;
  try {
    await generateEducationalVideoLesson(input, adapters({
      gemini: provider("gemini", async () => { throw new Error(`Unauthorized ${secret}`); }),
      openrouter: provider("openrouter", async () => { throw new Error(`Insufficient credits; key=${secret}`); }),
      deepseek: provider("deepseek", async () => { throw new Error(`Internal error ${secret}`); }),
    }));
  } catch (error) {
    failure = error as Error;
  }
  assert.ok(failure);
  assert.match(failure.message, /Gemini: authentication rejected/);
  assert.match(failure.message, /OpenRouter: insufficient account balance or provider credits/);
  assert.match(failure.message, /DeepSeek: provider request failed/);
  assert.equal(failure.message.includes(secret), false);
  assert.equal(logs.join("\n").includes(secret), false);
  const successWithSecretAsModel = await generateEducationalVideoLesson(input, adapters({
    gemini: provider("gemini", async () => ({ text: validJson, model: secret })),
  }));
  assert.equal(successWithSecretAsModel.model.includes(secret), false);
  assert.equal(logs.join("\n").includes(secret), false);
  if (previousDeepSeekKey === undefined) delete process.env.DEEPSEEK_API_KEY;
  else process.env.DEEPSEEK_API_KEY = previousDeepSeekKey;
});
