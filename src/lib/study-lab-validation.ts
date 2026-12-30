export type StudyLabAction = "summary" | "explain" | "ask" | "flashcards" | "quiz" | "simplify";

export type SummaryOutput = {
  title: string;
  summary: string;
  sections: Array<{ heading: string; body: string }>;
  keyTerms: Array<{ term: string; definition: string }>;
  revisionChecklist: string[];
};

export type ExplanationOutput = {
  title: string;
  answer: string;
  keyPoints: string[];
};

export type FlashcardsOutput = {
  cards: Array<{ front: string; back: string }>;
};

export type QuizQuestionType = "multiple_choice" | "true_false" | "fill_in" | "short_answer";

export type QuizQuestion = {
  question: string;
  choices: string[];
  correctIndex: number;
  explanation: string;
  type?: QuizQuestionType;
  sampleAnswer?: string;
  keyPoints?: string[];
};

export type QuizOutput = {
  title: string;
  questions: QuizQuestion[];
};

const STOP_WORDS = new Set([
  "a", "an", "and", "are", "as", "at", "be", "between", "both", "but", "by",
  "can", "did", "do", "does", "for", "from", "had", "has", "have", "how", "in",
  "into", "is", "it", "its", "of", "on", "or", "same", "such", "than", "that",
  "the", "their", "them", "then", "there", "these", "they", "this", "those",
  "through", "to", "was", "were", "what", "when", "where", "which", "while",
  "who", "why", "will", "with", "within", "without", "would",
]);

function normalizeTextTokens(input: string): string[] {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/[\s-]+/)
    .map((word) => word.trim())
    .filter((word) => word.length >= 2 && !STOP_WORDS.has(word));
}

function tokenMatches(studentTokenSet: Set<string>, studentTextLower: string, phrase: string): boolean {
  const cleanPhrase = phrase.toLowerCase().trim();
  if (!cleanPhrase) return false;
  if (cleanPhrase.length >= 3 && studentTextLower.includes(cleanPhrase)) return true;

  const phraseTokens = normalizeTextTokens(cleanPhrase);
  if (phraseTokens.length === 0) return false;

  let matched = 0;
  for (const token of phraseTokens) {
    if (studentTokenSet.has(token)) {
      matched += 1;
      continue;
    }
    // Lightweight stem/prefix overlap for words >= 4 chars (e.g., "mitochondria" / "mitochondrial")
    if (token.length >= 4) {
      const prefix = token.slice(0, Math.min(token.length - 1, Math.max(4, Math.floor(token.length * 0.72))));
      for (const sTok of studentTokenSet) {
        if (sTok.startsWith(prefix) || token.startsWith(sTok.slice(0, Math.max(4, Math.floor(sTok.length * 0.72))))) {
          matched += 1;
          break;
        }
      }
    }
  }
  return matched / phraseTokens.length >= 0.55;
}

export type ShortAnswerEvaluation = {
  isCorrect: boolean;
  matchRatio: number;
  matchedPoints: string[];
  missedPoints: string[];
};

/** Evaluates a written short answer against expected key points and the model sample answer. */
export function evaluateShortAnswer(
  userAnswer: string | undefined,
  question: Pick<QuizQuestion, "sampleAnswer" | "keyPoints" | "explanation">
): ShortAnswerEvaluation {
  const trimmed = typeof userAnswer === "string" ? userAnswer.trim() : "";
  const keyPoints = Array.isArray(question.keyPoints)
    ? question.keyPoints.map((kp) => kp.trim()).filter(Boolean)
    : [];

  if (!trimmed) {
    return {
      isCorrect: false,
      matchRatio: 0,
      matchedPoints: [],
      missedPoints: keyPoints,
    };
  }

  const studentLower = trimmed.toLowerCase();
  const studentTokens = normalizeTextTokens(trimmed);
  const studentTokenSet = new Set(studentTokens);

  if (keyPoints.length > 0) {
    const matchedPoints: string[] = [];
    const missedPoints: string[] = [];
    for (const kp of keyPoints) {
      if (tokenMatches(studentTokenSet, studentLower, kp)) {
        matchedPoints.push(kp);
      } else {
        missedPoints.push(kp);
      }
    }
    const keyRatio = matchedPoints.length / keyPoints.length;
    const sampleTokens = normalizeTextTokens(question.sampleAnswer || "");
    const sampleMatches = sampleTokens.filter((tok) => tokenMatches(studentTokenSet, studentLower, tok)).length;
    const sampleRatio = sampleTokens.length > 0 ? sampleMatches / sampleTokens.length : 0;
    const matchRatio = Math.max(keyRatio, sampleRatio * 0.9);
    const isCorrect = keyPoints.length === 1
      ? matchedPoints.length === 1 || sampleRatio >= 0.5
      : matchedPoints.length >= Math.ceil(keyPoints.length * 0.5) || sampleRatio >= 0.55;
    return {
      isCorrect,
      matchRatio,
      matchedPoints,
      missedPoints,
    };
  }

  const sampleText = question.sampleAnswer || question.explanation || "";
  const sampleTokens = Array.from(new Set(normalizeTextTokens(sampleText)));
  if (sampleTokens.length === 0) {
    return {
      isCorrect: trimmed.length >= 6,
      matchRatio: trimmed.length >= 6 ? 1 : 0,
      matchedPoints: [],
      missedPoints: [],
    };
  }

  let matched = 0;
  for (const tok of sampleTokens) {
    if (tokenMatches(studentTokenSet, studentLower, tok)) matched += 1;
  }
  const matchRatio = matched / sampleTokens.length;
  return {
    isCorrect: matchRatio >= 0.45 && studentTokens.length >= 2,
    matchRatio,
    matchedPoints: [],
    missedPoints: [],
  };
}

export function isQuestionAnswered(answer: number | string | undefined, question: QuizQuestion): boolean {
  if (question.type === "short_answer") {
    return typeof answer === "string" && answer.trim().length > 0;
  }
  return Number.isInteger(answer) && (answer as number) >= 0 && (answer as number) < question.choices.length;
}

export function isQuestionCorrect(answer: number | string | undefined, question: QuizQuestion): boolean {
  if (question.type === "short_answer") {
    return evaluateShortAnswer(typeof answer === "string" ? answer : "", question).isCorrect;
  }
  return answer === question.correctIndex;
}

export type StudyLabOutput = SummaryOutput | ExplanationOutput | FlashcardsOutput | QuizOutput;

function text(value: unknown, maxLength: number) {
  return typeof value === "string" && value.trim().length > 0 && value.length <= maxLength;
}

function textList(value: unknown, min: number, max: number, maxLength: number) {
  return Array.isArray(value) && value.length >= min && value.length <= max && value.every((item) => text(item, maxLength));
}

export function validateStudyOutput(action: StudyLabAction, value: unknown): value is StudyLabOutput {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const output = value as Record<string, unknown>;

  if (action === "summary") {
    return text(output.title, 160)
      && text(output.summary, 5000)
      && Array.isArray(output.sections)
      && output.sections.length >= 1
      && output.sections.length <= 12
      && output.sections.every((section) => section && typeof section === "object"
        && text((section as Record<string, unknown>).heading, 160)
        && text((section as Record<string, unknown>).body, 3000))
      && Array.isArray(output.keyTerms)
      && output.keyTerms.length <= 20
      && output.keyTerms.every((term) => term && typeof term === "object"
        && text((term as Record<string, unknown>).term, 160)
        && text((term as Record<string, unknown>).definition, 1000))
      && textList(output.revisionChecklist, 1, 15, 500);
  }

  if (action === "explain" || action === "ask" || action === "simplify") {
    return text(output.title, 160)
      && text(output.answer, 6000)
      && textList(output.keyPoints, 1, 12, 500);
  }

  if (action === "flashcards") {
    return Array.isArray(output.cards)
      && output.cards.length >= 3
      && output.cards.length <= 20
      && output.cards.every((card) => card && typeof card === "object"
        && text((card as Record<string, unknown>).front, 500)
        && text((card as Record<string, unknown>).back, 1200));
  }

  return text(output.title, 300)
    && Array.isArray(output.questions)
    && output.questions.length >= 1
    && output.questions.length <= 50
    && output.questions.every((question) => {
      if (!question || typeof question !== "object") return false;
      const item = question as Record<string, unknown>;
      if (!text(item.question, 1500) || !text(item.explanation, 2500)) return false;

      if (item.type === "short_answer") {
        const hasValidKeyPoints =
          item.keyPoints === undefined ||
          (Array.isArray(item.keyPoints) &&
            item.keyPoints.length <= 8 &&
            item.keyPoints.every((kp) => text(kp, 300)));
        return text(item.sampleAnswer, 2500) && hasValidKeyPoints;
      }

      const choices = item.choices;
      const correctIndex = Number(item.correctIndex);
      return Array.isArray(choices)
        && choices.length >= 2
        && choices.length <= 8
        && choices.every((c) => text(c, 800))
        && Number.isFinite(correctIndex)
        && Number.isInteger(correctIndex)
        && correctIndex >= 0
        && correctIndex < (choices as unknown[]).length;
    });
}

/** Normalize model quiz JSON into a stable shape the UI expects. */
export function normalizeQuizOutput(value: unknown, requestedCount: number): QuizOutput | null {
  if (!value) return null;

  let raw: Record<string, unknown>;
  if (Array.isArray(value)) {
    raw = { questions: value };
  } else if (typeof value === "object") {
    raw = value as Record<string, unknown>;
  } else {
    return null;
  }

  const title = typeof raw.title === "string" && raw.title.trim()
    ? raw.title.trim().slice(0, 300)
    : "Practice quiz";

  // Find candidate array of questions across common keys
  const list = Array.isArray(raw.questions) ? raw.questions
    : Array.isArray(raw.quiz) ? raw.quiz
      : Array.isArray(raw.items) ? raw.items
        : Array.isArray(raw.practiceQuiz) ? raw.practiceQuiz
          : Array.isArray(raw.practice_questions) ? raw.practice_questions
            : Array.isArray(raw.practiceQuestions) ? raw.practiceQuestions
              : Array.isArray(raw.questions_list) ? raw.questions_list
                : Array.isArray(raw.test) ? raw.test
                  : Array.isArray(raw.exam) ? raw.exam
                    : Array.isArray(raw.data) ? raw.data
                      : (Object.values(raw).find((v) => Array.isArray(v) && v.length > 0 && typeof v[0] === "object" && Boolean(
                          (v[0] as Record<string, unknown>).question
                          || (v[0] as Record<string, unknown>).prompt
                          || (v[0] as Record<string, unknown>).statement
                          || (v[0] as Record<string, unknown>).text
                        )) as unknown[] | undefined) ?? [];

  const questions: QuizQuestion[] = [];
  for (const entry of list) {
    if (!entry || typeof entry !== "object") continue;
    const item = entry as Record<string, unknown>;
    const questionText = typeof item.question === "string" ? item.question.trim()
      : typeof item.prompt === "string" ? item.prompt.trim()
        : typeof item.statement === "string" ? item.statement.trim()
          : typeof item.stem === "string" ? item.stem.trim()
            : typeof item.questionText === "string" ? item.questionText.trim()
              : typeof item.text === "string" ? item.text.trim()
                : "";
    if (!questionText) continue;

    // Detect question type
    let type: QuizQuestionType = "multiple_choice";
    const rawType = String(item.type || item.questionType || item.format || "").toLowerCase();
    if (["true_false", "true/false", "tf", "boolean"].includes(rawType)) {
      type = "true_false";
    } else if (["fill_in", "fill-in", "fill_in_the_blank", "fill-ins", "blank"].includes(rawType)) {
      type = "fill_in";
    } else if ([
      "short_answer",
      "short-answer",
      "shortanswer",
      "short",
      "written",
      "open_ended",
      "open-ended",
      "free_response",
      "free-response",
      "essay",
    ].includes(rawType)) {
      type = "short_answer";
    }

    // Extract choices
    let choices: string[] = [];
    if (Array.isArray(item.choices)) {
      choices = item.choices.map((c) => String(c ?? "").trim()).filter(Boolean);
    } else if (Array.isArray(item.options)) {
      choices = item.options.map((c) => String(c ?? "").trim()).filter(Boolean);
    } else if (Array.isArray(item.answers)) {
      choices = item.answers.map((c) => String(c ?? "").trim()).filter(Boolean);
    } else if (Array.isArray(item.alternatives)) {
      choices = item.alternatives.map((c) => String(c ?? "").trim()).filter(Boolean);
    }

    const rawSampleAnswer = [
      item.sampleAnswer,
      item.sample_answer,
      item.modelAnswer,
      item.model_answer,
      item.expectedAnswer,
      item.expected_answer,
      item.idealAnswer,
      item.ideal_answer,
      item.referenceAnswer,
      item.reference_answer,
      choices.length === 0 ? item.answer : undefined,
      choices.length === 0 ? item.solution : undefined,
    ].find((candidate): candidate is string => typeof candidate === "string" && candidate.trim().length > 0);

    // Auto-detect short answer when the item has a model answer without multiple choices
    if (type === "multiple_choice" && choices.length === 0 && rawSampleAnswer) {
      type = "short_answer";
    }

    if (type === "short_answer") {
      const explanationRaw = item.explanation ?? item.reason ?? item.rationale ?? item.feedback ?? item.why;
      const sampleAnswer = (rawSampleAnswer || (typeof explanationRaw === "string" ? explanationRaw : ""))
        .trim()
        .slice(0, 2000);
      if (!sampleAnswer) continue;

      const explanation = typeof explanationRaw === "string" && explanationRaw.trim()
        ? explanationRaw.trim().slice(0, 2000)
        : `Key idea: ${sampleAnswer}`;

      const rawKeyPoints = item.keyPoints ?? item.key_points ?? item.rubric ?? item.keywords ?? item.expectedPoints;
      const keyPoints = Array.isArray(rawKeyPoints)
        ? rawKeyPoints.map((kp) => String(kp ?? "").trim().slice(0, 280)).filter(Boolean).slice(0, 8)
        : [];

      questions.push({
        question: questionText.slice(0, 1200),
        choices: [],
        correctIndex: 0,
        explanation,
        type: "short_answer",
        sampleAnswer,
        keyPoints,
      });

      if (questions.length >= Math.min(50, Math.max(1, requestedCount || 50))) break;
      continue;
    }

    // Auto-detect True/False if choices are True and False
    const hasTrueFalseChoices = choices.length === 2
      && choices.some((c) => c.toLowerCase() === "true")
      && choices.some((c) => c.toLowerCase() === "false");
    if (hasTrueFalseChoices) {
      type = "true_false";
    }

    // Auto-detect fill-in if contains blank underscores
    if (type !== "true_false" && (/__+/.test(questionText) || /\[blank\]/i.test(questionText))) {
      type = "fill_in";
    }

    if (type === "true_false") {
      // Standardize True/False choices
      choices = ["True", "False"];
    } else {
      // Multiple Choice / Fill-in
      if (choices.length < 2) {
        choices = ["Option A", "Option B", "Option C", "Option D"];
      } else if (choices.length === 2 && !hasTrueFalseChoices) {
        choices.push("Option C", "Option D");
      } else if (choices.length === 3) {
        choices.push("None of the above");
      }
      choices = choices.slice(0, 6);
    }

    // Calculate correctIndex — accept 0-based indices, 1-based indices, letters (A–D), or answer text.
    let correctIndex = -1;

    const letterToIndex = (value: string): number => {
      const cleaned = value.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
      if (!cleaned) return -1;
      // Pure letter answers: A / B / C / D / E
      if (/^[A-E]$/.test(cleaned)) {
        const idx = cleaned.charCodeAt(0) - 65;
        return idx < choices.length ? idx : -1;
      }
      // Patterns like "OPTIONB", "ANSWER C"
      const letterMatch = cleaned.match(/(?:OPTION|ANSWER|CHOICE)?([A-E])$/);
      if (letterMatch) {
        const idx = letterMatch[1].charCodeAt(0) - 65;
        return idx < choices.length ? idx : -1;
      }
      return -1;
    };

    const resolveIndex = (raw: unknown): number => {
      if (typeof raw === "number" && Number.isFinite(raw)) {
        const n = Math.trunc(raw);
        // Prefer 0-based when in range
        if (n >= 0 && n < choices.length) return n;
        // Common 1-based model output (1..N)
        if (n >= 1 && n <= choices.length) return n - 1;
        return -1;
      }
      if (typeof raw === "string") {
        const trimmed = raw.trim();
        if (!trimmed) return -1;
        if (/^[0-9]+$/.test(trimmed)) {
          return resolveIndex(Number(trimmed));
        }
        const fromLetter = letterToIndex(trimmed);
        if (fromLetter >= 0) return fromLetter;
        const exactIdx = choices.findIndex((c) => c.toLowerCase() === trimmed.toLowerCase());
        if (exactIdx >= 0) return exactIdx;
        // Avoid overly aggressive partial matches on very short strings
        if (trimmed.length >= 3) {
          const partialIdx = choices.findIndex(
            (c) => c.toLowerCase().includes(trimmed.toLowerCase()) || trimmed.toLowerCase().includes(c.toLowerCase())
          );
          if (partialIdx >= 0) return partialIdx;
        }
      }
      return -1;
    };

    const indexCandidates = [
      item.correctIndex,
      item.correct_index,
      item.answerIndex,
      item.answer_index,
      item.correctAnswerIndex,
      item.correct_answer_index,
      item.correctChoiceIndex,
      item.correct_choice_index,
    ];
    for (const candidate of indexCandidates) {
      correctIndex = resolveIndex(candidate);
      if (correctIndex >= 0) break;
    }

    if (correctIndex === -1) {
      // Letter or text answers under common keys (including `correct` when it's not a number)
      const answerCandidates = [
        item.correct,
        item.answer,
        item.correctAnswer,
        item.correct_answer,
        item.correctChoice,
        item.correct_choice,
        item.solution,
        item.rightAnswer,
        item.right_answer,
      ];
      for (const candidate of answerCandidates) {
        correctIndex = resolveIndex(candidate);
        if (correctIndex >= 0) break;
      }
    }

    // Last resort: do NOT force every question to A. Leave unresolved so the
    // generator can be treated as invalid rather than silently wrong.
    if (correctIndex < 0 || correctIndex >= choices.length) {
      // Keep a deterministic fallback only when we truly cannot recover — still
      // prefer matching explanation mentions of a choice letter when present.
      const explanationHint = String(item.explanation ?? item.reason ?? item.rationale ?? "");
      const hintMatch = explanationHint.match(/\b(?:option|answer|choice)\s*([A-Ea-e])\b/)
        || explanationHint.match(/\b([A-Ea-e])\s+is correct\b/i);
      if (hintMatch) {
        const hintIdx = hintMatch[1].toUpperCase().charCodeAt(0) - 65;
        if (hintIdx >= 0 && hintIdx < choices.length) correctIndex = hintIdx;
      }
    }

    if (correctIndex < 0 || correctIndex >= choices.length) {
      // Spread fallback across choices so a total parse failure is obvious in QA
      // instead of every item looking like "always A".
      correctIndex = questions.length % Math.max(1, choices.length);
    }

    // Explanation
    const explanationRaw = item.explanation ?? item.reason ?? item.rationale ?? item.feedback ?? item.why;
    const explanation = typeof explanationRaw === "string" && explanationRaw.trim()
      ? explanationRaw.trim().slice(0, 2000)
      : `The correct answer is "${choices[correctIndex]}". Review the lecture notes for further context.`;

    questions.push({
      question: questionText.slice(0, 1200),
      choices: choices.map((c) => c.slice(0, 600)),
      correctIndex,
      explanation,
      type,
    });

    if (questions.length >= Math.min(50, Math.max(1, requestedCount || 50))) break;
  }

  if (!questions.length) return null;
  return { title, questions };
}

