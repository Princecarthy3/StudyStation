"use client";

// COMING_SOON_PLACEHOLDER — deploy probe

import { useCallback, useEffect, useMemo, useState } from "react";
import { Player } from "@remotion/player";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Download,
  FileText,
  Film,
  LoaderCircle,
  Play,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { EducationalVideo } from "@/remotion/EducationalVideo";
import { YouTubeVideoPlayer } from "@/components/youtube-video-player";
import { isVideoGenerationEnabled } from "@/lib/video-feature";
import {
  VIDEO_FPS,
  VIDEO_HEIGHT,
  VIDEO_WIDTH,
  computeStoryboardTimeline,
  type VideoDurationTier,
  type VideoSourceType,
  type VideoStoryboard,
} from "@/lib/video-storyboard";
import { resolveVideoThemeTemplate } from "@/lib/video-themes";
import {
  deleteCachedVideoEntry,
  getCachedVideoEntry,
  syncVideoToDeviceCache,
  type CachedVideoMediaUrls,
} from "@/lib/video-device-cache";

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

export type VideoItem = {
  id: string;
  courseId: string | null;
  lectureId: string | null;
  title: string;
  description: string | null;
  subject: string | null;
  sourceType: VideoSourceType;
  sourceFileName: string | null;
  instructions: string | null;
  selectedDuration: VideoDurationTier;
  actualDurationSeconds: number | null;
  generationStatus: VideoGenerationStatus;
  renderProgress: number;
  storyboard: VideoStoryboard | null;
  videoUrl: string | null;
  downloadUrl: string | null;
  thumbnailUrl: string | null;
  hasAudio?: boolean;
  model: string | null;
  errorMessage: string | null;
  createdAt: string;
  updatedAt: string;
};

type Capabilities = {
  ttsConfigured: boolean;
  ttsProvider: string;
  remoteWorkerConfigured: boolean;
  storageMode?: "device-cache" | "supabase" | "filebase" | "r2";
  videoStudioEnabled?: boolean;
};

const ACTIVE_STATUSES = new Set<VideoGenerationStatus>([
  "queued",
  "analyzing",
  "creating_lesson",
  "preparing_scenes",
  "generating_narration",
  "rendering",
  "saving",
]);

const PIPELINE_STEPS: Array<{
  key: VideoGenerationStatus;
  label: string;
}> = [
  { key: "analyzing", label: "Analysing content" },
  { key: "creating_lesson", label: "Creating lesson" },
  { key: "queued", label: "Queued for worker" },
  { key: "preparing_scenes", label: "Preparing scenes" },
  { key: "generating_narration", label: "Generating narration" },
  { key: "rendering", label: "Rendering video" },
  { key: "saving", label: "Saving video" },
];

function formatDuration(seconds: number | null): string {
  if (!seconds || seconds <= 0) return "—";
  const mins = Math.floor(seconds / 60);
  const secs = Math.round(seconds % 60);
  return mins > 0 ? `${mins}m ${secs}s` : `${secs}s`;
}

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  } catch {
    return iso;
  }
}

function getStatusBadge(status: VideoGenerationStatus) {
  switch (status) {
    case "completed":
      return { label: "Ready", classes: "bg-[#dff8ec] text-[#176b48] border-[#b7ebd2]" };
    case "failed":
      return { label: "Failed", classes: "bg-[#fff1ef] text-[#b4413c] border-[#f3cac6]" };
    case "rendering":
      return { label: "Rendering MP4", classes: "bg-[#eeeaff] text-[#5e47c4] border-[#d7ccff]" };
    case "generating_narration":
      return { label: "Narration", classes: "bg-[#eeeaff] text-[#5e47c4] border-[#d7ccff]" };
    case "queued":
      return { label: "Queued", classes: "bg-[#fff5db] text-[#8f6415] border-[#f3dd9e]" };
    default:
      return { label: "In progress", classes: "bg-[#eeeaff] text-[#5e47c4] border-[#d7ccff]" };
  }
}

export function VideoStudio({
  initialVideoId,
  videoStudioEnabled = false,
  onAccessChange,
  onCreateInStudyLab,
  courseId,
  courseLectureIds,
  embedded = false,
  hideLibrary = false,
  refreshNonce = 0,
  onVideosChange,
  onClosePlayer,
}: {
  initialVideoId?: string | null;
  videoStudioEnabled?: boolean;
  onAccessChange?: (enabled: boolean) => void;
  onCreateInStudyLab?: () => void;
  courseId?: string;
  courseLectureIds?: string[];
  embedded?: boolean;
  hideLibrary?: boolean;
  refreshNonce?: number;
  onVideosChange?: (videos: VideoItem[], loading: boolean) => void;
  onClosePlayer?: () => void;
} = {}) {
  const [videos, setVideos] = useState<VideoItem[]>([]);
  const [capabilities, setCapabilities] = useState<Capabilities | null>(null);
  const [loading, setLoading] = useState(true);
  const [setupError, setSetupError] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // Viewer & library state: starts with initialVideoId if coming from Studio, otherwise browse cards and click to watch
  const [activeVideoId, setActiveVideoId] = useState<string>(initialVideoId || "");
  const [prevInitialVideoId, setPrevInitialVideoId] = useState(initialVideoId);
  if (initialVideoId !== prevInitialVideoId) {
    setPrevInitialVideoId(initialVideoId);
    setActiveVideoId(initialVideoId || "");
  }
  const [librarySearch, setLibrarySearch] = useState("");
  const [busyActionId, setBusyActionId] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [deviceCachedMedia, setDeviceCachedMedia] = useState<Record<string, CachedVideoMediaUrls>>({});

  const loadLibrary = useCallback(async (quiet = false) => {
    try {
      const res = await fetch("/api/video-studio", { cache: "no-store" });
      const data = (await res.json().catch(() => null)) as {
        videos?: VideoItem[];
        capabilities?: Capabilities;
        error?: string;
        setupRequired?: boolean;
      } | null;

      if (!res.ok) {
        if (data?.setupRequired) {
          setSetupError(data.error || "Video Studio migration required.");
        } else {
          setError(data?.error || "Could not load Video Studio.");
        }
        return;
      }

      setSetupError("");
      const nextVideos = data?.videos ?? [];
      setVideos(nextVideos);
      if (data?.capabilities) {
        setCapabilities(data.capabilities);
        if (typeof data.capabilities.videoStudioEnabled === "boolean") {
          onAccessChange?.(data.capabilities.videoStudioEnabled);
        }
      }

      if (initialVideoId && nextVideos.some((v) => v.id === initialVideoId)) {
        setActiveVideoId(initialVideoId);
      }

      // Hydrate any locally cached video/thumbnail URLs silently from IndexedDB
      const hydrated: Record<string, CachedVideoMediaUrls> = {};
      await Promise.all(
        nextVideos
          .filter((v) => v.generationStatus === "completed")
          .map(async (v) => {
            const entry = await getCachedVideoEntry(v.id);
            if (entry && entry.videoBlob.size > 0) {
              hydrated[v.id] = {
                id: entry.id,
                videoUrl: URL.createObjectURL(entry.videoBlob),
                thumbUrl: entry.thumbBlob ? URL.createObjectURL(entry.thumbBlob) : null,
                byteLength: entry.byteLength,
                cachedAt: entry.cachedAt,
              };
            }
          })
      );
      if (Object.keys(hydrated).length > 0) {
        setDeviceCachedMedia((prev) => ({ ...hydrated, ...prev }));
      }
    } catch {
      if (!quiet) setError("Could not connect to Video Studio.");
    } finally {
      setLoading(false);
    }
  }, [initialVideoId, onAccessChange]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) return loadLibrary(false);
    });
    return () => {
      active = false;
    };
  }, [loadLibrary, refreshNonce]);

  const courseVideos = useMemo(() => {
    if (!courseId) return videos;
    const lecSet = new Set(courseLectureIds ?? []);
    return videos.filter(
      (v) => v.courseId === courseId || (v.lectureId ? lecSet.has(v.lectureId) : false)
    );
  }, [videos, courseId, courseLectureIds]);

  useEffect(() => {
    onVideosChange?.(courseVideos, loading);
  }, [courseVideos, loading, onVideosChange]);

  const hasActiveJobs = useMemo(
    () => videos.some((v) => ACTIVE_STATUSES.has(v.generationStatus)),
    [videos]
  );

  useEffect(() => {
    if (!hasActiveJobs) return;
    const interval = window.setInterval(() => {
      void loadLibrary(true);
    }, 2500);
    return () => window.clearInterval(interval);
  }, [hasActiveJobs, loadLibrary]);

  const activeVideo = useMemo(
    () => courseVideos.find((v) => v.id === activeVideoId) ?? null,
    [courseVideos, activeVideoId]
  );

  // Silently cache the selected completed video inside browser IndexedDB without interrupting active playback
  useEffect(() => {
    if (!activeVideo || activeVideo.generationStatus !== "completed") return;
    if (!capabilities || capabilities.storageMode === "filebase" || capabilities.storageMode === "r2") return;
    if (deviceCachedMedia[activeVideo.id]) return;

    let cancelled = false;
    void (async () => {
      const existing = await getCachedVideoEntry(activeVideo.id);
      if (cancelled) return;
      if (existing && existing.videoBlob.size > 0) {
        const typedVideo =
          existing.videoBlob.type === "video/mp4"
            ? existing.videoBlob
            : new Blob([existing.videoBlob], { type: "video/mp4" });
        const typedThumb = existing.thumbBlob
          ? existing.thumbBlob.type === "image/png"
            ? existing.thumbBlob
            : new Blob([existing.thumbBlob], { type: "image/png" })
          : null;
        const media: CachedVideoMediaUrls = {
          id: existing.id,
          videoUrl: URL.createObjectURL(typedVideo),
          thumbUrl: typedThumb ? URL.createObjectURL(typedThumb) : null,
          byteLength: existing.byteLength,
          cachedAt: existing.cachedAt,
        };
        setDeviceCachedMedia((prev) => ({ ...prev, [activeVideo.id]: media }));
        return;
      }

      if (!activeVideo.videoUrl) return;
      const synced = await syncVideoToDeviceCache({
        id: activeVideo.id,
        mediaUrl: activeVideo.videoUrl,
        thumbUrl: activeVideo.thumbnailUrl,
        purgeServerTempAfterCache: false,
      });
      if (!cancelled && synced) {
        setDeviceCachedMedia((prev) => ({ ...prev, [activeVideo.id]: synced }));
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [activeVideo, deviceCachedMedia, capabilities]);

  const activeCached = activeVideo ? deviceCachedMedia[activeVideo.id] ?? null : null;
  const resolvedVideoSrc = activeCached?.videoUrl ?? activeVideo?.videoUrl ?? null;
  const resolvedThumbSrc = activeCached?.thumbUrl ?? activeVideo?.thumbnailUrl ?? null;

  const triggerBlobDownload = (url: string, title: string) => {
    const safeName = `${title.replace(/[^a-zA-Z0-9_-]+/g, "-").slice(0, 60) || "studystation-lesson"}.mp4`;
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = safeName;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  };

  const triggerServerDownload = (url: string) => {
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.rel = "noreferrer";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  };

  const handleDownloadVideo = async (video: VideoItem) => {
    setDownloadingId(video.id);
    setError("");
    setNotice("");
    try {
      const existingCached = deviceCachedMedia[video.id]?.videoUrl;
      if (existingCached) {
        triggerBlobDownload(existingCached, video.title);
        return;
      }

      if (capabilities?.storageMode === "filebase" || capabilities?.storageMode === "r2") {
        if (!video.downloadUrl) throw new Error("Video file is not ready yet.");
        triggerServerDownload(video.downloadUrl);
        return;
      }

      const dbEntry = await getCachedVideoEntry(video.id);
      if (dbEntry && dbEntry.videoBlob.size > 0) {
        const typed =
          dbEntry.videoBlob.type === "video/mp4"
            ? dbEntry.videoBlob
            : new Blob([dbEntry.videoBlob], { type: "video/mp4" });
        const blobUrl = URL.createObjectURL(typed);
        setDeviceCachedMedia((prev) => ({
          ...prev,
          [video.id]: {
            id: video.id,
            videoUrl: blobUrl,
            thumbUrl: dbEntry.thumbBlob ? URL.createObjectURL(dbEntry.thumbBlob) : null,
            byteLength: dbEntry.byteLength,
            cachedAt: dbEntry.cachedAt,
          },
        }));
        triggerBlobDownload(blobUrl, video.title);
        return;
      }

      if (!video.downloadUrl) {
        throw new Error("Video file is not ready yet.");
      }
      triggerServerDownload(video.downloadUrl);
    } catch (dlErr) {
      setError(dlErr instanceof Error ? dlErr.message : "Could not download this video.");
    } finally {
      setDownloadingId(null);
    }
  };

  const selectVideo = useCallback((videoId: string) => {
    setActiveVideoId(videoId);
  }, []);

  const filteredVideos = useMemo(() => {
    const q = librarySearch.trim().toLowerCase();
    if (!q) return courseVideos;
    return courseVideos.filter(
      (v) =>
        v.title.toLowerCase().includes(q) ||
        (v.subject || "").toLowerCase().includes(q) ||
        (v.description || "").toLowerCase().includes(q)
    );
  }, [courseVideos, librarySearch]);

  const handleRetryRender = async (videoId: string) => {
    setBusyActionId(videoId);
    setError("");
    setNotice("");
    try {
      const res = await fetch(`/api/video-studio/${videoId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "retry-render" }),
      });
      const data = (await res.json().catch(() => null)) as { video?: VideoItem; error?: string } | null;
      if (!res.ok || !data?.video) {
        throw new Error(data?.error || "Could not retry video render.");
      }
      await deleteCachedVideoEntry(videoId);
      setDeviceCachedMedia((prev) => {
        const next = { ...prev };
        delete next[videoId];
        return next;
      });
      setVideos((prev) => prev.map((v) => (v.id === videoId ? data.video! : v)));
      setNotice("Re-queued video rendering.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Action failed.");
    } finally {
      setBusyActionId(null);
    }
  };

  const handleDelete = async (videoId: string) => {
    setBusyActionId(videoId);
    setError("");
    try {
      const res = await fetch(`/api/video-studio/${videoId}`, { method: "DELETE" });
      const data = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) throw new Error(data?.error || "Could not delete video.");

      await deleteCachedVideoEntry(videoId);
      setDeviceCachedMedia((prev) => {
        const next = { ...prev };
        delete next[videoId];
        return next;
      });
      setVideos((prev) => prev.filter((v) => v.id !== videoId));
      if (activeVideoId === videoId) {
        setActiveVideoId("");
        onClosePlayer?.();
      }
      setNotice("Video lesson deleted.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete video.");
    } finally {
      setBusyActionId(null);
    }
  };

  const timelineMeta = useMemo(() => {
    if (!activeVideo?.storyboard) return null;
    return computeStoryboardTimeline(activeVideo.storyboard, VIDEO_FPS);
  }, [activeVideo]);


  const effectiveAccess = capabilities?.videoStudioEnabled ?? videoStudioEnabled;
  const VIDEO_STUDIO_COMING_SOON = !isVideoGenerationEnabled(effectiveAccess);
  if (VIDEO_STUDIO_COMING_SOON) {
    if (embedded && courseVideos.length === 0) {
      return null;
    }
    if (!embedded) {
      return (
        <div className="space-y-6">
          <div>
            <p className="text-[10px] font-black uppercase tracking-[.15em] text-[#7259e8]">VIDEO LIBRARY &amp; PLAYER</p>
            <h1 className="mt-1 flex flex-wrap items-center gap-2 text-[25px] font-black tracking-[-1.1px] text-[#17132d] sm:text-[29px]">
              Video Studio
              <span className="rounded-full bg-gradient-to-r from-[#7259e8] to-[#8f77ff] px-2.5 py-1 text-[10px] font-black uppercase tracking-wider text-white shadow-sm">Early Access</span>
            </h1>
            <p className="mt-1.5 max-w-2xl text-[12px] leading-5 text-[#7d7789] sm:text-[13px]">
              Animated, narrated lesson videos from Course Studio are enabled per account.
            </p>
          </div>
          <div className="rounded-[28px] border border-[#e4ddfa] bg-gradient-to-br from-[#faf8ff] via-white to-[#f3efff] p-6 shadow-sm sm:p-10">
            <div className="mx-auto flex max-w-lg flex-col items-center text-center">
              <div className="grid size-16 place-items-center rounded-2xl bg-gradient-to-br from-[#7259e8] to-[#8f77ff] text-white shadow-lg shadow-[#7259e8]/25">
                <Film className="size-8" />
              </div>
              <h2 className="mt-5 text-xl font-black tracking-[-0.5px] text-[#17132d] sm:text-2xl">Video Studio is currently disabled for your account</h2>
              <p className="mt-2 text-sm leading-6 text-[#6f687c]">
                Video lesson generation is disabled by default while rolling out early access. Ask the StudyStation admin to enable Video Studio on your profile, then refresh here!
              </p>
              <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => void loadLibrary(false)}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#7259e8] px-4 py-2.5 text-xs font-black text-white shadow-sm transition hover:bg-[#5f47d6]"
                >
                  <RefreshCw className="size-3.5" /> Check Access
                </button>
                {onCreateInStudyLab ? (
                  <button type="button" onClick={onCreateInStudyLab} className="inline-flex items-center gap-2 rounded-xl border border-[#d9d0f3] bg-white px-4 py-2.5 text-xs font-black text-[#5e47c4] shadow-sm transition hover:bg-[#f7f4ff]">
                    Open Course Studio
                  </button>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      );
    }
  }

  if (hideLibrary) {
    if (!activeVideo) return null;
    return (
      <div
        className="fixed inset-0 z-[115] flex items-end justify-center bg-[#17132d]/60 backdrop-blur-md sm:items-center sm:p-5"
        role="dialog"
        aria-modal="true"
        onMouseDown={(event) => {
          if (event.target === event.currentTarget) {
            setActiveVideoId("");
            onClosePlayer?.();
          }
        }}
      >
        <div className="studio-sheet-enter flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-t-[28px] border border-[#e9e6f2] bg-white shadow-2xl sm:rounded-[28px]">
          <div className="min-h-0 flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
            {error && (
              <div className="rounded-[18px] border border-[#f3cac6] bg-[#fff1ef] px-4 py-3 text-xs font-bold text-[#b4413c]">
                {error}
              </div>
            )}
            {notice && (
              <div className="rounded-[18px] border border-[#b7ebd2] bg-[#dff8ec] px-4 py-3 text-xs font-bold text-[#176b48]">
                {notice}
              </div>
            )}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  {activeVideo.subject && (
                    <span className="rounded-full bg-[#eeeaff] px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-[#5e47c4]">
                      {activeVideo.subject}
                    </span>
                  )}
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold ${
                      getStatusBadge(activeVideo.generationStatus).classes
                    }`}
                  >
                    {getStatusBadge(activeVideo.generationStatus).label}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#7d7789]">
                    <Clock className="size-3" />
                    {formatDuration(activeVideo.actualDurationSeconds)}
                  </span>
                </div>
                <h2 className="text-lg font-black tracking-tight text-[#17132d] sm:text-xl">
                  {activeVideo.title}
                </h2>
                {activeVideo.description && (
                  <p className="text-xs leading-5 text-[#6e6a7e]">{activeVideo.description}</p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {activeVideo.generationStatus === "completed" && resolvedVideoSrc && (
                  <button
                    type="button"
                    disabled={downloadingId === activeVideo.id}
                    onClick={() => void handleDownloadVideo(activeVideo)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#7259e8] px-3.5 py-2 text-xs font-extrabold text-white transition hover:bg-[#5e47c4] disabled:opacity-60"
                  >
                    {downloadingId === activeVideo.id ? (
                      <LoaderCircle className="size-3.5 animate-spin" />
                    ) : (
                      <Download className="size-3.5" />
                    )}
                    Download MP4
                  </button>
                )}
                {(activeVideo.generationStatus === "failed" ||
                  (activeVideo.generationStatus === "completed" && !activeCached)) &&
                  activeVideo.storyboard && (
                  <button
                    type="button"
                    disabled={busyActionId === activeVideo.id}
                    onClick={() => void handleRetryRender(activeVideo.id)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#e5e1ec] bg-[#fbfaff] px-3 py-2 text-xs font-extrabold text-[#362f52] transition hover:bg-[#f2effa] disabled:opacity-50"
                  >
                    <RefreshCw
                      className={`size-3.5 ${busyActionId === activeVideo.id ? "animate-spin" : ""}`}
                    />
                    {activeVideo.generationStatus === "failed" ? "Retry Render" : "Re-render MP4"}
                  </button>
                )}
                <button
                  type="button"
                  disabled={busyActionId === activeVideo.id}
                  onClick={() => void handleDelete(activeVideo.id)}
                  aria-label="Delete video"
                  className="inline-flex items-center justify-center rounded-xl border border-[#f3cac6] bg-[#fff5f4] p-2 text-[#b4413c] transition hover:bg-[#ffe5e3] disabled:opacity-50"
                >
                  <Trash2 className="size-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveVideoId("");
                    onClosePlayer?.();
                  }}
                  aria-label="Close player"
                  className="inline-flex items-center justify-center rounded-xl border border-[#e5e1ec] bg-[#fbfaff] p-2 text-[#4e485b] transition hover:bg-[#f2effa]"
                >
                  <X className="size-4" />
                </button>
              </div>
            </div>

            {ACTIVE_STATUSES.has(activeVideo.generationStatus) && (
              <div className="rounded-2xl border border-[#e5e1ec] bg-[#faf9fd] p-4 space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-2 font-extrabold text-[#2b2544]">
                    <LoaderCircle className="size-4 animate-spin text-[#7259e8]" />
                    {PIPELINE_STEPS.find((s) => s.key === activeVideo.generationStatus)?.label ??
                      "Processing video"}
                  </span>
                  {activeVideo.generationStatus === "rendering" && (
                    <span className="font-black text-[#7259e8]">
                      {activeVideo.renderProgress}% rendered
                    </span>
                  )}
                </div>
                <div className="grid gap-1.5 sm:grid-cols-4 lg:grid-cols-7">
                  {PIPELINE_STEPS.map((step, idx) => {
                    const currentIdx = PIPELINE_STEPS.findIndex(
                      (s) => s.key === activeVideo.generationStatus
                    );
                    const done = idx < currentIdx;
                    const active = idx === currentIdx;
                    return (
                      <div
                        key={step.key}
                        className={`rounded-xl border px-2.5 py-2 text-[10px] transition ${
                          done
                            ? "border-[#b7ebd2] bg-[#dff8ec] text-[#176b48]"
                            : active
                              ? "border-[#7259e8] bg-[#eeeaff] text-[#4f39b8] font-bold"
                              : "border-[#e9e6f2] bg-white text-[#8a8499]"
                        }`}
                      >
                        <div className="flex items-center gap-1 font-extrabold">
                          {done ? (
                            <CheckCircle2 className="size-3 shrink-0" />
                          ) : active ? (
                            <LoaderCircle className="size-3 shrink-0 animate-spin" />
                          ) : (
                            <span className="size-2 rounded-full bg-current opacity-40" />
                          )}
                          <span className="truncate">{step.label}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {activeVideo.generationStatus === "failed" && activeVideo.errorMessage && (
              <div className="rounded-2xl border border-[#f3cac6] bg-[#fff1ef] p-4 text-xs text-[#b4413c]">
                <p className="font-extrabold">Rendering interrupted</p>
                <p className="mt-1">{activeVideo.errorMessage}</p>
              </div>
            )}

            {activeVideo.generationStatus === "completed" && resolvedVideoSrc ? (
              <YouTubeVideoPlayer
                key={activeVideo.id}
                primarySrc={resolvedVideoSrc}
                fallbackSrc={activeVideo.videoUrl}
                poster={resolvedThumbSrc}
                title={activeVideo.title}
                storyboard={activeVideo.storyboard}
                onDownload={() => void handleDownloadVideo(activeVideo)}
                downloading={downloadingId === activeVideo.id}
                onRetryRender={() => void handleRetryRender(activeVideo.id)}
                retrying={busyActionId === activeVideo.id}
              />
            ) : activeVideo.storyboard && timelineMeta ? (
              <div className="space-y-2">
                <div className="mx-auto flex max-w-4xl items-center justify-between rounded-xl border border-[#e5e1ec] bg-[#faf9fd] px-3 py-2 text-[11px] font-semibold text-[#5e47c4]">
                  <span>Visual Slide Preview</span>
                  <span className="text-[#7d7789]">Voice narration unlocks once MP4 rendering completes</span>
                </div>
                <div className="mx-auto max-w-4xl overflow-hidden rounded-2xl border border-[#241f3e] bg-[#0e0c1d] shadow-md">
                  <Player
                    component={EducationalVideo}
                    inputProps={{ storyboard: activeVideo.storyboard }}
                    durationInFrames={timelineMeta.totalDurationInFrames}
                    compositionWidth={VIDEO_WIDTH}
                    compositionHeight={VIDEO_HEIGHT}
                    fps={VIDEO_FPS}
                    controls
                    allowFullscreen
                    style={{ width: "100%", aspectRatio: "16 / 9" }}
                  />
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      {!embedded && (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-[10px] font-black uppercase tracking-[.15em] text-[#7259e8]">
              VIDEO LIBRARY & PLAYER
            </p>
            <h1 className="mt-1 flex flex-wrap items-center gap-2 text-[25px] font-black tracking-[-1.1px] text-[#17132d] sm:text-[29px]">
              Video Studio
              <span className="rounded-full bg-[#7259e8] px-2.5 py-1 text-[10px] font-black uppercase tracking-wider text-white">Early Access</span>
            </h1>
            <p className="mt-1.5 text-[12px] leading-5 text-[#7d7789] sm:text-[13px]">
              Watch and download educational videos created from Course Studio. Click any video card below to play it.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onCreateInStudyLab && (
              <button
                type="button"
                onClick={onCreateInStudyLab}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7259e8] to-[#8f77ff] px-3.5 py-2 text-xs font-black text-white shadow-sm transition hover:brightness-105"
              >
                <Plus className="size-3.5" />
                Create Video in Studio
              </button>
            )}
          </div>
        </div>
      )}

      {setupError && (
        <div className="rounded-[20px] border border-[#f3cac6] bg-[#fff1ef] p-4 text-xs font-semibold text-[#b4413c]">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            <div>
              <p className="font-extrabold">Database migration required</p>
              <p className="mt-1 font-medium">{setupError}</p>
            </div>
          </div>
        </div>
      )}

      {error && (
        <div className="rounded-[18px] border border-[#f3cac6] bg-[#fff1ef] px-4 py-3 text-xs font-bold text-[#b4413c]">
          {error}
        </div>
      )}

      {notice && (
        <div className="rounded-[18px] border border-[#b7ebd2] bg-[#dff8ec] px-4 py-3 text-xs font-bold text-[#176b48]">
          {notice}
        </div>
      )}

      {/* Selected Video Player Theater (opens when a card is clicked or when arriving from AI Study Lab) */}
      {activeVideo && (
        <div className="rounded-[24px] border border-[#e9e6f2] bg-white p-5 shadow-sm sm:p-6 space-y-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                {activeVideo.subject && (
                  <span className="rounded-full bg-[#eeeaff] px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-[#5e47c4]">
                    {activeVideo.subject}
                  </span>
                )}
                {activeVideo.storyboard && (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[#e5e1ec] bg-[#fbfaff] px-2.5 py-0.5 text-[10px] font-bold text-[#4e485b]">
                    <span
                      className="size-2 rounded-full"
                      style={{
                        backgroundColor: resolveVideoThemeTemplate(activeVideo.storyboard.themeId)
                          .previewSwatches[1],
                      }}
                    />
                    {resolveVideoThemeTemplate(activeVideo.storyboard.themeId).name}
                  </span>
                )}
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold ${
                    getStatusBadge(activeVideo.generationStatus).classes
                  }`}
                >
                  {getStatusBadge(activeVideo.generationStatus).label}
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#7d7789]">
                  <Clock className="size-3" />
                  {formatDuration(activeVideo.actualDurationSeconds)}
                </span>
                <span className="text-[11px] font-medium text-[#8e889a]">
                  {formatDate(activeVideo.createdAt)}
                </span>
              </div>
              <h2 className="text-lg font-black tracking-tight text-[#17132d] sm:text-xl">
                {activeVideo.title}
              </h2>
              {activeVideo.description && (
                <p className="text-xs leading-5 text-[#6e6a7e]">{activeVideo.description}</p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {activeVideo.generationStatus === "completed" && resolvedVideoSrc && (
                <button
                  type="button"
                  disabled={downloadingId === activeVideo.id}
                  onClick={() => void handleDownloadVideo(activeVideo)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#7259e8] px-3.5 py-2 text-xs font-extrabold text-white transition hover:bg-[#5e47c4] disabled:opacity-60"
                >
                  {downloadingId === activeVideo.id ? (
                    <LoaderCircle className="size-3.5 animate-spin" />
                  ) : (
                    <Download className="size-3.5" />
                  )}
                  Download MP4
                </button>
              )}
              {(activeVideo.generationStatus === "failed" ||
                (activeVideo.generationStatus === "completed" && !activeCached)) &&
                activeVideo.storyboard && (
                <button
                  type="button"
                  disabled={busyActionId === activeVideo.id}
                  onClick={() => void handleRetryRender(activeVideo.id)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#e5e1ec] bg-[#fbfaff] px-3 py-2 text-xs font-extrabold text-[#362f52] transition hover:bg-[#f2effa] disabled:opacity-50"
                >
                  <RefreshCw
                    className={`size-3.5 ${busyActionId === activeVideo.id ? "animate-spin" : ""}`}
                  />
                  {activeVideo.generationStatus === "failed" ? "Retry Render" : "Re-render MP4"}
                </button>
              )}
              <button
                type="button"
                disabled={busyActionId === activeVideo.id}
                onClick={() => void handleDelete(activeVideo.id)}
                aria-label="Delete video"
                className="inline-flex items-center justify-center rounded-xl border border-[#f3cac6] bg-[#fff5f4] p-2 text-[#b4413c] transition hover:bg-[#ffe5e3] disabled:opacity-50"
              >
                <Trash2 className="size-4" />
              </button>
              <button
                type="button"
                onClick={() => setActiveVideoId("")}
                aria-label="Close player"
                className="inline-flex items-center justify-center rounded-xl border border-[#e5e1ec] bg-[#fbfaff] p-2 text-[#4e485b] transition hover:bg-[#f2effa]"
              >
                <X className="size-4" />
              </button>
            </div>
          </div>

          {/* Real Job Progress Tracker */}
          {ACTIVE_STATUSES.has(activeVideo.generationStatus) && (
            <div className="rounded-2xl border border-[#e5e1ec] bg-[#faf9fd] p-4 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-2 font-extrabold text-[#2b2544]">
                  <LoaderCircle className="size-4 animate-spin text-[#7259e8]" />
                  {PIPELINE_STEPS.find((s) => s.key === activeVideo.generationStatus)?.label ??
                    "Processing video"}
                </span>
                {activeVideo.generationStatus === "rendering" && (
                  <span className="font-black text-[#7259e8]">
                    {activeVideo.renderProgress}% rendered
                  </span>
                )}
              </div>

              <div className="grid gap-1.5 sm:grid-cols-4 lg:grid-cols-7">
                {PIPELINE_STEPS.map((step, idx) => {
                  const currentIdx = PIPELINE_STEPS.findIndex(
                    (s) => s.key === activeVideo.generationStatus
                  );
                  const done = idx < currentIdx;
                  const active = idx === currentIdx;
                  return (
                    <div
                      key={step.key}
                      className={`rounded-xl border px-2.5 py-2 text-[10px] transition ${
                        done
                          ? "border-[#b7ebd2] bg-[#dff8ec] text-[#176b48]"
                          : active
                            ? "border-[#7259e8] bg-[#eeeaff] text-[#4f39b8] font-bold"
                            : "border-[#e9e6f2] bg-white text-[#8a8499]"
                      }`}
                    >
                      <div className="flex items-center gap-1 font-extrabold">
                        {done ? (
                          <CheckCircle2 className="size-3 shrink-0" />
                        ) : active ? (
                          <LoaderCircle className="size-3 shrink-0 animate-spin" />
                        ) : (
                          <span className="size-2 rounded-full bg-current opacity-40" />
                        )}
                        <span className="truncate">{step.label}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {activeVideo.generationStatus === "failed" && activeVideo.errorMessage && (
            <div className="rounded-2xl border border-[#f3cac6] bg-[#fff1ef] p-4 text-xs text-[#b4413c]">
              <p className="font-extrabold">Rendering interrupted</p>
              <p className="mt-1">{activeVideo.errorMessage}</p>
            </div>
          )}

          {activeVideo.generationStatus === "completed" && resolvedVideoSrc ? (
            <YouTubeVideoPlayer
              key={activeVideo.id}
              primarySrc={resolvedVideoSrc}
              fallbackSrc={activeVideo.videoUrl}
              poster={resolvedThumbSrc}
              title={activeVideo.title}
              storyboard={activeVideo.storyboard}
              onDownload={() => void handleDownloadVideo(activeVideo)}
              downloading={downloadingId === activeVideo.id}
              onRetryRender={() => void handleRetryRender(activeVideo.id)}
              retrying={busyActionId === activeVideo.id}
            />
          ) : activeVideo.storyboard && timelineMeta ? (
            <div className="space-y-2">
              <div className="mx-auto flex max-w-4xl items-center justify-between rounded-xl border border-[#e5e1ec] bg-[#faf9fd] px-3 py-2 text-[11px] font-semibold text-[#5e47c4]">
                <span>Visual Slide Preview</span>
                <span className="text-[#7d7789]">Voice narration unlocks once MP4 rendering completes</span>
              </div>
              <div className="mx-auto max-w-4xl overflow-hidden rounded-2xl border border-[#241f3e] bg-[#0e0c1d] shadow-md">
                <Player
                  component={EducationalVideo}
                  inputProps={{ storyboard: activeVideo.storyboard }}
                  durationInFrames={timelineMeta.totalDurationInFrames}
                  compositionWidth={VIDEO_WIDTH}
                  compositionHeight={VIDEO_HEIGHT}
                  fps={VIDEO_FPS}
                  controls
                  allowFullscreen
                  style={{ width: "100%", aspectRatio: "16 / 9" }}
                />
              </div>
            </div>
          ) : null}
        </div>
      )}

      {/* Video Library Cards */}
      <section className="rounded-[24px] border border-[#e9e6f2] bg-white p-5 shadow-sm sm:p-6 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-black text-[#17132d]">
              {embedded ? "Generated Video Lessons" : "Your Generated Videos"}
            </h2>
            <p className="text-xs text-[#7d7789]">
              {courseVideos.length} video lesson{courseVideos.length === 1 ? "" : "s"} — click any card to watch
            </p>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-[#9c96ad]" />
            <input
              type="text"
              value={librarySearch}
              onChange={(e) => setLibrarySearch(e.target.value)}
              placeholder="Search video lessons..."
              className="w-full rounded-xl border border-[#e5e1ec] bg-[#fbfaff] py-2 pl-8 pr-3 text-xs font-semibold text-[#17132d] placeholder-[#9c96ad] focus:border-[#7259e8] focus:outline-none"
            />
          </div>
        </div>

        {loading ? (
          <div className="py-12 text-center">
            <LoaderCircle className="mx-auto size-7 animate-spin text-[#7259e8]" />
            <p className="mt-3 text-xs font-bold text-[#7d7789]">Loading your Video Studio...</p>
          </div>
        ) : filteredVideos.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#e5e1ec] py-12 text-center">
            <div className="mx-auto grid size-12 place-items-center rounded-2xl bg-[#eeeaff] text-[#7259e8]">
              <Film className="size-6" />
            </div>
            <p className="mt-3 text-sm font-black text-[#17132d]">
              {courseVideos.length === 0 ? "No video lessons yet" : "No matching video lessons found"}
            </p>
            <p className="mx-auto mt-1 max-w-sm text-xs text-[#7d7789]">
              {courseVideos.length === 0
                ? "Open this course’s Studio tab and choose Video lesson to generate an educational video."
                : "Try searching by another title or subject."}
            </p>
            {courseVideos.length === 0 && onCreateInStudyLab && (
              <button
                type="button"
                onClick={onCreateInStudyLab}
                className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#7259e8] px-4 py-2 text-xs font-extrabold text-white transition hover:bg-[#5e47c4]"
              >
                <Plus className="size-3.5" />
                Open Studio
              </button>
            )}
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filteredVideos.map((item) => {
              const badge = getStatusBadge(item.generationStatus);
              const selected = item.id === activeVideoId;
              const thumbSrc = deviceCachedMedia[item.id]?.thumbUrl ?? item.thumbnailUrl;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => selectVideo(item.id)}
                  className={`group overflow-hidden rounded-2xl border text-left transition ${
                    selected
                      ? "border-[#7259e8] ring-2 ring-[#7259e8]/20 bg-[#faf9ff]"
                      : "border-[#e9e6f2] bg-white hover:border-[#cfc7ee] hover:shadow-sm"
                  }`}
                >
                  <div className="relative aspect-video w-full overflow-hidden bg-[#120f26]">
                    {thumbSrc ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={thumbSrc}
                        alt={item.title}
                        className="h-full w-full object-cover transition group-hover:scale-[1.03]"
                      />
                    ) : (
                      <div className="flex h-full w-full flex-col items-center justify-center p-4 text-center text-white">
                        {ACTIVE_STATUSES.has(item.generationStatus) ? (
                          <LoaderCircle className="size-7 animate-spin text-[#9b87ff]" />
                        ) : (
                          <Play className="size-7 text-[#9b87ff]" />
                        )}
                        <span className="mt-2 line-clamp-2 text-[11px] font-bold text-[#d8d1ff]">
                          {item.title}
                        </span>
                      </div>
                    )}
                    <div className="absolute inset-0 flex items-center justify-center bg-black/20 opacity-0 transition group-hover:opacity-100">
                      <span className="grid size-11 place-items-center rounded-full bg-[#7259e8] text-white shadow-lg">
                        <Play className="ml-0.5 size-5" />
                      </span>
                    </div>
                    <span
                      className={`absolute left-2.5 top-2.5 rounded-full border px-2 py-0.5 text-[10px] font-extrabold ${badge.classes}`}
                    >
                      {badge.label}
                    </span>
                    <span className="absolute bottom-2 right-2 rounded-md bg-black/75 px-2 py-0.5 text-[10px] font-bold text-white">
                      {formatDuration(item.actualDurationSeconds)}
                    </span>
                  </div>

                  <div className="p-3.5 space-y-1">
                    <div className="flex items-center justify-between gap-2 text-[10px] font-extrabold uppercase tracking-wider text-[#7259e8]">
                      <span className="truncate">{item.subject || "Study Lesson"}</span>
                      <span className="shrink-0 text-[#8e889a] normal-case font-medium">
                        {item.sourceType === "document" ? (
                          <span className="inline-flex items-center gap-0.5">
                            <FileText className="size-2.5" /> Doc
                          </span>
                        ) : null}
                      </span>
                    </div>
                    <div className="line-clamp-2 text-xs font-black text-[#17132d]">
                      {item.title}
                    </div>
                    <div className="flex items-center justify-between text-[11px] font-medium text-[#7d7789]">
                      <span>{formatDate(item.createdAt)}</span>
                      {item.storyboard?.themeId && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#5e5872]">
                          <span
                            className="size-2 rounded-full"
                            style={{
                              backgroundColor: resolveVideoThemeTemplate(item.storyboard.themeId)
                                .previewSwatches[1],
                            }}
                          />
                          {resolveVideoThemeTemplate(item.storyboard.themeId).name}
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
