import { normalizeVideoThemeId, type VideoThemeId } from "./video-themes";

export type VideoDurationTier = "short" | "medium" | "detailed";

export type VideoSourceType = "topic" | "document" | "lecture";

export type VideoGenerationStatus =
  | "queued"
  | "analyzing"
  | "creating_lesson"
  | "preparing_scenes"
  | "generating_narration"
  | "rendering"
  | "saving"
  | "completed"
  | "failed";

export type SceneThemeAccent = "lavender" | "teal" | "amber" | "rose" | "sky" | "emerald";

export type SceneType =
  | "title_intro"
  | "learning_objectives"
  | "concept_explanation"
  | "math_equation"
  | "set_relation_mapping"
  | "flowchart_process"
  | "code_walkthrough"
  | "chart_graph"
  | "labeled_diagram"
  | "worked_example"
  | "comparison_table"
  | "recap_conclusion";

export type TitleIntroVisual = {
  tags?: string[];
  courseLabel?: string;
};

export type LearningObjectivesVisual = {
  objectives: string[];
};

export type ConceptExplanationVisual = {
  headline?: string;
  keyDefinition?: string;
  bullets: Array<{
    label: string;
    detail: string;
    highlight?: boolean;
  }>;
  callout?: string;
};

export type MathEquationVisual = {
  equations: Array<{
    latex: string;
    label?: string;
    highlight?: boolean;
  }>;
  steps: Array<{
    title: string;
    latex?: string;
    explanation: string;
  }>;
  conclusion?: string;
};

export type SetRelationMappingVisual = {
  leftSetName: string;
  leftElements: string[];
  rightSetName: string;
  rightElements: string[];
  mappings: Array<{
    from: string;
    to: string;
    label?: string;
    highlight?: boolean;
  }>;
  orderedPairs?: string[];
  notation?: string;
  relationRule?: string;
};

export type FlowchartProcessVisual = {
  orientation?: "horizontal" | "vertical";
  nodes: Array<{
    id: string;
    label: string;
    sublabel?: string;
    kind?: "start" | "process" | "decision" | "end";
  }>;
  edges: Array<{
    from: string;
    to: string;
    label?: string;
  }>;
};

export type CodeWalkthroughVisual = {
  language: string;
  filename?: string;
  codeLines: string[];
  highlightedLines?: number[];
  annotations: Array<{
    line: number;
    note: string;
  }>;
  outputPreview?: string;
};

export type ChartGraphVisual = {
  chartType: "line" | "bar" | "function";
  xLabel: string;
  yLabel: string;
  seriesName?: string;
  points: Array<{
    x: string | number;
    y: number;
    annotation?: string;
  }>;
  formulaNote?: string;
};

export type LabeledDiagramVisual = {
  diagramTitle: string;
  diagramShape: "cell" | "layered_stack" | "cycle" | "force_vector" | "wave" | "network";
  parts: Array<{
    id: string;
    label: string;
    role: string;
    color?: string;
  }>;
};

export type WorkedExampleVisual = {
  problemStatement: string;
  given?: string[];
  steps: Array<{
    stepNumber: number;
    title: string;
    mathOrCode?: string;
    explanation: string;
  }>;
  finalAnswer: string;
};

export type ComparisonTableVisual = {
  leftTitle: string;
  rightTitle: string;
  rows: Array<{
    aspect: string;
    leftValue: string;
    rightValue: string;
  }>;
};

export type RecapConclusionVisual = {
  keyTakeaways: string[];
  nextSteps?: string[];
  closingQuestion?: string;
};

export type SceneVisualPayload =
  | TitleIntroVisual
  | LearningObjectivesVisual
  | ConceptExplanationVisual
  | MathEquationVisual
  | SetRelationMappingVisual
  | FlowchartProcessVisual
  | CodeWalkthroughVisual
  | ChartGraphVisual
  | LabeledDiagramVisual
  | WorkedExampleVisual
  | ComparisonTableVisual
  | RecapConclusionVisual;

export type VideoScene = {
  id: string;
  index: number;
  type: SceneType;
  title: string;
  subtitle?: string;
  onScreenText: string[];
  visualDescription: string;
  narration: string;
  durationSeconds: number;
  highlightCue?: string;
  themeAccent?: SceneThemeAccent;
  visual: SceneVisualPayload;
  /** Relative path or static/public URL resolved inside the Remotion worker during rendering */
  audioSrc?: string;
  audioDurationSeconds?: number;
};

export type VideoStoryboard = {
  version: 1;
  themeId?: VideoThemeId;
  /** Saved narrator choice, kept in the JSON storyboard to avoid a schema migration. */
  narratorVoice?: string;
  title: string;
  description: string;
  subject: string;
  targetAudience: string;
  durationTier: VideoDurationTier;
  introduction: string;
  learningObjectives: string[];
  conclusion: string;
  estimatedDurationSeconds: number;
  scenes: VideoScene[];
};

export const DURATION_TIER_CONFIG: Record<
  VideoDurationTier,
  {
    label: string;
    rangeLabel: string;
    targetSecondsMin: number;
    targetSecondsMax: number;
    minScenes: number;
    maxScenes: number;
    wordsPerSceneMin: number;
    wordsPerSceneMax: number;
  }
> = {
  short: {
    label: "Short",
    rangeLabel: "1–3 min",
    targetSecondsMin: 55,
    targetSecondsMax: 120,
    minScenes: 5,
    maxScenes: 6,
    wordsPerSceneMin: 28,
    wordsPerSceneMax: 48,
  },
  medium: {
    label: "Medium",
    rangeLabel: "3–5 min",
    targetSecondsMin: 130,
    targetSecondsMax: 240,
    minScenes: 7,
    maxScenes: 10,
    wordsPerSceneMin: 40,
    wordsPerSceneMax: 68,
  },
  detailed: {
    label: "Detailed",
    rangeLabel: "5–10 min",
    targetSecondsMin: 240,
    targetSecondsMax: 450,
    minScenes: 10,
    maxScenes: 14,
    wordsPerSceneMin: 55,
    wordsPerSceneMax: 90,
  },
};

export const VIDEO_FPS = 16;
export const VIDEO_WIDTH = 1280;
export const VIDEO_HEIGHT = 720;

const VALID_SCENE_TYPES = new Set<SceneType>([
  "title_intro",
  "learning_objectives",
  "concept_explanation",
  "math_equation",
  "set_relation_mapping",
  "flowchart_process",
  "code_walkthrough",
  "chart_graph",
  "labeled_diagram",
  "worked_example",
  "comparison_table",
  "recap_conclusion",
]);

const VALID_ACCENTS = new Set<SceneThemeAccent>([
  "lavender",
  "teal",
  "amber",
  "rose",
  "sky",
  "emerald",
]);

function cleanString(value: unknown, fallback = "", maxLen = 1200): string {
  if (typeof value !== "string") return fallback;
  return value.replace(/\s+/g, " ").trim().slice(0, maxLen);
}

function cleanMultilineString(value: unknown, fallback = "", maxLen = 2000): string {
  if (typeof value !== "string") return fallback;
  return value.trim().slice(0, maxLen);
}

function cleanStringList(value: unknown, maxItems = 8, maxLen = 220): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => cleanString(item, "", maxLen))
    .filter(Boolean)
    .slice(0, maxItems);
}

/**
 * Estimates spoken narration duration at a clear teaching cadence (~142 words per minute)
 * with comfortable visual breathing room.
 */
export function estimateNarrationDurationSeconds(narration: string, sceneType: SceneType): number {
  const words = narration.split(/\s+/).filter(Boolean).length;
  const spokenSeconds = Math.ceil((words / 148) * 60);
  const minByType =
    sceneType === "title_intro"
      ? 5
      : sceneType === "learning_objectives" || sceneType === "recap_conclusion"
        ? 7
        : 9;
  return Math.max(minByType, Math.min(48, spokenSeconds + 1));
}

function normalizeVisualPayload(type: SceneType, rawVisual: unknown, sceneFallback: {
  title: string;
  onScreenText: string[];
  narration: string;
  subject: string;
  objectives: string[];
}): SceneVisualPayload {
  const v = (rawVisual && typeof rawVisual === "object" ? rawVisual : {}) as Record<string, unknown>;

  switch (type) {
    case "title_intro": {
      const tags = cleanStringList(v.tags, 5, 48);
      return {
        tags: tags.length ? tags : [sceneFallback.subject || "University Lesson", "Step-by-Step"],
        courseLabel: cleanString(v.courseLabel, sceneFallback.subject, 80) || undefined,
      } satisfies TitleIntroVisual;
    }

    case "learning_objectives": {
      const objectives = cleanStringList(v.objectives, 5, 180);
      return {
        objectives: objectives.length
          ? objectives
          : sceneFallback.objectives.length
            ? sceneFallback.objectives.slice(0, 5)
            : sceneFallback.onScreenText.slice(0, 4),
      } satisfies LearningObjectivesVisual;
    }

    case "math_equation": {
      const rawEq = Array.isArray(v.equations) ? v.equations : [];
      const equations = rawEq
        .map((item) => {
          const obj = (item && typeof item === "object" ? item : {}) as Record<string, unknown>;
          const latex = cleanMultilineString(obj.latex, "", 300);
          if (!latex) return null;
          return {
            latex,
            label: cleanString(obj.label, "", 80) || undefined,
            highlight: Boolean(obj.highlight),
          };
        })
        .filter((x): x is NonNullable<typeof x> => Boolean(x))
        .slice(0, 4);

      const rawSteps = Array.isArray(v.steps) ? v.steps : [];
      const steps = rawSteps
        .map((item) => {
          const obj = (item && typeof item === "object" ? item : {}) as Record<string, unknown>;
          const title = cleanString(obj.title, "", 100);
          const explanation = cleanString(obj.explanation, "", 220);
          if (!title && !explanation) return null;
          return {
            title: title || "Step",
            latex: cleanMultilineString(obj.latex, "", 250) || undefined,
            explanation: explanation || title,
          };
        })
        .filter((x): x is NonNullable<typeof x> => Boolean(x))
        .slice(0, 5);

      if (!equations.length && !steps.length) {
        return {
          equations: [{ latex: sceneFallback.title, label: "Core Formula", highlight: true }],
          steps: sceneFallback.onScreenText.slice(0, 3).map((text, idx) => ({
            title: `Key Idea ${idx + 1}`,
            explanation: text,
          })),
        } satisfies MathEquationVisual;
      }

      return {
        equations,
        steps,
        conclusion: cleanString(v.conclusion, "", 200) || undefined,
      } satisfies MathEquationVisual;
    }

    case "set_relation_mapping": {
      const leftElements = cleanStringList(v.leftElements, 6, 48);
      const rightElements = cleanStringList(v.rightElements, 6, 48);
      const rawMappings = Array.isArray(v.mappings) ? v.mappings : [];
      const mappings = rawMappings
        .map((item) => {
          const obj = (item && typeof item === "object" ? item : {}) as Record<string, unknown>;
          const from = cleanString(obj.from, "", 48);
          const to = cleanString(obj.to, "", 48);
          if (!from || !to) return null;
          return {
            from,
            to,
            label: cleanString(obj.label, "", 40) || undefined,
            highlight: Boolean(obj.highlight),
          };
        })
        .filter((x): x is NonNullable<typeof x> => Boolean(x))
        .slice(0, 8);

      const safeLeft = leftElements.length ? leftElements : ["a₁", "a₂", "a₃"];
      const safeRight = rightElements.length ? rightElements : ["b₁", "b₂", "b₃"];
      const safeMappings = mappings.length
        ? mappings
        : [
            { from: safeLeft[0], to: safeRight[0], highlight: true },
            { from: safeLeft[Math.min(1, safeLeft.length - 1)], to: safeRight[Math.min(1, safeRight.length - 1)] },
          ];

      return {
        leftSetName: cleanString(v.leftSetName, "Set A", 40),
        leftElements: safeLeft,
        rightSetName: cleanString(v.rightSetName, "Set B", 40),
        rightElements: safeRight,
        mappings: safeMappings,
        orderedPairs: cleanStringList(v.orderedPairs, 8, 60),
        notation: cleanString(v.notation, "", 160) || undefined,
        relationRule: cleanString(v.relationRule, "", 160) || undefined,
      } satisfies SetRelationMappingVisual;
    }

    case "flowchart_process": {
      const rawNodes = Array.isArray(v.nodes) ? v.nodes : [];
      const nodes = rawNodes
        .map((item, idx) => {
          const obj = (item && typeof item === "object" ? item : {}) as Record<string, unknown>;
          const label = cleanString(obj.label, "", 80);
          if (!label) return null;
          const rawKind = cleanString(obj.kind, "process");
          const kind = (["start", "process", "decision", "end"].includes(rawKind)
            ? rawKind
            : "process") as "start" | "process" | "decision" | "end";
          return {
            id: cleanString(obj.id, `n${idx + 1}`, 24),
            label,
            sublabel: cleanString(obj.sublabel, "", 120) || undefined,
            kind,
          };
        })
        .filter((x): x is NonNullable<typeof x> => Boolean(x))
        .slice(0, 6);

      const safeNodes = nodes.length
        ? nodes
        : sceneFallback.onScreenText.slice(0, 4).map((text, idx) => ({
            id: `n${idx + 1}`,
            label: text.slice(0, 60),
            kind: (idx === 0 ? "start" : "process") as "start" | "process",
          }));

      const rawEdges = Array.isArray(v.edges) ? v.edges : [];
      const edges = rawEdges
        .map((item) => {
          const obj = (item && typeof item === "object" ? item : {}) as Record<string, unknown>;
          const from = cleanString(obj.from, "", 24);
          const to = cleanString(obj.to, "", 24);
          if (!from || !to) return null;
          return {
            from,
            to,
            label: cleanString(obj.label, "", 40) || undefined,
          };
        })
        .filter((x): x is NonNullable<typeof x> => Boolean(x))
        .slice(0, 8);

      const safeEdges = edges.length
        ? edges
        : safeNodes.slice(0, -1).map((node, idx) => ({
            from: node.id,
            to: safeNodes[idx + 1].id,
          }));

      return {
        orientation: v.orientation === "vertical" ? "vertical" : "horizontal",
        nodes: safeNodes,
        edges: safeEdges,
      } satisfies FlowchartProcessVisual;
    }

    case "code_walkthrough": {
      const codeLines = Array.isArray(v.codeLines)
        ? v.codeLines.map((l) => String(l ?? "").slice(0, 110)).slice(0, 14)
        : sceneFallback.onScreenText.slice(0, 6);
      const highlightedLines = Array.isArray(v.highlightedLines)
        ? v.highlightedLines.filter((n): n is number => typeof n === "number" && Number.isInteger(n) && n >= 1)
        : [1];
      const annotations = Array.isArray(v.annotations)
        ? v.annotations
            .map((item) => {
              const obj = (item && typeof item === "object" ? item : {}) as Record<string, unknown>;
              const line = typeof obj.line === "number" ? Math.max(1, Math.trunc(obj.line)) : 1;
              const note = cleanString(obj.note, "", 160);
              if (!note) return null;
              return { line, note };
            })
            .filter((x): x is NonNullable<typeof x> => Boolean(x))
            .slice(0, 6)
        : [];

      return {
        language: cleanString(v.language, "python", 30),
        filename: cleanString(v.filename, "", 60) || undefined,
        codeLines: codeLines.length ? codeLines : ["# Example implementation"],
        highlightedLines,
        annotations,
        outputPreview: cleanString(v.outputPreview, "", 180) || undefined,
      } satisfies CodeWalkthroughVisual;
    }

    case "chart_graph": {
      const rawPoints = Array.isArray(v.points) ? v.points : [];
      const points = rawPoints
        .map((item) => {
          const obj = (item && typeof item === "object" ? item : {}) as Record<string, unknown>;
          const y = typeof obj.y === "number" && Number.isFinite(obj.y) ? obj.y : Number(obj.y);
          if (!Number.isFinite(y)) return null;
          const x = typeof obj.x === "number" || typeof obj.x === "string" ? obj.x : "";
          return {
            x: cleanString(String(x), "0", 24),
            y,
            annotation: cleanString(obj.annotation, "", 60) || undefined,
          };
        })
        .filter((x): x is NonNullable<typeof x> => Boolean(x))
        .slice(0, 12);

      const safePoints = points.length
        ? points
        : [
            { x: "1", y: 10 },
            { x: "2", y: 25 },
            { x: "3", y: 45 },
            { x: "4", y: 70 },
          ];

      const rawType = cleanString(v.chartType, "line");
      const chartType = (["line", "bar", "function"].includes(rawType) ? rawType : "line") as
        | "line"
        | "bar"
        | "function";

      return {
        chartType,
        xLabel: cleanString(v.xLabel, "Input (x)", 48),
        yLabel: cleanString(v.yLabel, "Output (y)", 48),
        seriesName: cleanString(v.seriesName, "", 48) || undefined,
        points: safePoints,
        formulaNote: cleanString(v.formulaNote, "", 120) || undefined,
      } satisfies ChartGraphVisual;
    }

    case "labeled_diagram": {
      const rawParts = Array.isArray(v.parts) ? v.parts : [];
      const parts = rawParts
        .map((item, idx) => {
          const obj = (item && typeof item === "object" ? item : {}) as Record<string, unknown>;
          const label = cleanString(obj.label, "", 60);
          const role = cleanString(obj.role, "", 160);
          if (!label) return null;
          return {
            id: cleanString(obj.id, `p${idx + 1}`, 24),
            label,
            role: role || label,
            color: cleanString(obj.color, "", 24) || undefined,
          };
        })
        .filter((x): x is NonNullable<typeof x> => Boolean(x))
        .slice(0, 6);

      const rawShape = cleanString(v.diagramShape, "cycle");
      const diagramShape = (["cell", "layered_stack", "cycle", "force_vector", "wave", "network"].includes(rawShape)
        ? rawShape
        : "cycle") as LabeledDiagramVisual["diagramShape"];

      return {
        diagramTitle: cleanString(v.diagramTitle, sceneFallback.title, 80),
        diagramShape,
        parts: parts.length
          ? parts
          : sceneFallback.onScreenText.slice(0, 4).map((text, idx) => ({
              id: `p${idx + 1}`,
              label: `Component ${idx + 1}`,
              role: text,
            })),
      } satisfies LabeledDiagramVisual;
    }

    case "worked_example": {
      const rawSteps = Array.isArray(v.steps) ? v.steps : [];
      const steps = rawSteps
        .map((item, idx) => {
          const obj = (item && typeof item === "object" ? item : {}) as Record<string, unknown>;
          const title = cleanString(obj.title, `Step ${idx + 1}`, 90);
          const explanation = cleanString(obj.explanation, "", 240);
          if (!explanation && !obj.mathOrCode) return null;
          return {
            stepNumber: typeof obj.stepNumber === "number" ? obj.stepNumber : idx + 1,
            title,
            mathOrCode: cleanMultilineString(obj.mathOrCode, "", 260) || undefined,
            explanation: explanation || title,
          };
        })
        .filter((x): x is NonNullable<typeof x> => Boolean(x))
        .slice(0, 5);

      return {
        problemStatement: cleanString(v.problemStatement, sceneFallback.title, 260),
        given: cleanStringList(v.given, 5, 100),
        steps: steps.length
          ? steps
          : sceneFallback.onScreenText.slice(0, 3).map((text, idx) => ({
              stepNumber: idx + 1,
              title: `Step ${idx + 1}`,
              explanation: text,
            })),
        finalAnswer: cleanString(v.finalAnswer, sceneFallback.onScreenText.at(-1) || "Solution verified", 220),
      } satisfies WorkedExampleVisual;
    }

    case "comparison_table": {
      const rawRows = Array.isArray(v.rows) ? v.rows : [];
      const rows = rawRows
        .map((item) => {
          const obj = (item && typeof item === "object" ? item : {}) as Record<string, unknown>;
          const aspect = cleanString(obj.aspect, "", 70);
          const leftValue = cleanString(obj.leftValue, "", 160);
          const rightValue = cleanString(obj.rightValue, "", 160);
          if (!aspect && !leftValue && !rightValue) return null;
          return {
            aspect: aspect || "Feature",
            leftValue: leftValue || "—",
            rightValue: rightValue || "—",
          };
        })
        .filter((x): x is NonNullable<typeof x> => Boolean(x))
        .slice(0, 5);

      return {
        leftTitle: cleanString(v.leftTitle, "Concept A", 60),
        rightTitle: cleanString(v.rightTitle, "Concept B", 60),
        rows: rows.length
          ? rows
          : [{ aspect: "Definition", leftValue: sceneFallback.onScreenText[0] || "Key idea", rightValue: sceneFallback.onScreenText[1] || "Contrast" }],
      } satisfies ComparisonTableVisual;
    }

    case "recap_conclusion": {
      const keyTakeaways = cleanStringList(v.keyTakeaways, 5, 200);
      return {
        keyTakeaways: keyTakeaways.length ? keyTakeaways : sceneFallback.onScreenText.slice(0, 4),
        nextSteps: cleanStringList(v.nextSteps, 3, 160),
        closingQuestion: cleanString(v.closingQuestion, "", 200) || undefined,
      } satisfies RecapConclusionVisual;
    }

    case "concept_explanation":
    default: {
      const rawBullets = Array.isArray(v.bullets) ? v.bullets : [];
      const bullets = rawBullets
        .map((item) => {
          if (typeof item === "string") {
            const clean = cleanString(item, "", 220);
            return clean ? { label: clean.split(":")[0].slice(0, 50), detail: clean, highlight: false } : null;
          }
          const obj = (item && typeof item === "object" ? item : {}) as Record<string, unknown>;
          const label = cleanString(obj.label, "", 80);
          const detail = cleanString(obj.detail, "", 240);
          if (!label && !detail) return null;
          return {
            label: label || detail.slice(0, 45),
            detail: detail || label,
            highlight: Boolean(obj.highlight),
          };
        })
        .filter((x): x is NonNullable<typeof x> => Boolean(x))
        .slice(0, 5);

      return {
        headline: cleanString(v.headline, "", 120) || undefined,
        keyDefinition: cleanString(v.keyDefinition, "", 260) || undefined,
        bullets: bullets.length
          ? bullets
          : sceneFallback.onScreenText.slice(0, 4).map((text, idx) => ({
              label: `Point ${idx + 1}`,
              detail: text,
              highlight: idx === 0,
            })),
        callout: cleanString(v.callout, "", 220) || undefined,
      } satisfies ConceptExplanationVisual;
    }
  }
}

/**
 * Validates and normalizes an AI-generated JSON object into a complete,
 * render-safe VideoStoryboard with consistent scene ordering and durations.
 */
export function normalizeVideoStoryboard(
  raw: unknown,
  fallbackMeta: {
    topicOrTitle: string;
    durationTier: VideoDurationTier;
    themeId?: VideoThemeId;
  }
): VideoStoryboard {
  const obj = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const themeId = normalizeVideoThemeId(fallbackMeta.themeId ?? obj.themeId);
  const title = cleanString(obj.title, fallbackMeta.topicOrTitle, 140) || "StudyStation Educational Lesson";
  const subject = cleanString(obj.subject, "General Studies", 80) || "General Studies";
  const description = cleanString(
    obj.description,
    `An educational lesson exploring ${title}.`,
    500
  );
  const targetAudience = cleanString(obj.targetAudience, "University Students", 120);
  const introduction = cleanString(obj.introduction, description, 600);
  const learningObjectives = cleanStringList(obj.learningObjectives, 6, 180);
  const conclusion = cleanString(obj.conclusion, `Review the core ideas from ${title} and apply them to practice problems.`, 500);

  const rawScenes = Array.isArray(obj.scenes) ? obj.scenes : [];
  const normalizedScenes: VideoScene[] = [];

  for (let i = 0; i < rawScenes.length && normalizedScenes.length < 20; i++) {
    const item = rawScenes[i];
    if (!item || typeof item !== "object") continue;
    const s = item as Record<string, unknown>;

    const rawType = cleanString(s.type, "concept_explanation") as SceneType;
    const type: SceneType = VALID_SCENE_TYPES.has(rawType) ? rawType : "concept_explanation";
    const sceneTitle = cleanString(s.title, `Scene ${normalizedScenes.length + 1}`, 120);
    const subtitle = cleanString(s.subtitle, "", 160) || undefined;
    const onScreenText = cleanStringList(s.onScreenText, 6, 200);
    const visualDescription = cleanString(s.visualDescription, sceneTitle, 400);
    const narration = cleanString(
      s.narration,
      onScreenText.join(". ") || `${sceneTitle}. ${description}`,
      1800
    );

    const requestedDuration =
      typeof s.durationSeconds === "number" && Number.isFinite(s.durationSeconds)
        ? Math.round(s.durationSeconds)
        : 0;
    const estimatedDuration = estimateNarrationDurationSeconds(narration, type);
    const durationSeconds =
      requestedDuration >= 5 && requestedDuration <= 65
        ? Math.max(requestedDuration, Math.min(estimatedDuration, requestedDuration + 6))
        : estimatedDuration;

    const rawAccent = cleanString(s.themeAccent, "lavender") as SceneThemeAccent;
    const themeAccent: SceneThemeAccent = VALID_ACCENTS.has(rawAccent) ? rawAccent : "lavender";

    const visual = normalizeVisualPayload(type, s.visual, {
      title: sceneTitle,
      onScreenText: onScreenText.length ? onScreenText : [sceneTitle],
      narration,
      subject,
      objectives: learningObjectives,
    });

    normalizedScenes.push({
      id: cleanString(s.id, `scene-${normalizedScenes.length + 1}`, 40),
      index: normalizedScenes.length,
      type,
      title: sceneTitle,
      subtitle,
      onScreenText: onScreenText.length ? onScreenText : [sceneTitle],
      visualDescription,
      narration,
      durationSeconds,
      highlightCue: cleanString(s.highlightCue, "", 160) || undefined,
      themeAccent,
      visual,
    });
  }

  if (normalizedScenes.length === 0) {
    throw new Error("The AI lesson generator did not return any valid scenes. Please try again.");
  }

  // Ensure scene 0 is a title intro and final scene is recap if omitted
  if (normalizedScenes[0].type !== "title_intro") {
    normalizedScenes.unshift({
      id: "scene-intro",
      index: 0,
      type: "title_intro",
      title,
      subtitle: subject,
      onScreenText: [title, subject],
      visualDescription: "Animated lesson title card",
      narration: introduction,
      durationSeconds: estimateNarrationDurationSeconds(introduction, "title_intro"),
      themeAccent: "lavender",
      visual: {
        tags: [subject, DURATION_TIER_CONFIG[fallbackMeta.durationTier].label],
        courseLabel: subject,
      },
    });
  }

  if (normalizedScenes[normalizedScenes.length - 1].type !== "recap_conclusion") {
    normalizedScenes.push({
      id: "scene-recap",
      index: normalizedScenes.length,
      type: "recap_conclusion",
      title: "Summary & Key Takeaways",
      subtitle: title,
      onScreenText: learningObjectives.slice(0, 4),
      visualDescription: "Lesson recap card with key takeaways",
      narration: conclusion,
      durationSeconds: estimateNarrationDurationSeconds(conclusion, "recap_conclusion"),
      themeAccent: "teal",
      visual: {
        keyTakeaways: learningObjectives.length ? learningObjectives.slice(0, 4) : [description],
      },
    });
  }

  // Re-index scenes cleanly
  const scenes = normalizedScenes.map((scene, idx) => ({
    ...scene,
    index: idx,
  }));

  const estimatedDurationSeconds = scenes.reduce((sum, scene) => sum + scene.durationSeconds, 0);

  return {
    version: 1,
    themeId,
    ...(typeof obj.narratorVoice === "string" && obj.narratorVoice.trim()
      ? { narratorVoice: obj.narratorVoice.trim().slice(0, 80) }
      : {}),
    title,
    description,
    subject,
    targetAudience,
    durationTier: fallbackMeta.durationTier,
    introduction,
    learningObjectives: learningObjectives.length
      ? learningObjectives
      : scenes.slice(1, 5).map((s) => s.title),
    conclusion,
    estimatedDurationSeconds,
    scenes,
  };
}

/**
 * Computes frame boundaries for a storyboard at VIDEO_FPS.
 */
export function computeStoryboardTimeline(storyboard: VideoStoryboard, fps = VIDEO_FPS) {
  let cursor = 0;
  const items = storyboard.scenes.map((scene) => {
    const durationSec = Math.max(4, scene.audioDurationSeconds || scene.durationSeconds || 10);
    const durationInFrames = Math.max(fps * 4, Math.round(durationSec * fps));
    const from = cursor;
    cursor += durationInFrames;
    return {
      scene,
      from,
      durationInFrames,
      durationSeconds: durationInFrames / fps,
    };
  });

  return {
    items,
    totalDurationInFrames: Math.max(fps * 5, cursor),
    totalDurationSeconds: Math.round(cursor / fps),
  };
}
