"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Clock,
  Download,
  Film,
  Layers3,
  LoaderCircle,
  Maximize2,
  MoreVertical,
  Play,
  RefreshCw,
  Volume2,
  RotateCcw,
  Save,
  Share2,
  Sparkles,
  Timer,
  Trash2,
  Upload,
  WandSparkles,
  X,
} from "lucide-react";
import type { StudyLabAction, StudyLabOutput } from "@/lib/study-lab-validation";
import { isQuestionAnswered, isQuestionCorrect } from "@/lib/study-lab-validation";
import { ShortAnswerQuestion } from "@/components/short-answer-question";
import { DURATION_TIER_CONFIG, type VideoDurationTier, type VideoSourceType } from "@/lib/video-storyboard";
import { VIDEO_THEME_LIST, type VideoThemeId } from "@/lib/video-themes";
import { isVideoGenerationEnabled } from "@/lib/video-feature";
import { cleanFlashcardText } from "@/lib/clean-flashcard";
import { shareLink } from "@/lib/native-share";
import { VideoStudio, type VideoItem } from "@/components/video-studio";
import { deleteCachedVideoEntry } from "@/lib/video-device-cache";
import {
  DEFAULT_GEMINI_NARRATOR_VOICE,
  GEMINI_NARRATOR_VOICES,
  type GeminiNarratorVoice,
} from "@/lib/video-narrator-voices";

type LabAction = StudyLabAction | "video";

type LectureSource = {
  id: string;
  title: string;
  course_id: string | null;
  created_at: string;
};

type Generation = {
  id: string;
  task: string;
  status: string;
  input_metadata: {
    action?: StudyLabAction;
    lectureId?: string;
    lectureTitle?: string;
    difficulty?: string;
    questionType?: string;
    sourceTruncated?: boolean;
  } | null;
  output: StudyLabOutput | null;
  model: string | null;
  error_code: string | null;
  created_at: string;
};

const actionLabels: Record<LabAction, string> = {
  summary: "Revision summary",
  explain: "Explain a concept",
  ask: "Ask from this lecture",
  flashcards: "Flashcards",
  quiz: "Practice quiz",
  simplify: "Simplify material",
  video: "Video lesson",
};

const actionDescriptions: Record<LabAction, string> = {
  summary: "Get a structured overview, key terms, and a revision checklist.",
  explain: "Ask for a clear explanation of a concept from the selected lecture.",
  ask: "Ask a direct question and receive an answer grounded in the transcript.",
  flashcards: "Create active-recall cards from the key ideas.",
  quiz: "Build MCQ, True/False, Fill-in, or Short Answer quizzes with explanations.",
  simplify: "Rephrase a challenging passage in simpler language.",
  video: "Generate an animated, narrated video lesson sent to Video Studio.",
};

const initialActions: LabAction[] = ["flashcards", "quiz", "video"];

const VIDEO_INSTRUCTION_PRESETS = [
  "Explain from scratch",
  "Use simple language",
  "Include practical examples",
  "Include mathematical diagrams",
  "Target first-year university students",
];

async function responseError(response: Response, fallback: string) {
  const data = await response.json().catch(() => null) as { error?: string } | null;
  return data?.error ?? fallback;
}

async function fetchStudyLabData() {
  const response = await fetch("/api/study-lab", { cache: "no-store" });
  if (!response.ok) throw new Error(await responseError(response, "The study lab could not be loaded."));
  return await response.json() as { lectures: LectureSource[]; generations: Generation[] };
}

function formatRelativeTimeAgo(iso: string, nowMs: number | null): string {
  const created = Date.parse(iso);
  if (Number.isNaN(created)) return "";
  if (nowMs === null) {
    return new Date(created).toLocaleDateString(undefined, { month: "short", day: "numeric" });
  }
  const diffSec = Math.max(0, Math.floor((nowMs - created) / 1000));
  if (diffSec < 60) return "Just now";
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(created).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function formatShortVideoDuration(seconds: number | null): string {
  if (!seconds || seconds <= 0) return "";
  const mins = Math.floor(seconds / 60);
  const secs = Math.round(seconds % 60);
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

export function AiStudyLab({
  onNavigate,
  initialAction,
  videoStudioEnabled = false,
  courseId,
  courseLectureIds,
  displayMode = "all",
  initialGenerationId,
  initialVideoId,
  onGeneratedStudyMaterial,
  onVideoCreated,
  onSwitchToStudio,
}: {
  onNavigate?: (view: "quizzes" | "flashcards" | "planner" | "notes" | "video-studio", videoId?: string) => void;
  initialAction?: LabAction | null;
  videoStudioEnabled?: boolean;
  courseId?: string;
  courseLectureIds?: string[];
  displayMode?: "all" | "studio" | "recent";
  initialGenerationId?: string | null;
  initialVideoId?: string | null;
  onGeneratedStudyMaterial?: (generationId: string) => void;
  onVideoCreated?: (videoId: string) => void;
  onSwitchToStudio?: () => void;
} = {}) {
  const videoEnabled = isVideoGenerationEnabled(videoStudioEnabled);
  const [sources, setSources] = useState<LectureSource[]>([]);
  const [generations, setGenerations] = useState<Generation[]>([]);
  const [selectedSource, setSelectedSource] = useState("");
  const [selectedId, setSelectedId] = useState("");
  const [action, setAction] = useState<LabAction>(initialAction || "flashcards");
  const [videoSourceMode, setVideoSourceMode] = useState<VideoSourceType>("topic");
  const [videoTopic, setVideoTopic] = useState("");
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoDuration, setVideoDuration] = useState<VideoDurationTier>("short");
  const [videoThemeId, setVideoThemeId] = useState<VideoThemeId | "auto">("auto");
  const [narratorVoice, setNarratorVoice] = useState<GeminiNarratorVoice>(DEFAULT_GEMINI_NARRATOR_VOICE);
  const [previewVoice, setPreviewVoice] = useState<GeminiNarratorVoice | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [voicePreviewError, setVoicePreviewError] = useState("");
  const audioPreviewRef = useRef<HTMLAudioElement | null>(null);
  const previewUrlsRef = useRef(new Map<GeminiNarratorVoice, string>());
  const previewRequestRef = useRef(0);
  const [videoInstructions, setVideoInstructions] = useState("");
  const videoFileInputRef = useRef<HTMLInputElement | null>(null);
  const [difficulty, setDifficulty] = useState("standard");
  const [questionType, setQuestionType] = useState<"multiple_choice" | "true_false" | "fill_in" | "short_answer" | "mixed">("multiple_choice");
  const [count, setCount] = useState(8);
  const [countInput, setCountInput] = useState("8");
  const [instructions, setInstructions] = useState("");
  const [question, setQuestion] = useState("");
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [editing, setEditing] = useState(false);
  const [editedOutput, setEditedOutput] = useState("");
  const [answers, setAnswers] = useState<Record<number, number | string>>({});
  const [showQuizResults, setShowQuizResults] = useState(false);
  const [revealedCards, setRevealedCards] = useState<Record<number, boolean>>({});
  const [quizFullscreen, setQuizFullscreen] = useState(false);
  const [shareLinkUrl, setShareLinkUrl] = useState("");
  const [shareLinkBusy, setShareLinkBusy] = useState(false);
  const [shareLinkError, setShareLinkError] = useState("");
  const [shareLinkCopied, setShareLinkCopied] = useState(false);

  const [flashcardsFullscreen, setFlashcardsFullscreen] = useState(false);
  const [documentModalOpen, setDocumentModalOpen] = useState(false);
  const [readyModalOpen, setReadyModalOpen] = useState(Boolean(initialGenerationId));
  const [courseVideos, setCourseVideos] = useState<VideoItem[]>([]);
  const [videosLoading, setVideosLoading] = useState(false);
  const [openVideoId, setOpenVideoId] = useState<string>(initialVideoId || "");
  const [videoRefreshNonce, setVideoRefreshNonce] = useState(0);
  const [videoBusyId, setVideoBusyId] = useState<string | null>(null);
  const [openMenuKey, setOpenMenuKey] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number | null>(null);
  const [studioSheetAction, setStudioSheetAction] = useState<"quiz" | "flashcards" | "video" | null>(
    initialAction === "quiz" || initialAction === "flashcards" || initialAction === "video"
      ? initialAction
      : null
  );
  const [quizMode, setQuizMode] = useState<"practice" | "test">("practice");
  const [timedDurationMinutes, setTimedDurationMinutes] = useState(15);
  const [testTimeLeftSeconds, setTestTimeLeftSeconds] = useState(900);
  const [testTimerRunning, setTestTimerRunning] = useState(false);
  const [activeCardIndex, setActiveCardIndex] = useState(0);
  const [activeCardFlipped, setActiveCardFlipped] = useState(false);
  const [activeCardsMastered, setActiveCardsMastered] = useState(0);
  const [cardSlideDir, setCardSlideDir] = useState<"next" | "prev">("next");
  const [cardKnowBurst, setCardKnowBurst] = useState(0);

  useEffect(() => () => {
    previewRequestRef.current += 1;
    audioPreviewRef.current?.pause();
    for (const url of previewUrlsRef.current.values()) URL.revokeObjectURL(url);
    previewUrlsRef.current.clear();
  }, []);

  async function previewNarratorVoice(voice: GeminiNarratorVoice) {
    const requestId = ++previewRequestRef.current;
    audioPreviewRef.current?.pause();
    audioPreviewRef.current = null;
    if (previewVoice === voice) {
      setPreviewVoice(null);
      setPreviewLoading(false);
      return;
    }
    setPreviewVoice(voice);
    setPreviewLoading(true);
    setVoicePreviewError("");
    try {
      let audioUrl = previewUrlsRef.current.get(voice);
      if (!audioUrl) {
        const response = await fetch("/api/video-studio/voice-preview", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ voice }),
        });
        if (!response.ok) throw new Error(await responseError(response, "Could not preview this narrator."));
        audioUrl = URL.createObjectURL(await response.blob());
        previewUrlsRef.current.set(voice, audioUrl);
      }
      if (requestId !== previewRequestRef.current) return;
      const audio = new Audio(audioUrl);
      audioPreviewRef.current = audio;
      audio.onended = () => {
        if (requestId === previewRequestRef.current) {
          setPreviewVoice(null);
          setPreviewLoading(false);
        }
      };
      await audio.play();
      if (requestId === previewRequestRef.current) setPreviewLoading(false);
    } catch (previewError) {
      if (requestId === previewRequestRef.current) {
        setPreviewVoice(null);
        setPreviewLoading(false);
        setVoicePreviewError(previewError instanceof Error ? previewError.message : "Could not preview this narrator.");
      }
    }
  }

  useEffect(() => {
    if (!openMenuKey) return;
    function closeMenu() {
      setOpenMenuKey(null);
    }
    window.addEventListener("mousedown", closeMenu);
    return () => window.removeEventListener("mousedown", closeMenu);
  }, [openMenuKey]);

  useEffect(() => {
    if (displayMode !== "recent") return;
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 60_000);
    return () => window.clearInterval(timer);
  }, [displayMode]);

  useEffect(() => {
    if (!quizFullscreen && !flashcardsFullscreen && !documentModalOpen && !studioSheetAction && !readyModalOpen) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setQuizFullscreen(false);
        setFlashcardsFullscreen(false);
        setDocumentModalOpen(false);
        setReadyModalOpen(false);
        if (!generating) setStudioSheetAction(null);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [quizFullscreen, flashcardsFullscreen, documentModalOpen, studioSheetAction, readyModalOpen, generating]);

  useEffect(() => {
    if (!quizFullscreen || quizMode !== "test" || !testTimerRunning) return;
    const interval = setInterval(() => {
      setTestTimeLeftSeconds((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          setTestTimerRunning(false);
          setShowQuizResults(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [quizFullscreen, quizMode, testTimerRunning]);

  const scopedSources = useMemo(() => {
    if (!courseId) return sources;
    return sources.filter((s) => s.course_id === courseId);
  }, [sources, courseId]);

  const scopedGenerations = useMemo(() => {
    if (!courseId) return generations;
    const lecSet = new Set<string>([...(courseLectureIds ?? []), ...scopedSources.map((s) => s.id)]);
    return generations.filter((g) => {
      const lecId = g.input_metadata?.lectureId;
      return typeof lecId === "string" && lecSet.has(lecId);
    });
  }, [generations, courseId, courseLectureIds, scopedSources]);

  const activeSourceId = useMemo(
    () => (scopedSources.some((s) => s.id === selectedSource) ? selectedSource : scopedSources[0]?.id ?? ""),
    [scopedSources, selectedSource]
  );

  const [prevInitialAction, setPrevInitialAction] = useState(initialAction);
  if (initialAction !== prevInitialAction) {
    setPrevInitialAction(initialAction);
    if (initialAction) {
      setAction(initialAction);
      if (initialAction === "quiz" || initialAction === "flashcards" || initialAction === "video") {
        setStudioSheetAction(initialAction);
      }
    }
  }

  const [prevInitialGenerationId, setPrevInitialGenerationId] = useState(initialGenerationId);
  if (initialGenerationId !== prevInitialGenerationId) {
    setPrevInitialGenerationId(initialGenerationId);
    if (initialGenerationId) {
      setSelectedId(initialGenerationId);
      setReadyModalOpen(true);
    }
  }

  const [prevInitialVideoId, setPrevInitialVideoId] = useState(initialVideoId);
  if (initialVideoId !== prevInitialVideoId) {
    setPrevInitialVideoId(initialVideoId);
    if (initialVideoId) {
      setOpenVideoId(initialVideoId);
    }
  }

  const handleVideosChange = useCallback((nextVideos: VideoItem[], nextLoading: boolean) => {
    setCourseVideos(nextVideos);
    setVideosLoading(nextLoading);
    setNowMs(Date.now());
  }, []);

  const current = useMemo(
    () => scopedGenerations.find((item) => item.id === selectedId) ?? scopedGenerations[0] ?? null,
    [scopedGenerations, selectedId]
  );

  const load = useCallback(async () => {
    try {
      const data = await fetchStudyLabData();
      setNowMs(Date.now());
      setSources(data.lectures);
      setGenerations(data.generations);
      const nextSources = courseId ? data.lectures.filter((l) => l.course_id === courseId) : data.lectures;
      const lecSet = new Set<string>([...(courseLectureIds ?? []), ...nextSources.map((s) => s.id)]);
      const nextGens = courseId
        ? data.generations.filter((g) => typeof g.input_metadata?.lectureId === "string" && lecSet.has(g.input_metadata.lectureId))
        : data.generations;
      setSelectedSource((previous) => nextSources.some((lecture) => lecture.id === previous) ? previous : nextSources[0]?.id ?? "");
      setSelectedId((previous) => nextGens.some((g) => g.id === previous) ? previous : nextGens[0]?.id ?? "");
      setEditedOutput(nextGens[0]?.output ? JSON.stringify(nextGens[0].output, null, 2) : "");
      setVideoRefreshNonce((n) => n + 1);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "The study lab could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, [courseId, courseLectureIds]);

  useEffect(() => {
    let active = true;
    fetchStudyLabData().then((data) => {
      if (!active) return;
      setNowMs(Date.now());
      setSources(data.lectures);
      setGenerations(data.generations);
      const nextSources = courseId ? data.lectures.filter((l) => l.course_id === courseId) : data.lectures;
      const lecSet = new Set<string>([...(courseLectureIds ?? []), ...nextSources.map((s) => s.id)]);
      const nextGens = courseId
        ? data.generations.filter((g) => typeof g.input_metadata?.lectureId === "string" && lecSet.has(g.input_metadata.lectureId))
        : data.generations;
      setSelectedSource(nextSources[0]?.id ?? "");
      setSelectedId(initialGenerationId && nextGens.some((g) => g.id === initialGenerationId) ? initialGenerationId : nextGens[0]?.id ?? "");
      setEditedOutput(nextGens[0]?.output ? JSON.stringify(nextGens[0].output, null, 2) : "");
    }).catch((loadError: unknown) => {
      if (active) setError(loadError instanceof Error ? loadError.message : "The study lab could not be loaded.");
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [courseId, courseLectureIds, initialGenerationId]);

  async function shareCurrentQuiz(generationId: string) {
    setShareLinkBusy(true);
    setShareLinkError("");
    setShareLinkCopied(false);
    try {
      const res = await fetch("/api/quiz-share", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ generationId }),
      });
      const data = (await res.json().catch(() => null)) as {
        url?: string;
        title?: string;
        topic?: string;
        course?: string;
        error?: string;
      } | null;
      if (!res.ok || !data?.url) {
        throw new Error(data?.error || "Could not create share link.");
      }
      setShareLinkUrl(data.url);
      const quizTitle = data.title || "Practice Quiz";
      const detail = [data.topic, data.course].filter(Boolean).join(" · ");
      const result = await shareLink({
        url: data.url,
        title: `Try out this quiz: ${quizTitle}`,
        text: detail
          ? `Try out this quiz on StudyStation — ${detail}`
          : `Try out this quiz on StudyStation: ${quizTitle}`,
      });
      if (result === "copied" || result === "shared") {
        setShareLinkCopied(true);
      }
    } catch (err) {
      setShareLinkError(err instanceof Error ? err.message : "Could not share quiz.");
    } finally {
      setShareLinkBusy(false);
    }
  }

  function selectGeneration(generation: Generation | undefined) {
    setSelectedId(generation?.id ?? "");
    setEditing(false);
    setAnswers({});
    setShowQuizResults(false);
    setQuizFullscreen(false);
    setFlashcardsFullscreen(false);
    setDocumentModalOpen(false);
    setTestTimerRunning(false);
    setActiveCardIndex(0);
    setActiveCardFlipped(false);
    setActiveCardsMastered(0);
    setRevealedCards({});
    setEditedOutput(generation?.output ? JSON.stringify(generation.output, null, 2) : "");
  }

  const toggleVideoInstructionPreset = (preset: string) => {
    setVideoInstructions((prev) => {
      const trimmed = prev.trim();
      if (trimmed.toLowerCase().includes(preset.toLowerCase())) {
        return trimmed
          .split(/[.;]\s*/)
          .filter((part) => part.trim() && part.trim().toLowerCase() !== preset.toLowerCase())
          .join(". ");
      }
      return trimmed ? `${trimmed}. ${preset}` : preset;
    });
  };

  async function generate() {
    setError("");
    setNotice("");

    if (action === "video") {
      if (!videoEnabled) {
        setError("Video Studio is currently disabled for your account. Ask an admin to grant early access.");
        return;
      }
      if (videoSourceMode === "topic" && videoTopic.trim().length < 3) {
        setError("Enter a topic or concept (at least 3 characters).");
        return;
      }
      if (videoSourceMode === "document" && !videoFile) {
        setError("Choose a PDF, PowerPoint (.pptx), Word (.docx), or text document first.");
        return;
      }
      if (videoSourceMode === "lecture" && !activeSourceId) {
        setError("Select a source lecture first.");
        return;
      }

      setGenerating(true);
      try {
        let response: Response;
        if (videoSourceMode === "document" && videoFile) {
          const form = new FormData();
          form.append("sourceType", "document");
          form.append("file", videoFile);
          form.append("topic", videoTopic.trim());
          form.append("instructions", videoInstructions.trim());
          form.append("selectedDuration", videoDuration);
          form.append("themeId", videoThemeId);
          form.append("narratorVoice", narratorVoice);
          if (courseId) form.append("courseId", courseId);
          response = await fetch("/api/video-studio", {
            method: "POST",
            body: form,
          });
        } else {
          response = await fetch("/api/video-studio", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              sourceType: videoSourceMode,
              topic: videoTopic.trim() || undefined,
              courseId: courseId || undefined,
              lectureId: videoSourceMode === "lecture" ? activeSourceId : undefined,
              instructions: videoInstructions.trim() || undefined,
              selectedDuration: videoDuration,
              themeId: videoThemeId,
              narratorVoice,
            }),
          });
        }
        const data = (await response.json().catch(() => null)) as {
          video?: { id: string; title: string };
          error?: string;
        } | null;
        if (!response.ok || !data?.video) {
          throw new Error(data?.error || "Video lesson could not be generated.");
        }
        setVideoTopic("");
        setVideoInstructions("");
        setVideoFile(null);
        if (videoFileInputRef.current) videoFileInputRef.current.value = "";
        setNotice(`Video lesson "${data.video.title}" started! Opening Recent generations...`);
        setStudioSheetAction(null);
        if (onVideoCreated) {
          onVideoCreated(data.video.id);
        } else {
          onNavigate?.("video-studio", data.video.id);
        }
      } catch (videoErr) {
        setError(videoErr instanceof Error ? videoErr.message : "Video lesson could not be generated.");
      } finally {
        setGenerating(false);
      }
      return;
    }

    if (action === "simplify" && question.trim().length < 2) {
      setError("Please enter the material to simplify.");
      return;
    }

    setGenerating(true);
    try {
      const maxCount = action === "quiz" ? 50 : 20;
      const parsed = Math.round(Number(countInput));
      const finalCount = Number.isFinite(parsed) && parsed >= 3 ? Math.min(maxCount, parsed) : 8;

      const response = await fetch("/api/study-lab", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          lectureId: activeSourceId,
          difficulty,
          questionType: action === "quiz" ? questionType : undefined,
          count: finalCount,
          instructions,
          question,
        }),
      });
      if (!response.ok) throw new Error(await responseError(response, "Study material could not be generated."));
      const data = await response.json() as { generation: Generation; sourceTruncated: boolean };
      setGenerations((previous) => [data.generation, ...previous.filter((item) => item.id !== data.generation.id)].slice(0, 30));
      selectGeneration(data.generation);
      setNotice(
        data.generation.input_metadata?.action === "quiz"
          ? "Your practice quiz is ready! Click 'Start Practice Quiz' below to begin."
          : data.generation.input_metadata?.action === "flashcards"
            ? "Your flashcard deck is ready! Click 'Study Flashcards Now' below to begin."
            : data.sourceTruncated
              ? "Generated and saved. The transcript was long, so only its first section was used."
              : "Generated and saved to your study library."
      );
      setQuestion("");
      setInstructions("");
      setStudioSheetAction(null);
      onGeneratedStudyMaterial?.(data.generation.id);
    } catch (generationError) {
      setError(generationError instanceof Error ? generationError.message : "Study material could not be generated.");
    } finally {
      setGenerating(false);
    }
  }

  async function saveEdit() {
    if (!current) return;
    setError("");
    let output: unknown;
    try {
      output = JSON.parse(editedOutput);
    } catch {
      setError("The edited output is not valid JSON.");
      return;
    }
    setSaving(true);
    try {
      const response = await fetch(`/api/study-lab/${current.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ output }),
      });
      if (!response.ok) throw new Error(await responseError(response, "Your edits could not be saved."));
      setGenerations((previous) => previous.map((item) => item.id === current.id ? { ...item, output: output as StudyLabOutput } : item));
      setEditing(false);
      setNotice("Your edits are saved.");
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Your edits could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  async function removeGenerationById(id: string) {
    setError("");
    setSaving(true);
    try {
      const response = await fetch(`/api/study-lab/${id}`, { method: "DELETE" });
      if (!response.ok) throw new Error(await responseError(response, "The study material could not be deleted."));
      const remaining = generations.filter((item) => item.id !== id);
      setGenerations(remaining);
      if (current?.id === id) {
        selectGeneration(remaining[0]);
        setReadyModalOpen(false);
      }
      setNotice("Study material deleted.");
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : "The study material could not be deleted.");
    } finally {
      setSaving(false);
    }
  }

  async function removeCurrent() {
    if (!current) return;
    await removeGenerationById(current.id);
  }

  async function handleVideoRetry(videoId: string) {
    setVideoBusyId(videoId);
    setError("");
    try {
      const res = await fetch(`/api/video-studio/${videoId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "retry-render" }),
      });
      const data = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) throw new Error(data?.error || "Could not retry video render.");
      await deleteCachedVideoEntry(videoId);
      setVideoRefreshNonce((n) => n + 1);
      setNotice("Re-queued video rendering.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not retry video render.");
    } finally {
      setVideoBusyId(null);
    }
  }

  async function handleVideoDelete(videoId: string) {
    setVideoBusyId(videoId);
    setError("");
    try {
      const res = await fetch(`/api/video-studio/${videoId}`, { method: "DELETE" });
      const data = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) throw new Error(data?.error || "Could not delete video.");
      await deleteCachedVideoEntry(videoId);
      setCourseVideos((prev) => prev.filter((v) => v.id !== videoId));
      if (openVideoId === videoId) setOpenVideoId("");
      setVideoRefreshNonce((n) => n + 1);
      setNotice("Video lesson deleted.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete video.");
    } finally {
      setVideoBusyId(null);
    }
  }

  const quizScore = current?.output && "questions" in current.output
    ? current.output.questions.reduce((score, item, index) => score + (isQuestionCorrect(answers[index], item) ? 1 : 0), 0)
    : 0;

  const studioTiles = [
    {
      id: "quiz" as const,
      label: "Practice Quiz",
      subtitle: "MCQ, True/False, Fill-in & Short Answer",
      icon: CircleHelp,
      iconBg: "bg-[#e0f2fe] text-[#0284c7] dark:bg-[#082f49] dark:text-[#38bdf8]",
    },
    {
      id: "flashcards" as const,
      label: "Flashcards",
      subtitle: "3D active-recall cards from your lectures",
      icon: Layers3,
      iconBg: "bg-[#fff3cd] text-[#d97706] dark:bg-[#451a03] dark:text-[#fbbf24]",
    },
    {
      id: "video" as const,
      label: "Video Lesson",
      subtitle: "Animated, narrated slide lessons",
      icon: Film,
      iconBg: "bg-[#d1fae5] text-[#059669] dark:bg-[#064e3b] dark:text-[#34d399]",
      badge: !videoEnabled ? "Soon" : undefined,
    },
  ];

  const unifiedEntries = useMemo(() => {
    const genEntries = scopedGenerations.map((g) => {
      const out = g.output;
      const isQuiz = Boolean(out && "questions" in out);
      const isCards = Boolean(out && "cards" in out);
      const kind: "quiz" | "flashcards" | "document" = isQuiz ? "quiz" : isCards ? "flashcards" : "document";
      const title =
        out && "title" in out && typeof out.title === "string"
          ? out.title
          : isCards && g.input_metadata?.lectureTitle
            ? `${g.input_metadata.lectureTitle} — Flashcards`
            : g.input_metadata?.lectureTitle ?? actionLabels[g.input_metadata?.action ?? "summary"];
      const countText =
        out && "questions" in out
          ? `${out.questions.length} ${out.questions.length === 1 ? "question" : "questions"}`
          : out && "cards" in out
            ? `${out.cards.length} ${out.cards.length === 1 ? "card" : "cards"}`
            : actionLabels[g.input_metadata?.action ?? "summary"];
      const parts = [
        countText,
        g.input_metadata?.lectureTitle,
        formatRelativeTimeAgo(g.created_at, nowMs),
      ].filter(Boolean);
      return {
        key: `gen-${g.id}`,
        kind,
        title,
        subtitle: g.status !== "completed" ? `Generation failed · ${formatRelativeTimeAgo(g.created_at, nowMs)}` : parts.join(" · "),
        createdAt: g.created_at,
        failed: g.status !== "completed",
        activeVideo: false,
        generation: g,
      };
    });

    const videoEntries = courseVideos.map((v) => {
      const isActive = ["queued", "analyzing", "creating_lesson", "preparing_scenes", "generating_narration", "rendering", "saving"].includes(v.generationStatus);
      const dur = formatShortVideoDuration(v.actualDurationSeconds);
      const statusPart = isActive
        ? v.generationStatus === "rendering"
          ? `Rendering ${v.renderProgress}%`
          : "Generating"
        : v.generationStatus === "failed"
          ? "Render failed"
          : dur || "Video";
      const parts = [
        statusPart,
        v.subject || "Video Lesson",
        formatRelativeTimeAgo(v.createdAt, nowMs),
      ].filter(Boolean);
      return {
        key: `vid-${v.id}`,
        kind: "video" as const,
        title: v.title,
        subtitle: parts.join(" · "),
        createdAt: v.createdAt,
        failed: v.generationStatus === "failed",
        activeVideo: isActive,
        video: v,
      };
    });

    return [...genEntries, ...videoEntries].sort(
      (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)
    );
  }, [scopedGenerations, courseVideos, nowMs]);

  const activeTileMeta = studioTiles.find((t) => t.id === studioSheetAction) ?? null;

  const renderGenerationControls = () => (
    loading ? <div className="mt-4 flex items-center gap-2 text-xs font-semibold text-[#817b8e]"><LoaderCircle className="size-4 animate-spin" /> Loading your sources…</div>
      : action === "video" ? (
                !videoEnabled ? (
                  <div className="mt-5 rounded-2xl border border-[#e4ddfa] bg-gradient-to-br from-[#faf8ff] via-white to-[#f3efff] p-6 text-center space-y-3">
                    <div className="mx-auto grid size-12 place-items-center rounded-2xl bg-[#eeeaff] text-[#7259e8]">
                      <Film className="size-6" />
                    </div>
                    <div className="inline-flex items-center gap-1.5 rounded-full bg-[#eeeaff] px-2.5 py-1 text-[10px] font-black uppercase tracking-wider text-[#5e47c4]">
                      Early Access · Disabled by Default
                    </div>
                    <h3 className="text-base font-black text-[#17132d]">Video lesson generation is invite-only</h3>
                    <p className="mx-auto max-w-md text-xs leading-5 text-[#6f687c]">
                      Narrated AI video lessons are currently rolled out selectively. Ask an admin to enable Video Studio for your account if you would like to try it out.
                    </p>
                    <button
                      type="button"
                      disabled
                      className="inline-flex h-10 cursor-not-allowed items-center justify-center gap-2 rounded-xl bg-[#7259e8]/45 px-5 text-xs font-black text-white"
                    >
                      <Film className="size-4" />
                      Video Studio Access Required
                    </button>
                  </div>
                ) : (
                <div className="mt-5 space-y-4">
                  <div className="grid grid-cols-3 gap-1.5 rounded-2xl bg-[#f4f2f8] p-1">
                    {(
                      [
                        { id: "topic" as VideoSourceType, label: "Topic", icon: WandSparkles },
                        { id: "document" as VideoSourceType, label: "Document", icon: Upload },
                        { id: "lecture" as VideoSourceType, label: "Lecture", icon: BookOpen },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setVideoSourceMode(tab.id)}
                        className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-extrabold transition ${
                          videoSourceMode === tab.id
                            ? "bg-white text-[#7259e8] shadow-sm"
                            : "text-[#6e6a7e] hover:text-[#17132d]"
                        }`}
                      >
                        <tab.icon className="size-3.5" />
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  <div>
                    <span className="block text-[10px] font-extrabold text-[#5d5768]">
                      SLIDE THEME TEMPLATE
                    </span>
                    <div className="mt-1.5 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
                      <button
                        type="button"
                        onClick={() => setVideoThemeId("auto")}
                        className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 text-left transition ${
                          videoThemeId === "auto"
                            ? "border-[#7259e8] bg-[#eeeaff] text-[#4f39b8] ring-1 ring-[#7259e8]/30"
                            : "border-[#e7e3ec] bg-[#fbfaff] text-[#5d5768] hover:border-[#cfc7ee]"
                        }`}
                      >
                        <Sparkles className="size-3.5 shrink-0 text-[#7259e8]" />
                        <div className="min-w-0">
                          <span className="block truncate text-[11px] font-black">Auto Match</span>
                          <span className="block truncate text-[9px] font-semibold opacity-75">
                            By subject
                          </span>
                        </div>
                      </button>
                      {VIDEO_THEME_LIST.map((themeItem) => {
                        const active = videoThemeId === themeItem.id;
                        return (
                          <button
                            key={themeItem.id}
                            type="button"
                            onClick={() => setVideoThemeId(themeItem.id)}
                            title={themeItem.tagline}
                            className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 text-left transition ${
                              active
                                ? "border-[#7259e8] bg-[#eeeaff] text-[#4f39b8] ring-1 ring-[#7259e8]/30"
                                : "border-[#e7e3ec] bg-[#fbfaff] text-[#5d5768] hover:border-[#cfc7ee]"
                            }`}
                          >
                            <span
                              className="flex shrink-0 -space-x-1"
                              aria-hidden="true"
                            >
                              {themeItem.previewSwatches.slice(0, 2).map((swatch, idx) => (
                                <span
                                  key={idx}
                                  className="size-3.5 rounded-full border border-black/15"
                                  style={{ backgroundColor: swatch }}
                                />
                              ))}
                            </span>
                            <span className="truncate text-[11px] font-black">
                              {themeItem.name}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {videoSourceMode === "topic" && (
                    <div>
                      <label className="block text-[10px] font-extrabold text-[#5d5768]">
                        TOPIC OR CONCEPT
                        <input
                          type="text"
                          value={videoTopic}
                          onChange={(e) => setVideoTopic(e.target.value)}
                          placeholder="e.g. What is a Relation in Discrete Mathematics?"
                          maxLength={240}
                          className="mt-1.5 h-10 w-full rounded-xl border border-[#e7e3ec] bg-[#fbfaff] px-3.5 text-xs font-semibold text-[#17132d] placeholder-[#9c96ad] outline-none focus:border-[#7259e8]"
                        />
                      </label>
                    </div>
                  )}

                  {videoSourceMode === "document" && (
                    <div className="space-y-3">
                      <div>
                        <span className="block text-[10px] font-extrabold text-[#5d5768]">
                          UPLOAD STUDY DOCUMENT
                        </span>
                        <p className="mt-0.5 text-[11px] text-[#7d7789]">
                          Supports PDF, PowerPoint (.pptx), Word (.docx), and TXT/Markdown (max 25 MB).
                        </p>
                        <label className="mt-2 flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#d7cff5] bg-[#f8f6ff] px-4 py-5 text-center transition hover:border-[#7259e8]">
                          <Upload className="size-5 text-[#7259e8]" />
                          <span className="mt-2 text-xs font-extrabold text-[#2b2544]">
                            {videoFile ? videoFile.name : "Click to select PDF, PPTX, DOCX, or TXT"}
                          </span>
                          {videoFile && (
                            <span className="mt-0.5 text-[11px] font-semibold text-[#7259e8]">
                              {(videoFile.size / (1024 * 1024)).toFixed(2)} MB selected
                            </span>
                          )}
                          <input
                            ref={videoFileInputRef}
                            type="file"
                            accept=".pdf,.pptx,.ppt,.docx,.doc,.txt,.md"
                            className="hidden"
                            onChange={(e) => setVideoFile(e.target.files?.[0] ?? null)}
                          />
                        </label>
                      </div>
                      <label className="block text-[10px] font-extrabold text-[#5d5768]">
                        CUSTOM TITLE (OPTIONAL)
                        <input
                          type="text"
                          value={videoTopic}
                          onChange={(e) => setVideoTopic(e.target.value)}
                          placeholder="Defaults to document filename"
                          maxLength={140}
                          className="mt-1.5 h-10 w-full rounded-xl border border-[#e7e3ec] bg-[#fbfaff] px-3.5 text-xs font-semibold text-[#17132d] placeholder-[#9c96ad] outline-none focus:border-[#7259e8]"
                        />
                      </label>
                    </div>
                  )}

                  {videoSourceMode === "lecture" && (
                    scopedSources.length === 0 ? (
                      <div className="rounded-2xl border border-dashed border-[#e3deeb] bg-[#fbfaff] px-4 py-5 text-center">
                        <BookOpen className="mx-auto size-5 text-[#9c91c2]" />
                        <p className="mt-2 text-xs font-extrabold">No completed lectures yet</p>
                        <p className="mt-1 text-[11px] text-[#8a8494]">
                          Switch to Topic or Document above, or add a lecture to this course first.
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        <label className="block text-[10px] font-extrabold text-[#5d5768]">
                          SOURCE LECTURE
                          <span className="relative mt-1.5 block">
                            <select
                              value={activeSourceId}
                              onChange={(event) => setSelectedSource(event.target.value)}
                              className="h-11 w-full appearance-none rounded-xl border border-[#e7e3ec] bg-white px-3 pr-9 text-xs font-semibold outline-none focus:border-[#aa9af0]"
                            >
                              {scopedSources.map((lecture) => (
                                <option key={lecture.id} value={lecture.id}>
                                  {lecture.title}
                                </option>
                              ))}
                            </select>
                            <ChevronDown className="pointer-events-none absolute right-3 top-3 size-4 text-[#8a8494]" />
                          </span>
                        </label>
                        <label className="block text-[10px] font-extrabold text-[#5d5768]">
                          CUSTOM VIDEO TITLE OR FOCUS (OPTIONAL)
                          <input
                            type="text"
                            value={videoTopic}
                            onChange={(e) => setVideoTopic(e.target.value)}
                            maxLength={200}
                            placeholder="Leave blank to use the selected lecture title"
                            className="mt-1.5 h-10 w-full rounded-xl border border-[#e7e3ec] bg-[#fbfaff] px-3.5 text-xs font-medium outline-none focus:border-[#aa9af0]"
                          />
                        </label>
                      </div>
                    )
                  )}

                  <div>
                    <span className="block text-[10px] font-extrabold text-[#5d5768]">
                      TARGET VIDEO LENGTH
                    </span>
                    <div className="mt-1.5 grid grid-cols-3 gap-2">
                      {(["short", "medium", "detailed"] as VideoDurationTier[]).map((tierKey) => {
                        const cfg = DURATION_TIER_CONFIG[tierKey];
                        const active = videoDuration === tierKey;
                        return (
                          <button
                            key={tierKey}
                            type="button"
                            onClick={() => setVideoDuration(tierKey)}
                            className={`rounded-xl border px-3 py-2 text-left transition ${
                              active
                                ? "border-[#7259e8] bg-[#eeeaff] text-[#4f39b8]"
                                : "border-[#e7e3ec] bg-[#fbfaff] text-[#5d5768] hover:border-[#cfc7ee]"
                            }`}
                          >
                            <span className="block text-xs font-black">{cfg.label}</span>
                            <span className="block text-[10px] font-semibold opacity-80">
                              {cfg.rangeLabel}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <span className="block text-[10px] font-extrabold text-[#5d5768]">NARRATOR VOICE</span>
                    <div className="mt-1.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {Object.entries(GEMINI_NARRATOR_VOICES).map(([voice, details]) => {
                        const voiceName = voice as GeminiNarratorVoice;
                        const selected = narratorVoice === voiceName;
                        return (
                          <div
                            key={voiceName}
                            className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 ${selected
                              ? "border-[#7259e8] bg-[#eeeaff] text-[#4f39b8] ring-1 ring-[#7259e8]/20"
                              : "border-[#e7e3ec] bg-[#fbfaff] text-[#5d5768]"}`}
                          >
                            <button
                              type="button"
                              onClick={() => setNarratorVoice(voiceName)}
                              aria-pressed={selected}
                              className="min-w-0 flex-1 text-left"
                            >
                              <span className="block text-xs font-black">{voiceName}{selected ? " · Selected" : ""}</span>
                              <span className="block text-[10px] font-semibold opacity-75">
                                {details.gender} · {details.style}
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() => void previewNarratorVoice(voiceName)}
                              aria-label={previewVoice === voiceName ? `Stop ${voiceName} preview` : `Preview ${voiceName}`}
                              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-current/15 bg-white/70 px-2.5 py-1.5 text-[10px] font-extrabold"
                            >
                              {previewLoading && previewVoice === voiceName
                                ? <LoaderCircle className="size-3 animate-spin" />
                                : <Volume2 className="size-3" />}
                              {previewLoading && previewVoice === voiceName
                                ? "Loading"
                                : previewVoice === voiceName ? "Playing" : "Preview"}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                    {voicePreviewError && (
                      <p role="alert" className="mt-2 text-[10px] font-semibold text-[#b4413c]">{voicePreviewError}</p>
                    )}
                  </div>

                  <div>
                    <span className="block text-[10px] font-extrabold text-[#5d5768]">
                      OPTIONAL LEARNING INSTRUCTIONS
                    </span>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {VIDEO_INSTRUCTION_PRESETS.map((preset) => {
                        const isSelected = videoInstructions
                          .toLowerCase()
                          .includes(preset.toLowerCase());
                        return (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => toggleVideoInstructionPreset(preset)}
                            className={`rounded-full border px-2.5 py-1 text-[10px] font-bold transition ${
                              isSelected
                                ? "border-[#7259e8] bg-[#7259e8] text-white"
                                : "border-[#e5e1ec] bg-[#f7f6fb] text-[#5e5872] hover:border-[#cfc7ee]"
                            }`}
                          >
                            {preset}
                          </button>
                        );
                      })}
                    </div>
                    <textarea
                      rows={2}
                      value={videoInstructions}
                      onChange={(e) => setVideoInstructions(e.target.value)}
                      maxLength={600}
                      placeholder="e.g. Explain from scratch, include visual mappings and a worked example."
                      className="mt-2 w-full rounded-xl border border-[#e5e1ec] bg-[#fbfaff] px-3.5 py-2 text-xs font-medium text-[#17132d] placeholder-[#9c96ad] outline-none focus:border-[#7259e8]"
                    />
                  </div>

                  <button
                    type="button"
                    disabled={generating}
                    onClick={() => void generate()}
                    className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#7259e8] to-[#8f77ff] text-xs font-black text-white shadow-[0_10px_24px_rgba(114,89,232,0.28)] transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {generating ? (
                      <>
                        <LoaderCircle className="size-4 animate-spin" />
                        Analysing & Creating Lesson...
                      </>
                    ) : (
                      <>
                        <Film className="size-4" />
                        Generate Video Lesson
                      </>
                    )}
                  </button>
                  <p className="text-center text-[10px] text-[#8a8494]">
                    Completed videos appear in <span className="font-bold text-[#7259e8]">Recent generations</span> where you can watch and download them.
                  </p>
                </div>
                )
              ) : scopedSources.length === 0 ? (
                <div className="mt-5 rounded-2xl border border-dashed border-[#e3deeb] bg-[#fbfaff] px-4 py-7 text-center">
                  <BookOpen className="mx-auto size-6 text-[#9c91c2]" />
                  <p className="mt-3 text-sm font-extrabold">No completed lecture transcripts yet</p>
                  <p className="mx-auto mt-1 max-w-sm text-xs leading-5 text-[#8a8494]">
                    {courseId
                      ? "Add and transcribe a lecture in this course’s Lectures tab first before generating quizzes or flashcards."
                      : "Upload and transcribe a lecture first, or choose Video Lesson to generate from any topic or document."}
                  </p>
                </div>
              ) : (
                <>
                  <label className="mt-5 block text-[10px] font-extrabold text-[#5d5768]">SOURCE LECTURE
                    <span className="relative mt-1.5 block"><select value={activeSourceId} onChange={(event) => setSelectedSource(event.target.value)} className="h-11 w-full appearance-none rounded-xl border border-[#e7e3ec] bg-white px-3 pr-9 text-xs font-semibold outline-none focus:border-[#aa9af0]">{scopedSources.map((lecture) => <option key={lecture.id} value={lecture.id}>{lecture.title}</option>)}</select><ChevronDown className="pointer-events-none absolute right-3 top-3 size-4 text-[#8a8494]" /></span>
                  </label>

                  <div className={`mt-4 grid gap-3 ${action === "quiz" ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}>
                <label className="text-[10px] font-extrabold text-[#5d5768]">DIFFICULTY
                  <select value={difficulty} onChange={(event) => setDifficulty(event.target.value)} className="mt-1.5 h-10 w-full rounded-xl border border-[#e7e3ec] bg-white px-3 text-xs font-semibold outline-none focus:border-[#aa9af0]"><option value="introductory">Introductory</option><option value="standard">Standard</option><option value="advanced">Advanced</option></select>
                </label>
                {action === "quiz" && (
                  <label className="text-[10px] font-extrabold text-[#5d5768]">QUESTION FORMAT
                    <select
                      value={questionType}
                      onChange={(event) => setQuestionType(event.target.value as "multiple_choice" | "true_false" | "fill_in" | "short_answer" | "mixed")}
                      className="mt-1.5 h-10 w-full rounded-xl border border-[#e7e3ec] bg-white px-3 text-xs font-semibold outline-none focus:border-[#aa9af0]"
                    >
                      <option value="multiple_choice">Multiple Choice (Objs)</option>
                      <option value="true_false">True / False</option>
                      <option value="fill_in">Fill-in-the-blanks (Fill-ins)</option>
                      <option value="short_answer">Short Answer (Definitions &amp; Explanations)</option>
                      <option value="mixed">Mixed (All Question Types)</option>
                    </select>
                  </label>
                )}
                {(action === "quiz" || action === "flashcards") && (
                  <div>
                    <label className="text-[10px] font-extrabold text-[#5d5768]">
                      {action === "quiz" ? "QUESTION COUNT (UP TO 50)" : "CARD COUNT"}
                      <input
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        placeholder={action === "quiz" ? "e.g. 25 (up to 50)" : "e.g. 10"}
                        value={countInput}
                        onChange={(event) => {
                          const val = event.target.value.replace(/[^0-9]/g, "");
                          setCountInput(val);
                          const num = Number(val);
                          if (Number.isFinite(num) && num > 0) {
                            setCount(num);
                          }
                        }}
                        onBlur={() => {
                          const max = action === "quiz" ? 50 : 20;
                          if (!countInput || countInput.trim() === "") {
                            setCountInput("8");
                            setCount(8);
                          } else {
                            const num = Math.round(Number(countInput));
                            const clamped = Math.min(max, Math.max(3, num));
                            setCountInput(String(clamped));
                            setCount(clamped);
                          }
                        }}
                        className="mt-1.5 h-10 w-full rounded-xl border border-[#e7e3ec] px-3 text-xs font-semibold outline-none focus:border-[#aa9af0]"
                      />
                      <span className="mt-1 flex items-center justify-between text-[10px] font-medium text-[#7a7485]">
                        <span>Limit: <strong>3</strong> – <strong>{action === "quiz" ? 50 : 20}</strong> {action === "quiz" ? "questions" : "cards"}</span>
                        <span className="font-bold text-[#7259e8]">{action === "quiz" ? "Max: 50 questions" : "Max: 20"}</span>
                      </span>
                    </label>

                    {/* Quick Question Count Chips for Quizzes */}
                    {action === "quiz" && (
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        <span className="text-[9px] font-bold text-[#8a8496]">Presets:</span>
                        {[5, 10, 15, 25, 50].map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => {
                              setCountInput(String(preset));
                              setCount(preset);
                            }}
                            className={`rounded-lg px-2 py-0.5 text-[9px] font-black transition ${
                              countInput === String(preset)
                                ? "bg-[#7259e8] text-white shadow-2xs"
                                : "border border-[#e6e1ed] bg-white text-[#5d566d] hover:bg-[#faf9fd]"
                            }`}
                          >
                            {preset}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
                  </div>
                  <label className="mt-4 block text-[10px] font-extrabold text-[#5d5768]">OPTIONAL INSTRUCTIONS
                    <input value={instructions} onChange={(event) => setInstructions(event.target.value)} maxLength={1000} placeholder="Focus on definitions, examples, or a particular topic" className="mt-1.5 h-10 w-full rounded-xl border border-[#e7e3ec] px-3 text-xs font-medium outline-none focus:border-[#aa9af0]" />
                  </label>
                  <button type="button" disabled={generating || !activeSourceId} onClick={() => void generate()} className="mt-5 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#7259e8] text-xs font-extrabold text-white transition hover:bg-[#8069ed] disabled:cursor-not-allowed disabled:opacity-60">{generating ? <><LoaderCircle className="size-4 animate-spin" /> Creating your material…</> : <><Sparkles className="size-4" /> Generate and save</>}</button>
                  <p className="mt-3 text-center text-[9px] leading-4 text-[#9993a0]">Limit: 20 generations per hour. Source text is limited to 24,000 characters per request.</p>
                </>
              )
  );

  return <div className="fade-up space-y-5">
    {displayMode === "all" && (
      <header>
        <p className="text-[10px] font-black uppercase tracking-[.15em] text-[#7259e8]">AI STUDY LAB</p>
        <h1 className="mt-1 text-[25px] font-black tracking-[-1.1px] text-[#17132d] sm:text-[29px]">Study from your lectures</h1>
        <p className="mt-1.5 max-w-2xl text-[12px] leading-5 text-[#7d7789]">StudyStation retrieves relevant lecture content to ground each response, then uses the AI model’s reasoning and subject knowledge to explain and connect ideas. Review generated material against your class materials.</p>
      </header>
    )}

    {displayMode !== "studio" && error && <p role="alert" className="rounded-xl bg-[#fff1ef] px-4 py-3 text-xs leading-5 text-[#a44e48]">{error}</p>}
    {displayMode !== "studio" && notice && <p role="status" className="rounded-xl bg-[#f1efff] px-4 py-3 text-xs font-semibold text-[#5b47bd]">{notice}</p>}

    <div className={displayMode === "all" ? "grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px]" : "space-y-5"}>
      {displayMode === "studio" && (
        <>
          <div className="grid grid-cols-1 gap-2.5">
            {studioTiles.map((tile) => {
              const Icon = tile.icon;
              return (
                <button
                  key={tile.id}
                  type="button"
                  onClick={() => {
                    setError("");
                    setNotice("");
                    setAction(tile.id);
                    setStudioSheetAction(tile.id);
                  }}
                  className="group flex w-full items-center gap-3.5 rounded-2xl border border-[#e8e4f1] bg-[#fbfaff] px-4 py-3.5 text-left transition hover:border-[#cfc5f3] hover:bg-white hover:shadow-sm active:scale-[0.99]"
                >
                  <span className={`grid size-10 shrink-0 place-items-center rounded-xl ${tile.iconBg}`}>
                    <Icon className="size-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13px] font-extrabold text-[#17132d] sm:text-sm">
                      {tile.label}
                    </span>
                    <span className="mt-0.5 block text-[11px] font-medium text-[#7d7789]">
                      {tile.subtitle}
                    </span>
                  </span>
                  {tile.badge && (
                    <span className="shrink-0 rounded-full bg-[#eeeaff] px-2.5 py-0.5 text-[9px] font-black uppercase tracking-wide text-[#5e47c4]">
                      {tile.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {studioSheetAction && activeTileMeta && (
            <div
              className="fixed inset-0 z-[105] flex items-end justify-center bg-[#17132d]/55 backdrop-blur-sm sm:items-center sm:p-4"
              role="presentation"
              onMouseDown={(event) => {
                if (event.target === event.currentTarget && !generating) {
                  setStudioSheetAction(null);
                }
              }}
            >
              <section
                role="dialog"
                aria-modal="true"
                aria-labelledby="studio-sheet-title"
                className="studio-sheet-enter flex max-h-[90vh] w-full flex-col overflow-hidden rounded-t-[28px] border border-[#e9e5ef] bg-white shadow-2xl sm:max-w-xl sm:rounded-[28px]"
              >
                <div className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-[#ded8ea] sm:hidden" />
                <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[#eeeaf4] px-5 py-3.5 sm:px-6 sm:py-4">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className={`grid size-9 shrink-0 place-items-center rounded-xl ${activeTileMeta.iconBg}`}>
                      <activeTileMeta.icon className="size-4.5" />
                    </span>
                    <div className="min-w-0">
                      <h2 id="studio-sheet-title" className="truncate text-sm font-black text-[#17132d] sm:text-base">
                        {activeTileMeta.label}
                      </h2>
                      <p className="truncate text-[10px] text-[#7d7789]">
                        {actionDescriptions[studioSheetAction]}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={generating}
                    onClick={() => setStudioSheetAction(null)}
                    aria-label="Close"
                    className="grid size-8 shrink-0 place-items-center rounded-xl border border-[#e6e2eb] bg-[#faf9fd] text-[#5f586d] hover:bg-[#f2effa] disabled:opacity-40"
                  >
                    <X className="size-4" />
                  </button>
                </div>

                <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-6 pt-4 sm:px-6">
                  {error && <p role="alert" className="mb-4 rounded-xl bg-[#fff1ef] px-4 py-3 text-xs leading-5 text-[#a44e48]">{error}</p>}
                  {notice && <p role="status" className="mb-4 rounded-xl bg-[#f1efff] px-4 py-3 text-xs font-semibold text-[#5b47bd]">{notice}</p>}
                  {renderGenerationControls()}
                </div>
              </section>
            </div>
          )}
        </>
      )}

      {displayMode === "all" && (
      <section className="rounded-[24px] border border-[#e9e5ef] bg-white p-5 sm:p-6">
        <div className="flex items-center gap-2"><span className="grid size-9 place-items-center rounded-xl bg-[#f0edff] text-[#7259e8]"><WandSparkles className="size-4" /></span><div><h2 className="text-[15px] font-extrabold">Create study material</h2><p className="mt-0.5 text-[10px] text-[#8a8494]">Grounded in your selected lecture, with AI reasoning for added clarity.</p></div></div>
        <div className="mt-5 grid gap-2 sm:grid-cols-2">
          {initialActions.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => setAction(item)}
              className={`rounded-xl border p-3.5 text-left transition ${
                action === item
                  ? "border-[#9a88ec] bg-[#f4f1ff] ring-1 ring-[#d9d1fb]"
                  : "border-[#ebe7f0] hover:border-[#d0c8e8]"
              }`}
            >
              <span className="flex items-center justify-between gap-2 text-xs font-extrabold">
                <span>{actionLabels[item]}</span>
                {item === "video" && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#eeeaff] px-2 py-0.5 text-[9px] font-black text-[#654cd8]">
                    <Film className="size-2.5" /> {videoEnabled ? "Video Studio" : "Coming soon"}
                  </span>
                )}
              </span>
              <span className="mt-1 block text-[10px] leading-4 text-[#8a8494]">
                {actionDescriptions[item]}
              </span>
            </button>
          ))}
        </div>
        {renderGenerationControls()}
      </section>
      )}

      {displayMode === "recent" && (
        <>
          <VideoStudio
            embedded
            hideLibrary
            courseId={courseId}
            courseLectureIds={courseLectureIds}
            initialVideoId={openVideoId}
            refreshNonce={videoRefreshNonce}
            videoStudioEnabled={videoStudioEnabled}
            onClosePlayer={() => setOpenVideoId("")}
            onVideosChange={handleVideosChange}
          />

          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold text-[#756f82]">
                {unifiedEntries.length} generation{unifiedEntries.length === 1 ? "" : "s"}
              </p>
              <button
                type="button"
                onClick={() => {
                  setLoading(true);
                  setError("");
                  void load();
                }}
                disabled={loading}
                className="grid size-8 place-items-center rounded-lg border border-[#ebe7f0] text-[#777180] hover:bg-[#f8f6fb]"
                aria-label="Refresh generations"
              >
                <RotateCcw className={`size-3.5 ${loading ? "animate-spin" : ""}`} />
              </button>
            </div>

            {loading && videosLoading && unifiedEntries.length === 0 ? (
              <div className="flex items-center gap-2 py-6 text-xs font-semibold text-[#817b8e]">
                <LoaderCircle className="size-4 animate-spin" /> Loading generations…
              </div>
            ) : unifiedEntries.length === 0 ? (
              <div className="rounded-2xl bg-[#fbfaff] px-4 py-8 text-center">
                <p className="text-xs leading-5 text-[#8a8494]">
                  Generated quizzes, flashcards, and video lessons for this course will appear here.
                </p>
                {onSwitchToStudio && (
                  <button
                    type="button"
                    onClick={onSwitchToStudio}
                    className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-[#7259e8] px-4 py-2 text-xs font-extrabold text-white"
                  >
                    <Sparkles className="size-3.5" /> Open Studio
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-1.5">
                {unifiedEntries.map((entry) => {
                  const iconStyle =
                    entry.kind === "quiz"
                      ? { Icon: CircleHelp, cls: "bg-[#e0f2fe] text-[#0284c7] dark:bg-[#082f49] dark:text-[#38bdf8]" }
                      : entry.kind === "flashcards"
                        ? { Icon: Layers3, cls: "bg-[#fff3cd] text-[#d97706] dark:bg-[#451a03] dark:text-[#fbbf24]" }
                        : entry.kind === "video"
                          ? { Icon: Film, cls: "bg-[#d1fae5] text-[#059669] dark:bg-[#064e3b] dark:text-[#34d399]" }
                          : { Icon: BookOpen, cls: "bg-[#eeeaff] text-[#7259e8] dark:bg-[#2a2448] dark:text-[#b9a8ff]" };
                  const RowIcon = iconStyle.Icon;
                  const isHighlighted =
                    ("generation" in entry && readyModalOpen && current?.id === entry.generation?.id) ||
                    ("video" in entry && openVideoId === entry.video?.id) ||
                    openMenuKey === entry.key;

                  const openRow = () => {
                    if ("video" in entry && entry.video) {
                      setOpenVideoId(entry.video.id);
                      return;
                    }
                    if ("generation" in entry && entry.generation) {
                      const gen = entry.generation;
                      selectGeneration(gen);
                      if (gen.output && "cards" in gen.output) {
                        setActiveCardIndex(0);
                        setActiveCardFlipped(false);
                        setActiveCardsMastered(0);
                        setFlashcardsFullscreen(true);
                      } else if (gen.output && !("questions" in gen.output)) {
                        setDocumentModalOpen(true);
                      } else {
                        setReadyModalOpen(true);
                      }
                    }
                  };

                  return (
                    <div
                      key={entry.key}
                      className={`relative flex items-center gap-3 rounded-2xl px-3 py-2.5 transition ${
                        isHighlighted
                          ? "bg-[#f3f0ff] ring-1 ring-[#ded6fb]"
                          : "hover:bg-[#f7f5fc]"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={openRow}
                        className="flex min-w-0 flex-1 items-center gap-3 text-left"
                      >
                        <span className={`grid size-10 shrink-0 place-items-center rounded-xl ${iconStyle.cls}`}>
                          <RowIcon className="size-[18px]" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[13px] font-extrabold text-[#17132d] sm:text-sm">
                            {entry.title}
                          </span>
                          <span className={`mt-0.5 block truncate text-[11px] font-medium ${entry.failed ? "text-[#b4413c]" : "text-[#7d7789]"}`}>
                            {entry.subtitle}
                          </span>
                        </span>
                      </button>

                      {entry.kind === "video" && "video" in entry && entry.video && (
                        <button
                          type="button"
                          onClick={() => setOpenVideoId(entry.video!.id)}
                          aria-label={`Play ${entry.title}`}
                          className="grid size-8 shrink-0 place-items-center rounded-full text-[#3b3450] transition hover:bg-[#eeeaff] hover:text-[#7259e8]"
                        >
                          {entry.activeVideo ? (
                            <LoaderCircle className="size-4 animate-spin text-[#059669]" />
                          ) : (
                            <Play className="size-4" />
                          )}
                        </button>
                      )}

                      <div
                        className="relative shrink-0"
                        onMouseDown={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => setOpenMenuKey((prev) => (prev === entry.key ? null : entry.key))}
                          aria-label={`More actions for ${entry.title}`}
                          aria-expanded={openMenuKey === entry.key}
                          className="grid size-8 place-items-center rounded-full text-[#6e6a7e] transition hover:bg-[#efeafd] hover:text-[#17132d]"
                        >
                          <MoreVertical className="size-4" />
                        </button>

                        {openMenuKey === entry.key && (
                          <div
                            role="menu"
                            className="glass-panel absolute right-0 top-9 z-40 w-44 overflow-hidden rounded-2xl border border-[#e7e2f2] bg-white p-1.5 shadow-xl"
                          >
                            {"video" in entry && entry.video ? (
                              <>
                                <button
                                  type="button"
                                  role="menuitem"
                                  onClick={() => {
                                    setOpenMenuKey(null);
                                    setOpenVideoId(entry.video!.id);
                                  }}
                                  className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-bold text-[#17132d] hover:bg-[#f5f2ff]"
                                >
                                  <Play className="size-3.5 text-[#059669]" /> Watch video
                                </button>
                                {entry.video.downloadUrl && entry.video.generationStatus === "completed" && (
                                  <a
                                    href={entry.video.downloadUrl}
                                    download
                                    role="menuitem"
                                    onClick={() => setOpenMenuKey(null)}
                                    className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-bold text-[#17132d] hover:bg-[#f5f2ff]"
                                  >
                                    <Download className="size-3.5 text-[#7259e8]" /> Download MP4
                                  </a>
                                )}
                                {entry.video.generationStatus === "failed" && (
                                  <button
                                    type="button"
                                    role="menuitem"
                                    disabled={videoBusyId === entry.video.id}
                                    onClick={() => {
                                      setOpenMenuKey(null);
                                      void handleVideoRetry(entry.video!.id);
                                    }}
                                    className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-bold text-[#17132d] hover:bg-[#f5f2ff]"
                                  >
                                    <RefreshCw className="size-3.5 text-[#7259e8]" /> Retry render
                                  </button>
                                )}
                                <button
                                  type="button"
                                  role="menuitem"
                                  disabled={videoBusyId === entry.video.id}
                                  onClick={() => {
                                    setOpenMenuKey(null);
                                    void handleVideoDelete(entry.video!.id);
                                  }}
                                  className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-bold text-[#b4413c] hover:bg-[#fff1ef]"
                                >
                                  <Trash2 className="size-3.5" /> Delete
                                </button>
                              </>
                            ) : "generation" in entry && entry.generation ? (
                              <>
                                <button
                                  type="button"
                                  role="menuitem"
                                  onClick={() => {
                                    setOpenMenuKey(null);
                                    openRow();
                                  }}
                                  className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-bold text-[#17132d] hover:bg-[#f5f2ff]"
                                >
                                  <Play className="size-3.5 text-[#7259e8]" /> Open
                                </button>
                                {entry.kind === "quiz" && (
                                  <button
                                    type="button"
                                    role="menuitem"
                                    onClick={() => {
                                      setOpenMenuKey(null);
                                      selectGeneration(entry.generation);
                                      setReadyModalOpen(true);
                                      void shareCurrentQuiz(entry.generation!.id);
                                    }}
                                    className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-bold text-[#17132d] hover:bg-[#f5f2ff]"
                                  >
                                    <Share2 className="size-3.5 text-[#0284c7]" /> Share quiz
                                  </button>
                                )}
                                <button
                                  type="button"
                                  role="menuitem"
                                  onClick={() => {
                                    setOpenMenuKey(null);
                                    selectGeneration(entry.generation);
                                    setEditedOutput(entry.generation?.output ? JSON.stringify(entry.generation.output, null, 2) : "");
                                    setEditing(true);
                                    setReadyModalOpen(true);
                                  }}
                                  className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-bold text-[#17132d] hover:bg-[#f5f2ff]"
                                >
                                  <Save className="size-3.5 text-[#7d7789]" /> Edit JSON
                                </button>
                                <button
                                  type="button"
                                  role="menuitem"
                                  disabled={saving}
                                  onClick={() => {
                                    setOpenMenuKey(null);
                                    void removeGenerationById(entry.generation!.id);
                                  }}
                                  className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-bold text-[#b4413c] hover:bg-[#fff1ef]"
                                >
                                  <Trash2 className="size-3.5" /> Delete
                                </button>
                              </>
                            ) : null}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {readyModalOpen && current && (
            <div
              className="fixed inset-0 z-[105] flex items-end justify-center bg-[#17132d]/55 backdrop-blur-sm sm:items-center sm:p-4"
              role="presentation"
              onMouseDown={(event) => {
                if (event.target === event.currentTarget) setReadyModalOpen(false);
              }}
            >
              <section
                role="dialog"
                aria-modal="true"
                className="studio-sheet-enter flex max-h-[90vh] w-full flex-col overflow-hidden rounded-t-[28px] border border-[#e9e5ef] bg-white shadow-2xl sm:max-w-lg sm:rounded-[28px]"
              >
                <div className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-[#ded8ea] sm:hidden" />
                <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[#eeeaf4] px-5 py-3.5 sm:px-6">
                  <div className="min-w-0">
                    <p className="text-[9px] font-black uppercase tracking-[.12em] text-[#7259e8]">
                      {actionLabels[current.input_metadata?.action ?? "summary"]}
                    </p>
                    <h3 className="truncate text-sm font-black text-[#17132d]">
                      {current.output && "title" in current.output ? current.output.title : current.input_metadata?.lectureTitle}
                    </h3>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => {
                        setEditedOutput(JSON.stringify(current.output, null, 2));
                        setEditing((v) => !v);
                      }}
                      className="rounded-lg border border-[#e9e5ef] px-2.5 py-1.5 text-[10px] font-extrabold text-[#5d5768]"
                    >
                      {editing ? "Cancel" : "Edit"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setReadyModalOpen(false)}
                      aria-label="Close"
                      className="grid size-8 place-items-center rounded-xl border border-[#e6e2eb] bg-[#faf9fd] text-[#5f586d]"
                    >
                      <X className="size-4" />
                    </button>
                  </div>
                </div>
                <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-6 pt-3 sm:px-6">
                  {editing ? (
                    <div className="mt-2">
                      <textarea
                        value={editedOutput}
                        onChange={(event) => setEditedOutput(event.target.value)}
                        rows={14}
                        aria-label="Edit generated study material JSON"
                        className="w-full rounded-xl border border-[#e7e3ec] p-3 font-mono text-[10px] leading-4 outline-none focus:border-[#aa9af0]"
                      />
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => void saveEdit()}
                        className="mt-2 flex h-9 w-full items-center justify-center gap-2 rounded-lg bg-[#17132d] text-[10px] font-extrabold text-white disabled:opacity-60"
                      >
                        {saving ? <LoaderCircle className="size-3.5 animate-spin" /> : <Save className="size-3.5" />} Save edits
                      </button>
                    </div>
                  ) : current.output && "questions" in current.output ? (
                    <QuizReadyCard
                      generation={current}
                      quizMode={quizMode}
                      setQuizMode={setQuizMode}
                      timedDurationMinutes={timedDurationMinutes}
                      setTimedDurationMinutes={setTimedDurationMinutes}
                      onStartQuiz={() => {
                        setReadyModalOpen(false);
                        if (quizMode === "test") {
                          setTestTimeLeftSeconds(timedDurationMinutes * 60);
                          setTestTimerRunning(true);
                        } else {
                          setTestTimerRunning(false);
                        }
                        setQuizFullscreen(true);
                      }}
                      onGoToQuizzes={onNavigate ? () => onNavigate("quizzes") : undefined}
                    />
                  ) : current.output && "cards" in current.output ? (
                    <FlashcardsReadyCard
                      generation={current}
                      onStartFlashcards={() => {
                        setReadyModalOpen(false);
                        setActiveCardIndex(0);
                        setActiveCardFlipped(false);
                        setActiveCardsMastered(0);
                        setFlashcardsFullscreen(true);
                      }}
                      onGoToFlashcards={onNavigate ? () => onNavigate("flashcards") : undefined}
                    />
                  ) : (
                    <DocumentReadyCard
                      generation={current}
                      onPreview={() => {
                        setReadyModalOpen(false);
                        setDocumentModalOpen(true);
                      }}
                    />
                  )}
                </div>
              </section>
            </div>
          )}
        </>
      )}

      {displayMode === "all" && (
      <section className="rounded-[24px] border border-[#e9e5ef] bg-white p-5 sm:p-6">
        <div className="flex items-center justify-between gap-2"><div><p className="text-[9px] font-black uppercase tracking-[.12em] text-[#9a94a3]">Your library</p><h2 className="mt-1 text-[15px] font-extrabold">Recent generations</h2></div><button type="button" onClick={() => {setLoading(true); setError(""); void load();}} disabled={loading} className="grid size-8 place-items-center rounded-lg border border-[#ebe7f0] text-[#777180] hover:bg-[#f8f6fb]" aria-label="Refresh generations"><RotateCcw className={`size-3.5 ${loading ? "animate-spin" : ""}`} /></button></div>
        {loading ? (
          <div className="mt-4 flex items-center gap-2 text-xs font-semibold text-[#817b8e]"><LoaderCircle className="size-4 animate-spin" /> Loading recent generations…</div>
        ) : scopedGenerations.length ? <div className="mt-4 max-h-[340px] space-y-1 overflow-y-auto">{scopedGenerations.map((generation) => <button key={generation.id} type="button" onClick={() => selectGeneration(generation)} className={`w-full rounded-xl px-3 py-2.5 text-left ${generation.id === current?.id ? "bg-[#f3f0ff]" : "hover:bg-[#faf9fc]"}`}><span className="block truncate text-[11px] font-extrabold">{generation.output && "title" in generation.output ? generation.output.title : generation.input_metadata?.lectureTitle ?? actionLabels[generation.input_metadata?.action ?? "summary"]}</span><span className="mt-1 flex items-center justify-between gap-2 text-[9px] text-[#918b99]"><span>{actionLabels[generation.input_metadata?.action ?? "summary"]}</span><span>{new Date(generation.created_at).toLocaleDateString()}</span></span>{generation.status !== "completed" && <span className="mt-1 block text-[9px] font-bold text-[#b26a2c]">Generation failed. Try again.</span>}</button>)}</div>
          : (
            <div className="mt-4 rounded-xl bg-[#fbfaff] px-3 py-6 text-center">
              <p className="text-[11px] leading-5 text-[#8a8494]">Generated flashcards, quizzes, and study materials for this course will appear here.</p>
              {onSwitchToStudio && (
                <button
                  type="button"
                  onClick={onSwitchToStudio}
                  className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-[#7259e8] px-3.5 py-2 text-[11px] font-extrabold text-white"
                >
                  <Sparkles className="size-3.5" /> Open Studio
                </button>
              )}
            </div>
          )}

        {current && <div className="mt-5 border-t border-[#eeeaf2] pt-4">
          <div className="flex items-start justify-between gap-3"><div><p className="text-[9px] font-black uppercase tracking-[.1em] text-[#8e8796]">{actionLabels[current.input_metadata?.action ?? "summary"]}</p><h3 className="mt-1 text-sm font-extrabold">{current.output && "title" in current.output ? current.output.title : current.input_metadata?.lectureTitle}</h3><p className="mt-1 text-[9px] text-[#9993a0]">Source: {current.input_metadata?.lectureTitle ?? "Lecture"}{current.input_metadata?.sourceTruncated ? " · source excerpt" : ""}</p></div><div className="flex shrink-0 gap-1"><button type="button" disabled={saving} onClick={() => {setEditedOutput(JSON.stringify(current.output, null, 2)); setEditing((value) => !value);}} className="rounded-lg border border-[#e9e5ef] px-2 py-1.5 text-[9px] font-extrabold text-[#5d5768] disabled:opacity-50">{editing ? "Cancel" : "Edit"}</button><button type="button" disabled={saving} onClick={() => void removeCurrent()} className="grid size-7 place-items-center rounded-lg text-[#aa625c] hover:bg-[#fff1ef] disabled:opacity-50" aria-label="Delete study material"><Trash2 className="size-3.5" /></button></div></div>

          {editing ? <div className="mt-3"><textarea value={editedOutput} onChange={(event) => setEditedOutput(event.target.value)} rows={14} aria-label="Edit generated study material JSON" className="w-full rounded-xl border border-[#e7e3ec] p-3 font-mono text-[10px] leading-4 outline-none focus:border-[#aa9af0]" /><button type="button" disabled={saving} onClick={() => void saveEdit()} className="mt-2 flex h-9 w-full items-center justify-center gap-2 rounded-lg bg-[#17132d] text-[10px] font-extrabold text-white disabled:opacity-60">{saving ? <LoaderCircle className="size-3.5 animate-spin" /> : <Save className="size-3.5" />} Save edits</button></div>
            : current.output && "questions" in current.output ? (
              <QuizReadyCard
                generation={current}
                quizMode={quizMode}
                setQuizMode={setQuizMode}
                timedDurationMinutes={timedDurationMinutes}
                setTimedDurationMinutes={setTimedDurationMinutes}
                onStartQuiz={() => {
                  if (quizMode === "test") {
                    setTestTimeLeftSeconds(timedDurationMinutes * 60);
                    setTestTimerRunning(true);
                  } else {
                    setTestTimerRunning(false);
                  }
                  setQuizFullscreen(true);
                }}
                onGoToQuizzes={onNavigate ? () => onNavigate("quizzes") : undefined}
              />
            ) : current.output && "cards" in current.output ? (
              <FlashcardsReadyCard
                generation={current}
                onStartFlashcards={() => {
                  setActiveCardIndex(0);
                  setActiveCardFlipped(false);
                  setActiveCardsMastered(0);
                  setFlashcardsFullscreen(true);
                }}
                onGoToFlashcards={onNavigate ? () => onNavigate("flashcards") : undefined}
              />
            ) : (
              <DocumentReadyCard
                generation={current}
                onPreview={() => setDocumentModalOpen(true)}
              />
            )}
        </div>}
      </section>
      )}
      {documentModalOpen && current?.output && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center bg-[#17132d]/60 backdrop-blur-md p-4 sm:p-6"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDocumentModalOpen(false);
          }}
        >
          <div className="relative flex max-h-[92vh] w-full max-w-5xl flex-col rounded-[24px] border border-[#e5ddfa] bg-white shadow-2xl overflow-hidden">
            <div className="flex shrink-0 items-center justify-between border-b border-[#ece8f4] bg-[#faf9fc] px-6 py-4">
              <div className="min-w-0 pr-3">
                <p className="text-[10px] font-black uppercase tracking-[.14em] text-[#7259e8]">
                  {actionLabels[current.input_metadata?.action ?? "summary"]} · AI Revision
                </p>
                <h3 className="truncate text-lg font-black text-[#17132d]">
                  {current.output && "title" in current.output && typeof current.output.title === "string"
                    ? current.output.title
                    : current.input_metadata?.lectureTitle ?? "Document Overview"}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setDocumentModalOpen(false)}
                className="grid size-9 shrink-0 place-items-center rounded-xl border border-[#e6e2eb] bg-white text-[#5f586d] hover:bg-[#f4f1fb]"
                aria-label="Exit document preview"
              >
                <X className="size-4" />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-6 py-6 sm:px-10 sm:py-8">
              <OutputView
                key={`modal-${current.id}`}
                generation={current}
                answers={answers}
                setAnswers={setAnswers}
                showQuizResults={showQuizResults}
                setShowQuizResults={setShowQuizResults}
                revealedCards={revealedCards}
                setRevealedCards={setRevealedCards}
                quizScore={quizScore}
                fullscreen
                quizMode={quizMode}
              />
            </div>
          </div>
        </div>
      )}

      {quizFullscreen && current?.output && "questions" in current.output && (
        <div className="fixed inset-0 z-[110] flex flex-col bg-white">
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[#ece8f4] bg-[#faf9fc] px-4 py-3 sm:px-6">
            <div className="min-w-0">
              <p className="text-[9px] font-black uppercase tracking-[.14em] text-[#7259e8]">
                {quizMode === "test" ? "Timed Test Mode" : "Practice Quiz"}
              </p>
              <h2 className="truncate text-sm font-black text-[#17132d] sm:text-base">
                {current.input_metadata?.action === "quiz" ? "Quiz" : "Practice"} · {scopedSources.find((s) => s.id === current.input_metadata?.lectureId)?.title ?? current.input_metadata?.lectureTitle ?? "Lecture"}
              </h2>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {/* Quiz Mode Selector in Header */}
              <div className="hidden sm:flex rounded-xl border border-[#e2dcf2] bg-white p-0.5 text-[10px] font-bold">
                <button
                  type="button"
                  onClick={() => {
                    setQuizMode("practice");
                    setTestTimerRunning(false);
                  }}
                  className={`px-2.5 py-1 rounded-lg transition ${
                    quizMode === "practice" ? "bg-[#7259e8] text-white shadow-xs" : "text-[#625b73]"
                  }`}
                >
                  Practice
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setQuizMode("test");
                    setTestTimeLeftSeconds(timedDurationMinutes * 60);
                    setTestTimerRunning(true);
                  }}
                  className={`px-2.5 py-1 rounded-lg transition ${
                    quizMode === "test" ? "bg-[#7259e8] text-white shadow-xs" : "text-[#625b73]"
                  }`}
                >
                  Timed Test ⏱️
                </button>
              </div>

              {quizMode === "test" && (
                <div className="flex items-center gap-1.5">
                  <select
                    aria-label="Timed test duration"
                    value={timedDurationMinutes}
                    onChange={(e) => {
                      const mins = Number(e.target.value);
                      setTimedDurationMinutes(mins);
                      setTestTimeLeftSeconds(mins * 60);
                      setTestTimerRunning(true);
                    }}
                    className="h-8 rounded-lg border border-[#e2dcf2] bg-white px-2 text-xs font-bold text-[#4e4661] outline-none"
                  >
                    {[5, 10, 15, 20, 30, 45].map((m) => (
                      <option key={m} value={m}>{m} min</option>
                    ))}
                  </select>
                  <div
                    className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-black tabular-nums ${
                      testTimeLeftSeconds < 60
                        ? "bg-[#fff1ef] text-[#dc2626] animate-pulse border border-[#fca5a5]"
                        : testTimeLeftSeconds < 180
                          ? "bg-[#fffbeb] text-[#d97706] border border-[#fde68a]"
                          : "bg-[#f5f2ff] text-[#7259e8] border border-[#dcd4f5]"
                    }`}
                  >
                    <Clock className="size-3.5" />
                    {Math.floor(testTimeLeftSeconds / 60)}:{String(testTimeLeftSeconds % 60).padStart(2, "0")}
                  </div>
                </div>
              )}

              {showQuizResults && (
                <span className="rounded-full bg-[#f3f0ff] px-2.5 py-1 text-[10px] font-extrabold text-[#7259e8]">
                  Score {quizScore}/{current.output.questions.length}
                </span>
              )}
              {onNavigate && (
                <button
                  type="button"
                  onClick={() => {
                    setQuizFullscreen(false);
                    onNavigate("quizzes");
                  }}
                  className="hidden sm:inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#ded7f4] bg-white px-3 text-[10px] font-bold text-[#574f67] hover:bg-[#f6f4fd]"
                >
                  Quizzes Library <ArrowRight className="size-3" />
                </button>
              )}
              <button
                type="button"
                disabled={shareLinkBusy}
                onClick={() => current?.id && void shareCurrentQuiz(current.id)}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#ded7f4] bg-white px-3 text-[10px] font-bold text-[#574f67] hover:bg-[#f6f4fd] disabled:opacity-60"
                aria-label="Share quiz"
                title="Share quiz"
              >
                {shareLinkBusy ? <LoaderCircle className="size-3.5 animate-spin" /> : <Share2 className="size-3.5" />}
                <span className="hidden sm:inline">Share</span>
              </button>
              <button
                type="button"
                onClick={() => setQuizFullscreen(false)}
                className="grid size-9 place-items-center rounded-xl border border-[#e6e2eb] bg-white text-[#5f586d] hover:bg-[#f4f1fb]"
                aria-label="Exit full screen quiz"
              >
                <X className="size-4" />
              </button>
            </div>
          </div>
          {(shareLinkUrl || shareLinkError) && (
            <div className="shrink-0 border-b border-[#ece8f4] bg-[#faf8ff] px-4 py-2 sm:px-6">
              {shareLinkUrl && (
                <p className="text-[11px] font-semibold text-[#453f52]">
                  <span className="font-black text-[#5e47c4]">
                    {shareLinkCopied ? "Link ready — " : "Share link: "}
                  </span>
                  <span className="break-all">{shareLinkUrl}</span>
                </p>
              )}
              {shareLinkError && (
                <p className="text-[11px] font-semibold text-[#b4413c]">{shareLinkError}</p>
              )}
            </div>
          )}
          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-6 sm:px-10 sm:py-8">
            <div className="mx-auto w-full max-w-5xl">
              <OutputView
                key={`fs-${current.id}`}
                generation={current}
                answers={answers}
                setAnswers={setAnswers}
                showQuizResults={showQuizResults}
                setShowQuizResults={setShowQuizResults}
                revealedCards={revealedCards}
                setRevealedCards={setRevealedCards}
                quizScore={quizScore}
                fullscreen
                quizMode={quizMode}
              />
            </div>
          </div>
        </div>
      )}

      {flashcardsFullscreen && current?.output && "cards" in current.output && (
        <div className="fixed inset-0 z-[110] flex flex-col bg-white">
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[#ece8f4] bg-[#faf9fc] px-4 py-3 sm:px-6">
            <div className="min-w-0">
              <p className="text-[9px] font-black uppercase tracking-[.14em] text-[#7259e8]">Flashcard Deck</p>
              <h2 className="truncate text-sm font-black text-[#17132d] sm:text-base">
                {current.input_metadata?.lectureTitle ? `${current.input_metadata.lectureTitle} — Flashcards` : "Flashcard Deck"}
              </h2>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <span className="rounded-full bg-[#f3f0ff] px-2.5 py-1 text-[10px] font-extrabold text-[#7259e8]">
                Card {activeCardIndex + 1} of {current.output.cards.length}
              </span>
              {onNavigate && (
                <button
                  type="button"
                  onClick={() => {
                    setFlashcardsFullscreen(false);
                    onNavigate("flashcards");
                  }}
                  className="hidden sm:inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#ded7f4] bg-white px-3 text-[10px] font-bold text-[#574f67] hover:bg-[#f6f4fd]"
                >
                  Flashcards Library <ArrowRight className="size-3" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setFlashcardsFullscreen(false)}
                className="grid size-9 place-items-center rounded-xl border border-[#e6e2eb] bg-white text-[#5f586d] hover:bg-[#f4f1fb]"
                aria-label="Exit full screen flashcards"
              >
                <X className="size-4" />
              </button>
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-8 sm:px-10">
            <div className="mx-auto max-w-2xl space-y-6">
              <div className="flex items-center justify-between text-xs text-[#8a8494]">
                <span className="font-extrabold text-[#7259e8]">CARD {activeCardIndex + 1} OF {current.output.cards.length}</span>
                <span
                  key={cardKnowBurst}
                  className={`rounded-full bg-[#e9f7ef] px-3 py-1 font-bold text-[#287451] ${cardKnowBurst > 0 ? "flashcard-know-pop" : ""}`}
                >
                  {activeCardsMastered} marked as known
                </span>
              </div>

              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#efeafd]">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#7259e8] to-[#34d399] transition-all duration-300 ease-out"
                  style={{ width: `${((activeCardIndex + 1) / Math.max(1, current.output.cards.length)) * 100}%` }}
                />
              </div>

              <div
                key={`fs-card-${activeCardIndex}`}
                className={`flashcard-3d-scene ${cardSlideDir === "next" ? "flashcard-slide-next" : "flashcard-slide-prev"}`}
              >
                <button
                  type="button"
                  onClick={() => setActiveCardFlipped((val) => !val)}
                  className={`flashcard-3d-inner min-h-[280px] ${activeCardFlipped ? "is-flipped" : ""}`}
                >
                  <div className="flashcard-3d-face flex min-h-[280px] flex-col items-center justify-center rounded-[28px] p-8 text-center">
                    <span className="flashcard-chip rounded-full px-3.5 py-1 text-[10px] font-black shadow-xs">
                      QUESTION · TAP TO FLIP
                    </span>
                    <p className="flashcard-text mt-6 text-xl font-black leading-relaxed text-[#17132d]">
                      {current.output.cards[activeCardIndex].front}
                    </p>
                  </div>
                  <div className="flashcard-3d-face flashcard-3d-back flex min-h-[280px] flex-col items-center justify-center rounded-[28px] p-8 text-center">
                    <span className="rounded-full bg-[#7259e8] px-3.5 py-1 text-[10px] font-black text-white shadow-xs">
                      ANSWER
                    </span>
                    <p className="flashcard-text mt-6 text-xl font-black leading-relaxed text-[#17132d]">
                      {cleanFlashcardText(current.output.cards[activeCardIndex].back)}
                    </p>
                  </div>
                </button>
              </div>

              <div className="flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => {
                    if (!current.output || !("cards" in current.output)) return;
                    const len = current.output.cards.length;
                    setCardSlideDir("prev");
                    setActiveCardIndex((i) => (i - 1 + len) % len);
                    setActiveCardFlipped(false);
                  }}
                  className="flashcard-nav inline-flex h-11 items-center gap-1.5 rounded-xl border border-[#e9e5ef] bg-white px-4 text-xs font-bold text-[#3d3650] transition hover:bg-[#faf9fe]"
                >
                  <ChevronLeft className="size-4" /> Previous
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (!current.output || !("cards" in current.output)) return;
                    setActiveCardsMastered((m) => m + 1);
                    setCardKnowBurst((k) => k + 1);
                    setCardSlideDir("next");
                    const len = current.output.cards.length;
                    setActiveCardIndex((i) => (i + 1) % len);
                    setActiveCardFlipped(false);
                  }}
                  className="flashcard-know inline-flex h-11 items-center gap-1.5 rounded-xl bg-[#e9f7ef] px-5 text-xs font-extrabold text-[#287451] transition hover:bg-[#d8f2e3]"
                >
                  <CheckCircle2 className="size-4" /> Got it
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (!current.output || !("cards" in current.output)) return;
                    const len = current.output.cards.length;
                    setCardSlideDir("next");
                    setActiveCardIndex((i) => (i + 1) % len);
                    setActiveCardFlipped(false);
                  }}
                  className="flashcard-nav inline-flex h-11 items-center gap-1.5 rounded-xl border border-[#e9e5ef] bg-white px-4 text-xs font-bold text-[#3d3650] transition hover:bg-[#faf9fe]"
                >
                  Next <ChevronRight className="size-4" />
                </button>
              </div>

              <div className="pt-2 text-center">
                <button
                  type="button"
                  onClick={() => {
                    setActiveCardIndex(0);
                    setActiveCardFlipped(false);
                    setActiveCardsMastered(0);
                  }}
                  className="inline-flex items-center gap-1.5 text-[10px] font-bold text-[#868093] hover:text-[#17132d]"
                >
                  <RotateCcw className="size-3" /> Restart deck from beginning
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  </div>;
}

function QuizReadyCard({
  generation,
  quizMode,
  setQuizMode,
  timedDurationMinutes,
  setTimedDurationMinutes,
  onStartQuiz,
  onGoToQuizzes,
}: {
  generation: Generation;
  quizMode: "practice" | "test";
  setQuizMode: (mode: "practice" | "test") => void;
  timedDurationMinutes: number;
  setTimedDurationMinutes: (minutes: number) => void;
  onStartQuiz: () => void;
  onGoToQuizzes?: () => void;
}) {
  const [shareBusy, setShareBusy] = useState(false);
  const [shareUrl, setShareUrl] = useState("");
  const [shareError, setShareError] = useState("");
  const [shareCopied, setShareCopied] = useState(false);

  async function shareQuiz() {
    setShareBusy(true);
    setShareError("");
    setShareCopied(false);
    try {
      const res = await fetch("/api/quiz-share", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ generationId: generation.id }),
      });
      const data = (await res.json().catch(() => null)) as {
        url?: string;
        title?: string;
        topic?: string;
        course?: string;
        error?: string;
        setupRequired?: boolean;
      } | null;
      if (!res.ok || !data?.url) {
        throw new Error(data?.error || "Could not create share link.");
      }
      setShareUrl(data.url);
      const quizTitle =
        data.title ||
        (generation.output && "title" in generation.output && typeof generation.output.title === "string"
          ? generation.output.title
          : "Practice Quiz");
      const detail = [data.topic, data.course].filter(Boolean).join(" · ");
      const result = await shareLink({
        url: data.url,
        title: `Try out this quiz: ${data.title || quizTitle}`,
        text: detail
          ? `Try out this quiz on StudyStation — ${detail}`
          : `Try out this quiz on StudyStation: ${data.title || quizTitle}`,
      });
      if (result === "copied" || result === "shared") {
        setShareCopied(true);
      }
    } catch (err) {
      setShareError(err instanceof Error ? err.message : "Could not share quiz.");
    } finally {
      setShareBusy(false);
    }
  }

  const output = generation.output;
  if (!output || !("questions" in output)) return null;

  const count = output.questions.length;
  const difficulty = generation.input_metadata?.difficulty || "standard";
  const questionType = generation.input_metadata?.questionType || "multiple_choice";
  const formatLabel =
    questionType === "true_false"
      ? "True / False"
      : questionType === "fill_in"
        ? "Fill-in-the-blanks"
        : questionType === "short_answer"
          ? "Short Answer"
          : questionType === "mixed"
            ? "Mixed Types"
            : "Multiple Choice";

  return (
    <div className="mt-3 overflow-hidden rounded-2xl border border-[#dcd4f5] bg-gradient-to-br from-[#faf8ff] via-[#f7f5ff] to-[#f0ebff] p-5 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#a3e4c4] bg-[#e9f7ef] px-2.5 py-1 text-[9px] font-black uppercase tracking-wide text-[#287451]">
          <span className="size-1.5 animate-pulse rounded-full bg-[#287451]" />
          Ready to Practice
        </span>
        <span className="rounded-md border border-[#ded5f8] bg-white px-2 py-0.5 text-[8px] font-bold text-[#7259e8]">
          Practice Quiz
        </span>
      </div>

      <h4 className="mt-3 text-sm font-black leading-snug text-[#17132d]">
        {output.title || generation.input_metadata?.lectureTitle || "Practice Quiz"}
      </h4>

      <div className="mt-3 flex flex-wrap gap-1.5 text-[9px] font-extrabold text-[#5a5268]">
        <span className="rounded-lg border border-[#ece7f4] bg-white px-2.5 py-1 shadow-xs">
          {count} {count === 1 ? "question" : "questions"}
        </span>
        <span className="rounded-lg border border-[#ece7f4] bg-white px-2.5 py-1 capitalize shadow-xs">
          {difficulty}
        </span>
        <span className="rounded-lg border border-[#ece7f4] bg-white px-2.5 py-1 shadow-xs">
          {formatLabel}
        </span>
      </div>

      {/* Mode Selector */}
      <div className="mt-3.5 rounded-xl border border-[#e2dcf2] bg-white/80 p-1">
        <p className="px-2 pt-1 text-[8px] font-black uppercase tracking-wider text-[#8a8496]">Select Mode</p>
        <div className="mt-1 grid grid-cols-2 gap-1 text-[10px] font-extrabold">
          <button
            type="button"
            onClick={() => setQuizMode("practice")}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 transition ${
              quizMode === "practice"
                ? "bg-[#7259e8] text-white shadow-xs"
                : "text-[#5d566d] hover:bg-[#faf9fd]"
            }`}
          >
            <BookOpen className="size-3" /> Practice (Untimed)
          </button>
          <button
            type="button"
            onClick={() => setQuizMode("test")}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 transition ${
              quizMode === "test"
                ? "bg-[#7259e8] text-white shadow-xs"
                : "text-[#5d566d] hover:bg-[#faf9fd]"
            }`}
          >
            <Clock className="size-3" /> Timed Test ⏱️
          </button>
        </div>
      </div>

      {quizMode === "test" && (
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          <span className="text-[9px] font-black uppercase tracking-wider text-[#8a8496]">Duration:</span>
          {[5, 10, 15, 20, 30, 45].map((mins) => (
            <button
              key={mins}
              type="button"
              onClick={() => setTimedDurationMinutes(mins)}
              className={`rounded-lg px-2 py-0.5 text-[10px] font-black transition ${
                timedDurationMinutes === mins
                  ? "bg-[#7259e8] text-white"
                  : "border border-[#e2dcf2] bg-white text-[#5d566d] hover:bg-[#faf9fd]"
              }`}
            >
              {mins}m
            </button>
          ))}
        </div>
      )}

      <p className="mt-3 text-[10px] leading-relaxed text-[#756f82]">
        {quizMode === "test"
          ? `${timedDurationMinutes}-minute timed exam with live countdown clock. Answers are submitted and scored after the test.`
          : "Untimed practice mode: review answers and explanations as you go at your own pace."}
      </p>

      <div className="mt-4 space-y-2">
        <button
          type="button"
          onClick={onStartQuiz}
          className="flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[#7259e8] text-xs font-black text-white shadow-sm transition hover:bg-[#8069ed]"
        >
          {quizMode === "test" ? (
            <><Clock className="size-3.5" /> Start Timed Test</>
          ) : (
            <><Play className="size-3.5 fill-current" /> Start Practice Quiz</>
          )}
        </button>

        <button
          type="button"
          disabled={shareBusy}
          onClick={() => void shareQuiz()}
          className="flex h-9 w-full items-center justify-center gap-1.5 rounded-xl border border-[#dcd5f0] bg-white text-[10px] font-extrabold text-[#5d566d] transition hover:bg-[#faf9fd] disabled:opacity-60"
        >
          {shareBusy ? (
            <><LoaderCircle className="size-3 animate-spin" /> Creating link…</>
          ) : (
            <><Share2 className="size-3" /> Share quiz</>
          )}
        </button>

        {shareUrl && (
          <div className="rounded-xl border border-[#dcd4f5] bg-[#faf8ff] p-2.5">
            <p className="text-[9px] font-bold text-[#5e47c4]">
              {shareCopied ? "Link ready — pick an app or copy below." : "Share this link:"}
            </p>
            <p className="mt-1 break-all text-[10px] font-semibold text-[#453f52]">{shareUrl}</p>
          </div>
        )}
        {shareError && (
          <p className="text-[10px] font-semibold text-[#b4413c]">{shareError}</p>
        )}

        {onGoToQuizzes && (
          <button
            type="button"
            onClick={onGoToQuizzes}
            className="flex h-9 w-full items-center justify-center gap-1.5 rounded-xl border border-[#dcd5f0] bg-white text-[10px] font-extrabold text-[#5d566d] transition hover:bg-[#faf9fd]"
          >
            Go to Quizzes Library <ArrowRight className="size-3" />
          </button>
        )}
      </div>
    </div>
  );
}

function FlashcardsReadyCard({
  generation,
  onStartFlashcards,
  onGoToFlashcards,
}: {
  generation: Generation;
  onStartFlashcards: () => void;
  onGoToFlashcards?: () => void;
}) {
  const output = generation.output;
  if (!output || !("cards" in output)) return null;

  const count = output.cards.length;

  return (
    <div className="mt-3 overflow-hidden rounded-2xl border border-[#dcd4f5] bg-gradient-to-br from-[#faf8ff] via-[#f7f5ff] to-[#f0ebff] p-5 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#a3e4c4] bg-[#e9f7ef] px-2.5 py-1 text-[9px] font-black uppercase tracking-wide text-[#287451]">
          <span className="size-1.5 animate-pulse rounded-full bg-[#287451]" />
          Deck Ready
        </span>
        <span className="rounded-md border border-[#ded5f8] bg-white px-2 py-0.5 text-[8px] font-bold text-[#7259e8]">
          Flashcard Deck
        </span>
      </div>

      <h4 className="mt-3 text-sm font-black leading-snug text-[#17132d]">
        {generation.input_metadata?.lectureTitle ? `${generation.input_metadata.lectureTitle} — Flashcards` : "Study Flashcards"}
      </h4>

      <div className="mt-3 flex flex-wrap gap-1.5 text-[9px] font-extrabold text-[#5a5268]">
        <span className="rounded-lg border border-[#ece7f4] bg-white px-2.5 py-1 shadow-xs">
          {count} {count === 1 ? "card" : "cards"}
        </span>
        <span className="rounded-lg border border-[#ece7f4] bg-white px-2.5 py-1 shadow-xs">
          Active Recall
        </span>
        <span className="rounded-lg border border-[#ece7f4] bg-white px-2.5 py-1 shadow-xs">
          Direct Answers
        </span>
      </div>

      <p className="mt-3 text-[10px] leading-relaxed text-[#756f82]">
        Your active-recall flashcard deck is generated and ready. Practice flipping the cards to lock in key terms and direct definitions.
      </p>

      <div className="mt-4 space-y-2">
        <button
          type="button"
          onClick={onStartFlashcards}
          className="flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[#7259e8] text-xs font-black text-white shadow-sm transition hover:bg-[#8069ed]"
        >
          <Layers3 className="size-3.5" /> Study Flashcards Now
        </button>

        {onGoToFlashcards && (
          <button
            type="button"
            onClick={onGoToFlashcards}
            className="flex h-9 w-full items-center justify-center gap-1.5 rounded-xl border border-[#dcd5f0] bg-white text-[10px] font-extrabold text-[#5d566d] transition hover:bg-[#faf9fd]"
          >
            Go to Flashcards Library <ArrowRight className="size-3" />
          </button>
        )}
      </div>
    </div>
  );
}

function DocumentReadyCard({
  generation,
  onPreview,
}: {
  generation: Generation;
  onPreview: () => void;
}) {
  const output = generation.output;
  if (!output) return null;

  const action = generation.input_metadata?.action || "summary";
  const actionLabel = actionLabels[action] || "Study Document";
  const title = output && "title" in output && typeof output.title === "string"
    ? output.title
    : (generation.input_metadata?.lectureTitle ? `${generation.input_metadata.lectureTitle} — ${actionLabel}` : actionLabel);

  const isSections = "sections" in output;
  const sectionCount = isSections ? output.sections.length : 0;
  const keyTermsCount = isSections ? output.keyTerms.length : 0;

  return (
    <div className="mt-3 overflow-hidden rounded-2xl border border-[#dcd4f5] bg-gradient-to-br from-[#faf8ff] via-[#f7f5ff] to-[#f0ebff] p-5 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#a3e4c4] bg-[#e9f7ef] px-2.5 py-1 text-[9px] font-black uppercase tracking-wide text-[#287451]">
          <span className="size-1.5 animate-pulse rounded-full bg-[#287451]" />
          Document Ready
        </span>
        <span className="rounded-md border border-[#ded5f8] bg-white px-2 py-0.5 text-[8px] font-bold text-[#7259e8]">
          {actionLabel}
        </span>
      </div>

      <h4 className="mt-3 text-sm font-black leading-snug text-[#17132d]">
        {title}
      </h4>

      <div className="mt-3 flex flex-wrap gap-1.5 text-[9px] font-extrabold text-[#5a5268]">
        {sectionCount > 0 && (
          <span className="rounded-lg border border-[#ece7f4] bg-white px-2.5 py-1 shadow-xs">
            {sectionCount} {sectionCount === 1 ? "section" : "sections"}
          </span>
        )}
        {keyTermsCount > 0 && (
          <span className="rounded-lg border border-[#ece7f4] bg-white px-2.5 py-1 shadow-xs">
            {keyTermsCount} key terms
          </span>
        )}
        <span className="rounded-lg border border-[#ece7f4] bg-white px-2.5 py-1 capitalize shadow-xs">
          {generation.input_metadata?.difficulty || "standard"}
        </span>
      </div>

      <p className="mt-3 text-[10px] leading-relaxed text-[#756f82]">
        Your {actionLabel.toLowerCase()} has been synthesized with concrete academic rigor and is ready to preview.
      </p>

      <div className="mt-4">
        <button
          type="button"
          onClick={onPreview}
          className="flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[#7259e8] text-xs font-black text-white shadow-sm transition hover:bg-[#8069ed]"
        >
          <BookOpen className="size-3.5" /> Read Full Document
        </button>
      </div>
    </div>
  );
}

function OutputView({ generation, answers, setAnswers, showQuizResults, setShowQuizResults, revealedCards, setRevealedCards, quizScore, fullscreen = false, quizMode = "practice" }: {
  generation: Generation;
  answers: Record<number, number | string>;
  setAnswers: (value: Record<number, number | string>) => void;
  showQuizResults: boolean;
  setShowQuizResults: (value: boolean) => void;
  revealedCards: Record<number, boolean>;
  setRevealedCards: (value: Record<number, boolean>) => void;
  quizScore: number;
  fullscreen?: boolean;
  quizMode?: "practice" | "test";
}) {
  const [attemptSaving, setAttemptSaving] = useState(false);
  const [attemptMessage, setAttemptMessage] = useState("");
  const [attemptError, setAttemptError] = useState("");
  const [checkedWritten, setCheckedWritten] = useState<Record<number, boolean>>({});
  const output = generation.output;
  async function saveQuizAttempt(
    generationId: string,
    questionList: Array<{ question: string; choices: string[]; correctIndex: number; explanation: string; type?: "multiple_choice" | "true_false" | "fill_in" | "short_answer"; sampleAnswer?: string; keyPoints?: string[] }>,
    selectedAnswers: Record<number, number | string>,
    setResultsVisible: (value: boolean) => void,
    setSaving: (value: boolean) => void,
    setMessage: (value: string) => void,
    setError: (value: string) => void,
  ) {
    const answersToSave = questionList.map((_, index) => selectedAnswers[index]);
    if (answersToSave.some((answer, idx) => !isQuestionAnswered(answer, questionList[idx]))) {
      setMessage("");
      setError("Answer every question before saving your attempt.");
      return;
    }
    setResultsVisible(true);
    setSaving(true);
    setMessage("");
    setError("");
    try {
      const response = await fetch(`/api/study-lab/${generationId}/attempt`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answers: answersToSave }),
      });
      const data = await response.json().catch(() => null) as { error?: string; attempt?: { score: number; total: number } } | null;
      if (!response.ok || !data?.attempt) throw new Error(data?.error ?? "The quiz score could not be saved.");
      setMessage(`Saved to your progress: ${data.attempt.score} / ${data.attempt.total}.`);
    } catch (error) {
      setError(error instanceof Error ? error.message : "The quiz score could not be saved.");
    } finally {
      setSaving(false);
    }
  }
  if (!output) return <p className="mt-4 text-xs text-[#8a8494]">No completed output is available.</p>;

  if ("cards" in output) return (
    <div className="mt-3 space-y-2.5">
      {output.cards.map((card, index) => (
        <div key={`${index}-${card.front}`} className="flashcard-3d-scene">
          <button
            type="button"
            onClick={() => setRevealedCards({ ...revealedCards, [index]: !revealedCards[index] })}
            className={`flashcard-3d-inner ${revealedCards[index] ? "is-flipped" : ""}`}
          >
            <div className="flashcard-3d-face rounded-xl p-3 text-left">
              <span className="flashcard-chip inline-block rounded-full px-2 py-0.5 text-[8px] font-black uppercase tracking-wide">
                CARD {index + 1} · TAP TO FLIP
              </span>
              <span className="flashcard-text mt-1.5 block text-[11px] font-semibold leading-4">
                {card.front}
              </span>
            </div>
            <div className="flashcard-3d-face flashcard-3d-back rounded-xl p-3 text-left">
              <span className="inline-block rounded-full bg-[#7259e8] px-2 py-0.5 text-[8px] font-black uppercase tracking-wide text-white">
                ANSWER
              </span>
              <span className="flashcard-text mt-1.5 block text-[11px] font-semibold leading-4">
                {cleanFlashcardText(card.back)}
              </span>
            </div>
          </button>
        </div>
      ))}
    </div>
  );

  if ("questions" in output) {
    const letters = ["A", "B", "C", "D", "E", "F"];
    const totalAnswered = output.questions.filter((q, idx) => isQuestionAnswered(answers[idx], q)).length;
    const percent = output.questions.length > 0 ? Math.round((quizScore / output.questions.length) * 100) : 0;

    return (
      <div className="mt-3 space-y-4">
        {/* Progress & Score Bar */}
        <div className={`flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#f7f5ff] ${fullscreen ? "p-4 text-sm" : "p-3 text-[11px]"}`}>
          <div className="flex items-center gap-2">
            <span className="font-extrabold text-[#17132d]">{output.questions.length} questions</span>
            <span className="text-[#8e879a]">·</span>
            <span className="text-[#655d73]">
              {totalAnswered} of {output.questions.length} answered
            </span>
          </div>
          {showQuizResults && (
            <span className={`rounded-full px-3 py-1 ${fullscreen ? "text-xs sm:text-sm" : "text-[10px]"} font-black ${percent >= 70 ? "bg-[#e9f7ef] text-[#287451]" : "bg-[#fff1ef] text-[#a44e48]"}`}>
              Score: {quizScore} / {output.questions.length} ({percent}%)
            </span>
          )}
        </div>

        {/* Questions */}
        {output.questions.map((item, index) => {
          const qType = item.type || (item.choices.length === 0 && item.sampleAnswer ? "short_answer" : item.choices.length === 2 && item.choices[0].toLowerCase() === "true" ? "true_false" : /__+/.test(item.question) ? "fill_in" : "multiple_choice");
          const isShortAnswer = qType === "short_answer";
          const answered = isQuestionAnswered(answers[index], item);
          const isCorrect = isQuestionCorrect(answers[index], item);
          const showQuestionFeedback = isShortAnswer
            ? showQuizResults || (quizMode === "practice" && Boolean(checkedWritten[index]))
            : showQuizResults || (quizMode === "practice" && answers[index] !== undefined);

          return (
            <fieldset
              key={`${index}-${item.question.slice(0, 30)}`}
              className={`rounded-2xl border ${fullscreen ? "p-5 sm:p-6" : "p-4"} transition ${
                showQuestionFeedback
                  ? isCorrect
                    ? "border-[#a7e8c7] bg-[#f9fdfa]"
                    : "border-[#f7c2be] bg-[#fffbfb]"
                  : answered
                    ? "border-[#c8bef6] bg-white"
                    : "border-[#ebe7f0] bg-white"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <legend className={`px-1 ${fullscreen ? "text-base sm:text-lg leading-relaxed" : "text-[11px] leading-5"} font-black text-[#17132d]`}>
                  <span className="mr-1.5 inline-block text-[#7259e8]">Q{index + 1}.</span>
                  {item.question}
                </legend>
                <span className="shrink-0">
                  {qType === "true_false" ? (
                    <span className="rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[8px] font-black uppercase tracking-wide text-emerald-700">True / False</span>
                  ) : qType === "fill_in" ? (
                    <span className="rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[8px] font-black uppercase tracking-wide text-amber-700">Fill in blank</span>
                  ) : isShortAnswer ? (
                    <span className="rounded-md border border-sky-200 bg-sky-50 px-2 py-0.5 text-[8px] font-black uppercase tracking-wide text-sky-700">Short Answer</span>
                  ) : (
                    <span className="rounded-md border border-[#e2daf8] bg-[#f4f1ff] px-2 py-0.5 text-[8px] font-black uppercase tracking-wide text-[#7259e8]">Multiple Choice</span>
                  )}
                </span>
              </div>

              {isShortAnswer ? (
                <ShortAnswerQuestion
                  item={item}
                  value={typeof answers[index] === "string" ? (answers[index] as string) : ""}
                  onChange={(nextVal) => {
                    setAnswers({ ...answers, [index]: nextVal });
                    setCheckedWritten((prev) => ({ ...prev, [index]: false }));
                    setShowQuizResults(false);
                    setAttemptMessage("");
                    setAttemptError("");
                  }}
                  showFeedback={showQuestionFeedback}
                  canCheck={quizMode === "practice" && !showQuizResults}
                  onCheck={() => setCheckedWritten((prev) => ({ ...prev, [index]: true }))}
                  fullscreen={fullscreen}
                />
              ) : (
                <>
                  {/* Choices rendering */}
                  <div className={`mt-3 ${qType === "true_false" ? "grid grid-cols-2 gap-2.5" : "space-y-2.5"}`}>
                    {item.choices.map((choice, choiceIndex) => {
                      const isSelected = answers[index] === choiceIndex;
                      const isChoiceCorrect = choiceIndex === item.correctIndex;
                      const letter = letters[choiceIndex] || String(choiceIndex + 1);

                      const showFeedback =
                        showQuizResults || (quizMode === "practice" && answers[index] !== undefined);

                      let choiceClass = "border-[#ece8f2] bg-white hover:border-[#cfc6f4] hover:bg-[#faf9fe]";
                      if (showFeedback) {
                        if (isChoiceCorrect) {
                          choiceClass = "border-[#83dcaf] bg-[#eefaf3] text-[#1c6643] font-bold shadow-sm";
                        } else if (isSelected && !isChoiceCorrect) {
                          choiceClass = "border-[#f5b8b5] bg-[#fff2f1] text-[#9c3833] line-through";
                        } else {
                          choiceClass = "border-[#f0ecf5] bg-white opacity-60";
                        }
                      } else if (isSelected) {
                        choiceClass = "border-[#8e78ea] bg-[#f4f1ff] text-[#17132d] font-bold shadow-sm";
                      }

                      return (
                        <label
                          key={`${choiceIndex}-${choice}`}
                          className={`flex cursor-pointer items-start gap-3 rounded-xl border ${fullscreen ? "p-3.5 sm:p-4 text-sm sm:text-[15px] leading-6" : "p-2.5 text-[10px] leading-4"} transition ${choiceClass}`}
                        >
                          <input
                            type="radio"
                            name={`question-${index}`}
                            checked={isSelected}
                            onChange={() => {
                              setAnswers({ ...answers, [index]: choiceIndex });
                              setShowQuizResults(false);
                              setAttemptMessage("");
                              setAttemptError("");
                            }}
                            className={`${fullscreen ? "mt-1 size-4" : "mt-0.5 size-3.5"} shrink-0 accent-[#7259e8]`}
                          />
                          <span className="min-w-0 flex-1">
                            {qType !== "true_false" && <b className="mr-1.5 text-[#7259e8]">{letter}.</b>}
                            {choice}
                          </span>
                        </label>
                      );
                    })}
                  </div>

                  {/* Explanation callout — instant in practice mode */}
                  {(showQuizResults || (quizMode === "practice" && answers[index] !== undefined)) && (
                    <div className={`mt-3 rounded-xl border border-[#e8e4f2] bg-[#fcfbfe] ${fullscreen ? "p-4 text-sm leading-relaxed" : "p-3 text-[10px] leading-relaxed"}`}>
                      <div className="flex items-center gap-1.5 font-black">
                        {isCorrect ? (
                          <span className="flex items-center gap-1 text-[#287451]">
                            <Check className="size-3.5" /> Correct!
                          </span>
                        ) : (
                          <span className="flex items-center gap-1 text-[#a44e48]">
                            <X className="size-3.5" /> Correct answer: {item.choices[item.correctIndex]}
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-[#655e72]">{item.explanation}</p>
                    </div>
                  )}
                </>
              )}
            </fieldset>
          );
        })}

        {attemptError && <p role="alert" className="rounded-xl bg-[#fff1ef] p-3 text-[10px] font-semibold text-[#a44e48]">{attemptError}</p>}
        {attemptMessage && <p role="status" className="rounded-xl bg-[#e9f7ef] p-3 text-[10px] font-semibold text-[#287451]">{attemptMessage}</p>}

        <button
          type="button"
          disabled={attemptSaving}
          onClick={() => void saveQuizAttempt(generation.id, output.questions, answers, setShowQuizResults, setAttemptSaving, setAttemptMessage, setAttemptError)}
          className={`flex w-full items-center justify-center gap-2 rounded-xl bg-[#17132d] ${fullscreen ? "py-3.5 text-sm" : "py-3 text-xs"} font-black text-white shadow-sm transition hover:bg-[#28214d] disabled:opacity-60`}
        >
          {attemptSaving ? (
            <><LoaderCircle className="size-4 animate-spin" /> Saving score…</>
          ) : showQuizResults ? (
            "Save another attempt"
          ) : (
            quizMode === "practice"
              ? `Save progress (${totalAnswered}/${output.questions.length})`
              : `Check answers (${totalAnswered}/${output.questions.length}) & save attempt`
          )}
        </button>
      </div>
    );
  }

  if ("sections" in output) return <div className="mt-3 space-y-4"><p className={`whitespace-pre-wrap ${fullscreen ? "text-[15px] sm:text-base leading-relaxed" : "text-[10px] leading-5"} text-[#453f52]`}>{output.summary}</p>{output.sections.map((section, sIdx) => <div key={`${sIdx}-${section.heading}`} className={fullscreen ? "rounded-2xl border border-[#ebe7f2] bg-[#faf9fd] p-5" : ""}><h4 className={`${fullscreen ? "text-base sm:text-lg" : "text-[10px]"} font-extrabold text-[#17132d]`}>{section.heading}</h4><p className={`mt-1.5 whitespace-pre-wrap ${fullscreen ? "text-sm sm:text-[15px] leading-relaxed" : "text-[9px] leading-4"} text-[#5d566b]`}>{section.body}</p></div>)}{output.keyTerms.length > 0 && <div><h4 className={`${fullscreen ? "text-base" : "text-[10px]"} font-extrabold text-[#17132d]`}>Key terms</h4><ul className="mt-2 space-y-1.5">{output.keyTerms.map((term, tIdx) => <li key={`${tIdx}-${term.term}`} className={`${fullscreen ? "text-sm sm:text-[15px] leading-relaxed" : "text-[9px] leading-4"}`}><b className="text-[#17132d]">{term.term}:</b> <span className="text-[#5d566b]">{term.definition}</span></li>)}</ul></div>}<div className="rounded-xl bg-[#f7f5ff] p-4"><h4 className={`${fullscreen ? "text-base" : "text-[10px]"} font-extrabold text-[#17132d]`}>Revision checklist</h4><ul className="mt-2 space-y-1.5">{output.revisionChecklist.map((item, cIdx) => <li key={`${cIdx}-${item}`} className={`flex gap-2 ${fullscreen ? "text-sm sm:text-[15px] leading-relaxed" : "text-[9px] leading-4"} text-[#524a63]`}><span>•</span>{item}</li>)}</ul></div></div>;

  return <div className="mt-3"><p className={`whitespace-pre-wrap ${fullscreen ? "text-[15px] sm:text-base leading-relaxed" : "text-[10px] leading-5"} text-[#453f52]`}>{output.answer}</p><ul className="mt-3 space-y-2">{output.keyPoints.map((point) => <li key={point} className={`flex gap-2 ${fullscreen ? "text-sm sm:text-[15px] leading-relaxed" : "text-[9px] leading-4"} text-[#5d566b]`}><span className="font-black text-[#7259e8]">•</span>{point}</li>)}</ul><p className={`mt-4 flex items-center gap-1.5 ${fullscreen ? "text-xs" : "text-[8px]"} font-semibold text-[#9a94a3]`}><Sparkles className="size-3.5" /> Based on the selected lecture transcript.</p></div>;
}

