import { geminiChat, getGeminiStudyModel, hasGeminiKey } from "@/lib/gemini";
import { hasOpenRouterKey, openRouterChat } from "@/lib/openrouter";
import { deepSeekChat, hasDeepSeekKey } from "@/lib/deepseek";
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

export type GenerateLessonResult = {
  storyboard: VideoStoryboard;
  model: string;
  provider: "gemini" | "openrouter" | "deepseek";
};

const MAX_SOURCE_CHARS = 180_000;

function buildLessonPrompt(input: GenerateLessonInput): { system: string; user: string } {
  const tier = DURATION_TIER_CONFIG[input.durationTier];
  const cleanedSource = input.sourceContent ? stripPageNoise(input.sourceContent).slice(0, MAX_SOURCE_CHARS) : "";
  const isSourceBased = input.sourceType === "document" || input.sourceType === "lecture";

  const system = `You are StudyStation's Principal Educational Systems Architect and University Lecturer.
Your mission is to design a deeply instructive, visually rich animated video lesson storyboard that TEACHES concepts step-by-step for university students.

PEDAGOGICAL & ACCURACY RULES:
1. TEACH, DO NOT MERELY SUMMARIZE: Break concepts down from intuition to formal definitions, visual mental models, worked examples, edge cases, and recap.
2. SUBJECT-SPECIFIC VISUALS: Pick the best visual layout for each scene from the allowed scene types:
   - "title_intro": Scene 0 opening title card.
   - "learning_objectives": Scene 1 clear objectives checklist.
   - "concept_explanation": Core intuition, formal definition, highlighted takeaways.
   - "math_equation": Step-by-step LaTeX formulas, derivations, and mathematical rules. Use standard LaTeX (e.g., "R \\subseteq A \\times B", "\\frac{dy}{dx}"). Remember to double-escape backslashes inside JSON strings!
   - "set_relation_mapping": Two sets (Domain A & Codomain B), elements, directional mapping arrows, ordered pairs, and notation — ideal for sets, relations, functions, discrete math, mappings, graph edges, or bijections.
   - "flowchart_process": Sequential or branching steps/algorithms/pipelines/metabolic or engineering workflows.
   - "code_walkthrough": Line-by-line code explanation with highlighted lines, inline annotations, and expected output (for CS/programming/algorithms).
   - "chart_graph": Quantitative trends, functions, curves, or bar comparisons with axes labels and annotated points.
   - "labeled_diagram": Visual component breakdown ("cell" | "layered_stack" | "cycle" | "force_vector" | "wave" | "network") with labeled parts and roles for Biology, Physics, Chemistry, Public Health, or System Architecture.
   - "worked_example": Problem statement, given data, numbered solution steps with math/code, and verified final answer.
   - "comparison_table": Side-by-side comparison of two concepts, methods, or theorems.
   - "recap_conclusion": Final synthesis of takeaways, study next steps, and reflection question.
3. VARIETY & PACING:
   - Never use the same visual layout 3 times in a row. Match layout to subject matter dynamically.
   - Target duration tier "${input.durationTier}" (${tier.rangeLabel}, roughly ${tier.targetSecondsMin}–${tier.targetSecondsMax} seconds total).
   - Generate between ${tier.minScenes} and ${tier.maxScenes} meaningful, non-repetitive scenes.
   - Every scene's narration should be natural spoken English (${tier.wordsPerSceneMin}–${tier.wordsPerSceneMax} words per content scene) matching its durationSeconds (~142 words/minute).
   - Never pad duration by repeating the same point. Use deeper intuition, concrete examples, properties, or edge cases when building Medium or Detailed lessons.
4. SOURCE GROUNDING:
${
  isSourceBased
    ? `   - The student uploaded source material. Ground every fact, definition, theorem, symbol, and example in the supplied source material.
   - Do NOT invent facts, external claims, statistics, or examples that contradict or are unsupported by the uploaded source.
   - Ignore slide/page numbering artifacts (never say "Page 1 says" or "Slide 3 shows"). Teach the actual academic subject matter directly.`
    : `   - Teach the topic thoroughly with accurate university-level rigor, clean notation, accurate formulas, and concrete examples.`
}
5. OUTPUT FORMAT:
   - Return ONE valid JSON object matching the exact schema below. Do NOT include markdown prose outside JSON.`;

  const schemaExample = `{
  "title": "Clear Educational Video Title",
  "description": "Concise 1-2 sentence lesson overview",
  "subject": "e.g. Discrete Mathematics | Computer Science | Biology | Physics | Chemistry | Public Health",
  "targetAudience": "First-year university students",
  "introduction": "Spoken welcome and big-picture hook",
  "learningObjectives": ["Objective 1", "Objective 2", "Objective 3"],
  "conclusion": "Spoken wrap-up and encouragement",
  "scenes": [
    {
      "id": "scene-1",
      "type": "title_intro",
      "title": "Lesson Title",
      "subtitle": "Course or Subject Subtitle",
      "onScreenText": ["Key hook line", "Subject area"],
      "visualDescription": "Animated dark-lavender title card introducing the lesson",
      "narration": "Spoken intro script...",
      "durationSeconds": 9,
      "themeAccent": "lavender",
      "visual": { "tags": ["Tag 1", "Tag 2"], "courseLabel": "Subject" }
    },
    {
      "id": "scene-2",
      "type": "learning_objectives",
      "title": "What You Will Learn",
      "onScreenText": ["Goal 1", "Goal 2", "Goal 3"],
      "visualDescription": "Sequential objective checklist",
      "narration": "Spoken objectives overview...",
      "durationSeconds": 14,
      "themeAccent": "teal",
      "visual": { "objectives": ["Goal 1", "Goal 2", "Goal 3"] }
    },
    {
      "id": "scene-3",
      "type": "set_relation_mapping | math_equation | concept_explanation | flowchart_process | code_walkthrough | chart_graph | labeled_diagram | worked_example | comparison_table",
      "title": "Scene Heading",
      "subtitle": "Optional concise framing",
      "onScreenText": ["Concise visual point 1", "Concise visual point 2"],
      "visualDescription": "What appears visually in this scene",
      "narration": "Natural spoken teaching explanation matching durationSeconds...",
      "durationSeconds": 24,
      "highlightCue": "Key takeaway badge shown on screen",
      "themeAccent": "lavender | teal | amber | rose | sky | emerald",
      "visual": "Object matching the chosen scene type schema"
    }
  ]
}

EXACT "visual" SCHEMAS BY SCENE TYPE:
- title_intro: { "tags": string[], "courseLabel": string }
- learning_objectives: { "objectives": string[] }
- concept_explanation: { "headline": string, "keyDefinition": string, "bullets": [{ "label": string, "detail": string, "highlight": boolean }], "callout": string }
- math_equation: { "equations": [{ "latex": string, "label": string, "highlight": boolean }], "steps": [{ "title": string, "latex": string, "explanation": string }], "conclusion": string }
- set_relation_mapping: { "leftSetName": string, "leftElements": string[], "rightSetName": string, "rightElements": string[], "mappings": [{ "from": string, "to": string, "label": string, "highlight": boolean }], "orderedPairs": string[], "notation": string, "relationRule": string }
- flowchart_process: { "orientation": "horizontal" | "vertical", "nodes": [{ "id": string, "label": string, "sublabel": string, "kind": "start" | "process" | "decision" | "end" }], "edges": [{ "from": string, "to": string, "label": string }] }
- code_walkthrough: { "language": string, "filename": string, "codeLines": string[], "highlightedLines": number[], "annotations": [{ "line": number, "note": string }], "outputPreview": string }
- chart_graph: { "chartType": "line" | "bar" | "function", "xLabel": string, "yLabel": string, "seriesName": string, "points": [{ "x": string, "y": number, "annotation": string }], "formulaNote": string }
- labeled_diagram: { "diagramTitle": string, "diagramShape": "cell" | "layered_stack" | "cycle" | "force_vector" | "wave" | "network", "parts": [{ "id": string, "label": string, "role": string }] }
- worked_example: { "problemStatement": string, "given": string[], "steps": [{ "stepNumber": number, "title": string, "mathOrCode": string, "explanation": string }], "finalAnswer": string }
- comparison_table: { "leftTitle": string, "rightTitle": string, "rows": [{ "aspect": string, "leftValue": string, "rightValue": string }] }
- recap_conclusion: { "keyTakeaways": string[], "nextSteps": string[], "closingQuestion": string }`;

  const parts: string[] = [
    `REQUESTED VIDEO DURATION TIER: ${tier.label} (${tier.rangeLabel}; target ${tier.minScenes}–${tier.maxScenes} scenes).`,
    `SOURCE MODE: ${isSourceBased ? "Uploaded learning material (strictly ground all claims in source)" : "Topic-based lesson"}.`,
    `TOPIC / TITLE: ${input.topicOrTitle}`,
  ];

  if (input.courseContext?.trim()) {
    parts.push(`COURSE CONTEXT: ${input.courseContext.trim()}`);
  }
  if (input.instructions?.trim()) {
    parts.push(`STUDENT LEARNING INSTRUCTIONS: ${input.instructions.trim()}`);
  }
  if (cleanedSource) {
    parts.push(`SOURCE MATERIAL:\n${cleanedSource}`);
  }

  parts.push(
    `DESIGN THE COMPLETE STORYBOARD FOLLOWING THIS SCHEMA:\n${schemaExample}`
  );

  return {
    system,
    user: parts.join("\n\n"),
  };
}

/**
 * Calls StudyStation's configured AI provider (Gemini primary, with optional OpenRouter/DeepSeek fallback)
 * to create a full structured educational lesson and Remotion storyboard.
 */
export async function generateEducationalVideoLesson(
  input: GenerateLessonInput
): Promise<GenerateLessonResult> {
  if (!hasGeminiKey() && !hasOpenRouterKey() && !hasDeepSeekKey()) {
    throw new Error(
      "AI lesson generation requires GEMINI_API_KEY (or a configured fallback AI key) in your server environment."
    );
  }

  const { system, user } = buildLessonPrompt(input);
  const errors: string[] = [];

  const resolveTheme = (parsed: Record<string, unknown>): VideoThemeId => {
    if (input.themeId && input.themeId !== "auto") {
      return normalizeVideoThemeId(input.themeId);
    }
    const subjectText = `${String(parsed.subject || "")} ${input.topicOrTitle} ${input.courseContext || ""}`;
    return recommendThemeForSubject(subjectText);
  };

  if (hasGeminiKey()) {
    try {
      let usedModel = getGeminiStudyModel();
      const raw = await geminiChat(
        [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
        {
          model: usedModel,
          temperature: 0.25,
          maxOutputTokens: input.durationTier === "detailed" ? 16384 : 8192,
          responseMimeType: "application/json",
          onModelUsed: (m) => {
            usedModel = m;
          },
        }
      );
      const parsed = parseJsonObjectSafe<Record<string, unknown>>(raw);
      const storyboard = normalizeVideoStoryboard(parsed, {
        topicOrTitle: input.topicOrTitle,
        durationTier: input.durationTier,
        themeId: resolveTheme(parsed),
      });
      return { storyboard, model: usedModel, provider: "gemini" };
    } catch (err) {
      errors.push(`Gemini: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  if (hasDeepSeekKey()) {
    try {
      const raw = await deepSeekChat(
        [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
        { temperature: 0.25, maxTokens: 8192 }
      );
      const parsed = parseJsonObjectSafe<Record<string, unknown>>(raw);
      const storyboard = normalizeVideoStoryboard(parsed, {
        topicOrTitle: input.topicOrTitle,
        durationTier: input.durationTier,
        themeId: resolveTheme(parsed),
      });
      return {
        storyboard,
        model: process.env.DEEPSEEK_MODEL?.trim() || "deepseek-chat",
        provider: "deepseek",
      };
    } catch (err) {
      errors.push(`DeepSeek: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  if (hasOpenRouterKey()) {
    const primaryModel =
      process.env.OPENROUTER_STUDY_MODEL?.trim() ||
      process.env.OPENROUTER_MODEL?.trim() ||
      "google/gemini-2.5-flash-lite";
    const candidateModels = Array.from(
      new Set([
        primaryModel,
        "google/gemini-2.5-flash-lite",
        "google/gemini-2.5-flash-preview",
        "google/gemini-2.0-flash-001",
      ])
    );

    const requestedMaxTokens = input.durationTier === "detailed" ? 4500 : 3500;

    for (const modelName of candidateModels) {
      for (const maxTokens of [requestedMaxTokens, 2400]) {
        try {
          const raw = await openRouterChat(
            [
              { role: "system", content: system },
              { role: "user", content: user },
            ],
            {
              model: modelName,
              temperature: 0.25,
              maxTokens,
            }
          );
          const parsed = parseJsonObjectSafe<Record<string, unknown>>(raw);
          const storyboard = normalizeVideoStoryboard(parsed, {
            topicOrTitle: input.topicOrTitle,
            durationTier: input.durationTier,
            themeId: resolveTheme(parsed),
          });
          return {
            storyboard,
            model: modelName,
            provider: "openrouter",
          };
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          errors.push(`OpenRouter (${modelName}, max=${maxTokens}): ${msg}`);
          const lower = msg.toLowerCase();
          if (lower.includes("fewer max_tokens") || lower.includes("more credits")) {
            // Try the lower maxTokens cap on the same model before moving on
            continue;
          }
          const retryableModelError =
            lower.includes("no longer available") ||
            lower.includes("not a valid model") ||
            lower.includes("no endpoints found");
          if (retryableModelError) {
            break; // break inner maxTokens loop, advance to next model
          }
          break;
        }
      }
    }
  }

  if (!hasGeminiKey()) {
    errors.unshift("Gemini: GEMINI_API_KEY is not configured in environment");
  }

  throw new Error(
    `Could not generate the video lesson (${errors.join(" | ") || "no provider succeeded"}).`
  );
}
