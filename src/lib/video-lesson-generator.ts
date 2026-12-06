import { geminiChat, getGeminiStudyModel, hasGeminiKey, type ChatMessage } from "@/lib/gemini";
import { hasOpenRouterKey, openRouterChatResult } from "@/lib/openrouter";
import { deepSeekChatResult, hasDeepSeekKey } from "@/lib/deepseek";
import { parseJsonObjectSafe } from "@/lib/safe-json";
import { stripPageNoise } from "@/lib/note-generator";
import {
  DURATION_TIER_CONFIG,
  normalizeVideoStoryboard,
  type VideoDurationTier,
  type VideoSourceType,
  type VideoStoryboard,
} from "@/lib/video-storyboard";
import {
  normalizeVideoThemeId,
  recommendThemeForSubject,
  type VideoThemeId,
} from "@/lib/video-themes";

export type GenerateLessonInput = {
  sourceType: VideoSourceType;
  topicOrTitle: string;
  sourceContent?: string;
  instructions?: string;
  durationTier: VideoDurationTier;
  themeId?: VideoThemeId | "auto";
  courseContext?: string;
};

export type LessonProviderName = "gemini" | "openrouter" | "deepseek";
export type GenerateLessonResult = {
  storyboard: VideoStoryboard;
  model: string;
  provider: LessonProviderName;
};

type ProviderResponse = { text: string; model: string; finishReason?: string };
export type LessonProviderRequest = {
  model: string;
  messages: ChatMessage[];
  maxOutputTokens: number;
  responseJsonSchema: Record<string, unknown>;
};
export type LessonProviderAdapter = {
  configured: boolean;
  model: string;
  generate: (request: LessonProviderRequest) => Promise<ProviderResponse>;
};
export type LessonProviderAdapters = Record<LessonProviderName, LessonProviderAdapter>;

const MAX_SOURCE_CHARS = 180_000;
const REPAIR_MAX_CHARS = 70_000;
const PROVIDER_TIMEOUT_MS = 90_000;

const SCENE_TYPES = [
  "title_intro", "learning_objectives", "concept_explanation", "math_equation",
  "set_relation_mapping", "flowchart_process", "code_walkthrough", "chart_graph",
  "labeled_diagram", "worked_example", "comparison_table", "recap_conclusion",
] as const;
const SCENE_ACCENTS = ["lavender", "teal", "amber", "rose", "sky", "emerald"] as const;

function objectSchema(properties: Record<string, unknown>, required: string[] = []) {
  return { type: "OBJECT", properties, ...(required.length ? { required } : {}) };
}
function stringArraySchema() {
  return { type: "ARRAY", items: { type: "STRING" } };
}
function stringProperty(description: string) {
  return { type: "STRING", description };
}
function nestedObject(properties: Record<string, unknown>, required: string[]) {
  return objectSchema(properties, required);
}
function asJsonSchema(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(asJsonSchema);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [
    key,
    key === "type" && typeof item === "string" ? item.toLowerCase() : asJsonSchema(item),
  ]));
}

const VISUAL_SCHEMAS: Record<string, Record<string, unknown>> = {
  title_intro: objectSchema({ tags: stringArraySchema(), courseLabel: stringProperty("Course or subject label") }),
  learning_objectives: nestedObject({ objectives: stringArraySchema() }, ["objectives"]),
  concept_explanation: nestedObject({
    headline: stringProperty("Core idea"), keyDefinition: stringProperty("Formal definition"),
    bullets: { type: "ARRAY", items: nestedObject({ label: stringProperty("Point"), detail: stringProperty("Explanation"), highlight: { type: "BOOLEAN" } }, ["label", "detail"]) },
    callout: stringProperty("Takeaway"),
  }, ["bullets"]),
  math_equation: nestedObject({
    equations: { type: "ARRAY", items: nestedObject({ latex: stringProperty("LaTeX expression"), label: stringProperty("Equation label"), highlight: { type: "BOOLEAN" } }, ["latex"]) },
    steps: { type: "ARRAY", items: nestedObject({ title: stringProperty("Step title"), latex: stringProperty("LaTeX expression"), explanation: stringProperty("Step explanation") }, ["title", "explanation"]) },
    conclusion: stringProperty("Result"),
  }, ["equations", "steps"]),
  set_relation_mapping: nestedObject({
    leftSetName: stringProperty("Domain name"), leftElements: stringArraySchema(), rightSetName: stringProperty("Codomain name"), rightElements: stringArraySchema(),
    mappings: { type: "ARRAY", items: nestedObject({ from: stringProperty("Source element"), to: stringProperty("Target element"), label: stringProperty("Mapping label"), highlight: { type: "BOOLEAN" } }, ["from", "to"]) },
    orderedPairs: stringArraySchema(), notation: stringProperty("Notation"), relationRule: stringProperty("Relation rule"),
  }, ["leftSetName", "leftElements", "rightSetName", "rightElements", "mappings"]),
  flowchart_process: nestedObject({
    orientation: { type: "STRING", enum: ["horizontal", "vertical"] },
    nodes: { type: "ARRAY", items: nestedObject({ id: stringProperty("Node ID"), label: stringProperty("Node label"), sublabel: stringProperty("Optional detail"), kind: { type: "STRING", enum: ["start", "process", "decision", "end"] } }, ["id", "label"]) },
    edges: { type: "ARRAY", items: nestedObject({ from: stringProperty("Source node ID"), to: stringProperty("Target node ID"), label: stringProperty("Edge label") }, ["from", "to"]) },
  }, ["nodes", "edges"]),
  code_walkthrough: nestedObject({
    language: stringProperty("Programming language"), filename: stringProperty("Filename"), codeLines: stringArraySchema(), highlightedLines: { type: "ARRAY", items: { type: "INTEGER" } },
    annotations: { type: "ARRAY", items: nestedObject({ line: { type: "INTEGER" }, note: stringProperty("Line explanation") }, ["line", "note"]) }, outputPreview: stringProperty("Program output"),
  }, ["language", "codeLines", "annotations"]),
  chart_graph: nestedObject({
    chartType: { type: "STRING", enum: ["line", "bar", "function"] }, xLabel: stringProperty("Horizontal axis"), yLabel: stringProperty("Vertical axis"), seriesName: stringProperty("Series name"),
    points: { type: "ARRAY", items: nestedObject({ x: stringProperty("X value"), y: { type: "NUMBER" }, annotation: stringProperty("Point annotation") }, ["x", "y"]) }, formulaNote: stringProperty("Formula or note"),
  }, ["chartType", "xLabel", "yLabel", "points"]),
  labeled_diagram: nestedObject({
    diagramTitle: stringProperty("Diagram title"), diagramShape: { type: "STRING", enum: ["cell", "layered_stack", "cycle", "force_vector", "wave", "network"] },
    parts: { type: "ARRAY", items: nestedObject({ id: stringProperty("Part ID"), label: stringProperty("Part label"), role: stringProperty("Part role") }, ["id", "label", "role"]) },
  }, ["diagramTitle", "diagramShape", "parts"]),
  worked_example: nestedObject({
    problemStatement: stringProperty("Problem statement"), given: stringArraySchema(),
    steps: { type: "ARRAY", items: nestedObject({ stepNumber: { type: "INTEGER" }, title: stringProperty("Step title"), mathOrCode: stringProperty("Math or code"), explanation: stringProperty("Step explanation") }, ["stepNumber", "title", "explanation"]) },
    finalAnswer: stringProperty("Final answer"),
  }, ["problemStatement", "steps", "finalAnswer"]),
  comparison_table: nestedObject({
    leftTitle: stringProperty("Left concept"), rightTitle: stringProperty("Right concept"),
    rows: { type: "ARRAY", items: nestedObject({ aspect: stringProperty("Comparison aspect"), leftValue: stringProperty("Left value"), rightValue: stringProperty("Right value") }, ["aspect", "leftValue", "rightValue"]) },
  }, ["leftTitle", "rightTitle", "rows"]),
  recap_conclusion: nestedObject({ keyTakeaways: stringArraySchema(), nextSteps: stringArraySchema(), closingQuestion: stringProperty("Reflection question") }, ["keyTakeaways"]),
};

function lessonResponseSchema(durationTier: VideoDurationTier) {
  const tier = DURATION_TIER_CONFIG[durationTier];
  const sceneCommon = {
    id: stringProperty("Stable scene identifier"),
    title: stringProperty("Scene title"),
    subtitle: stringProperty("Optional scene subtitle"),
    onScreenText: stringArraySchema(),
    visualDescription: stringProperty("Visual direction for Remotion"),
    narration: stringProperty("Spoken narration"),
    durationSeconds: { type: "INTEGER", minimum: 5, maximum: 65 },
    highlightCue: stringProperty("Optional visual takeaway"),
    themeAccent: { type: "STRING", enum: [...SCENE_ACCENTS] },
  };
  const sceneVariants = SCENE_TYPES.map((sceneType) => ({
    ...objectSchema({
      ...sceneCommon,
      type: { type: "STRING", enum: [sceneType] },
      visual: VISUAL_SCHEMAS[sceneType],
    }, ["id", "type", "title", "onScreenText", "visualDescription", "narration", "durationSeconds", "visual"]),
  }));

  return asJsonSchema(objectSchema({
    title: stringProperty("Lesson title"),
    description: stringProperty("One or two sentence lesson overview"),
    subject: stringProperty("Academic subject"),
    targetAudience: stringProperty("Target audience"),
    introduction: stringProperty("Spoken lesson introduction"),
    learningObjectives: { ...stringArraySchema(), minItems: 2, maxItems: 6 },
    conclusion: stringProperty("Spoken lesson conclusion"),
    scenes: { type: "ARRAY", minItems: tier.minScenes, maxItems: tier.maxScenes, items: { anyOf: sceneVariants } },
  }, ["title", "description", "subject", "targetAudience", "introduction", "learningObjectives", "conclusion", "scenes"])) as Record<string, unknown>;
}

function buildLessonPrompt(input: GenerateLessonInput): { system: string; user: string } {
  const tier = DURATION_TIER_CONFIG[input.durationTier];
  const cleanedSource = input.sourceContent ? stripPageNoise(input.sourceContent).slice(0, MAX_SOURCE_CHARS) : "";
  const isSourceBased = input.sourceType === "document" || input.sourceType === "lecture";
  const system = `You are StudyStation's Principal Educational Systems Architect and University Lecturer. Design a deeply instructive, visually rich animated video lesson storyboard for university students. Teach from intuition through definitions, worked examples, edge cases, and recap. Use varied visual scene types suited to the subject. Ground every claim in supplied source material when present; do not invent unsupported facts. Output only one JSON object matching the supplied schema. Do not use markdown fences or prose outside JSON. Double-escape LaTeX backslashes in JSON strings. Every scene needs a renderable visual payload of the exact type-specific shape described below.\n\nSCENE VISUAL SHAPES:\n${Object.keys(VISUAL_SCHEMAS).map((key) => `${key}: ${JSON.stringify(VISUAL_SCHEMAS[key])}`).join("\n")}`;
  const parts = [
    `DURATION TIER: ${tier.label} (${tier.rangeLabel}, ${tier.minScenes}–${tier.maxScenes} scenes; target ${tier.targetSecondsMin}–${tier.targetSecondsMax} seconds).`,
    `SOURCE MODE: ${isSourceBased ? "Uploaded learning material; strictly ground claims in source" : "Topic-based lesson"}.`,
    `TOPIC / TITLE: ${input.topicOrTitle}`,
  ];
  if (input.courseContext?.trim()) parts.push(`COURSE CONTEXT: ${input.courseContext.trim()}`);
  if (input.instructions?.trim()) parts.push(`STUDENT LEARNING INSTRUCTIONS: ${input.instructions.trim()}`);
  if (cleanedSource) parts.push(`SOURCE MATERIAL:\n${cleanedSource}`);
  parts.push(`Return a complete JSON lesson with title, description, subject, targetAudience, introduction, learningObjectives, conclusion, and scenes. Content-scene narration should be roughly ${tier.wordsPerSceneMin}–${tier.wordsPerSceneMax} words. Include a title_intro first and recap_conclusion last. Use the requested scene count and exact visual shape for each scene type.`);
  return { system, user: parts.join("\n\n") };
}

function classifyProviderError(error: unknown, finishReason?: string): string {
  const message = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
  if (finishReason && /max_tokens|length|token_limit/i.test(finishReason)) return "output truncated at token limit";
  if (/http 402|payment required|insufficient.{0,30}(credit|balance|funds)|more credits|credit balance|not enough.{0,20}(credit|balance|funds)|billing.{0,20}balance/.test(message)) return "insufficient account balance or provider credits";
  if (/http 401|http 403|\b401\b|\b403\b|unauthorized|bad (api )?key|invalid.{0,15}(api )?key|api.?key.{0,20}(invalid|not valid)|no auth credentials|authentication|permission denied/.test(message)) return "authentication rejected";
  if (/http 429|\b429\b|rate.?limit|too many requests/.test(message)) return "rate limited";
  if (/http 408|http 5\d\d|\b408\b|\b5\d\d\b|timeout|timed out|abort|econn|network|fetch failed|temporarily unavailable|overloaded|high demand|outage/.test(message)) return "temporarily unavailable";
  if (/not configured|misconfigured|malformed configuration|configuration is incomplete/.test(message)) return "provider configuration is incomplete";
  if (/invalid.{0,20}model|model.{0,35}(unavailable|not found|no longer available|does not exist|not supported|retired)|no endpoints found|not a valid model/.test(message)) return "model unavailable";
  if (/http 400|http 422|\b400\b|\b422\b|invalid format|invalid parameters|unsupported parameter/.test(message)) return "request rejected; check model and request format";
  if (/json|parse|schema|scene|lesson structure|empty response/.test(message)) return "invalid or incomplete lesson output";
  return "provider request failed";
}

function safeModelLabel(model: string): string {
  let redacted = model;
  for (const key of [process.env.GEMINI_API_KEY, process.env.OPENROUTER_API_KEY, process.env.DEEPSEEK_API_KEY]) {
    if (key?.trim()) redacted = redacted.replaceAll(key.trim(), "[redacted]");
  }
  return redacted.replace(/[^a-zA-Z0-9._:/-]/g, "").slice(0, 100) || "configured model";
}
function safeFinishReason(reason?: string): string {
  const normalized = reason?.toUpperCase().replace(/[^A-Z0-9_]/g, "").slice(0, 32);
  return normalized || "N_A";
}

const REQUIRED_VISUAL_FIELDS: Record<string, string[]> = {
  title_intro: [], learning_objectives: ["objectives"], concept_explanation: ["bullets"],
  math_equation: ["equations", "steps"], set_relation_mapping: ["leftElements", "rightElements", "mappings"],
  flowchart_process: ["nodes", "edges"], code_walkthrough: ["language", "codeLines", "annotations"],
  chart_graph: ["chartType", "xLabel", "yLabel", "points"], labeled_diagram: ["diagramTitle", "diagramShape", "parts"],
  worked_example: ["problemStatement", "steps", "finalAnswer"], comparison_table: ["leftTitle", "rightTitle", "rows"],
  recap_conclusion: ["keyTakeaways"],
};
const VISUAL_ARRAY_FIELDS: Record<string, string[]> = {
  learning_objectives: ["objectives"], concept_explanation: ["bullets"], math_equation: ["equations", "steps"],
  set_relation_mapping: ["leftElements", "rightElements", "mappings"], flowchart_process: ["nodes", "edges"],
  code_walkthrough: ["codeLines", "annotations"], chart_graph: ["points"], labeled_diagram: ["parts"],
  worked_example: ["steps"], comparison_table: ["rows"], recap_conclusion: ["keyTakeaways"],
};
const VISUAL_STRING_FIELDS: Record<string, string[]> = {
  code_walkthrough: ["language"], chart_graph: ["chartType", "xLabel", "yLabel"],
  labeled_diagram: ["diagramTitle", "diagramShape"], worked_example: ["problemStatement", "finalAnswer"],
  comparison_table: ["leftTitle", "rightTitle"],
};

function assertLessonShape(value: unknown, durationTier: VideoDurationTier): asserts value is Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Lesson output must be a JSON object.");
  const lesson = value as Record<string, unknown>;
  for (const field of ["title", "description", "subject", "targetAudience", "introduction", "conclusion"]) {
    if (typeof lesson[field] !== "string" || !lesson[field].trim()) throw new Error(`Lesson is missing required ${field}.`);
  }
  if (!Array.isArray(lesson.learningObjectives) || lesson.learningObjectives.length < 2 || lesson.learningObjectives.some((item) => typeof item !== "string")) {
    throw new Error("Lesson has invalid learningObjectives.");
  }
  const tier = DURATION_TIER_CONFIG[durationTier];
  if (!Array.isArray(lesson.scenes) || lesson.scenes.length < tier.minScenes || lesson.scenes.length > tier.maxScenes) {
    throw new Error(`Lesson must include ${tier.minScenes} to ${tier.maxScenes} complete scenes.`);
  }
  for (const [index, item] of lesson.scenes.entries()) {
    if (!item || typeof item !== "object" || Array.isArray(item)) throw new Error(`Scene ${index + 1} is not an object.`);
    const scene = item as Record<string, unknown>;
    if (!SCENE_TYPES.includes(scene.type as typeof SCENE_TYPES[number])) throw new Error(`Scene ${index + 1} has an unsupported type.`);
    for (const field of ["title", "visualDescription", "narration"]) {
      if (typeof scene[field] !== "string" || !scene[field].trim()) throw new Error(`Scene ${index + 1} is missing ${field}.`);
    }
    if (!Array.isArray(scene.onScreenText) || !scene.onScreenText.length || scene.onScreenText.some((text) => typeof text !== "string")) {
      throw new Error(`Scene ${index + 1} has invalid onScreenText.`);
    }
    if (typeof scene.durationSeconds !== "number" || !Number.isFinite(scene.durationSeconds) || scene.durationSeconds < 5) {
      throw new Error(`Scene ${index + 1} has invalid durationSeconds.`);
    }
    if (!scene.visual || typeof scene.visual !== "object" || Array.isArray(scene.visual)) throw new Error(`Scene ${index + 1} has no visual payload.`);
    const visual = scene.visual as Record<string, unknown>;
    for (const field of REQUIRED_VISUAL_FIELDS[String(scene.type)] ?? []) {
      if (!(field in visual)) throw new Error(`Scene ${index + 1} visual payload is missing ${field}.`);
    }
    for (const field of VISUAL_ARRAY_FIELDS[String(scene.type)] ?? []) {
      if (!Array.isArray(visual[field])) throw new Error(`Scene ${index + 1} visual payload has invalid ${field}.`);
    }
    for (const field of VISUAL_STRING_FIELDS[String(scene.type)] ?? []) {
      if (typeof visual[field] !== "string" || !visual[field]) throw new Error(`Scene ${index + 1} visual payload has invalid ${field}.`);
    }
  }
  if ((lesson.scenes[0] as Record<string, unknown>).type !== "title_intro" || (lesson.scenes.at(-1) as Record<string, unknown>).type !== "recap_conclusion") {
    throw new Error("Lesson scenes must start with a title_intro and end with a recap_conclusion.");
  }
}

function parseAndNormalize(response: ProviderResponse, input: GenerateLessonInput): VideoStoryboard {
  if (/max_tokens|length|token_limit/i.test(response.finishReason ?? "")) {
    throw new Error("Provider output reached its token limit and may be truncated.");
  }
  const parsed = parseJsonObjectSafe<unknown>(response.text);
  assertLessonShape(parsed, input.durationTier);
  const themeId = input.themeId && input.themeId !== "auto"
    ? normalizeVideoThemeId(input.themeId)
    : recommendThemeForSubject(`${String(parsed.subject || "")} ${input.topicOrTitle} ${input.courseContext || ""}`);
  return normalizeVideoStoryboard(parsed, { topicOrTitle: input.topicOrTitle, durationTier: input.durationTier, themeId });
}

function buildRepairMessages(input: GenerateLessonInput, raw: string, schema: Record<string, unknown>): ChatMessage[] {
  const truncated = raw.slice(0, REPAIR_MAX_CHARS);
  return [
    { role: "system", content: "Repair the supplied StudyStation lesson JSON. Return one complete JSON object only, matching the exact lesson and scene structure from the user message. Preserve all valid educational content and scene ordering. Finish the object; do not summarize or omit scenes. Do not include markdown." },
    { role: "user", content: `Topic: ${input.topicOrTitle}\nDuration tier: ${input.durationTier}.\nRequired JSON schema:\n${JSON.stringify(schema)}\nRepair this incomplete or invalid lesson JSON while preserving its content:\n${truncated}` },
  ];
}

function defaultProviders(): LessonProviderAdapters {
  const geminiModel = getGeminiStudyModel();
  const openRouterModel = process.env.VIDEO_LESSON_OPENROUTER_MODEL?.trim() || "google/gemini-3.8-flash";
  const deepSeekModel = process.env.DEEPSEEK_MODEL?.trim() || "deepseek-flash";
  return {
    gemini: {
      configured: hasGeminiKey(), model: geminiModel,
      generate: async ({ messages, model, maxOutputTokens, responseJsonSchema }) => {
        let usedModel = model;
        let finishReason: string | undefined;
        let text: string;
        try {
          text = await geminiChat(messages, {
            model, temperature: 0.25, maxOutputTokens, responseMimeType: "application/json", responseJsonSchema,
            timeoutMs: PROVIDER_TIMEOUT_MS, silentProviderLogs: true,
            onModelUsed: (actual) => { usedModel = actual; },
            onFinishReason: (reason) => { finishReason = reason; },
          });
        } catch (error) {
          if (!(error instanceof Error) || !/empty response/i.test(error.message)) throw error;
          text = "";
        }
        return { text, model: usedModel, finishReason };
      },
    },
    openrouter: {
      configured: hasOpenRouterKey(), model: openRouterModel,
      generate: async ({ messages, model, maxOutputTokens }) => openRouterChatResult(messages, {
        model, temperature: 0.25, maxTokens: maxOutputTokens, timeoutMs: PROVIDER_TIMEOUT_MS, jsonMode: true,
      }),
    },
    deepseek: {
      configured: hasDeepSeekKey(), model: deepSeekModel,
      generate: async ({ messages, model, maxOutputTokens }) => deepSeekChatResult(messages, {
        model, temperature: 0.25, maxTokens: maxOutputTokens, timeoutMs: PROVIDER_TIMEOUT_MS, jsonMode: true,
      }),
    },
  };
}

function maxOutputTokens(provider: LessonProviderName, tier: VideoDurationTier) {
  if (provider === "gemini") return tier === "detailed" ? 16_384 : 8_192;
  if (provider === "openrouter") return tier === "detailed" ? 4_500 : 3_500;
  return 8_192;
}

/** Ordered server-side fallback: Gemini, OpenRouter, then DeepSeek direct API. */
export async function generateEducationalVideoLesson(
  input: GenerateLessonInput,
  providerAdapters: LessonProviderAdapters = defaultProviders(),
): Promise<GenerateLessonResult> {
  const { system, user } = buildLessonPrompt(input);
  const responseJsonSchema = lessonResponseSchema(input.durationTier);
  const errors: Array<{ provider: LessonProviderName; model: string; category: string }> = [];
  const order: LessonProviderName[] = ["gemini", "openrouter", "deepseek"];

  for (const provider of order) {
    const adapter = providerAdapters[provider];
    if (!adapter.configured) {
      errors.push({ provider, model: adapter.model, category: "not configured" });
      console.info(`[VideoLesson] provider=${provider} model=${safeModelLabel(adapter.model)} finish=N_A category=not_configured outcome=skipped`);
      continue;
    }

    let currentMessages: ChatMessage[] = [{ role: "system", content: system }, { role: "user", content: user }];
    let lastCategory = "provider request failed";
    let lastFinishReason = "N_A";
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const response = await adapter.generate({
          model: adapter.model,
          messages: currentMessages,
          maxOutputTokens: maxOutputTokens(provider, input.durationTier),
          responseJsonSchema,
        });
        lastFinishReason = safeFinishReason(response.finishReason);
        try {
          const storyboard = parseAndNormalize(response, input);
          const model = safeModelLabel(response.model);
          console.info(`[VideoLesson] provider=${provider} model=${model} finish=${lastFinishReason} category=none outcome=success`);
          return { storyboard, model, provider };
        } catch (validationError) {
          lastCategory = classifyProviderError(validationError, response.finishReason);
          if (attempt === 0) {
            currentMessages = buildRepairMessages(input, response.text, responseJsonSchema);
            console.warn(`[VideoLesson] provider=${provider} model=${safeModelLabel(response.model)} finish=${lastFinishReason} category=${lastCategory} outcome=repair`);
            continue;
          }
        }
      } catch (providerError) {
        lastCategory = classifyProviderError(providerError);
        lastFinishReason = "N_A";
        break;
      }
    }
    errors.push({ provider, model: adapter.model, category: lastCategory });
    console.warn(`[VideoLesson] provider=${provider} model=${safeModelLabel(adapter.model)} finish=${lastFinishReason} category=${lastCategory} outcome=failed`);
  }

  const detail = errors.map(({ provider, category }) => `${providerLabel(provider)}: ${category}`).join("; ");
  throw new Error(`Could not generate the video lesson. ${detail || "No AI provider is configured."}`);
}

function providerLabel(provider: LessonProviderName) {
  return provider === "openrouter" ? "OpenRouter" : provider === "deepseek" ? "DeepSeek" : "Gemini";
}
