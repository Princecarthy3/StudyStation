"use client";

import { brandLogoSrc } from "@/lib/seasonal-brand";
import {
  ChristmasFairyLights,
  SnowToggleButton,
  WorkspaceChristmasSnow,
} from "@/components/festive-christmas";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Image from "next/image";
import {
  ArrowLeft,
  ArrowRight,
  AudioLines,
  Bell,
  BookMarked,
  BookOpen,
  Bot,
  BrainCircuit,
  CalendarDays,
  CalendarPlus,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  CircleHelp,
  Clock3,
  CloudUpload,
  Copy,
  Download,
  FileAudio,
  FileDown,
  FileText,
  Film,
  Flame,
  GraduationCap,
  Headphones,
  HelpCircle,
  Home,
  Layers3,
  LayoutDashboard,
  Library,
  Link2,
  ListChecks,
  LoaderCircle,
  Maximize2,
  MapPin,
  Menu,
  MessageSquareText,
  Mic,
  Mic2,
  MicOff,
  MoreHorizontal,
  NotebookTabs,
  PanelLeftClose,
  Paperclip,
  Pause,
  Play,
  Plus,
  Radio,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  SlidersHorizontal,
  Sparkles,
  Square,
  Star,
  Target,
  TimerReset,
  Trash2,
  Moon,
  Upload,
  Sun,
  UserRound,
  UsersRound,
  WandSparkles,
  X,
  Zap,
} from "lucide-react";
import { Brand } from "@/components/brand";
import { isVideoGenerationEnabled } from "@/lib/video-feature";
import { SleekLoader } from "@/components/sleek-loader";
import { PdfPageViewer } from "@/components/pdf-page-viewer";
import { ProfileSettings } from "@/components/profile-settings";
import { useTheme } from "@/components/theme-provider";
import { useInstallApp, usePromptInstallAfterLogin } from "@/components/install-app";
import { NetworkStatusBanner, PullToRefresh } from "@/components/network-and-refresh";
import {
  LectureStudio,
  Stage6Courses,
  Stage6Dashboard,
  OrganizedNotesDisplay,
  formatNoteMarkdown,
  type OrganizedNoteData,
  type Stage6DashboardData,
  type Stage6Lecture,
  type Stage6Course,
} from "@/components/stage6-workspace";
import { AiStudyLab } from "@/components/ai-study-lab";
import { VideoStudio } from "@/components/video-studio";
import { StudyGroups } from "@/components/study-groups";
import type { PlannerData } from "@/components/study-planner";
import { StudyCalendar } from "@/components/study-calendar";
import { QuizProgressView } from "@/components/quiz-progress";
import { GeneratedFlashcardsLibrary } from "@/components/study-material-libraries";
import { createClient as createSupabaseBrowserClient } from "@/lib/supabase/client";
import { AudioPlayer } from "@/components/audio-player"
import { UsageTracker } from "@/components/usage-tracker";
import { LectureCaptureModal } from "@/components/lecture-capture-modal";
import { ReviewModal } from "@/components/review-section";
import { AppTour } from "@/components/app-tour";
import { exportNoteToPdf } from "@/lib/pdf-export";
import { BackgroundRecordingManager } from "@/lib/background-recording";
import { RecordingJournal, type RecordingSessionMeta } from "@/lib/recording-recovery";
import { WindowsCompanionClient } from "@/lib/windows-companion-client";

type View =
  | "dashboard"
  | "courses"
  | "lectures"
  | "notes"
  | "flashcards"
  | "quizzes"
  | "planner"
  | "study-lab"
  | "video-studio"
  | "study-groups"
  | "assistant"
  | "profile";

type AppNotification = { id: string; type: string; title: string; body: string; action_url?: string | null; read_at: string | null; created_at: string };

type Modal = "capture" | "flashcards" | "note" | null;
type SourceTab = "record" | "upload";
type ChatMessage = {
  role: "user" | "assistant";
  content: string;
  citation?: string;
  images?: string[];
  attachments?: string[];
};
type StoredChatThread = {
  id: string;
  title: string;
  updatedAt: string;
  messages: ChatMessage[];
};

const AI_CHATS_KEY = "studystation_ai_chat_threads_v1";

function loadStoredChatThreads(): StoredChatThread[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(AI_CHATS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as StoredChatThread[];
    return Array.isArray(parsed) ? parsed.slice(0, 40) : [];
  } catch {
    return [];
  }
}

function saveStoredChatThreads(threads: StoredChatThread[]) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(AI_CHATS_KEY, JSON.stringify(threads.slice(0, 40)));
  } catch {
    /* quota */
  }
}

function welcomeChatMessage(name: string): ChatMessage {
  return {
    role: "assistant",
    content: `Hi ${name} — I'm StudyStation, your personal AI university tutor grounded in your courses and lecture materials. What concept, lecture, or problem can I help you understand today?`,
  };
}

type SpeechRecognitionResult = { isFinal: boolean; 0: { transcript: string } };
type SpeechRecognitionEvent = { resultIndex: number; results: ArrayLike<SpeechRecognitionResult> };
type SpeechRecognitionErrorEvent = { error: string };
type SpeechRecognitionLike = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEvent) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};
type SpeechRecognitionWindow = Window & {
  SpeechRecognition?: new () => SpeechRecognitionLike;
  webkitSpeechRecognition?: new () => SpeechRecognitionLike;
};

const navItems: Array<{ id: View; label: string; icon: typeof Home; section?: string }> = [
  { id: "dashboard", label: "Overview", icon: LayoutDashboard },
  { id: "courses", label: "My courses", icon: BookOpen },
  { id: "notes", label: "Notes library", icon: NotebookTabs },
  { id: "flashcards", label: "Flashcards", icon: Layers3, section: "STUDY TOOLS" },
  { id: "quizzes", label: "Practice quizzes", icon: CircleHelp },
  { id: "study-lab", label: "AI Study Lab", icon: Sparkles },
  { id: "video-studio", label: "Video Studio", icon: Film },
  { id: "study-groups", label: "Study groups", icon: UsersRound },
  { id: "planner", label: "Study planner", icon: CalendarDays, section: "ORGANIZE" },
  { id: "assistant", label: "Ask StudyStation", icon: Bot },
  { id: "profile", label: "Profile & settings", icon: UserRound, section: "ACCOUNT" },
];

function TitleBlock({ eyebrow, title, copy }: { eyebrow?: string; title: string; copy?: string }) {
  return (
    <div>
      {eyebrow && <p className="text-[10px] font-black uppercase tracking-[.15em] text-[#7259e8]">{eyebrow}</p>}
      <h1 className="mt-1 text-[25px] font-black tracking-[-1.1px] text-[#17132d] sm:text-[29px]">{title}</h1>
      {copy && <p className="mt-1.5 text-[12px] leading-5 text-[#7d7789] sm:text-[13px]">{copy}</p>}
    </div>
  );
}

function EmptySearch({ query }: { query: string }) {
  return (
    <div className="rounded-[24px] border border-dashed border-[#dcd6e8] bg-white/70 p-12 text-center backdrop-blur-md">
      <Search className="mx-auto size-7 text-[#b4aebb]" />
      <p className="mt-4 text-sm font-extrabold text-[#28213f]">No results for “{query}”</p>
      <p className="mt-1 text-xs text-[#8a8494]">Try another keyword, course code, or lecture title.</p>
    </div>
  );
}


/** Cap live-recording bitrate so typical lectures stay under transcription size limits. */
const LIVE_RECORDING_BITS_PER_SECOND = 48_000;
/** ~7 minutes of 16 kHz mono 16-bit WAV stays under Groq's 25 MB limit. */
const TRANSCRIBE_CHUNK_SECONDS = 7 * 60;
const TRANSCRIBE_TARGET_RATE = 16_000;

function encodePcmToWav(samples: Float32Array, sampleRate: number): Blob {
  const numChannels = 1;
  const bitsPerSample = 16;
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const byteRate = sampleRate * blockAlign;
  const dataSize = samples.length * blockAlign;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);
  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i += 1) view.setUint8(offset + i, str.charCodeAt(i));
  };
  writeStr(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  writeStr(36, "data");
  view.setUint32(40, dataSize, true);
  let offset = 44;
  for (let i = 0; i < samples.length; i += 1) {
    const sample = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
    offset += 2;
  }
  return new Blob([buffer], { type: "audio/wav" });
}

async function decodeBlobToMonoPcm(blob: Blob): Promise<{ pcm: Float32Array; sampleRate: number }> {
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) throw new Error("AudioContext unavailable");
  const arrayBuffer = await blob.arrayBuffer();
  const decodeCtx = new AudioCtx();
  try {
    const decoded = await decodeCtx.decodeAudioData(arrayBuffer.slice(0));
    const ratio = decoded.sampleRate / TRANSCRIBE_TARGET_RATE;
    const newLen = Math.max(1, Math.floor(decoded.length / ratio));
    const pcm = new Float32Array(newLen);
    const channels = decoded.numberOfChannels;
    for (let i = 0; i < newLen; i += 1) {
      const srcIndex = Math.min(decoded.length - 1, Math.floor(i * ratio));
      let sum = 0;
      for (let c = 0; c < channels; c += 1) sum += decoded.getChannelData(c)[srcIndex] || 0;
      pcm[i] = sum / channels;
    }
    return { pcm, sampleRate: TRANSCRIBE_TARGET_RATE };
  } finally {
    await decodeCtx.close().catch(() => undefined);
  }
}

/**
 * Prepare lecture audio for transcription:
 * - Resample to mono 16 kHz WAV (Whisper-friendly, smaller)
 * - Split into ≤7-minute parts so each is under the ~25 MB provider limit
 * Supports lectures up to ~2 hours (and beyond) without server ffmpeg.
 */
async function prepareAudioForTranscription(blob: Blob): Promise<File[]> {
  // Small files that are already compact can go straight through.
  if (blob.size <= 18 * 1024 * 1024 && (blob.type.includes("wav") || blob.type.includes("mpeg") || blob.type.includes("mp3"))) {
    const ext = blob.type.includes("wav") ? "wav" : "mp3";
    return [new File([blob], `live-recording.${ext}`, { type: blob.type || `audio/${ext}` })];
  }

  try {
    const { pcm, sampleRate } = await decodeBlobToMonoPcm(blob);
    const samplesPerChunk = Math.floor(TRANSCRIBE_CHUNK_SECONDS * sampleRate);
    const files: File[] = [];
    for (let offset = 0, part = 0; offset < pcm.length; offset += samplesPerChunk, part += 1) {
      const slice = pcm.subarray(offset, Math.min(pcm.length, offset + samplesPerChunk));
      if (slice.length < sampleRate * 0.4) continue; // skip tiny trailing noise
      const wav = encodePcmToWav(slice, sampleRate);
      files.push(new File([wav], `lecture-part-${String(part).padStart(3, "0")}.wav`, { type: "audio/wav" }));
    }
    if (files.length) return files;
  } catch (error) {
    console.warn("Audio prepare/split failed, uploading original:", error);
  }

  const ext = blob.type.includes("wav") ? "wav" : blob.type.includes("mp4") || blob.type.includes("m4a") ? "m4a" : "webm";
  return [new File([blob], `live-recording.${ext}`, { type: blob.type || `audio/${ext}` })];
}

async function compressLectureAudioIfNeeded(blob: Blob, maxBytes = 22 * 1024 * 1024): Promise<File> {
  const parts = await prepareAudioForTranscription(blob);
  // Prefer a single file when under the limit; otherwise first part (caller should use prepareAudioForTranscription for multi-part).
  if (parts.length === 1) return parts[0];
  // Concatenate is not possible without exceeding limits — return first and log; multi-part path uses prepareAudioForTranscription.
  if (parts[0].size <= maxBytes) return parts[0];
  return parts[0];
}




export function AppShell({
  profile,
  dashboardData,
  plannerData,
}: {
  profile: {
    id?: string;
    fullName: string;
    email: string;
    programme: string;
    university: string;
    semester: string;
    timezone: string;
    avatarUrl: string | null;
    avatarPath: string;
    workspaceTourCompleted?: boolean;
    videoStudioEnabled?: boolean;
    isAdmin?: boolean;
  };
  dashboardData: Stage6DashboardData;
  plannerData: PlannerData;
}) {
  const router = useRouter();
  const params = useSearchParams();
  const [view, setView] = useState<View>("dashboard");
  const [selectedCourseId, setSelectedCourseId] = useState<string | null>(null);
  const [modal, setModal] = useState<Modal>(null);
  const [sourceTab, setSourceTab] = useState<SourceTab>("record");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [liveDashboard, setLiveDashboard] = useState(dashboardData);
  const [videoStudioEnabled, setVideoStudioEnabled] = useState(Boolean(profile.videoStudioEnabled));
  useEffect(() => {
    setLiveDashboard(dashboardData);
  }, [dashboardData]);
  useEffect(() => {
    setVideoStudioEnabled(Boolean(profile.videoStudioEnabled));
  }, [profile.videoStudioEnabled]);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const notifiedIds = useRef<Set<string> | null>(null);
  const notificationAudioRef = useRef<AudioContext | null>(null);
  const { theme, setTheme } = useTheme();
  const { openInstallInstructions } = useInstallApp();
  const [search, setSearch] = useState("");
  const [toast, setToast] = useState<{ message: string; tone?: "success" | "error" | "info" } | null>(null);
  const showToast = useCallback((message: string, tone: "success" | "error" | "info" = "success") => {
    setToast({ message, tone });
  }, []);
  const [isRecording, setIsRecording] = useState(false);
  const [isRecordingPaused, setIsRecordingPaused] = useState(false);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [liveTranscript, setLiveTranscript] = useState("");
  const [interimTranscript, setInterimTranscript] = useState("");
  const [captionStatus, setCaptionStatus] = useState("");
  const [processing, setProcessing] = useState(false);
  const [reviewModalOpen, setReviewModalOpen] = useState(false);
  const [autoOpenLectureId, setAutoOpenLectureId] = useState<string | null>(null);
  const [launchSplash, setLaunchSplash] = useState<"visible" | "fading" | "done">("visible");

  useEffect(() => {
    const fadeTimer = window.setTimeout(() => setLaunchSplash("fading"), 780);
    const doneTimer = window.setTimeout(() => setLaunchSplash("done"), 1150);
    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(doneTimer);
    };
  }, []);
  const [videoStudioFocusId, setVideoStudioFocusId] = useState<string | null>(null);
  const [studyLabInitialAction, setStudyLabInitialAction] = useState<"flashcards" | "quiz" | "simplify" | "video" | null>(null);
  const clearAutoOpenLecture = useCallback(() => setAutoOpenLectureId(null), []);

  // Active note selected from real lectures
  const [activeLectureNote, setActiveLectureNote] = useState<Stage6Lecture | null>(null);

  // Assistant Chat State
  const rawFirstName = profile.fullName.trim().split(/\s+/).filter(Boolean)[0] || "";
  const firstName = !rawFirstName || /^studystation$/i.test(rawFirstName) ? "Student" : rawFirstName;
  const [chatInput, setChatInput] = useState("");
  const [chatLoading, setChatLoading] = useState(false);
  const [selectedChatLectureId, setSelectedChatLectureId] = useState<string>("all");
  const [messages, setMessages] = useState<ChatMessage[]>([welcomeChatMessage(firstName)]);
  const [chatThreads, setChatThreads] = useState<StoredChatThread[]>([]);
  const [activeChatId, setActiveChatId] = useState<string>(() => {
    if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
    return `chat-${Date.now()}`;
  });

  useEffect(() => {
    setChatThreads(loadStoredChatThreads());
  }, []);

  useEffect(() => {
    // Persist the active conversation whenever messages change (skip pure welcome).
    if (messages.length <= 1) return;
    const titleFromUser = messages.find((m) => m.role === "user")?.content?.slice(0, 60) || "Study chat";
    setChatThreads((previous) => {
      const others = previous.filter((thread) => thread.id !== activeChatId);
      const next: StoredChatThread[] = [
        {
          id: activeChatId,
          title: titleFromUser,
          updatedAt: new Date().toISOString(),
          messages,
        },
        ...others,
      ].slice(0, 40);
      saveStoredChatThreads(next);
      return next;
    });
  }, [messages, activeChatId]);

  const [courseValue, setCourseValue] = useState("");
  const [lectureTitle, setLectureTitle] = useState("");
  const [isWakeLockActive, setIsWakeLockActive] = useState(false);
  const [recoverableSession, setRecoverableSession] = useState<RecordingSessionMeta | null>(null);
  const [isCompanionRecording, setIsCompanionRecording] = useState(false);
  const recordingJournalRef = useRef<RecordingJournal | null>(null);
  const recordingSecondsRef = useRef(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const backgroundRecordingRef = useRef<BackgroundRecordingManager | null>(null);
  const recordingPausedRef = useRef(false);
  const chunksRef = useRef<Blob[]>([]);
  const liveTranscriptRef = useRef("");
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const courseMap = useMemo(
    () => new Map(liveDashboard.courses.map((course) => [course.id, course])),
    [liveDashboard.courses]
  );

  const userInitials = useMemo(() => {
    const parts = profile.fullName.trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return "ST";
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }, [profile.fullName]);

  useEffect(() => {
    // Check for recoverable unfinalized recordings from previous crashes/browser closes
    void RecordingJournal.checkRecoverableSession().then((result) => {
      if (result.hasRecoverable && result.meta) {
        setRecoverableSession(result.meta);
      }
    });

    // Check due tasks, classes, and study reminders (also when tab becomes visible)
    const checkReminders = () => {
      void fetch("/api/notifications/reminders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      }).catch(() => undefined);
    };
    checkReminders();
    // Frequent while the app is open: Vercel Hobby only allows a daily cron, so the open app must drive due alerts.
    const reminderInterval = window.setInterval(checkReminders, 60_000);
    const onVisible = () => {
      if (document.visibilityState === "visible") checkReminders();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(reminderInterval);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  useEffect(() => {
    if (typeof navigator !== "undefined" && "setAppBadge" in navigator) {
      const unreadCount = notifications.filter((n) => !n.read_at).length;
      if (unreadCount > 0) {
        navigator.setAppBadge(unreadCount).catch(() => {});
      } else {
        navigator.clearAppBadge().catch(() => {});
      }
    }
  }, [notifications]);

  const recoverRecording = useCallback(async () => {
    try {
      const { blob, meta } = await RecordingJournal.restoreRecoverableBlob();
      if (blob && meta) {
        setRecordedBlob(blob);
        setLectureTitle(meta.title || "Recovered Lecture");
        if (meta.courseId) setCourseValue(meta.courseId);
        setRecordingSeconds(meta.totalDurationSeconds || 60);
        recordingSecondsRef.current = meta.totalDurationSeconds || 60;
        setModal("capture");
        setSourceTab("record");
        setRecoverableSession(null);
        showToast("Recovered unsaved lecture recording! Review and save it below.", "success");
      }
    } catch {
      showToast("Could not restore recording chunks.", "error");
    }
  }, [showToast]);

  const discardRecoveredRecording = useCallback(async () => {
    const journal = new RecordingJournal();
    await journal.clearActiveSession();
    setRecoverableSession(null);
    showToast("Interrupted recording discarded.", "info");
  }, [showToast]);

  useEffect(() => {
    const requestedView = params.get("view") as View | null;
    if (requestedView && navItems.some((item) => item.id === requestedView)) setView(requestedView);
    if (params.has("invite")) setView("study-groups");
    if (params.get("action") === "record") {
      setModal("capture");
      setSourceTab("record");
    }
  }, [params]);

  useEffect(() => {
    const enableNotificationSound = () => {
      if (typeof AudioContext === "undefined") return;
      notificationAudioRef.current ??= new AudioContext();
      if (notificationAudioRef.current.state === "suspended") void notificationAudioRef.current.resume().catch(() => undefined);
    };
    window.addEventListener("pointerdown", enableNotificationSound, { once: true });
    return () => window.removeEventListener("pointerdown", enableNotificationSound);
  }, []);

  useEffect(() => {
    let active = true;
    const loadNotifications = async () => {
      try {
        const response = await fetch("/api/notifications", { cache: "no-store" });
        if (!response.ok) return;
        const data = await response.json() as { notifications?: AppNotification[] };
        if (!active || !Array.isArray(data.notifications)) return;
        const next = data.notifications;
        const previousIds = notifiedIds.current;
        if (previousIds) {
          const hasNewAlert = next.some((item) => ["study_group_join", "study_group_call"].includes(item.type) && !previousIds.has(item.id));
          if (hasNewAlert) {
            try {
              const audio = notificationAudioRef.current;
              if (!audio || audio.state !== "running") throw new Error("Notification sound is not enabled.");
              const oscillator = audio.createOscillator();
              const gain = audio.createGain();
              oscillator.type = "sine";
              oscillator.frequency.value = 880;
              gain.gain.setValueAtTime(0.0001, audio.currentTime);
              gain.gain.exponentialRampToValueAtTime(0.12, audio.currentTime + 0.02);
              gain.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + 0.22);
              oscillator.connect(gain);
              gain.connect(audio.destination);
              oscillator.start();
              oscillator.stop(audio.currentTime + 0.23);
            } catch {}
          }
          const newCall = previousIds
            ? next.find((item) => item.type === "study_group_call" && !previousIds.has(item.id))
            : next.find((item) => item.type === "study_group_call" && !item.read_at
              && Date.now() - Date.parse(item.created_at) < 2 * 60 * 60 * 1000);
          const callInfo = newCall?.body.match(/\[call:([0-9a-f-]{36}):([0-9a-f-]{36})\]/i);
          if (callInfo) {
            router.push(newCall?.action_url || `/app?view=study-groups&group=${callInfo[1]}&call=${callInfo[2]}`);
            setView("study-groups");
          }
        }
        notifiedIds.current = new Set(next.map((item) => item.id));
        setNotifications(next);
      } catch { return; }
    };
    void loadNotifications();
    const interval = window.setInterval(() => void loadNotifications(), 8000);
    return () => { active = false; window.clearInterval(interval); };
  }, [router]);

  useEffect(() => {
    if (!toast) return;
    const timeout = window.setTimeout(() => setToast(null), toast.tone === "error" ? 5200 : 3200);
    return () => window.clearTimeout(timeout);
  }, [toast]);

  // Update document title with persistent recording indicator
  useEffect(() => {
    if (isRecording) {
      const mins = Math.floor(recordingSeconds / 60);
      const secs = (recordingSeconds % 60).toString().padStart(2, "0");
      const prevTitle = document.title;
      document.title = `🔴 Recording (${mins}:${secs}) — StudyStation`;
      return () => {
        document.title = "StudyStation · AI study companion";
      };
    }
  }, [isRecording, recordingSeconds]);

  // Update background recording session metadata when lecture title changes
  useEffect(() => {
    if (isRecording && backgroundRecordingRef.current) {
      backgroundRecordingRef.current.updateOptions({ title: lectureTitle });
    }
  }, [lectureTitle, isRecording]);

  // Wall-clock accurate elapsed timer that does not drift or freeze when phone sleeps/locks
  useEffect(() => {
    if (!isRecording) return;
    const syncTimer = () => {
      if (backgroundRecordingRef.current) {
        setRecordingSeconds(backgroundRecordingRef.current.getElapsedSeconds());
      }
    };
    const interval = window.setInterval(syncTimer, 1000);
    const handleVisOrFocus = () => {
      if (document.visibilityState === "visible") {
        syncTimer();
        // If mediaRecorder paused unexpectedly while in background/sleep (and not user-paused), resume!
        if (
          !recordingPausedRef.current &&
          mediaRecorderRef.current &&
          mediaRecorderRef.current.state === "paused"
        ) {
          try {
            mediaRecorderRef.current.resume();
          } catch (e) {
            console.warn("[Recording] Failed to auto-resume on visibilitychange:", e);
          }
        }
      }
    };
    document.addEventListener("visibilitychange", handleVisOrFocus);
    window.addEventListener("focus", handleVisOrFocus);

    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", handleVisOrFocus);
      window.removeEventListener("focus", handleVisOrFocus);
    };
  }, [isRecording, isRecordingPaused]);

  useEffect(() => () => {
    backgroundRecordingRef.current?.stop();
    streamRef.current?.getTracks().forEach((track) => track.stop());
  }, []);

  const navigate = useCallback((next: View) => {
    setView(next);
    setSelectedCourseId(null);
    setSidebarOpen(false);
    setSearch("");
  }, []);

  async function startRecording() {
    try {
      const companionAvailable = await WindowsCompanionClient.isAvailable();
      if (companionAvailable) {
        const started = await WindowsCompanionClient.startRecording(lectureTitle.trim() || "Lecture Recording");
        if (started) {
          setIsCompanionRecording(true);
          setIsRecording(true);
          setIsRecordingPaused(false);
          recordingPausedRef.current = false;
          setRecordingSeconds(0);
          showToast("Recording started with native Windows Audio Service (sleep & lock safe).", "success");
          return;
        }
      }

      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
        showToast("Live recording isn’t supported in this browser. Try uploading a file instead.", "error");
        return;
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      streamRef.current = stream;
      chunksRef.current = [];
      liveTranscriptRef.current = "";
      setLiveTranscript("");
      setInterimTranscript("");

      // Keep tracks resilient against background interruptions
      stream.getAudioTracks().forEach((track) => {
        track.onended = () => {
          console.warn("[Recording] Audio track ended unexpectedly.");
          showToast("Microphone disconnected. Recording paused.", "error");
          pauseRecording();
        };
        track.onmute = () => {
          console.warn("[Recording] Audio track muted by system/phone sleep.");
        };
        track.onunmute = () => {
          console.log("[Recording] Audio track unmuted by system.");
          if (
            !recordingPausedRef.current &&
            mediaRecorderRef.current &&
            mediaRecorderRef.current.state === "paused"
          ) {
            try {
              mediaRecorderRef.current.resume();
            } catch {}
          }
        };
      });

      const preferredType = ["audio/webm;codecs=opus", "audio/mp4", "audio/webm", "audio/aac"].find((type) =>
        MediaRecorder.isTypeSupported(type)
      );
      const recorder = new MediaRecorder(
        stream,
        preferredType
          ? { mimeType: preferredType, audioBitsPerSecond: LIVE_RECORDING_BITS_PER_SECOND }
          : { audioBitsPerSecond: LIVE_RECORDING_BITS_PER_SECOND },
      );

      const journal = new RecordingJournal();
      recordingJournalRef.current = journal;
      await journal.initSession(lectureTitle.trim() || "Lecture Recording", courseValue || null, preferredType || "audio/webm");

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          chunksRef.current.push(event.data);
          void journal.appendChunk(event.data, recordingSecondsRef.current);
        }
      };

      recorder.onstop = () => {
        backgroundRecordingRef.current?.stop();
        setIsWakeLockActive(false);
        setRecordedBlob(new Blob(chunksRef.current, { type: recorder.mimeType || "audio/webm" }));
        stream.getTracks().forEach((track) => track.stop());
        setIsRecording(false);
        setIsRecordingPaused(false);
        recordingPausedRef.current = false;
        void journal.markCompleted();
      };

      // Resilient auto-resume if OS pauses recorder on phone sleep/lock unexpectedly
      recorder.onpause = () => {
        if (!recordingPausedRef.current && mediaRecorderRef.current?.state === "paused") {
          console.warn("[Recording] MediaRecorder paused unexpectedly by system. Auto-resuming...");
          try {
            mediaRecorderRef.current.resume();
          } catch (e) {
            console.warn("[Recording] Failed to auto-resume paused recorder:", e);
          }
        }
      };

      mediaRecorderRef.current = recorder;
      setRecordingSeconds(0);
      setRecordedBlob(null);
      recordingPausedRef.current = false;
      setIsRecordingPaused(false);

      // Start recording with 1-second chunks for continuous streaming data
      recorder.start(1000);
      setIsRecording(true);

      // Initialize Screen Wake Lock & Background Audio Keep-Alive
      const manager = new BackgroundRecordingManager({
        title: lectureTitle.trim() || "Lecture Recording",
        onStopRequest: () => {
          stopRecording();
        },
        onPauseRequest: () => {
          pauseRecording();
        },
        onResumeRequest: () => {
          resumeRecording();
        },
        onStateChange: ({ elapsedSeconds, isWakeLockActive: wakeActive }) => {
          setRecordingSeconds(elapsedSeconds);
          recordingSecondsRef.current = elapsedSeconds;
          setIsWakeLockActive(wakeActive);
        },
      });
      backgroundRecordingRef.current = manager;
      await manager.start(recorder);

      // Optional live speech captions
      const speechWindow = window as SpeechRecognitionWindow;
      const SpeechRecognition = speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition;
      if (!SpeechRecognition) {
        setCaptionStatus("Live captions are not supported in this browser. The recording will still be fully transcribed after you stop.");
        return;
      }

      const recognition = new SpeechRecognition();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = navigator.language || "en-US";
      recognition.onresult = (event) => {
        let finalized = "";
        let interim = "";
        for (let index = event.resultIndex; index < event.results.length; index += 1) {
          const result = event.results[index];
          if (result.isFinal) finalized += result[0].transcript;
          else interim += result[0].transcript;
        }
        if (finalized) {
          liveTranscriptRef.current = `${liveTranscriptRef.current}${liveTranscriptRef.current ? " " : ""}${finalized.trim()}`.trim();
          setLiveTranscript(liveTranscriptRef.current);
        }
        setInterimTranscript(interim);
      };
      recognition.onerror = (event) => {
        const status = event.error === "not-allowed" || event.error === "service-not-allowed"
          ? "Allow speech recognition in your browser to see live captions. Your recording is still in progress."
          : event.error === "network"
            ? "Live captions lost their connection. Your recording is still in progress."
            : "Live captions paused. Your recording continues uninterrupted in the background.";
        setCaptionStatus(status);
      };
      recognition.onend = () => {
        if (recognitionRef.current !== recognition) return;
        if (recordingPausedRef.current) return;
        if (mediaRecorderRef.current?.state === "recording") {
          try {
            recognition.start();
            return;
          } catch {}
        }
        recognitionRef.current = null;
      };
      recognitionRef.current = recognition;
      setCaptionStatus("Live captions are on. Screen will remain awake and recording continues in the background.");
      try {
        recognition.start();
      } catch {
        recognitionRef.current = null;
        setCaptionStatus("Live captions could not start in this browser. The recording will still be fully transcribed after you stop.");
      }
    } catch {
      showToast("Microphone access was blocked. Allow access or upload a lecture file.", "error");
    }
  }

  function pauseRecording() {
    if (isCompanionRecording) {
      void WindowsCompanionClient.pauseRecording();
      recordingPausedRef.current = true;
      setIsRecordingPaused(true);
      return;
    }
    if (mediaRecorderRef.current?.state !== "recording") return;
    backgroundRecordingRef.current?.pause();
    mediaRecorderRef.current.pause();
    recordingPausedRef.current = true;
    setIsRecordingPaused(true);
    recognitionRef.current?.stop();
    setInterimTranscript("");
  }

  function resumeRecording() {
    if (isCompanionRecording) {
      void WindowsCompanionClient.resumeRecording();
      recordingPausedRef.current = false;
      setIsRecordingPaused(false);
      return;
    }
    if (mediaRecorderRef.current?.state !== "paused") return;
    backgroundRecordingRef.current?.resume();
    mediaRecorderRef.current.resume();
    recordingPausedRef.current = false;
    setIsRecordingPaused(false);
    const recognition = recognitionRef.current;
    if (recognition) {
      try {
        recognition.start();
      } catch {
        setCaptionStatus("Recording resumed. Live captions could not restart, but the audio is still being recorded.");
      }
    }
  }

  function stopRecording() {
    if (isCompanionRecording) {
      void (async () => {
        const blob = await WindowsCompanionClient.stopRecording();
        setIsRecording(false);
        setIsRecordingPaused(false);
        setIsCompanionRecording(false);
        if (blob) {
          setRecordedBlob(blob);
        } else {
          showToast("Could not retrieve companion recording.", "error");
        }
      })();
      return;
    }
    backgroundRecordingRef.current?.stop();
    setIsWakeLockActive(false);
    if (recognitionRef.current) {
      try { recognitionRef.current.stop(); } catch {}
      recognitionRef.current = null;
    }
    const recorder = mediaRecorderRef.current;
    if (recorder && (recorder.state === "recording" || recorder.state === "paused")) {
      try {
        // Flush the final timeslice so iOS/Safari does not drop the last seconds.
        if (recorder.state === "recording" && typeof recorder.requestData === "function") {
          recorder.requestData();
        }
      } catch {}
      try {
        recorder.stop();
      } catch {}
    }
  }

  function resetRecording() {
    backgroundRecordingRef.current?.stop();
    setIsWakeLockActive(false);
    if (mediaRecorderRef.current && (mediaRecorderRef.current.state === "recording" || mediaRecorderRef.current.state === "paused")) {
      mediaRecorderRef.current.stop();
    }
    if (recognitionRef.current) {
      recognitionRef.current.stop();
      recognitionRef.current = null;
    }
    streamRef.current?.getTracks().forEach((track) => track.stop());
    chunksRef.current = [];
    setRecordedBlob(null);
    setIsRecording(false);
    setIsRecordingPaused(false);
    recordingPausedRef.current = false;
    setRecordingSeconds(0);
    setLiveTranscript("");
    setInterimTranscript("");
  }

  async function submitLecture(fileOrParts: File | File[], requestedTitle?: string, sourceType?: "recording", durationSeconds?: number) {
    setProcessing(true);
    try {
      const parts = Array.isArray(fileOrParts) ? fileOrParts : [fileOrParts];
      const file = parts[0];
      if (!file) throw new Error("No audio file to upload.");
      const derivedFromFile = file.name
        .replace(/\.[^.]+$/, "")
        .replace(/[-_]+/g, " ")
        .trim();
      const isGenericFileName = !derivedFromFile || /^live recording$/i.test(derivedFromFile) || /^lecture-part/i.test(derivedFromFile);
      const course = courseValue ? courseMap.get(courseValue) : null;
      const stamp = new Intl.DateTimeFormat(undefined, {
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
      }).format(new Date());
      const smartFallback = course
        ? `${course.code} lecture · ${stamp}`
        : `Lecture · ${stamp}`;
      const title =
        requestedTitle?.trim() ||
        lectureTitle.trim() ||
        (!isGenericFileName ? derivedFromFile : "") ||
        smartFallback;
      const totalSize = parts.reduce((sum, part) => sum + part.size, 0);
      const createResponse = await fetch("/api/lectures", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title || smartFallback,
          courseId: courseValue || null,
          fileName: parts.length > 1 ? "lecture-part-000.wav" : file.name,
          mimeType: parts.length > 1 ? "audio/wav" : file.type,
          fileSize: totalSize,
          sourceType,
          durationSeconds: durationSeconds ?? (sourceType === "recording" && recordingSeconds > 0 ? recordingSeconds : undefined),
          partCount: parts.length > 1 ? parts.length : undefined,
        }),
      });
      const created = (await createResponse.json()) as {
        error?: string;
        lectureId?: string;
        storagePath?: string;
        uploadToken?: string;
        bucket?: string;
        partCount?: number;
      };
      if (!createResponse.ok || !created.lectureId || !created.storagePath || !created.uploadToken || !created.bucket) {
        throw new Error(created.error || "The lecture upload could not be initialized.");
      }

      const supabase = createSupabaseBrowserClient();
      if (!file.size) {
        throw new Error("The recording file is empty. Please record again.");
      }
      const uploadContentType = file.type || "application/octet-stream";
      const { error: uploadError, data: uploadData } = await supabase.storage
        .from(created.bucket)
        .uploadToSignedUrl(created.storagePath, created.uploadToken, file, {
          contentType: uploadContentType,
          upsert: false,
        });
      if (uploadError) {
        const cleanupResponse = await fetch(`/api/lectures/${created.lectureId}`, { method: "DELETE" });
        if (!cleanupResponse.ok) router.refresh();
        throw new Error(uploadError.message || "The file could not be uploaded to private storage. Check your connection and try again.");
      }
      if (!uploadData?.path && !uploadData?.fullPath) {
        // Some supabase-js versions return empty data on success; only fail when error is set.
      }

      // Upload remaining WAV parts for long lectures (path pattern .../part-000.wav).
      if (parts.length > 1 && created.storagePath.includes("part-000")) {
        for (let i = 1; i < parts.length; i += 1) {
          const partPath = created.storagePath.replace(/part-000\.wav$/i, `part-${String(i).padStart(3, "0")}.wav`);
          const { error: partError } = await supabase.storage
            .from(created.bucket)
            .upload(partPath, parts[i], {
              contentType: "audio/wav",
              upsert: true,
            });
          if (partError) {
            throw new Error(partError.message || `Could not upload lecture part ${i + 1}.`);
          }
        }
      }

      const isDoc = /\.(pdf|docx|doc|pptx|ppt|txt|md|rtf)$/i.test(file.name);
      const isLikelyLong = !isDoc && (parts.length > 1 || totalSize > 20 * 1024 * 1024);

      // For long media, kick off transcription and return control to the UI immediately.
      // The server keeps running (up to maxDuration), writes part progress into processing_error,
      // and the Lecture Studio polls so the user can watch "Transcribing part X of Y…".
      if (isLikelyLong) {
        void fetch("/api/transcribe", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ lectureId: created.lectureId }),
        }).catch(() => undefined);
        setModal(null);
        setView("notes");
        setAutoOpenLectureId(created.lectureId);
        setLectureTitle("");
        setRecordedBlob(null);
        void recordingJournalRef.current?.clearActiveSession();
        setRecoverableSession(null);
        showToast("Long lecture uploaded. Transcription is running in parts — open the lecture to watch progress.", "info");
        router.refresh();
        return;
      }

      const processResponse = await fetch("/api/transcribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lectureId: created.lectureId }),
      });
      const processed = (await processResponse.json()) as {
        error?: string;
        status?: string;
        transcript?: string;
      };
      if (!processResponse.ok) {
        setModal(null);
        setView("notes");
        setAutoOpenLectureId(created.lectureId);
        showToast(processed.error || (isDoc ? "The document was uploaded but could not be parsed yet. Retry it from Lecture Studio." : "The lecture was uploaded but could not be transcribed yet. Retry it from Lecture Studio."), "error");
        setLectureTitle("");
        router.refresh();
        return;
      }
      // Automatically trigger AI note organization upon successful transcription / extraction
      showToast(isDoc ? "Document extracted! Organizing into structured notes with AI..." : "Transcription finished! Organizing into structured notes with AI...", "info");
      let generatedNoteData: OrganizedNoteData | undefined;
      try {
        const noteResponse = await fetch(`/api/lectures/${created.lectureId}/notes`, {
          method: "POST",
        });
        if (noteResponse.ok) {
          const notePayload = (await noteResponse.json().catch(() => null)) as { note?: OrganizedNoteData } | null;
          generatedNoteData = notePayload?.note;
          showToast(isDoc ? "Lecture document organized into study notes!" : "Lecture transcribed and organized into study notes!", "success");
        } else {
          showToast(isDoc ? "Lecture text ready. You can generate notes from the lecture view." : "Lecture transcript ready. You can generate notes from the lecture view.", "success");
        }
      } catch {
        showToast(isDoc ? "Lecture text ready. You can generate notes anytime from the lecture view." : "Lecture transcript ready. You can generate notes anytime from the lecture view.", "success");
      }
      setLiveDashboard((prev) => ({
        ...prev,
        lectures: [
          {
            id: created.lectureId as string,
            title: (lectureTitle || file.name || "New lecture").slice(0, 160),
            courseId: courseValue || null,
            status: "ready",
            sourceType: /\.(pdf|docx|doc|pptx|ppt|txt|md|rtf)$/i.test(file.name) ? "document" : "audio",
            transcript: processed.transcript ?? null,
            note: generatedNoteData,
            createdAt: new Date().toISOString(),
            durationSeconds: null,
            processingError: null,
          },
          ...prev.lectures.filter((item) => item.id !== created.lectureId),
        ],
      }));
      setModal(null);
      setView("notes");
      setAutoOpenLectureId(created.lectureId);
      setRecordedBlob(null);
      void recordingJournalRef.current?.clearActiveSession();
      setRecoverableSession(null);
      setLectureTitle("");
      router.refresh();
    } catch (error) {
      showToast(error instanceof Error ? error.message : "We couldn’t process that lecture.", "error");
      router.refresh();
    } finally {
      setProcessing(false);
    }
  }

  async function processRecording(title?: string) {
    if (!recordedBlob) {
      showToast("No recording found. Record again, then upload.", "error");
      return;
    }
    if (recordedBlob.size < 256) {
      showToast("That recording looks empty. Record a little longer, then try again.", "error");
      return;
    }
    // Normalize browser MIME types so storage + transcription agree on the format.
    const rawType = (recordedBlob.type || "").toLowerCase();
    let mimeType = "audio/webm";
    let extension = "webm";
    if (rawType.includes("mp4") || rawType.includes("aac") || rawType.includes("m4a")) {
      mimeType = "audio/mp4";
      extension = "m4a";
    } else if (rawType.includes("wav")) {
      mimeType = "audio/wav";
      extension = "wav";
    } else if (rawType.includes("mpeg") || rawType.includes("mp3")) {
      mimeType = "audio/mpeg";
      extension = "mp3";
    } else if (rawType.includes("webm")) {
      mimeType = "audio/webm";
      extension = "webm";
    }
    const course = courseValue ? courseMap.get(courseValue) : null;
    const stamp = new Intl.DateTimeFormat(undefined, {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    }).format(new Date());
    const fallbackTitle = course
      ? `${course.code} lecture · ${stamp}`
      : `Lecture · ${stamp}`;
    showToast("Preparing audio for transcription…", "info");
    let parts: File[];
    try {
      parts = await prepareAudioForTranscription(recordedBlob);
    } catch {
      parts = [new File([recordedBlob], `live-recording.${extension}`, { type: mimeType })];
    }
    if (parts.length > 1) {
      showToast(`Long lecture · uploading ${parts.length} parts for reliable transcription…`, "info");
    }
    await submitLecture(
      parts,
      title?.trim() || lectureTitle.trim() || fallbackTitle,
      "recording",
      recordingSeconds
    );
  }

  async function handleUpload(file?: File, title?: string) {
    if (!file) return;
    const maxSize = 400 * 1024 * 1024;
    if (file.size > maxSize) {
      showToast("Lecture files must be 400 MB or smaller.", "error");
      return;
    }
    const isDoc = /\.(pdf|docx|doc|pptx|ppt|txt|md|rtf)$/i.test(file.name)
      || file.type.includes("pdf")
      || file.type.includes("document")
      || file.type.includes("presentation")
      || file.type.startsWith("text/");
    let parts: File[] = [file];
    if (!isDoc && (file.type.startsWith("audio/") || file.type.startsWith("video/") || !file.type)) {
      try {
        showToast("Preparing audio for transcription…", "info");
        parts = await prepareAudioForTranscription(file);
        if (parts.length > 1) {
          showToast(`Long lecture · uploading ${parts.length} parts…`, "info");
        }
      } catch {
        parts = [file];
      }
    }
    await submitLecture(parts, title);
  }

  async function askAssistant(
    question?: string,
    specificLectureId?: string,
    imagesPayload?: Array<{ mimeType: string; data: string; previewUrl: string }>,
    attachmentsPayload?: Array<{ name: string; text?: string; mimeType?: string }>
  ) {
    const prompt = (question ?? chatInput).trim();
    if ((!prompt && (!imagesPayload || imagesPayload.length === 0)) || chatLoading) return;

    const userMessage: ChatMessage = {
      role: "user",
      content: prompt || (imagesPayload && imagesPayload.length > 0 ? "Analyzing attached image…" : "Reviewing attached file…"),
      ...(imagesPayload && imagesPayload.length > 0 ? { images: imagesPayload.map((img) => img.previewUrl) } : {}),
      ...(attachmentsPayload && attachmentsPayload.length > 0 ? { attachments: attachmentsPayload.map((att) => att.name) } : {}),
    };

    setMessages((current) => [...current, userMessage]);
    setChatInput("");
    setChatLoading(true);

    const targetLectureId = specificLectureId || selectedChatLectureId;
    const targetLecture =
      targetLectureId !== "all" ? liveDashboard.lectures.find((l) => l.id === targetLectureId) : null;
    const targetCourse = targetLecture?.courseId ? courseMap.get(targetLecture.courseId) : null;

    const contextPayload = targetLecture
      ? {
          lectureTitle: targetLecture.title,
          course: targetCourse ? `${targetCourse.code} - ${targetCourse.title}` : "Course Lecture",
          status: targetLecture.status,
          transcript: targetLecture.transcript?.slice(0, 5000) ?? "No transcript available.",
        }
      : {
          studentName: firstName,
          courses: liveDashboard.courses.map((c) => `${c.code}: ${c.title}`),
          recentLectures: liveDashboard.lectures.slice(0, 5).map((l) => ({
            title: l.title,
            course: l.courseId ? courseMap.get(l.courseId)?.code : undefined,
            transcriptSnippet: l.transcript?.slice(0, 600) ?? undefined,
          })),
        };

    try {
      const prior = messages
        .filter((m) => m.content !== prompt || m.role !== "user")
        .slice(-16)
        .map((m) => ({ role: m.role, content: m.content }));

      const response = await fetch("/api/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "ask",
          question: prompt || "Please analyze and explain what is shown in the attached image or file in detail.",
          context: contextPayload,
          history: prior,
          threadId: activeChatId,
          images: imagesPayload?.map((img) => ({ mimeType: img.mimeType, data: img.data })),
          attachments: attachmentsPayload?.map((att) => ({ name: att.name, text: att.text, mimeType: att.mimeType })),
        }),
      });
      const data = (await response.json()) as { answer?: string; error?: string };
      if (!response.ok) throw new Error(data.error || "No answer returned");

      const citationTag = targetLecture
        ? `${targetCourse ? targetCourse.code : "Lecture"} · ${targetLecture.title}`
        : liveDashboard.courses.length
        ? `${liveDashboard.courses[0].code} · Course Material`
        : undefined;

      setMessages((current) => [
        ...current,
        {
          role: "assistant",
          content: data.answer ?? "I couldn’t form an answer from your notes.",
          citation: citationTag,
        },
      ]);
    } catch (error) {
      setMessages((current) => [
        ...current,
        {
          role: "assistant",
          content: error instanceof Error ? error.message : "I’m having trouble connecting to AI services right now.",
        },
      ]);
    } finally {
      setChatLoading(false);
    }
  }

  function openNote(lecture: Stage6Lecture) {
    setActiveLectureNote(lecture);
    setModal("note");
  }

  async function handleDeleteLecture(lecture: Stage6Lecture) {
    if (!window.confirm(`Delete "${lecture.title}" and its notes? This action cannot be undone.`)) return;
    try {
      const response = await fetch(`/api/lectures/${lecture.id}`, { method: "DELETE" });
      if (!response.ok) {
        const body = (await response.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error || "Failed to delete lecture.");
      }
      setLiveDashboard((prev) => ({
        ...prev,
        lectures: prev.lectures.filter((l) => l.id !== lecture.id),
      }));
      if (activeLectureNote?.id === lecture.id) {
        setModal(null);
        setActiveLectureNote(null);
      }
      showToast("Lecture notes deleted.", "success");
      router.refresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to delete lecture.", "error");
    }
  }

  useEffect(() => {
    if (autoOpenLectureId) {
      const target = liveDashboard.lectures.find((l) => l.id === autoOpenLectureId);
      if (target) {
        openNote(target);
        clearAutoOpenLecture();
      }
    }
  }, [autoOpenLectureId, liveDashboard.lectures]);

  return (
    <div className="workspace-shell min-h-screen overflow-x-clip bg-[#f7f6fb] text-[#17132d]">
      <WorkspaceChristmasSnow />
      {launchSplash !== "done" && (
        <div
          className={`fixed inset-0 z-[200] transition-opacity duration-300 ${
            launchSplash === "fading" ? "pointer-events-none opacity-0" : "opacity-100"
          }`}
        >
          <SleekLoader label="Preparing your study space…" />
        </div>
      )}
      <UsageTracker view={view} />
      <NetworkStatusBanner />
      {sidebarOpen && (
        <button
          aria-label="Close navigation"
          className="fixed inset-0 z-40 bg-[#17132d]/45 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sleek Dark Glassmorphic Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-[252px] flex-col glass-panel-dark px-4 py-5 text-white transition-transform duration-300 lg:translate-x-0 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex items-center gap-2 px-1">
          <div className="min-w-0 flex-1">
            <Brand inverse />
          </div>
          <button
            onClick={() => setSidebarOpen(false)}
            className="grid size-8 shrink-0 place-items-center rounded-lg bg-white/10 lg:hidden"
            aria-label="Close menu"
          >
            <X className="size-4" />
          </button>
        </div>

        <ChristmasFairyLights variant="sidebar" className="mt-1.5 opacity-95" />

        <button
          onClick={() => {
            setModal("capture");
            setSourceTab("record");
            setSidebarOpen(false);
          }}
          className="mt-4 flex h-11 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#7259e8] to-[#6045df] text-[12px] font-extrabold shadow-[0_8px_25px_rgba(114,89,232,.35)] transition hover:shadow-[0_12px_30px_rgba(114,89,232,.45)] hover:brightness-105"
          type="button"
        >
          <Plus className="size-4" /> New lecture
        </button>

        <nav className="mt-6 flex-1 overflow-y-auto hide-scrollbar" aria-label="Workspace navigation">
          {navItems.map((item, index) => (
            <div key={item.id}>
              {item.section && (
                <p className={`${index > 0 ? "mt-5" : ""} mb-2 px-3 text-[9px] font-black tracking-[.18em] text-white/30`}>
                  {item.section}
                </p>
              )}
              <button
                data-tour-id={item.id}
                onClick={() => navigate(item.id)}
                className={`mb-1 flex h-10 w-full items-center gap-3 rounded-xl px-3 text-left text-[12px] font-bold transition ${
                  view === item.id
                    ? "bg-[#7259e8]/30 border border-[#7259e8]/40 text-white shadow-sm"
                    : "text-white/50 hover:bg-white/5 hover:text-white/85"
                }`}
                type="button"
              >
                <item.icon className={`size-[17px] ${view === item.id ? "text-[#a794ff]" : ""}`} />
                {item.label}
                {item.id === "video-studio" && !isVideoGenerationEnabled(videoStudioEnabled) && (
                  <span className="ml-auto rounded-full bg-[#7259e8]/35 px-1.5 py-0.5 text-[8px] font-black uppercase tracking-wide text-[#d4cbff]">
                    Soon
                  </span>
                )}
                {item.id === "assistant" && <Sparkles className="ml-auto size-3 text-[#ffd768]" />}
              </button>
            </div>
          ))}
        </nav>

        {/* Real Profile Card */}
        <button type="button" onClick={() => navigate("profile")} className="w-full rounded-2xl border border-white/10 bg-white/5 p-3.5 text-left backdrop-blur-md transition hover:bg-white/10">
          <div className="flex items-center gap-2.5">
            {profile.avatarUrl
              ? <Image src={profile.avatarUrl} alt="" width={36} height={36} unoptimized className="size-9 shrink-0 rounded-xl object-cover" />
              : <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-gradient-to-tr from-[#7259e8] to-[#9b83ff] text-[11px] font-black text-white shadow-sm">{userInitials}</span>}
            <div className="min-w-0 flex-1">
              <p className="truncate text-[12px] font-extrabold text-white">{profile.fullName}</p>
              <p className="mt-0.5 truncate text-[9px] text-white/45">{profile.programme || "Student Account"}</p>
            </div>
          </div>
          <div className="mt-3 flex items-center justify-between text-[9px] font-bold text-white/40">
            <span>{liveDashboard.courses.length} courses</span>
            <span>{liveDashboard.lectures.length} lectures</span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setReviewModalOpen(true);
            setSidebarOpen(false);
          }}
          className="mt-3 flex items-center gap-2 rounded-lg px-2.5 py-2 text-[10px] font-bold text-white/55 transition hover:bg-white/5 hover:text-white"
        >
          <Star className="size-3.5 text-[#ffd768]" /> Share a StudyStation review
        </button>

        <div className="mt-3 flex gap-1">
          <button
            onClick={openInstallInstructions}
            className="flex flex-1 items-center gap-2 rounded-lg px-2.5 py-2 text-[10px] font-bold text-white/45 hover:bg-white/5 hover:text-white/80"
          >
            <Download className="size-3.5" /> Install app
          </button>
          <button
            aria-label="Open profile and settings"
            onClick={() => navigate("profile")}
            className="grid size-8 place-items-center rounded-lg text-white/35 hover:bg-white/5 hover:text-white"
          >
            <UserRound className="size-3.5" />
          </button>
        </div>

      </aside>

      {/* Main Content Area */}
      <div className="min-h-screen lg:pl-[252px]">
        {/* Glass Header */}
        <header className="sticky top-0 z-30 flex h-[66px] items-center border-b border-[#e9e6ef] bg-[#fbfaff]/95 px-4 sm:px-6 lg:px-8">
          <ChristmasFairyLights variant="header" className="pointer-events-none absolute inset-x-0 -bottom-[18px] z-30 opacity-85" />
          <button
            onClick={() => setSidebarOpen(true)}
            className="mr-3 grid size-9 place-items-center rounded-xl border border-[#e8e4ef] bg-white lg:hidden"
            aria-label="Open menu"
          >
            <Menu className="size-4" />
          </button>

          {/* Search bar */}
          <div className="relative hidden max-w-[420px] flex-1 sm:block">
            <Search className="absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-[#aaa4b1]" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search lectures, courses, or notes…"
              className="h-10 w-full rounded-xl border border-transparent bg-[#f3f0f7]/90 pl-10 pr-4 text-[12px] font-medium outline-none transition placeholder:text-[#aaa4b1] focus:border-[#cfc6f5] focus:bg-white"
            />
          </div>

          {/* Header Right Actions */}
          <div className="ml-auto flex items-center gap-2.5">
            <SnowToggleButton variant="app" />
            <button
              type="button"
              onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
              aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
              title={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
              className="grid size-9 place-items-center rounded-xl border border-[#e3dff0] bg-white text-[#5e47c4] shadow-sm transition hover:bg-[#f3f0ff]"
            >
              {theme === "dark" ? <Sun className="size-4" /> : <Moon className="size-4" />}
            </button>

            {/* Notifications and study tasks */}
            <div className="relative">
              <button
                onClick={() => {
                  const opening = !notificationsOpen;
                  setNotificationsOpen(opening);
                  if (opening) {
                    setNotifications((current) => current.map((item) => ({ ...item, read_at: item.read_at ?? new Date().toISOString() })));
                    void fetch("/api/notifications", { method: "PATCH" });
                  }
                }}
                className="relative grid size-9 place-items-center rounded-xl border border-[#ebe7f1] bg-white text-[#2a2440] hover:bg-[#f8f6fb] shadow-sm"
                aria-label="Notifications"
              >
                <Bell className="size-4" />
                {notifications.filter((item) => !item.read_at).length > 0 && <span className="absolute -right-1 -top-1 grid min-h-4 min-w-4 place-items-center rounded-full bg-[#7259e8] px-1 text-[8px] font-black text-white">{notifications.filter((item) => !item.read_at).length}</span>}
              </button>

              {notificationsOpen && (
                <div className="glass-panel fixed left-3 right-3 top-[4.5rem] z-50 max-h-[min(72vh,34rem)] overflow-x-hidden overflow-y-auto rounded-[24px] p-4 shadow-[0_20px_60px_rgba(35,28,68,.16)] sm:absolute sm:left-auto sm:right-0 sm:top-12 sm:w-[22rem] sm:max-w-[min(22rem,calc(100vw-1.5rem))]">
                  <div className="flex items-center justify-between gap-3 border-b border-[#f0edf5] pb-2.5">
                    <b className="min-w-0 text-xs font-black text-[#17132d]">Notifications</b>
                    <span className="text-[10px] font-extrabold text-[#7259e8]">
                      {notifications.filter((item) => !item.read_at).length} unread
                    </span>
                  </div>

                  <div className="mt-3 max-h-56 space-y-2 overflow-y-auto hide-scrollbar">
                    {notifications.length ? notifications.slice(0, 8).map((item) => (
                      <button type="button" key={item.id} onClick={() => {
                        setNotificationsOpen(false);
                        const callInfo = item.type === "study_group_call" ? item.body.match(/\[call:([0-9a-f-]{36}):([0-9a-f-]{36})\]/i) : null;
                        if (item.action_url) {
                          router.push(item.action_url);
                          return;
                        }
                        if (callInfo) router.push(`/app?view=study-groups&group=${callInfo[1]}&call=${callInfo[2]}`);
                        navigate("study-groups");
                      }} className={`block w-full min-w-0 rounded-xl border p-2.5 text-left ${item.read_at ? "border-[#eeeaf5] bg-[#faf9fd]" : "border-[#dcd4ff] bg-[#f5f2ff]"}`}>
                        <p className="break-words text-[11px] font-extrabold text-[#17132d]">{item.title}</p>
                        <p className="mt-0.5 break-words text-[9px] leading-4 text-[#777183]">{item.body.replace(/\s*\[call:[0-9a-f-]{36}:[0-9a-f-]{36}\]/i, "")}</p>
                        <time className="mt-1 block text-[8px] font-bold text-[#96909f]">{new Date(item.created_at).toLocaleString()}</time>
                      </button>
                    )) : <p className="py-3 text-center text-[10px] text-[#868093]">No new notifications.</p>}
                  </div>

                  <div className="my-3 border-t border-[#f0edf5]" />
                  <p className="mb-2 text-[9px] font-black uppercase tracking-wide text-[#8e8895]">Study tasks</p>
                  {liveDashboard.tasks.length === 0 ? <p className="text-center text-[10px] text-[#868093]">No upcoming deadlines or pending tasks.</p> : liveDashboard.tasks.slice(0, 3).map((task) => (
                    <p key={task.id} className="truncate py-1 text-[10px] font-semibold text-[#514b5e]">{task.title}</p>
                  ))}

                  <button
                    type="button"
                    onClick={() => {
                      setNotificationsOpen(false);
                      navigate("planner");
                    }}
                    className="mt-3 block w-full text-center text-[11px] font-black text-[#7259e8] hover:underline"
                  >
                    Open Study Planner →
                  </button>
                </div>
              )}
            </div>

            {/* User Initials Avatar */}
            <button type="button" onClick={() => navigate("profile")} aria-label="Open your profile" className="grid size-9 shrink-0 place-items-center overflow-hidden rounded-xl bg-gradient-to-tr from-[#eeeaff] to-[#d8ceff] text-[11px] font-black text-[#624bc7] shadow-sm transition hover:ring-2 hover:ring-[#b6a8f3]">
              {profile.avatarUrl ? <Image src={profile.avatarUrl} alt="" width={36} height={36} unoptimized className="size-full object-cover" /> : userInitials}
            </button>
          </div>
        </header>

        {/* View Router */}
        <PullToRefresh>
        <main className="mx-auto max-w-[1440px] px-4 pb-28 pt-6 sm:px-6 lg:px-8 lg:pb-12 lg:pt-8">
          {recoverableSession && (
            <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border border-amber-200 bg-amber-50/90 p-4 shadow-sm">
              <div className="flex items-center gap-3">
                <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-amber-100 text-amber-700">
                  <AudioLines className="size-5 animate-pulse" />
                </span>
                <div>
                  <p className="text-xs font-extrabold text-amber-950">
                    Interrupted Recording Recovered ({Math.max(1, Math.round(recoverableSession.totalDurationSeconds / 60))} min)
                  </p>
                  <p className="text-[11px] text-amber-800">
                    StudyStation preserved your unsaved recording: &ldquo;{recoverableSession.title}&rdquo;.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void recoverRecording()}
                  className="rounded-xl bg-[#7259e8] px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-[#8069ed]"
                >
                  Recover & Upload
                </button>
                <button
                  type="button"
                  onClick={() => void discardRecoveredRecording()}
                  className="rounded-xl border border-amber-200 bg-white px-3 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100/50"
                >
                  Discard
                </button>
              </div>
            </div>
          )}

          {view === "dashboard" && (
            <div key="view-dashboard" className="view-stage-enter">
              <Stage6Dashboard
                data={liveDashboard}
                plannerData={plannerData}
                fullName={profile.fullName}
                onCapture={() => {
                  setModal("capture");
                  setSourceTab("upload");
                }}
                onAssistant={() => navigate("assistant")}
                onGroups={() => navigate("study-groups")}
                onOpenCourse={(id) => {
                  setSelectedCourseId(id);
                  setView("courses");
                  setSearch("");
                }}
                onOpenCourses={() => navigate("courses")}
                onOpenLectures={() => navigate("notes")}
                onOpenPlanner={() => navigate("planner")}
              />
            </div>
          )}

          {view === "profile" && (
            <div key="view-profile" className="view-stage-enter">
              <ProfileSettings
                profile={profile}
                theme={theme}
                onThemeChange={setTheme}
              />
            </div>
          )}

          {view === "courses" && (
            <div key="view-courses" className="view-stage-enter">
              <Stage6Courses
                data={liveDashboard}
                search={search}
                selectedCourseId={selectedCourseId}
                onOpenCourse={setSelectedCourseId}
                onOpenLecture={openNote}
                onCapture={() => {
                  setModal("capture");
                  setSourceTab("upload");
                }}
              />
            </div>
          )}

          {(view === "lectures" || view === "notes") && (
            <div key="view-notes" className="view-stage-enter">
              <FunctionalNotesView
                lectures={liveDashboard.lectures}
                courses={liveDashboard.courses}
                timezone={liveDashboard.timezone}
                search={search}
                onNote={openNote}
                onCapture={() => setModal("capture")}
                onOpenStudyLab={() => navigate("study-lab")}
                onDelete={handleDeleteLecture}
              />
            </div>
          )}

          {view === "flashcards" && (
            <div key="view-flashcards" className="view-stage-enter">
              <FunctionalFlashcardsView
                courses={liveDashboard.courses}
                lectures={liveDashboard.lectures}
                progress={plannerData.progress}
                onOpenStudyLab={() => navigate("study-lab")}
              />
            </div>
          )}

          {view === "quizzes" && (
            <div key="view-quizzes" className="view-stage-enter">
              <QuizProgressView
                progress={plannerData.progress}
                hasError={plannerData.errors.progress}
                onOpenStudyLab={() => navigate("study-lab")}
                timezone={liveDashboard.timezone}
              />
            </div>
          )}

          {view === "planner" && (
            <div key="view-planner" className="view-stage-enter">
              <StudyCalendar data={plannerData} courses={liveDashboard.courses} timezone={liveDashboard.timezone} />
            </div>
          )}

          {view === "study-lab" && (
            <div key="view-study-lab" className="view-stage-enter">
              <AiStudyLab
                initialAction={studyLabInitialAction}
                videoStudioEnabled={videoStudioEnabled}
                onNavigate={(v, videoId) => {
                  setStudyLabInitialAction(null);
                  if (videoId) setVideoStudioFocusId(videoId);
                  navigate(v as View);
                }}
              />
            </div>
          )}

          {view === "video-studio" && (
            <div key="view-video-studio" className="view-stage-enter">
              <VideoStudio
                initialVideoId={videoStudioFocusId}
                videoStudioEnabled={videoStudioEnabled}
                onAccessChange={setVideoStudioEnabled}
                onCreateInStudyLab={() => {
                  setStudyLabInitialAction("video");
                  navigate("study-lab");
                }}
              />
            </div>
          )}

          {view === "study-groups" && (
            <div key="view-study-groups" className="view-stage-enter">
              <StudyGroups
                courses={dashboardData.courses
                  .filter((course) => !course.archived)
                  .map(({ id, title, code }) => ({ id, title, code }))}
                inviteToken={params.get("invite")}
                initialGroupId={params.get("group")}
                callSessionId={params.get("call")}
              />
            </div>
          )}

          {view === "assistant" && (
            <div key="view-assistant" className="view-stage-enter">
              <FunctionalAssistantView
                studentName={firstName}
                lectures={liveDashboard.lectures}
                courses={liveDashboard.courses}
                selectedLectureId={selectedChatLectureId}
                setSelectedLectureId={setSelectedChatLectureId}
                messages={messages}
                input={chatInput}
                setInput={setChatInput}
                loading={chatLoading}
                ask={askAssistant}
                chatThreads={chatThreads}
                activeChatId={activeChatId}
                onNewChat={() => {
                  const id = typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `chat-${Date.now()}`;
                  setActiveChatId(id);
                  setMessages([welcomeChatMessage(firstName)]);
                }}
                onOpenChat={(threadId) => {
                  const thread = chatThreads.find((item) => item.id === threadId);
                  if (!thread) return;
                  setActiveChatId(thread.id);
                  setMessages(thread.messages.length ? thread.messages : [welcomeChatMessage(firstName)]);
                }}
                onDeleteChat={(threadId) => {
                  setChatThreads((previous) => {
                    const next = previous.filter((item) => item.id !== threadId);
                    saveStoredChatThreads(next);
                    return next;
                  });
                  if (threadId === activeChatId) {
                    const id = typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `chat-${Date.now()}`;
                    setActiveChatId(id);
                    setMessages([welcomeChatMessage(firstName)]);
                  }
                }}
              />
            </div>
          )}
        </main>
        </PullToRefresh>
      </div>

      {/* Mobile Floating Bottom Bar */}
      <nav
        className="fixed inset-x-3 bottom-3 z-30 flex h-[64px] items-center justify-around rounded-[24px] border border-[#e5e1ec]/90 bg-white/95 px-1 shadow-[0_12px_40px_rgba(27,21,51,.18)] backdrop-blur-xl lg:hidden"
        aria-label="Mobile navigation"
      >
        {[
          { id: "dashboard" as View, label: "Home", icon: Home },
          { id: "notes" as View, label: "Notes", icon: NotebookTabs },
          { id: "capture" as const, label: "Record", icon: Mic2 },
          { id: "study-lab" as View, label: "AI Lab", icon: Sparkles },
          { id: "study-groups" as View, label: "Groups", icon: UsersRound },
        ].map((item) =>
          item.id === "capture" ? (
            <button
              key={item.id}
              onClick={() => setModal("capture")}
              className="-mt-5 flex flex-col items-center gap-1 text-[9px] font-black text-[#7259e8]"
            >
              <span className="grid size-12 place-items-center rounded-2xl bg-gradient-to-tr from-[#7259e8] to-[#9278ff] text-white shadow-[0_8px_20px_rgba(114,89,232,.36)]">
                <Mic2 className="size-5" />
              </span>
              {item.label}
            </button>
          ) : (
            <button
              key={item.id}
              onClick={() => navigate(item.id)}
              className={`flex w-12 flex-col items-center gap-1.5 text-[9px] font-bold ${
                view === item.id ? "text-[#7259e8]" : "text-[#8e8897]"
              }`}
            >
              <item.icon className="size-[18px]" />
              {item.label}
            </button>
          )
        )}
      </nav>

      {/* Modals */}
      {modal === "capture" && (
        <LectureCaptureModal
          tab={sourceTab}
          setTab={setSourceTab}
          close={() => {
            if (!isRecording && !processing) setModal(null);
          }}
          courseId={courseValue}
          setCourseId={setCourseValue}
          courses={dashboardData.courses.filter((course) => !course.archived)}
          title={lectureTitle}
          setTitle={setLectureTitle}
          recording={isRecording}
          paused={isRecordingPaused}
          isWakeLockActive={isWakeLockActive}
          seconds={recordingSeconds}
          recorded={recordedBlob}
          liveTranscript={liveTranscript}
          interimTranscript={interimTranscript}
          captionStatus={captionStatus}
          start={startRecording}
          pause={pauseRecording}
          resume={resumeRecording}
          stop={stopRecording}
          processRecording={processRecording}
          processing={processing}
          fileInputRef={fileInputRef}
          handleUpload={handleUpload}
          resetRecording={resetRecording}
        />
      )}

      {modal === "note" && activeLectureNote && (
        <FunctionalNoteModal
          lecture={liveDashboard.lectures.find((l) => l.id === activeLectureNote.id) ?? activeLectureNote}
          course={activeLectureNote.courseId ? courseMap.get(activeLectureNote.courseId) : undefined}
          timezone={liveDashboard.timezone}
          close={() => setModal(null)}
          onNoteUpdated={(note) => {
            setActiveLectureNote((prev) => (prev ? { ...prev, note } : null));
            setLiveDashboard((prev) => ({
              ...prev,
              lectures: prev.lectures.map((l) =>
                l.id === activeLectureNote.id ? { ...l, note } : l
              ),
            }));
          }}
          onStudyLab={() => {
            setModal(null);
            navigate("study-lab");
          }}
          onDeleteLecture={handleDeleteLecture}
          onAskAssistant={() => {
            setModal(null);
            setSelectedChatLectureId(activeLectureNote.id);
            navigate("assistant");
            setTimeout(
              () =>
                askAssistant(
                  `Explain the central concept and main takeaways from ${activeLectureNote.title}`,
                  activeLectureNote.id
                ),
              50
            );
          }}
        />
      )}

      {processing && !modal && (
        <div className="fixed inset-0 z-[90] grid place-items-center bg-[#17132d]/40">
          <div className="rounded-[28px] border border-[#e9e5ef] bg-white p-8 text-center shadow-2xl">
            <LoaderCircle className="mx-auto size-8 animate-spin text-[#7259e8]" />
            <p className="mt-4 text-base font-extrabold text-[#17132d]">Processing Lecture…</p>
            <p className="mt-1 text-xs text-[#8a8494]">Uploading to private cloud storage and initializing transcription</p>
          </div>
        </div>
      )}

      {reviewModalOpen && <ReviewModal onClose={() => setReviewModalOpen(false)} />}

      <AppTour
        userId={profile.id}
        firstName={firstName}
        tourCompleted={Boolean(profile.workspaceTourCompleted)}
        videoStudioEnabled={videoStudioEnabled}
        onNavigate={(next) => {
          setView(next as View);
          setSelectedCourseId(null);
        }}
        onOpenSidebar={() => setSidebarOpen(true)}
        onCloseSidebar={() => setSidebarOpen(false)}
      />


      {toast && (
        <div
          role="status"
          className={`fixed bottom-24 left-1/2 z-[100] flex w-[calc(100%-32px)] max-w-md -translate-x-1/2 items-start gap-3 rounded-2xl px-4 py-3.5 text-white shadow-2xl lg:bottom-7 ${
            toast.tone === "error"
              ? "bg-[#7a2430]"
              : toast.tone === "info"
                ? "bg-[#2f2a4a]"
                : "bg-[#17132d]"
          }`}
        >
          <span className={`grid size-6 shrink-0 place-items-center rounded-full ${
            toast.tone === "error" ? "bg-[#c44b57]" : "bg-[#7259e8]"
          }`}>
            {toast.tone === "error" ? <X className="size-3.5" /> : <Check className="size-3.5" />}
          </span>
          <p className="pt-0.5 text-[11px] font-semibold leading-5">{toast.message}</p>
          <button type="button" onClick={() => setToast(null)} className="ml-auto text-white/50 hover:text-white" aria-label="Dismiss notification">
            <X className="size-4" />
          </button>
        </div>
      )}
    </div>
  );
}

// -------------------------------------------------------------------------------------------------
// 1. FUNCTIONAL NOTES VIEW
// -------------------------------------------------------------------------------------------------
function FunctionalNotesView({
  lectures,
  courses,
  timezone,
  search,
  onNote,
  onCapture,
  onOpenStudyLab,
  onDelete,
}: {
  lectures: Stage6Lecture[];
  courses: Stage6Course[];
  timezone: string;
  search: string;
  onNote: (lecture: Stage6Lecture) => void;
  onCapture: () => void;
  onOpenStudyLab: () => void;
  onDelete?: (lecture: Stage6Lecture) => void;
}) {
  const [layout, setLayout] = useState<"grid" | "list">("grid");
  const [selectedCourseFilter, setSelectedCourseFilter] = useState<string>("all");

  const courseMap = useMemo(() => new Map(courses.map((c) => [c.id, c])), [courses]);

  const filteredLectures = useMemo(() => {
    return lectures.filter((lecture) => {
      const course = lecture.courseId ? courseMap.get(lecture.courseId) : undefined;
      const matchesCourse = selectedCourseFilter === "all" || lecture.courseId === selectedCourseFilter;
      const query = search.trim().toLowerCase();
      const matchesSearch =
        !query ||
        lecture.title.toLowerCase().includes(query) ||
        (course && `${course.code} ${course.title}`.toLowerCase().includes(query)) ||
        (lecture.transcript && lecture.transcript.toLowerCase().includes(query));
      return matchesCourse && matchesSearch;
    });
  }, [lectures, selectedCourseFilter, search, courseMap]);

  return (
    <div className="fade-up space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <TitleBlock
          eyebrow="KNOWLEDGE REPOSITORY"
          title="Lecture Notes Library"
          copy="Search, revisit, and turn your transcribed lectures into structured revision sets."
        />
        <div className="flex items-center gap-2">
          <div className="flex rounded-xl border border-[#e5e1eb] bg-white p-1 shadow-sm">
            <button
              onClick={() => setLayout("grid")}
              className={`grid size-8 place-items-center rounded-lg transition ${
                layout === "grid" ? "bg-[#eeeaff] text-[#7259e8]" : "text-[#918b99]"
              }`}
              aria-label="Grid view"
            >
              <LayoutDashboard className="size-3.5" />
            </button>
            <button
              onClick={() => setLayout("list")}
              className={`grid size-8 place-items-center rounded-lg transition ${
                layout === "list" ? "bg-[#eeeaff] text-[#7259e8]" : "text-[#918b99]"
              }`}
              aria-label="List view"
            >
              <ListChecks className="size-3.5" />
            </button>
          </div>
          <button
            onClick={onCapture}
            className="flex h-10 items-center gap-2 rounded-xl bg-[#7259e8] px-4 text-[11px] font-extrabold text-white shadow-sm hover:bg-[#6247de]"
          >
            <Plus className="size-4" /> Add lecture
          </button>
        </div>
      </div>

      {/* Dynamic Course Filters — shrink-0 so labels never compress/truncate on mobile */}
      <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 [-webkit-overflow-scrolling:touch] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <button
          type="button"
          onClick={() => setSelectedCourseFilter("all")}
          className={`shrink-0 whitespace-nowrap rounded-xl px-3.5 py-2 text-[11px] font-extrabold transition sm:px-4 ${
            selectedCourseFilter === "all"
              ? "bg-[#17132d] text-white shadow-sm"
              : "border border-[#e5e1ea] bg-white text-[#736d7b] hover:bg-[#faf9fe]"
          }`}
        >
          All courses
          <span className="ml-1 tabular-nums opacity-80">({lectures.length})</span>
        </button>
        {courses.map((course) => {
          const count = lectures.filter((l) => l.courseId === course.id).length;
          return (
            <button
              type="button"
              key={course.id}
              onClick={() => setSelectedCourseFilter(course.id)}
              title={`${course.code} · ${course.title}`}
              className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 py-2 text-[11px] font-extrabold transition sm:px-4 ${
                selectedCourseFilter === course.id
                  ? "bg-[#7259e8] text-white shadow-sm"
                  : "border border-[#e5e1ea] bg-white text-[#736d7b] hover:bg-[#faf9fe]"
              }`}
            >
              <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: course.color }} />
              <span className="max-w-[9.5rem] truncate sm:max-w-none">{course.code}</span>
              <span className="tabular-nums opacity-80">({count})</span>
            </button>
          );
        })}
      </div>

      {/* Results / Empty state */}
      {filteredLectures.length === 0 ? (
        lectures.length === 0 ? (
          <div className="rounded-[28px] border border-dashed border-[#dcd6e8] bg-white/70 p-12 text-center backdrop-blur-md">
            <FileText className="mx-auto size-10 text-[#7259e8]/50" />
            <h3 className="mt-4 text-base font-black text-[#17132d]">Your notes library is ready</h3>
            <p className="mx-auto mt-2 max-w-md text-xs leading-5 text-[#868093]">
              Capture or upload your first lecture in Lecture Studio. StudyStation automatically transcribes the recording and organizes it into your notes.
            </p>
            <button
              onClick={onCapture}
              className="mt-6 inline-flex h-10 items-center gap-2 rounded-xl bg-[#7259e8] px-5 text-xs font-black text-white shadow-sm hover:bg-[#6247de]"
            >
              <Upload className="size-4" /> Upload your first lecture
            </button>
          </div>
        ) : (
          <EmptySearch query={search} />
        )
      ) : (
        <div
          className={`grid gap-4 ${
            layout === "grid" ? "sm:grid-cols-2 xl:grid-cols-3" : "grid-cols-1"
          }`}
        >
          {filteredLectures.map((lecture) => {
            const course = lecture.courseId ? courseMap.get(lecture.courseId) : undefined;
            const sourceLabel = lecture.sourceType === "document"
              ? "Document"
              : lecture.sourceType === "video"
                ? "Video"
                : lecture.sourceType === "audio"
                  ? "Audio"
                  : "Recording";

            return (
              <div
                key={lecture.id}
                role="button"
                tabIndex={0}
                onClick={() => onNote(lecture)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onNote(lecture);
                  }
                }}
                className={`group cursor-pointer rounded-[24px] border border-[#e8e4f1] bg-white p-5 text-left transition duration-200 hover:-translate-y-1 hover:border-[#cfc5f3] hover:shadow-[0_12px_30px_rgba(43,32,77,0.06)] ${
                  layout === "list" ? "sm:flex sm:items-center sm:gap-5" : ""
                }`}
              >
                <div className={`flex items-center justify-between ${layout === "list" ? "sm:w-48 sm:shrink-0" : ""}`}>
                  <span
                    className="max-w-[8.5rem] truncate rounded-lg px-2.5 py-1 text-[9px] font-black text-white"
                    style={{ backgroundColor: course?.color || "#7259e8" }}
                    title={course ? `${course.code} · ${course.title}` : "General"}
                  >
                    {course?.code || "GENERAL"}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span className="rounded-full bg-[#f3f0f7] px-2 py-0.5 text-[9px] font-black uppercase tracking-wider text-[#6b6577]">
                      {sourceLabel}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[9px] font-black uppercase tracking-wider ${
                        lecture.status === "ready"
                          ? "bg-[#def7ec] text-[#047857]"
                          : lecture.status === "processing"
                          ? "bg-[#fef3c7] text-[#92400e]"
                          : lecture.status === "failed"
                          ? "bg-[#fee2e2] text-[#991b1b]"
                          : "bg-[#f3f0f7] text-[#6b6577]"
                      }`}
                    >
                      {lecture.status}
                    </span>
                    {onDelete && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDelete(lecture);
                        }}
                        className="grid size-6 place-items-center rounded-lg text-[#9e98a8] hover:bg-[#fee2e2] hover:text-[#dc2626] transition"
                        title="Delete lecture and notes"
                        aria-label={`Delete ${lecture.title}`}
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="min-w-0 flex-1">
                  <h3
                    className={`min-w-0 text-[15px] font-extrabold text-[#17132d] group-hover:text-[#7259e8] ${
                      layout === "grid" ? "mt-4 line-clamp-2" : "mt-2 truncate sm:mt-0"
                    }`}
                  >
                    {lecture.title}
                  </h3>
                  <p className="mt-2 line-clamp-2 text-[11px] leading-relaxed text-[#756f82]">
                    {lecture.note?.summary
                      ? lecture.note.summary
                    : lecture.sourceType === "document"
                    ? "Original document uploaded. Open this lecture to view the source file and generate study notes."
                    : lecture.transcript
                      ? lecture.transcript.slice(0, 160) + "…"
                      : lecture.status === "ready"
                      ? "Transcript indexed. Tap to explore structured takeaways and practice quizzes."
                      : "Processing lecture audio with Whisper AI."}
                  </p>

                  <div className="mt-4 flex items-center gap-3 border-t border-[#f2edf8] pt-3 text-[10px] font-bold text-[#918b9c]">
                    <span className="flex items-center gap-1">
                      <Clock3 className="size-3 text-[#7259e8]" /> {lecture.durationSeconds ? `${Math.round(lecture.durationSeconds / 60)} min` : sourceLabel}
                    </span>
                    <span>
                      {new Date(lecture.createdAt).toLocaleDateString("en-US", {
                        month: "short",
                        day: "numeric",
                        timeZone: timezone || "UTC",
                      })}
                    </span>
                    <span className="ml-auto flex items-center gap-1 font-black text-[#7259e8]">
                      <Sparkles className="size-3" /> Study Lab
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// -------------------------------------------------------------------------------------------------
// 2. FUNCTIONAL NOTE MODAL
// -------------------------------------------------------------------------------------------------
function FunctionalNoteModal({
  lecture,
  course,
  timezone,
  close,
  onStudyLab,
  onAskAssistant,
  onNoteUpdated,
  onDeleteLecture,
}: {
  lecture: Stage6Lecture;
  course?: Stage6Course;
  timezone: string;
  close: () => void;
  onStudyLab: () => void;
  onAskAssistant: () => void;
  onNoteUpdated?: (note: OrganizedNoteData) => void;
  onDeleteLecture?: (lecture: Stage6Lecture) => void;
}) {
  const router = useRouter();
  const [generatedNote, setGeneratedNote] = useState<OrganizedNoteData | null>(null);
  const note = generatedNote ?? lecture.note ?? null;
  const [modalTab, setModalTab] = useState<"notes" | "transcript">("notes");
  const [notesFullscreen, setNotesFullscreen] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [copiedTranscript, setCopiedTranscript] = useState(false);
  const [copiedNote, setCopiedNote] = useState(false);
  const [fullScreenDoc, setFullScreenDoc] = useState(false);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setFullScreenDoc(false);
        setNotesFullscreen(false);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  async function generateNotes() {
    if (!lecture.transcript) return;
    setGenerating(true);
    try {
      const res = await fetch(`/api/lectures/${lecture.id}/notes`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to organize lecture notes.");
      }
      setGeneratedNote(data.note);
      setModalTab("notes");
      onNoteUpdated?.(data.note);
      router.refresh();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Could not generate organized notes.");
    } finally {
      setGenerating(false);
    }
  }

  function copyTranscript() {
    if (!lecture.transcript) return;
    navigator.clipboard.writeText(lecture.transcript);
    setCopiedTranscript(true);
    setTimeout(() => setCopiedTranscript(false), 2000);
  }

  function copyNoteMarkdown() {
    if (!note) return;
    const md = formatNoteMarkdown(note, lecture.title, course?.title);
    navigator.clipboard.writeText(md);
    setCopiedNote(true);
    setTimeout(() => setCopiedNote(false), 2000);
  }

  function exportNotePdf() {
    if (!note) return;
    try {
      exportNoteToPdf(note, lecture.title, course?.title);
    } catch (err) {
      alert(err instanceof Error ? err.message : "Could not export PDF.");
    }
  }

  function downloadNoteMarkdown() {
    if (!note) return;
    const md = formatNoteMarkdown(note, lecture.title, course?.title);
    const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${lecture.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-study-notes.md`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function downloadTranscript() {
    if (!lecture.transcript) return;
    const blob = new Blob(
      [
        `Lecture: ${lecture.title}\nCourse: ${course ? `${course.code} - ${course.title}` : "General"}\nDate: ${lecture.createdAt}\n\n=== TRANSCRIPT ===\n\n${lecture.transcript}`,
      ],
      { type: "text/plain" }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${lecture.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-transcript.txt`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="fixed inset-0 z-[80] grid place-items-center overflow-y-auto bg-[#17132d]/60 p-3 backdrop-blur-sm sm:p-5">
      <div className="my-auto max-h-[92vh] w-full max-w-[960px] overflow-hidden rounded-[30px] bg-white shadow-2xl">
        {/* Header */}
        <div className="lecture-notes-modal-header flex items-center justify-between gap-2 border-b border-[#ece8f2] bg-white/90 px-3 py-3.5 backdrop-blur sm:px-6 sm:py-4.5">
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            <span
              className="shrink-0 rounded-lg px-2 py-1 text-[10px] font-black text-white sm:px-2.5"
              style={{ backgroundColor: course?.color || "#7259e8" }}
            >
              {course?.code || "NOTE"}
            </span>
            <div className="min-w-0">
              <h2 className="truncate text-[15px] font-extrabold text-[#17132d] sm:text-[16px]">{lecture.title}</h2>
              <p className="mt-0.5 text-[10px] text-[#868093]">
                {course ? course.title : "Unassigned course"} ·{" "}
                {new Date(lecture.createdAt).toLocaleDateString("en-US", { timeZone: timezone || "UTC" })}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2">
            {onDeleteLecture && (
              <button
                type="button"
                onClick={() => onDeleteLecture(lecture)}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#fecaca] bg-[#fef2f2] px-2.5 text-[11px] font-bold text-[#dc2626] transition hover:bg-[#fee2e2] sm:px-3"
                title="Delete this lecture and notes"
              >
                <Trash2 className="size-3.5" />
                <span className="hidden sm:inline">Delete</span>
              </button>
            )}
            <button
              onClick={close}
              className="grid size-9 place-items-center rounded-xl bg-[#f4f2f7] hover:bg-[#eae6f0]"
              aria-label="Close note"
            >
              <X className="size-4 text-[#443e52]" />
            </button>
          </div>
        </div>

        {/* Modal Tabs + actions — stack on mobile so nothing squishes */}
        {lecture.transcript && (
          <div className="border-b border-[#ece8f2] bg-white px-3 sm:px-6">
            <div className="flex flex-col gap-2 pt-1 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
              <div className="flex min-w-0 items-stretch gap-1 overflow-x-auto [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                <button
                  type="button"
                  onClick={() => setModalTab("notes")}
                  className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap border-b-2 px-2 py-2.5 text-[11px] font-black transition sm:text-xs ${
                    modalTab === "notes"
                      ? "border-[#7259e8] text-[#7259e8]"
                      : "border-transparent text-[#7a7486] hover:text-[#17132d]"
                  }`}
                >
                  <Sparkles className="size-3.5 shrink-0" />
                  <span>Generated Notes</span>
                  {note && (
                    <span className="inline-flex shrink-0 items-center rounded-full bg-[#10b981]/15 px-1.5 py-0.5 text-[9px] font-black leading-none text-[#047857]">
                      Ready
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setModalTab("transcript")}
                  className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap border-b-2 px-2 py-2.5 text-[11px] font-black transition sm:text-xs ${
                    modalTab === "transcript"
                      ? "border-[#7259e8] text-[#7259e8]"
                      : "border-transparent text-[#7a7486] hover:text-[#17132d]"
                  }`}
                >
                  <FileText className="size-3.5 shrink-0" />
                  <span>{lecture.sourceType === "document" ? "Original File" : "Transcript"}</span>
                </button>
              </div>
              {note && (
                <div className="flex flex-wrap items-center gap-1.5 pb-2 sm:pb-0">
                  <button
                    type="button"
                    onClick={() => setNotesFullscreen(true)}
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#e5e1eb] bg-white px-2.5 text-[10px] font-extrabold text-[#534e60] shadow-sm hover:bg-[#faf9fe]"
                    title="Full screen notes preview"
                  >
                    <Maximize2 className="size-3 shrink-0" />
                    <span>Full screen</span>
                  </button>
                  <button
                    type="button"
                    onClick={exportNotePdf}
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#cfc4f6] bg-[#f5f2ff] px-2.5 text-[10px] font-black text-[#7259e8] shadow-sm hover:bg-[#eae3fc]"
                    title="Export PDF"
                  >
                    <FileDown className="size-3 shrink-0" />
                    <span>Export PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={copyNoteMarkdown}
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#e5e1eb] bg-white px-2.5 text-[10px] font-extrabold text-[#534e60] shadow-sm hover:bg-[#faf9fe]"
                    title="Copy Markdown"
                  >
                    {copiedNote ? <Check className="size-3 text-[#10b981]" /> : <Copy className="size-3 shrink-0" />}
                    <span className="hidden sm:inline">{copiedNote ? "Copied" : "Copy"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={generateNotes}
                    disabled={generating}
                    className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#f3eeff] px-2.5 text-[10px] font-extrabold text-[#7259e8] hover:bg-[#eae3fc] disabled:opacity-50"
                    title="Regenerate Notes"
                  >
                    <RefreshCw className={`size-3 shrink-0 ${generating ? "animate-spin" : ""}`} />
                    <span className="hidden sm:inline">{generating ? "Updating..." : "Regenerate"}</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Content body */}
        <div className="grid max-h-[calc(92vh-120px)] overflow-y-auto lg:grid-cols-[1fr_250px]">
          <div className="p-6 sm:p-8 space-y-6">
            {/* Audio Recording Player or Document Card */}
            {lecture.sourceType === "document" ? (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-[#e4ddfa] bg-[#faf8ff] p-4">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#ede8ff] text-[#7259e8]">
                    <FileText className="size-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-[#1e1730]">Document Lecture Material</p>
                    <p className="text-xs text-[#7e778b]">Extracted directly into study notes, flashcards, and quizzes</p>
                  </div>
                </div>
                <div className="flex items-center gap-2 self-start sm:self-auto shrink-0">
                  <button
                    type="button"
                    onClick={() => setFullScreenDoc(true)}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#cfc4f6] bg-[#f5f2ff] px-3 text-xs font-black text-[#7259e8] hover:bg-[#ece7ff] shadow-sm transition"
                  >
                    <Maximize2 className="size-3.5" /> Full Screen
                  </button>
                  <a
                    href={`/api/lectures/${lecture.id}/media`}
                    target="_blank"
                    rel="noreferrer"
                    download
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#cfc4f6] bg-white px-2.5 text-xs font-bold text-[#7259e8] hover:bg-[#f5f2ff]"
                  >
                    <Download className="size-3.5" /> Download original
                  </a>
                </div>
              </div>
            ) : (
              <AudioPlayer
                src={`/api/lectures/${lecture.id}/media`}
                fallbackSrc={`/api/lectures/${lecture.id}/media`}
                title={lecture.title}
                durationHintSeconds={lecture.durationSeconds ?? undefined}
                variant="card"
              />
            )}

            {modalTab === "notes" ? (
              note ? (
                <div className="space-y-4">
                  <div className="flex items-center justify-between sm:hidden">
                    <button
                      onClick={generateNotes}
                      disabled={generating}
                      className="flex items-center gap-1.5 rounded-lg bg-[#f3eeff] px-3 py-1.5 text-[11px] font-black text-[#7259e8]"
                    >
                      <RefreshCw className={`size-3.5 ${generating ? "animate-spin" : ""}`} />
                      {generating ? "Organizing with AI..." : "Regenerate Notes"}
                    </button>
                  </div>
                  <OrganizedNotesDisplay note={note} />

                  {notesFullscreen && note && (
                    <div className="fixed inset-0 z-[120] flex flex-col bg-white">
                      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[#ece8f4] bg-[#faf9fc] px-4 py-3 sm:px-6">
                        <div className="min-w-0">
                          <p className="text-[9px] font-black uppercase tracking-[.14em] text-[#7259e8]">Generated notes</p>
                          <h2 className="truncate text-sm font-black text-[#17132d] sm:text-base">{lecture.title}</h2>
                        </div>
                        <button
                          type="button"
                          onClick={() => setNotesFullscreen(false)}
                          className="grid size-9 shrink-0 place-items-center rounded-xl border border-[#e6e2eb] bg-white text-[#5f586d] hover:bg-[#f4f1fb]"
                          aria-label="Close full screen notes"
                        >
                          <X className="size-4" />
                        </button>
                      </div>
                      <div className="min-h-0 flex-1 overflow-y-auto px-5 py-6 sm:px-10 sm:py-8">
                        <div className="mx-auto w-full max-w-5xl">
                          <OrganizedNotesDisplay note={note} fullscreen />
                        </div>
                      </div>
                    </div>
                  )}

                </div>
              ) : lecture.transcript ? (
                <div className="rounded-3xl border-2 border-dashed border-[#dcd6e8] bg-gradient-to-br from-[#faf9fe] to-[#f4f0ff] p-8 text-center sm:p-10">
                  <div className="mx-auto grid size-14 place-items-center rounded-2xl bg-[#eeeaff] text-[#7259e8] shadow-sm">
                    <Sparkles className="size-7" />
                  </div>
                  <h4 className="mt-4 text-base font-black text-[#17132d]">
                    Organize this lecture into structured notes
                  </h4>
                  <p className="mx-auto mt-2 max-w-md text-xs leading-5 text-[#736d7e]">
                    Our AI will analyze the transcription and extract an executive summary, definitions of core terms, section-by-section lecture breakdowns, key exam takeaways, and active recall study questions.
                  </p>
                  <button
                    onClick={generateNotes}
                    disabled={generating}
                    className="mt-6 inline-flex items-center gap-2 rounded-2xl bg-[#7259e8] px-6 py-3 text-xs font-black text-white shadow-lg shadow-[#7259e8]/25 hover:bg-[#6247de] disabled:opacity-50"
                  >
                    {generating ? (
                      <>
                        <LoaderCircle className="size-4 animate-spin" />
                        Analyzing & organizing notes...
                      </>
                    ) : (
                      <>
                        <Sparkles className="size-4" />
                        Generate Organized Notes with AI
                      </>
                    )}
                  </button>
                </div>
              ) : (
                <div className="rounded-2xl border border-[#ece8f2] p-8 text-center bg-[#faf9fc]">
                  <Clock3 className="mx-auto size-8 text-[#9b95a5]" />
                  <h4 className="mt-3 text-sm font-extrabold text-[#17132d]">Transcript status: {lecture.status}</h4>
                  <p className="mt-1 text-xs text-[#827c8e]">
                    {lecture.status === "processing"
                      ? (lecture.processingError && !String(lecture.processingError).toLowerCase().includes("fail")
                          ? String(lecture.processingError)
                          : "Long lectures are transcribed in parts with Whisper AI. This can take several minutes — progress updates automatically.")
                      : "No transcript generated yet for this recording. You can retry it from Lecture Studio."}
                  </p>
                </div>
              )
            ) : (
              /* Raw transcript tab */
              lecture.sourceType === "document" ? (
                <div className="overflow-hidden rounded-2xl border border-[#e4ddfa] bg-[#faf8ff]">
                  <div className="flex items-center justify-between border-b border-[#ece8f4] bg-[#faf9fe] px-4 py-2.5">
                    <div className="flex items-center gap-2 text-xs font-extrabold text-[#2a2440]">
                      <FileText className="size-4 text-[#7259e8]" />
                      <span>Original Document Preview</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setFullScreenDoc(true)}
                        className="inline-flex h-7 items-center gap-1.5 rounded-md border border-[#cfc4f6] bg-white px-2.5 text-xs font-bold text-[#7259e8] hover:bg-[#f5f2ff] shadow-sm transition"
                      >
                        <Maximize2 className="size-3" /> Full Screen
                      </button>
                      <a
                        href={`/api/lectures/${lecture.id}/media`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex h-7 items-center gap-1 rounded-md border border-[#e6e2eb] bg-white px-2 text-xs font-bold text-[#555064] hover:bg-[#fbfaff]"
                      >
                        New tab
                      </a>
                    </div>
                  </div>
                  <div className="h-[min(65vh,700px)] w-full overflow-hidden bg-white">
                    <PdfPageViewer src={`/api/lectures/${lecture.id}/media?proxy=1`} title={lecture.title} className="h-full" />
                  </div>
                </div>
              ) : lecture.transcript ? (
                <div className="rounded-2xl bg-[#f7f5ff] p-5 border border-[#e4ddfa]">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-2 text-[11px] font-extrabold text-[#7259e8]">
                      <Sparkles className="size-4" /> Whisper AI Transcript
                    </span>
                    <button
                      onClick={copyTranscript}
                      className="flex items-center gap-1.5 rounded-lg bg-white px-2.5 py-1 text-[10px] font-bold text-[#7259e8] shadow-sm hover:bg-[#faf9fe]"
                    >
                      {copiedTranscript ? <Check className="size-3" /> : <Copy className="size-3" />}
                      {copiedTranscript ? "Copied" : "Copy"}
                    </button>
                  </div>
                  <div className="mt-3.5 max-h-[460px] overflow-y-auto rounded-xl bg-white p-4 text-[13px] leading-relaxed text-[#3a3447] border border-[#ece8f5] whitespace-pre-wrap">
                    {lecture.transcript}
                  </div>
                </div>
              ) : (
                <div className="rounded-2xl border border-[#ece8f2] p-8 text-center bg-[#faf9fc]">
                  <Clock3 className="mx-auto size-8 text-[#9b95a5]" />
                  <h4 className="mt-3 text-sm font-extrabold text-[#17132d]">Transcript status: {lecture.status}</h4>
                  <p className="mt-1 text-xs text-[#827c8e]">
                    {lecture.status === "processing"
                      ? (lecture.processingError && !String(lecture.processingError).toLowerCase().includes("fail")
                          ? String(lecture.processingError)
                          : "Long lectures are transcribed in parts with Whisper AI. This can take several minutes — progress updates automatically.")
                      : "No transcript generated yet for this recording. You can retry it from Lecture Studio."}
                  </p>
                </div>
              )
            )}
          </div>

          {/* Modal Sidebar Actions */}
          <aside className="border-t border-[#ece8f2] bg-[#faf9fc] p-6 lg:border-l lg:border-t-0 space-y-4">
            <p className="text-[9px] font-black uppercase tracking-[.15em] text-[#868093]">Actions</p>

            {/* Note generation / regeneration action */}
            {lecture.transcript && (
              <button
                onClick={generateNotes}
                disabled={generating}
                className="flex w-full items-center gap-3 rounded-2xl bg-white p-3.5 text-left shadow-sm border border-[#ece8f2] hover:border-[#cfc6f4] transition disabled:opacity-50"
              >
                <span className="grid size-9 place-items-center rounded-xl bg-[#eeeaff] text-[#7259e8]">
                  <Sparkles className={`size-4 ${generating ? "animate-spin" : ""}`} />
                </span>
                <div>
                  <p className="text-[11px] font-extrabold text-[#17132d]">
                    {note ? "Regenerate AI Notes" : "Generate AI Notes"}
                  </p>
                  <p className="text-[9px] text-[#868093]">
                    {note ? "Re-structure with AI" : "Organize into notes"}
                  </p>
                </div>
              </button>
            )}

            {note && (
              <>
                <button
                  onClick={exportNotePdf}
                  className="note-action-export flex w-full items-center gap-3 rounded-2xl bg-gradient-to-r from-white to-[#fbfaff] p-3.5 text-left shadow-sm border border-[#cfc6f4] hover:border-[#7259e8] transition"
                >
                  <span className="grid size-9 place-items-center rounded-xl bg-[#eeeaff] text-[#7259e8]">
                    <FileDown className="size-4" />
                  </span>
                  <div>
                    <p className="text-[11px] font-extrabold text-[#17132d]">Export PDF Guide</p>
                    <p className="text-[9px] text-[#868093]">Download printable study guide</p>
                  </div>
                </button>

                <button
                  onClick={downloadNoteMarkdown}
                  className="flex w-full items-center gap-3 rounded-2xl bg-white p-3.5 text-left shadow-sm border border-[#ece8f2] hover:border-[#cfc6f4] transition"
                >
                  <span className="grid size-9 place-items-center rounded-xl bg-[#def7ec] text-[#047857]">
                    <Download className="size-4" />
                  </span>
                  <div>
                    <p className="text-[11px] font-extrabold text-[#17132d]">Download Study Notes</p>
                    <p className="text-[9px] text-[#868093]">Export structured .md file</p>
                  </div>
                </button>
              </>
            )}

            <button
              onClick={onStudyLab}
              className="flex w-full items-center gap-3 rounded-2xl bg-white p-3.5 text-left shadow-sm border border-[#ece8f2] hover:border-[#cfc6f4] transition"
            >
              <span className="grid size-9 place-items-center rounded-xl bg-[#eeeaff] text-[#7259e8]">
                <Layers3 className="size-4" />
              </span>
              <div>
                <p className="text-[11px] font-extrabold text-[#17132d]">AI Study Lab</p>
                <p className="text-[9px] text-[#868093]">Generate quizzes & flashcards</p>
              </div>
            </button>

            <button
              onClick={onAskAssistant}
              className="flex w-full items-center gap-3 rounded-2xl bg-white p-3.5 text-left shadow-sm border border-[#ece8f2] hover:border-[#cfc6f4] transition"
            >
              <span className="grid size-9 place-items-center rounded-xl bg-[#eeeaff] text-[#7259e8]">
                <MessageSquareText className="size-4" />
              </span>
              <div>
                <p className="text-[11px] font-extrabold text-[#17132d]">Ask StudyStation</p>
                <p className="text-[9px] text-[#868093]">Ask questions on this lecture</p>
              </div>
            </button>

            <button
              onClick={downloadTranscript}
              disabled={!lecture.transcript}
              className="flex w-full items-center gap-3 rounded-2xl bg-white p-3.5 text-left shadow-sm border border-[#ece8f2] hover:border-[#cfc6f4] transition disabled:opacity-40"
            >
              <span className="grid size-9 place-items-center rounded-xl bg-[#f0edf5] text-[#554e63]">
                <Download className="size-4" />
              </span>
              <div>
                <p className="text-[11px] font-extrabold text-[#17132d]">Download Transcript</p>
                <p className="text-[9px] text-[#868093]">Save raw text document</p>
              </div>
            </button>
          </aside>
        </div>
      </div>

      {/* Full Screen Document / PDF Modal */}
      {fullScreenDoc && lecture.sourceType === "document" && (
        <div className="fixed inset-0 z-[120] flex flex-col bg-[#12101e] p-0 sm:bg-[#12101e]/90 sm:p-4 sm:backdrop-blur-md animate-in fade-in">
          {/* Top Bar — stacks on mobile so title never collapses letter-by-letter */}
          <div className="shrink-0 border-b border-white/10 bg-[#1d192e] px-3 py-2.5 text-white sm:mb-2 sm:rounded-2xl sm:border sm:px-4 sm:py-3 sm:shadow-xl">
            <div className="flex items-center gap-2">
              <div className="grid size-8 shrink-0 place-items-center rounded-lg bg-[#7259e8] text-white sm:size-9 sm:rounded-xl">
                <FileText className="size-4 sm:size-5" />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="truncate text-[13px] font-black sm:text-base">{lecture.title}</h3>
                <p className="truncate text-[10px] text-[#a9a2bc] sm:text-xs">Original document · Full screen</p>
              </div>
              <button
                type="button"
                onClick={() => setFullScreenDoc(false)}
                className="grid size-9 shrink-0 place-items-center rounded-xl bg-white/10 text-white hover:bg-white/20 transition"
                aria-label="Exit Full Screen"
                title="Exit Full Screen (Esc)"
              >
                <X className="size-5" />
              </button>
            </div>
            <div className="mt-2 flex items-center gap-2">
              <a
                href={`/api/lectures/${lecture.id}/media`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 text-xs font-bold text-white hover:bg-white/20 transition sm:flex-none"
              >
                Open in Tab
              </a>
              <a
                href={`/api/lectures/${lecture.id}/media`}
                target="_blank"
                rel="noreferrer"
                download
                className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 text-xs font-bold text-white hover:bg-white/20 transition sm:flex-none"
              >
                <Download className="size-3.5" /> Download
              </a>
            </div>
          </div>
          <div className="relative min-h-0 flex-1 overflow-hidden bg-white sm:rounded-2xl sm:border sm:border-black/10 sm:shadow-2xl">
            <PdfPageViewer
              src={`/api/lectures/${lecture.id}/media?proxy=1`}
              title={lecture.title}
              className="h-full"
            />
          </div>
        </div>
      )}
    </div>
  );
}

// -------------------------------------------------------------------------------------------------
// 3. FUNCTIONAL FLASHCARDS VIEW
// -------------------------------------------------------------------------------------------------
function FunctionalFlashcardsView({
  courses,
  lectures,
  progress,
  onOpenStudyLab,
}: {
  courses: Stage6Course[];
  lectures: Stage6Lecture[];
  progress: PlannerData["progress"];
  onOpenStudyLab: () => void;
}) {
  return (
    <div className="fade-up space-y-6">
      <TitleBlock
        eyebrow="ACTIVE RECALL & SPACED RETENTION"
        title="Flashcard Decks"
        copy="Practice your lecture concepts at the optimal time to reinforce long-term memory."
      />

      {/* Progress Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          ["Ready Lectures", `${progress.processedLectures}`, "Available for revision", BookOpen, "#eeeaff", "#7259e8"],
          ["Completed Tasks", `${progress.completedTasks}`, "Total semester tasks", Check, "#def7ec", "#047857"],
          ["Saved Quiz Attempts", `${progress.quizAttempts}`, "Graded attempts", Target, "#fff0c7", "#9a6a09"],
          [
            "Quiz Average",
            progress.recentQuizAverage !== null ? `${progress.recentQuizAverage}%` : "—",
            "Last 10 quizzes",
            Sparkles,
            "#fce7f3",
            "#be185d",
          ],
        ].map(([label, val, sub, Icon, bg, color]) => (
          <div key={label as string} className="glass-panel rounded-2xl p-4.5 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-[#868093]">{label as string}</span>
              <span
                className="grid size-8 place-items-center rounded-xl text-white text-[10px]"
                style={{ backgroundColor: color as string }}
              >
                <Icon className="size-4" />
              </span>
            </div>
            <p className="mt-2 text-2xl font-black text-[#17132d]">{val as string}</p>
            <p className="mt-1 text-[10px] text-[#868093]">{sub as string}</p>
          </div>
        ))}
      </div>

      <GeneratedFlashcardsLibrary onOpenStudyLab={onOpenStudyLab} />
    </div>
  );
}

// -------------------------------------------------------------------------------------------------
// Formatted Assistant Message Renderer (No asterisks, no raw code artifacts)
// -------------------------------------------------------------------------------------------------
function FormattedAssistantMessage({ content }: { content: string }) {
  if (!content) return null;

  // Clean raw code fences and stray backticks
  const sanitized = content
    .replace(/^```[a-z]*\n?/gim, "")
    .replace(/```$/gm, "")
    .replace(/`/g, "");

  const rawLines = sanitized.split("\n");

  type Block =
    | { type: "heading"; text: string }
    | { type: "list"; items: string[] }
    | { type: "paragraph"; text: string };

  const blocks: Block[] = [];
  let currentList: string[] | null = null;

  const flushList = () => {
    if (currentList && currentList.length > 0) {
      blocks.push({ type: "list", items: currentList });
      currentList = null;
    }
  };

  for (let i = 0; i < rawLines.length; i++) {
    const rawLine = rawLines[i].trim();
    if (!rawLine) {
      flushList();
      continue;
    }

    // Bullet list item: lines starting with *, -, •, or +
    const bulletMatch = rawLine.match(/^[\*\-•\+]\s+(.+)$/);
    if (bulletMatch) {
      if (!currentList) currentList = [];
      currentList.push(bulletMatch[1]);
      continue;
    }

    // Numbered list item: lines starting with 1., 2., etc.
    const numberedMatch = rawLine.match(/^\d+[\.\)]\s+(.+)$/);
    if (numberedMatch) {
      if (!currentList) currentList = [];
      currentList.push(numberedMatch[1]);
      continue;
    }

    flushList();

    // Section headings: e.g. **Direct Answer:**, **Connection to your course:**, **Additional explanation:**
    const cleanHeadingMatch = rawLine.match(
      /^(\*{1,3}|#{1,4})?\s*(Direct Answer|Connection to (?:your )?course|Additional explanation|Key [Tt]akeaways?|Summary|Overview|Important Note|Core Concepts?|Definitions?|Next Steps?)[:\s*]*(\*{1,3})?$/i
    );
    const shortBoldHeadingMatch = rawLine.match(/^\*{2,3}([A-Z][^:*]{2,45}):?\*{2,3}$/);

    if (cleanHeadingMatch) {
      const headingText = cleanHeadingMatch[2].replace(/:$/, "").trim();
      blocks.push({ type: "heading", text: headingText });
      continue;
    }

    if (shortBoldHeadingMatch) {
      const headingText = shortBoldHeadingMatch[1].replace(/:$/, "").trim();
      blocks.push({ type: "heading", text: headingText });
      continue;
    }

    blocks.push({ type: "paragraph", text: rawLine });
  }
  flushList();

  const renderInline = (str: string): React.ReactNode[] => {
    // Replace numerical multiplication like 2 * 3 with 2 × 3 before parsing asterisks
    const safeStr = str.replace(/(\d+)\s*\*\s*(\d+)/g, "$1 × $2");

    // Split by bold patterns: **something**
    const parts = safeStr.split(/(\*\*[^*]+?\*\*)/g);
    return parts.map((part, idx) => {
      if (part.startsWith("**") && part.endsWith("**")) {
        const cleanBold = part.slice(2, -2).replace(/\*/g, "");
        return (
          <strong key={idx} className="font-extrabold text-[#17132d]">
            {cleanBold}
          </strong>
        );
      }

      // Check for single asterisks: *something*
      const subParts = part.split(/(\*[^*]+?\*)/g);
      return (
        <span key={idx}>
          {subParts.map((sub, sIdx) => {
            if (sub.startsWith("*") && sub.endsWith("*")) {
              const cleanEmphasis = sub.slice(1, -1).replace(/\*/g, "");
              return (
                <span key={sIdx} className="font-semibold text-[#17132d]">
                  {cleanEmphasis}
                </span>
              );
            }
            // Strip any remaining raw asterisks completely
            return sub.replace(/\*/g, "");
          })}
        </span>
      );
    });
  };

  return (
    <div className="space-y-2.5 text-[15px] leading-relaxed text-[#2c2638] sm:text-[14px] [&_strong]:text-inherit">
      {blocks.map((block, idx) => {
        if (block.type === "heading") {
          return (
            <div
              key={idx}
              className="mt-3.5 first:mt-0 text-[13px] font-extrabold uppercase tracking-wide text-[#7259e8] sm:text-[12px]"
            >
              {block.text}
            </div>
          );
        }

        if (block.type === "list") {
          return (
            <ul key={idx} className="my-2 space-y-2 pl-0.5">
              {block.items.map((item, itemIdx) => (
                <li key={itemIdx} className="flex items-start gap-2.5 leading-relaxed">
                  <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-[#7259e8]" />
                  <span className="flex-1">{renderInline(item)}</span>
                </li>
              ))}
            </ul>
          );
        }

        return (
          <p key={idx} className="leading-relaxed">
            {renderInline(block.text)}
          </p>
        );
      })}
    </div>
  );
}

// -------------------------------------------------------------------------------------------------
// 4. FUNCTIONAL ASSISTANT VIEW (Ask StudyStation)
// -------------------------------------------------------------------------------------------------
function FunctionalAssistantView({
  studentName,
  lectures,
  courses,
  selectedLectureId,
  setSelectedLectureId,
  messages,
  input,
  setInput,
  loading,
  ask,
  chatThreads,
  activeChatId,
  onNewChat,
  onOpenChat,
  onDeleteChat,
}: {
  studentName: string;
  lectures: Stage6Lecture[];
  courses: Stage6Course[];
  selectedLectureId: string;
  setSelectedLectureId: (id: string) => void;
  messages: ChatMessage[];
  input: string;
  setInput: (value: string) => void;
  loading: boolean;
  ask: (
    question?: string,
    specificLectureId?: string,
    images?: Array<{ mimeType: string; data: string; previewUrl: string }>,
    attachments?: Array<{ name: string; text?: string; mimeType?: string }>
  ) => void;
  chatThreads: StoredChatThread[];
  activeChatId: string;
  onNewChat: () => void;
  onOpenChat: (threadId: string) => void;
  onDeleteChat: (threadId: string) => void;
}) {
  const readyLectures = useMemo(() => lectures.filter((l) => l.status === "ready"), [lectures]);
  const [showFocusPicker, setShowFocusPicker] = useState(false);
  const [showMobileHistory, setShowMobileHistory] = useState(false);
  const [showComposerMenu, setShowComposerMenu] = useState(false);
  const [attachedImages, setAttachedImages] = useState<Array<{ name: string; mimeType: string; data: string; previewUrl: string }>>([]);
  const [attachedFiles, setAttachedFiles] = useState<Array<{ name: string; text?: string; mimeType?: string }>>([]);
  const [isRecordingVoice, setIsRecordingVoice] = useState(false);
  const [voiceNotice, setVoiceNotice] = useState("");
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  const courseMap = useMemo(() => new Map(courses.map((c) => [c.id, c])), [courses]);
  const selectedLabel = useMemo(() => {
    if (selectedLectureId === "all") return "All materials";
    const lecture = readyLectures.find((l) => l.id === selectedLectureId);
    if (!lecture) return "All materials";
    const course = lecture.courseId ? courseMap.get(lecture.courseId) : null;
    return course ? `${course.code} · ${lecture.title}` : lecture.title;
  }, [selectedLectureId, readyLectures, courseMap]);

  function handleFilesSelected(event: React.ChangeEvent<HTMLInputElement>) {
    const files = event.target.files;
    if (!files || files.length === 0) return;

    for (const file of Array.from(files)) {
      if (file.type.startsWith("image/")) {
        const reader = new FileReader();
        reader.onload = () => {
          const result = reader.result as string;
          const cleanBase64 = result.includes(",") ? result.split(",")[1] : result;
          setAttachedImages((prev) => [
            ...prev,
            {
              name: file.name,
              mimeType: file.type || "image/jpeg",
              data: cleanBase64,
              previewUrl: result,
            },
          ]);
        };
        reader.readAsDataURL(file);
      } else {
        const reader = new FileReader();
        reader.onload = () => {
          const text = typeof reader.result === "string" ? reader.result : "";
          setAttachedFiles((prev) => [
            ...prev,
            {
              name: file.name,
              text,
              mimeType: file.type || "text/plain",
            },
          ]);
        };
        reader.readAsText(file);
      }
    }
    event.target.value = "";
  }

  function handleSend(overridePrompt?: string) {
    const textToSend = (overridePrompt ?? input).trim();
    if (!textToSend && attachedImages.length === 0 && attachedFiles.length === 0) return;

    ask(textToSend, undefined, attachedImages, attachedFiles);
    setInput("");
    setAttachedImages([]);
    setAttachedFiles([]);
  }

  function toggleVoice() {
    if (isRecordingVoice) {
      recognitionRef.current?.stop();
      setIsRecordingVoice(false);
      setVoiceNotice("");
      return;
    }

    const win = typeof window !== "undefined" ? (window as SpeechRecognitionWindow) : null;
    const SpeechRec = win?.SpeechRecognition || win?.webkitSpeechRecognition;

    if (!SpeechRec) {
      setVoiceNotice("Speech recognition is not supported in this browser. Please type your request.");
      setTimeout(() => setVoiceNotice(""), 4000);
      return;
    }

    try {
      const recognition = new SpeechRec();
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.lang = "en-US";

      let finalTranscript = "";

      recognition.onresult = (event: SpeechRecognitionEvent) => {
        let interim = "";
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const item = event.results[i];
          if (item.isFinal) {
            finalTranscript += item[0].transcript;
          } else {
            interim += item[0].transcript;
          }
        }
        const text = (finalTranscript || interim).trim();
        if (text) {
          setInput(text);
        }
      };

      recognition.onerror = (event: SpeechRecognitionErrorEvent) => {
        setIsRecordingVoice(false);
        setVoiceNotice(`Microphone: ${event.error || "Unable to listen"}`);
        setTimeout(() => setVoiceNotice(""), 4000);
      };

      recognition.onend = () => {
        setIsRecordingVoice(false);
        setVoiceNotice("");
        const promptText = (finalTranscript || input).trim();
        if (promptText) {
          setInput(promptText);
          inputRef.current?.focus();
        }
      };

      recognitionRef.current = recognition;
      recognition.start();
      setIsRecordingVoice(true);
      setVoiceNotice("Listening… speak your prompt now (will transcribe into input)");
    } catch {
      setIsRecordingVoice(false);
      setVoiceNotice("Could not access microphone.");
      setTimeout(() => setVoiceNotice(""), 4000);
    }
  }

  return (
    <div className="fade-up mx-auto max-w-[1040px] space-y-6">
      <div className="flex items-end justify-between">
        <TitleBlock
          eyebrow="GROUNDED IN YOUR REAL COURSEWORK"
          title="Ask StudyStation"
          copy="Chat history is saved on this device. StudyStation remembers the conversation you are in so you can follow up naturally."
        />
        <span className="hidden items-center gap-1.5 rounded-full bg-[#def7ec] px-3.5 py-1.5 text-[10px] font-extrabold text-[#047857] sm:flex">
          <i className="size-2 rounded-full bg-[#10b981]" /> {courses.length} courses · {readyLectures.length} lectures connected
        </span>
      </div>

      {/* Mobile chat history — sidebar is desktop-only */}
      <div className="lg:hidden space-y-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowMobileHistory((value) => !value)}
            className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-xl border border-[#e5e1e9] bg-white px-3 text-[12px] font-extrabold text-[#2c2638] shadow-sm"
          >
            Chat history
            <span className="rounded-full bg-[#eeeaff] px-2 py-0.5 text-[10px] font-black text-[#5b47bd]">
              {chatThreads.length}
            </span>
          </button>
          <button
            type="button"
            onClick={onNewChat}
            className="inline-flex h-10 shrink-0 items-center justify-center rounded-xl bg-[#7259e8] px-3.5 text-[12px] font-extrabold text-white shadow-sm"
          >
            New chat
          </button>
        </div>
        {showMobileHistory && (
          <div className="max-h-48 space-y-1 overflow-y-auto rounded-2xl border border-[#e5e1e9] bg-white p-2 shadow-sm">
            {chatThreads.length === 0 ? (
              <p className="px-2 py-3 text-center text-[11px] leading-4 text-[#8a8494]">
                Your past StudyStation chats on this phone will show up here after you send a message.
              </p>
            ) : (
              chatThreads.map((thread) => (
                <div
                  key={thread.id}
                  className={`flex items-center gap-1 rounded-xl px-2.5 py-2 ${
                    thread.id === activeChatId ? "bg-[#eeeaff] text-[#5b47bd]" : "text-[#4a4458]"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      onOpenChat(thread.id);
                      setShowMobileHistory(false);
                    }}
                    className="min-w-0 flex-1 truncate text-left text-[12px] font-semibold"
                  >
                    {thread.title}
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteChat(thread.id)}
                    className="shrink-0 rounded-lg px-2 py-1 text-[12px] font-bold text-[#a44e48]"
                    aria-label="Delete chat"
                  >
                    Delete
                  </button>
                </div>
              ))
            )}
          </div>
        )}
      </div>

      <div className="grid min-h-[min(640px,70vh)] overflow-hidden rounded-[28px] border border-[#e5e1e9] bg-white shadow-sm lg:grid-cols-[240px_1fr]">
        {/* Source Sidebar */}
        <aside className="hidden border-r border-[#ece8f0] bg-[#faf9fd] p-5 lg:block space-y-5">
          <div>
            <div className="flex items-center justify-between gap-2">
              <p className="text-[10px] font-black uppercase tracking-[.15em] text-[#868093]">Chat history</p>
              <button
                type="button"
                onClick={onNewChat}
                className="rounded-lg bg-[#7259e8] px-2 py-1 text-[9px] font-extrabold text-white"
              >
                New chat
              </button>
            </div>
            <div className="mt-2 max-h-40 space-y-1 overflow-y-auto pr-1">
              {chatThreads.length === 0 ? (
                <p className="text-[10px] leading-4 text-[#8a8494]">Past conversations with StudyStation AI will appear here.</p>
              ) : (
                chatThreads.map((thread) => (
                  <div
                    key={thread.id}
                    className={`group flex items-center gap-1 rounded-lg px-2 py-1.5 text-left ${
                      thread.id === activeChatId ? "bg-[#eeeaff] text-[#5b47bd]" : "hover:bg-[#f3f0fa] text-[#4a4458]"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onOpenChat(thread.id)}
                      className="min-w-0 flex-1 truncate text-[11px] font-semibold"
                      title={thread.title}
                    >
                      {thread.title}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteChat(thread.id)}
                      className="shrink-0 rounded px-1 text-[10px] font-bold text-[#a44e48] opacity-70 hover:opacity-100"
                      aria-label="Delete chat"
                    >
                      ×
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>

          <div>
            <p className="text-[10px] font-black uppercase tracking-[.15em] text-[#868093]">Knowledge Focus</p>
            <select
              value={selectedLectureId}
              onChange={(e) => setSelectedLectureId(e.target.value)}
              className="mt-2 w-full rounded-xl border border-[#ded8ea] bg-white px-2.5 py-2.5 text-[13px] font-bold text-[#17132d] outline-none"
            >
              <option value="all">All course materials</option>
              {readyLectures.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.title}
                </option>
              ))}
            </select>
          </div>

          <div>
            <p className="text-[9px] font-black uppercase tracking-[.15em] text-[#868093]">Active Courses</p>
            <div className="mt-2 space-y-1.5">
              {courses.map((course) => (
                <div key={course.id} className="flex items-center gap-2 rounded-lg bg-white p-2 border border-[#eeeaf5]">
                  <span className="size-2 rounded-full shrink-0" style={{ backgroundColor: course.color }} />
                  <span className="truncate text-[10px] font-extrabold text-[#17132d]">{course.code}</span>
                </div>
              ))}
            </div>
          </div>


        </aside>

        {/* Chat Thread */}
        <div className="flex min-w-0 flex-col">
          <div className="flex-1 space-y-5 overflow-y-auto p-4 sm:p-6 max-h-[500px]">
            {messages.map((message, index) => (
              <div key={index} className={`flex gap-3 ${message.role === "user" ? "justify-end" : ""}`}>
                {message.role === "assistant" && (
                  <div className="size-8 shrink-0 overflow-hidden rounded-xl border border-[#e8e4f1] bg-white shadow-xs">
                    <Image
                      src={brandLogoSrc()}
                      alt="StudyStation"
                      width={32}
                      height={32}
                      className="size-full object-cover"
                    />
                  </div>
                )}
                <div
                  className={`max-w-[90%] rounded-2xl px-4 py-3 text-[15px] leading-relaxed sm:max-w-[82%] sm:text-[14px] ${
                    message.role === "user"
                      ? "rounded-br-md bg-[#17132d] text-white"
                      : "assistant-bubble rounded-bl-md bg-[#f4f1fb] text-[#2c2638] border border-[#e8e4f1]"
                  }`}
                >
                  {message.role === "user" ? (
                    <div>
                      {message.images && message.images.length > 0 && (
                        <div className="mb-2 flex flex-wrap gap-2">
                          {message.images.map((imgUrl, i) => (
                            <img
                              key={i}
                              src={imgUrl}
                              alt="Attached notes or problem"
                              className="max-h-48 max-w-full rounded-xl border border-white/20 object-cover shadow-sm"
                            />
                          ))}
                        </div>
                      )}
                      {message.attachments && message.attachments.length > 0 && (
                        <div className="mb-2 flex flex-wrap gap-1.5">
                          {message.attachments.map((fileName, i) => (
                            <span
                              key={i}
                              className="inline-flex items-center gap-1 rounded-md bg-white/20 px-2 py-0.5 text-[10px] font-semibold text-white"
                            >
                              <FileText className="size-3" /> {fileName}
                            </span>
                          ))}
                        </div>
                      )}
                      <p className="whitespace-pre-wrap">{message.content}</p>
                    </div>
                  ) : (
                    <FormattedAssistantMessage content={message.content} />
                  )}
                  {message.citation && (
                    <div className="mt-2.5 flex items-center gap-1.5 border-t border-[#ded6ee] pt-2">
                      <span className="rounded-md bg-white px-2 py-0.5 text-[9px] font-black text-[#7259e8] shadow-xs">
                        [Citation: {message.citation}]
                      </span>
                    </div>
                  )}
                </div>
              </div>
            ))}

            {loading && (
              <div className="flex gap-3">
                <div className="size-8 shrink-0 overflow-hidden rounded-xl border border-[#e8e4f1] bg-white shadow-xs">
                  <Image
                    src={brandLogoSrc()}
                    alt="StudyStation"
                    width={32}
                    height={32}
                    className="size-full object-cover"
                  />
                </div>
                <div className="flex items-center gap-1 rounded-2xl rounded-bl-md bg-[#f4f1fb] px-4 py-3.5">
                  {[0, 1, 2].map((i) => (
                    <span
                      key={i}
                      className="size-1.5 animate-bounce rounded-full bg-[#7259e8]"
                      style={{ animationDelay: `${i * 120}ms` }}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Chat Inputs — + menu, multi-line composer, mic next to send */}
          <div className="border-t border-[#ece8f0] bg-white p-3 sm:p-4">
            {selectedLectureId !== "all" && (
              <div className="mb-2 flex items-center gap-2">
                <span className="min-w-0 truncate rounded-full bg-[#eeeaff] px-3 py-1 text-[12px] font-bold text-[#5b47bd]">
                  Focus: {selectedLabel}
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedLectureId("all")}
                  className="shrink-0 text-[12px] font-bold text-[#8a8494]"
                >
                  Clear
                </button>
              </div>
            )}

            {(attachedImages.length > 0 || attachedFiles.length > 0) && (
              <div className="mb-2.5 flex flex-wrap items-center gap-2">
                {attachedImages.map((img, i) => (
                  <div key={`img-${i}-${img.name}`} className="relative">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={img.previewUrl} alt={img.name} className="h-14 w-14 rounded-xl object-cover ring-1 ring-[#e4dff0]" />
                    <button
                      type="button"
                      onClick={() => setAttachedImages((prev) => prev.filter((_, idx) => idx !== i))}
                      className="absolute -right-1.5 -top-1.5 grid size-5 place-items-center rounded-full bg-[#17132d] text-white"
                      aria-label="Remove image"
                    >
                      <X className="size-3" />
                    </button>
                  </div>
                ))}
                {attachedFiles.map((file, i) => (
                  <div key={`file-${i}-${file.name}`} className="flex items-center gap-1.5 rounded-xl border border-[#e4dff0] bg-[#faf9fd] px-2.5 py-1.5 text-[11px] font-semibold text-[#4a4458]">
                    <Paperclip className="size-3.5 text-[#7259e8]" />
                    <span className="max-w-[120px] truncate">{file.name}</span>
                    <button
                      type="button"
                      onClick={() => setAttachedFiles((prev) => prev.filter((_, idx) => idx !== i))}
                      className="text-[#8a8494]"
                      aria-label="Remove file"
                    >
                      <X className="size-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {voiceNotice && (
              <p className="mb-2 text-[11px] font-semibold text-[#7259e8]">{voiceNotice}</p>
            )}

            {showComposerMenu && (
              <div className="mb-2 overflow-hidden rounded-2xl border border-[#e8e4ed] bg-white shadow-sm">
                <p className="border-b border-[#f0ecf5] px-3 py-2 text-[10px] font-black uppercase tracking-[.12em] text-[#8a8494]">
                  Tools & prompts
                </p>
                <div className="grid grid-cols-1 gap-0.5 p-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setShowComposerMenu(false);
                      setShowFocusPicker(true);
                    }}
                    className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[14px] font-semibold text-[#2c2638] hover:bg-[#f7f5fb]"
                  >
                    <span className="grid size-9 place-items-center rounded-xl bg-[#eeeaff] text-[#7259e8]">
                      <BookOpen className="size-4" />
                    </span>
                    Focus a course or lecture
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowComposerMenu(false);
                      fileInputRef.current?.click();
                    }}
                    className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[14px] font-semibold text-[#2c2638] hover:bg-[#f7f5fb]"
                  >
                    <span className="grid size-9 place-items-center rounded-xl bg-[#f4f1fb] text-[#7259e8]">
                      <Paperclip className="size-4" />
                    </span>
                    Attach file or photo
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowComposerMenu(false);
                      cameraInputRef.current?.click();
                    }}
                    className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[14px] font-semibold text-[#2c2638] hover:bg-[#f7f5fb]"
                  >
                    <span className="grid size-9 place-items-center rounded-xl bg-[#f4f1fb] text-[#7259e8]">
                      <Camera className="size-4" />
                    </span>
                    Take a photo
                  </button>
                  {[
                    { label: "Summarize lectures", prompt: "Summarize the main concepts from my lectures" },
                    { label: "Explain simply", prompt: "Explain this like I'm new to the subject" },
                    { label: "Practice questions", prompt: "Generate 3 practice recall questions" },
                  ].map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => {
                        setShowComposerMenu(false);
                        handleSend(item.prompt);
                      }}
                      className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[14px] font-semibold text-[#2c2638] hover:bg-[#f7f5fb]"
                    >
                      <span className="grid size-9 place-items-center rounded-xl bg-[#f4f1fb] text-[#7259e8]">
                        <Sparkles className="size-4" />
                      </span>
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSend();
              }}
              className="rounded-2xl border border-[#ded8e8] bg-[#faf9fd] p-2 focus-within:border-[#7259e8] focus-within:bg-white"
            >
              <textarea
                ref={inputRef}
                value={input}
                onChange={(e) => {
                  setInput(e.target.value);
                  const el = e.target;
                  el.style.height = "auto";
                  el.style.height = `${Math.min(el.scrollHeight, 168)}px`;
                }}
                onKeyDown={(e) => {
                  // Return = new line. Ctrl/⌘+Enter sends.
                  if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                    e.preventDefault();
                    handleSend();
                  }
                }}
                rows={2}
                placeholder={isRecordingVoice ? "Listening… speak now" : "Ask about your coursework…"}
                className="max-h-42 min-h-[52px] w-full resize-none bg-transparent px-2.5 py-2.5 text-[16px] leading-6 text-[#17132d] outline-none placeholder:text-[#aaa4b1]"
              />
              <div className="mt-1 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setShowComposerMenu((v) => !v)}
                  aria-label="More tools"
                  aria-expanded={showComposerMenu}
                  className={`grid size-10 shrink-0 place-items-center rounded-xl transition ${
                    showComposerMenu ? "bg-[#7259e8] text-white" : "bg-[#eeeaff] text-[#7259e8] hover:bg-[#e4dcff]"
                  }`}
                >
                  <Plus className={`size-5 transition ${showComposerMenu ? "rotate-45" : ""}`} />
                </button>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={toggleVoice}
                    aria-label={isRecordingVoice ? "Stop voice listening" : "Speak to AI"}
                    title={isRecordingVoice ? "Stop listening" : "Speak prompt"}
                    className={`grid size-10 shrink-0 place-items-center rounded-xl transition ${
                      isRecordingVoice
                        ? "animate-pulse bg-[#ef4444] text-white shadow-md ring-4 ring-[#ef4444]/30"
                        : "border border-[#e6e1ee] bg-white text-[#635c71] hover:bg-[#f6f4fc] hover:text-[#7259e8]"
                    }`}
                  >
                    {isRecordingVoice ? <MicOff className="size-4" /> : <Mic className="size-5" />}
                  </button>
                  <button
                    type="submit"
                    disabled={loading || (!input.trim() && attachedImages.length === 0 && attachedFiles.length === 0)}
                    className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#7259e8] text-white transition hover:bg-[#6247df] disabled:opacity-40"
                    aria-label="Send message"
                  >
                    <Send className="size-4" />
                  </button>
                </div>
              </div>
            </form>

            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/*,.pdf,.doc,.docx,.txt,.md,.csv"
              onChange={handleFilesSelected}
              className="hidden"
            />
            <input
              ref={cameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handleFilesSelected}
              className="hidden"
            />
          </div>

          {showFocusPicker && (
            <div
              className="fixed inset-0 z-[120] flex items-end justify-center bg-[#17132d]/45 p-3 backdrop-blur-sm sm:items-center"
              role="presentation"
              onMouseDown={(event) => {
                if (event.target === event.currentTarget) setShowFocusPicker(false);
              }}
            >
              <section
                role="dialog"
                aria-modal="true"
                aria-labelledby="focus-picker-title"
                className="ios-glass-sheet max-h-[75vh] w-full max-w-md overflow-hidden rounded-[24px] bg-white shadow-2xl"
              >
                <header className="flex items-center justify-between border-b border-[#eeeaf2] px-4 py-3">
                  <div>
                    <p className="text-[11px] font-black uppercase tracking-[.12em] text-[#7259e8]">Focus</p>
                    <h2 id="focus-picker-title" className="text-[16px] font-extrabold text-[#17132d]">Course or lecture</h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowFocusPicker(false)}
                    aria-label="Close"
                    className="grid size-9 place-items-center rounded-xl bg-[#f4f2f7]"
                  >
                    <X className="size-4" />
                  </button>
                </header>
                <div className="max-h-[60vh] space-y-1 overflow-y-auto p-3">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedLectureId("all");
                      setShowFocusPicker(false);
                    }}
                    className={`flex w-full items-center rounded-xl px-3 py-3 text-left text-[15px] font-bold transition ${
                      selectedLectureId === "all" ? "bg-[#eeeaff] text-[#5b47bd]" : "text-[#17132d] hover:bg-[#faf9fd]"
                    }`}
                  >
                    All course materials
                  </button>
                  {courses.map((course) => {
                    const courseLectures = readyLectures.filter((l) => l.courseId === course.id);
                    if (courseLectures.length === 0) return null;
                    return (
                      <div key={course.id} className="pt-2">
                        <p className="px-3 pb-1 text-[11px] font-black uppercase tracking-wide text-[#8a8494]">
                          {course.code}
                        </p>
                        {courseLectures.map((lecture) => (
                          <button
                            key={lecture.id}
                            type="button"
                            onClick={() => {
                              setSelectedLectureId(lecture.id);
                              setShowFocusPicker(false);
                            }}
                            className={`flex w-full items-center gap-2 rounded-xl px-3 py-3 text-left transition ${
                              selectedLectureId === lecture.id ? "bg-[#eeeaff] text-[#5b47bd]" : "text-[#17132d] hover:bg-[#faf9fd]"
                            }`}
                          >
                            <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: course.color }} />
                            <span className="min-w-0 truncate text-[14px] font-semibold">{lecture.title}</span>
                          </button>
                        ))}
                      </div>
                    );
                  })}
                  {readyLectures.filter((l) => !l.courseId).length > 0 && (
                    <div className="pt-2">
                      <p className="px-3 pb-1 text-[11px] font-black uppercase tracking-wide text-[#8a8494]">Unassigned</p>
                      {readyLectures.filter((l) => !l.courseId).map((lecture) => (
                        <button
                          key={lecture.id}
                          type="button"
                          onClick={() => {
                            setSelectedLectureId(lecture.id);
                            setShowFocusPicker(false);
                          }}
                          className={`flex w-full items-center rounded-xl px-3 py-3 text-left text-[14px] font-semibold transition ${
                            selectedLectureId === lecture.id ? "bg-[#eeeaff] text-[#5b47bd]" : "text-[#17132d] hover:bg-[#faf9fd]"
                          }`}
                        >
                          {lecture.title}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </section>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
