"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Captions,
  Download,
  LoaderCircle,
  Maximize,
  Minimize,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Volume2,
  VolumeX,
} from "lucide-react";
import type { VideoStoryboard } from "@/lib/video-storyboard";

function formatPlayerTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const rounded = Math.floor(seconds);
  const hrs = Math.floor(rounded / 3600);
  const mins = Math.floor((rounded % 3600) / 60);
  const secs = rounded % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

type CaptionCue = {
  start: number;
  end: number;
  text: string;
};

function buildCaptionCues(storyboard: VideoStoryboard | null): CaptionCue[] {
  if (!storyboard?.scenes?.length) return [];
  const cues: CaptionCue[] = [];
  let cursor = 0;
  for (const scene of storyboard.scenes) {
    const dur = Math.max(3, Number(scene.durationSeconds) || 8);
    const clean = (scene.narration || "").replace(/\s+/g, " ").trim();
    if (clean) {
      cues.push({
        start: cursor,
        end: cursor + dur,
        text: clean,
      });
    }
    cursor += dur;
  }
  return cues;
}

export function YouTubeVideoPlayer({
  primarySrc,
  fallbackSrc,
  poster,
  title,
  storyboard,
  onDownload,
  downloading,
  onRetryRender,
  retrying,
}: {
  primarySrc: string;
  fallbackSrc?: string | null;
  poster?: string | null;
  title: string;
  storyboard: VideoStoryboard | null;
  onDownload?: () => void;
  downloading?: boolean;
  onRetryRender?: () => void;
  retrying?: boolean;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const progressBarRef = useRef<HTMLDivElement | null>(null);
  const hideTimerRef = useRef<number | null>(null);
  const lastTapRef = useRef<{ time: number; side: "left" | "right" | "center" }>({
    time: 0,
    side: "center",
  });

  const [activeSrc, setActiveSrc] = useState(primarySrc);
  const [streamError, setStreamError] = useState(false);
  const [buffering, setBuffering] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [bufferedEnd, setBufferedEnd] = useState(0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [speedOpen, setSpeedOpen] = useState(false);
  const [captionsOn, setCaptionsOn] = useState(true);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [nativeFullscreen, setNativeFullscreen] = useState(false);
  const [theaterFullscreen, setTheaterFullscreen] = useState(false);
  const [seekRipple, setSeekRipple] = useState<{ side: "left" | "right"; key: number } | null>(null);
  const [hoverTime, setHoverTime] = useState<{ ratio: number; seconds: number } | null>(null);
  const [isScrubbing, setIsScrubbing] = useState(false);

  const isFullscreen = nativeFullscreen || theaterFullscreen;

  const cues = useMemo(() => buildCaptionCues(storyboard), [storyboard]);
  const activeCaption = useMemo(() => {
    if (!captionsOn || cues.length === 0) return "";
    const match = cues.find((c) => currentTime >= c.start && currentTime < c.end);
    return match?.text ?? "";
  }, [captionsOn, cues, currentTime]);

  const scheduleControlsHide = useCallback(() => {
    if (hideTimerRef.current) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
    setControlsVisible(true);
    if (playing && !isScrubbing && !speedOpen) {
      hideTimerRef.current = window.setTimeout(() => {
        setControlsVisible(false);
      }, 2800);
    }
  }, [isScrubbing, playing, speedOpen]);

  useEffect(() => {
    if (!playing || isScrubbing || speedOpen) return;
    const timer = window.setTimeout(() => {
      setControlsVisible(false);
    }, 2800);
    return () => window.clearTimeout(timer);
  }, [isScrubbing, playing, speedOpen]);

  useEffect(() => {
    const onFsChange = () => {
      const fsEl =
        document.fullscreenElement ||
        (document as Document & { webkitFullscreenElement?: Element | null }).webkitFullscreenElement;
      const inside = Boolean(fsEl && containerRef.current && fsEl === containerRef.current);
      setNativeFullscreen(inside);
      if (!inside) {
        try {
          (screen.orientation as ScreenOrientation & { unlock?: () => void })?.unlock?.();
        } catch {
          /* ignore */
        }
      }
    };
    document.addEventListener("fullscreenchange", onFsChange);
    document.addEventListener("webkitfullscreenchange", onFsChange);
    return () => {
      document.removeEventListener("fullscreenchange", onFsChange);
      document.removeEventListener("webkitfullscreenchange", onFsChange);
    };
  }, []);

  const togglePlay = useCallback(async () => {
    const video = videoRef.current;
    if (!video || streamError) return;
    if (video.paused || video.ended) {
      // Explicitly ensure unmuted audio starts with user gesture on mobile browsers
      if (muted && volume === 0) {
        video.muted = false;
        video.volume = 1;
        setMuted(false);
        setVolume(1);
      } else {
        video.muted = muted;
        video.volume = volume;
      }
      try {
        await video.play();
      } catch {
        // Fallback: if browser blocks unmuted play somehow, start muted and let user tap volume
        try {
          video.muted = true;
          setMuted(true);
          await video.play();
        } catch {
          /* ignore */
        }
      }
    } else {
      video.pause();
    }
    scheduleControlsHide();
  }, [muted, scheduleControlsHide, streamError, volume]);

  const seekTo = useCallback(
    (nextSeconds: number) => {
      const video = videoRef.current;
      if (!video) return;
      const total = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : duration;
      const clamped = Math.max(0, Math.min(nextSeconds, total || 0));
      video.currentTime = clamped;
      setCurrentTime(clamped);
      scheduleControlsHide();
    },
    [duration, scheduleControlsHide]
  );

  const skipBy = useCallback(
    (delta: number) => {
      const video = videoRef.current;
      const base = video ? video.currentTime : currentTime;
      seekTo(base + delta);
      setSeekRipple({ side: delta < 0 ? "left" : "right", key: Date.now() });
      window.setTimeout(() => {
        setSeekRipple((prev) => (prev && Date.now() - prev.key >= 550 ? null : prev));
      }, 650);
    },
    [currentTime, seekTo]
  );

  const toggleMute = useCallback(() => {
    const video = videoRef.current;
    const nextMuted = !muted;
    setMuted(nextMuted);
    if (video) {
      video.muted = nextMuted;
      if (!nextMuted && video.volume === 0) {
        video.volume = 1;
        setVolume(1);
      }
    }
    scheduleControlsHide();
  }, [muted, scheduleControlsHide]);

  const handleVolumeChange = useCallback(
    (nextVol: number) => {
      const clamped = Math.max(0, Math.min(1, nextVol));
      setVolume(clamped);
      const nextMuted = clamped === 0;
      setMuted(nextMuted);
      if (videoRef.current) {
        videoRef.current.volume = clamped;
        videoRef.current.muted = nextMuted;
      }
      scheduleControlsHide();
    },
    [scheduleControlsHide]
  );

  const handleSpeedSelect = useCallback(
    (rate: number) => {
      setPlaybackRate(rate);
      if (videoRef.current) {
        videoRef.current.playbackRate = rate;
      }
      setSpeedOpen(false);
      scheduleControlsHide();
    },
    [scheduleControlsHide]
  );

  const toggleFullscreen = useCallback(async () => {
    const el = containerRef.current;
    const video = videoRef.current as (HTMLVideoElement & {
      webkitEnterFullscreen?: () => void;
    }) | null;

    if (theaterFullscreen) {
      setTheaterFullscreen(false);
      return;
    }

    const fsDoc = document as Document & {
      webkitExitFullscreen?: () => Promise<void>;
      webkitFullscreenElement?: Element | null;
    };

    if (document.fullscreenElement || fsDoc.webkitFullscreenElement) {
      try {
        if (document.exitFullscreen) await document.exitFullscreen();
        else if (fsDoc.webkitExitFullscreen) await fsDoc.webkitExitFullscreen();
      } catch {
        setNativeFullscreen(false);
      }
      return;
    }

    if (el) {
      const reqEl = el as HTMLDivElement & {
        webkitRequestFullscreen?: () => Promise<void>;
      };
      try {
        if (reqEl.requestFullscreen) {
          await reqEl.requestFullscreen();
          try {
            await (
              screen.orientation as ScreenOrientation & {
                lock?: (orientation: string) => Promise<void>;
              }
            )?.lock?.("landscape");
          } catch {
            /* orientation lock unsupported on desktop or non-fullscreen webview */
          }
          return;
        }
        if (reqEl.webkitRequestFullscreen) {
          await reqEl.webkitRequestFullscreen();
          return;
        }
      } catch {
        /* fallback below */
      }
    }

    // iOS Safari & standalone webview fallback: true CSS viewport theater fullscreen + native fallback
    setTheaterFullscreen(true);
    if (!theaterFullscreen && video && typeof video.webkitEnterFullscreen === "function" && window.innerWidth < 500) {
      // Keep custom YouTube overlay inside CSS fullscreen theater; native webkitEnterFullscreen available if OS blocks viewport
    }
  }, [theaterFullscreen]);

  useEffect(() => {
    if (!isFullscreen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === " " || event.key.toLowerCase() === "k") {
        event.preventDefault();
        void togglePlay();
      } else if (event.key.toLowerCase() === "f") {
        event.preventDefault();
        void toggleFullscreen();
      } else if (event.key === "Escape" && theaterFullscreen) {
        event.preventDefault();
        setTheaterFullscreen(false);
      } else if (event.key.toLowerCase() === "m") {
        event.preventDefault();
        toggleMute();
      } else if (event.key.toLowerCase() === "c") {
        event.preventDefault();
        setCaptionsOn((prev) => !prev);
      } else if (event.key === "ArrowLeft" || event.key.toLowerCase() === "j") {
        event.preventDefault();
        skipBy(-10);
      } else if (event.key === "ArrowRight" || event.key.toLowerCase() === "l") {
        event.preventDefault();
        skipBy(10);
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        handleVolumeChange(volume + 0.1);
      } else if (event.key === "ArrowDown") {
        event.preventDefault();
        handleVolumeChange(volume - 0.1);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    handleVolumeChange,
    isFullscreen,
    skipBy,
    theaterFullscreen,
    toggleFullscreen,
    toggleMute,
    togglePlay,
    volume,
  ]);

  const computeBarRatio = useCallback((clientX: number): number => {
    const bar = progressBarRef.current;
    if (!bar) return 0;
    const rect = bar.getBoundingClientRect();
    if (rect.width <= 0) return 0;
    return Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
  }, []);

  const handleProgressPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    const target = event.currentTarget;
    target.setPointerCapture(event.pointerId);
    setIsScrubbing(true);
    const ratio = computeBarRatio(event.clientX);
    if (duration > 0) {
      seekTo(ratio * duration);
      setHoverTime({ ratio, seconds: ratio * duration });
    }
  };

  const handleProgressPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const ratio = computeBarRatio(event.clientX);
    if (duration > 0) {
      setHoverTime({ ratio, seconds: ratio * duration });
      if (isScrubbing) {
        seekTo(ratio * duration);
      }
    }
  };

  const handleProgressPointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    setIsScrubbing(false);
    setHoverTime(null);
    scheduleControlsHide();
  };

  const handleSurfaceTap = (event: React.MouseEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const xRatio = (event.clientX - rect.left) / Math.max(1, rect.width);
    const side: "left" | "right" | "center" =
      xRatio < 0.32 ? "left" : xRatio > 0.68 ? "right" : "center";

    const now = Date.now();
    const isDoubleTap =
      now - lastTapRef.current.time < 300 && lastTapRef.current.side === side;

    if (isDoubleTap && side !== "center") {
      skipBy(side === "left" ? -10 : 10);
      lastTapRef.current = { time: 0, side: "center" };
      return;
    }

    lastTapRef.current = { time: now, side };

    // On touch / mobile: first tap reveals controls if hidden; otherwise toggles play/pause
    if (!controlsVisible) {
      scheduleControlsHide();
      return;
    }

    void togglePlay();
  };

  const playedPercent = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;
  const bufferedPercent = duration > 0 ? Math.min(100, (bufferedEnd / duration) * 100) : 0;

  return (
    <div
      ref={containerRef}
      tabIndex={0}
      onMouseMove={scheduleControlsHide}
      onMouseLeave={() => {
        if (playing && !speedOpen && !isScrubbing) setControlsVisible(false);
      }}
      className={
        theaterFullscreen
          ? "fixed inset-0 z-[220] flex items-center justify-center bg-black outline-none select-none"
          : "group relative mx-auto w-full max-w-4xl overflow-hidden rounded-2xl border border-[#241f3e] bg-black shadow-lg outline-none select-none"
      }
    >
      <div
        className={`relative flex w-full items-center justify-center bg-black ${
          isFullscreen ? "h-full w-full" : "aspect-video"
        }`}
      >
        {streamError ? (
          <div className="flex h-full w-full flex-col items-center justify-center gap-3 p-6 text-center text-white">
            <AlertCircle className="size-8 text-[#c7b9ff]" />
            <div>
              <p className="text-sm font-black">Video file needs to be prepared for this device</p>
              <p className="mt-1 max-w-sm text-xs text-white/70">
                This video was generated earlier or on another device. Tap below to render a crisp
                copy with full audio here.
              </p>
            </div>
            {onRetryRender && (
              <button
                type="button"
                disabled={retrying}
                onClick={onRetryRender}
                className="inline-flex items-center gap-2 rounded-xl bg-[#7259e8] px-4 py-2.5 text-xs font-extrabold text-white transition hover:bg-[#6046dc] disabled:opacity-60"
              >
                {retrying ? (
                  <LoaderCircle className="size-4 animate-spin" />
                ) : (
                  <RefreshCw className="size-4" />
                )}
                Prepare Video & Audio
              </button>
            )}
          </div>
        ) : (
          <video
            key={activeSrc}
            ref={videoRef}
            src={activeSrc}
            poster={poster || undefined}
            playsInline
            preload="metadata"
            onLoadStart={() => setBuffering(true)}
            onLoadedMetadata={(e) => {
              const vid = e.currentTarget;
              setBuffering(false);
              if (Number.isFinite(vid.duration) && vid.duration > 0) {
                setDuration(vid.duration);
              }
              vid.playbackRate = playbackRate;
              vid.muted = muted;
              vid.volume = volume;
            }}
            onCanPlay={() => setBuffering(false)}
            onWaiting={() => setBuffering(true)}
            onPlaying={() => {
              setPlaying(true);
              setBuffering(false);
            }}
            onPause={() => {
              setPlaying(false);
              setControlsVisible(true);
            }}
            onEnded={() => {
              setPlaying(false);
              setControlsVisible(true);
            }}
            onTimeUpdate={(e) => {
              const vid = e.currentTarget;
              setCurrentTime(vid.currentTime);
              if (Number.isFinite(vid.duration) && vid.duration > 0) {
                setDuration(vid.duration);
              }
              if (vid.buffered.length > 0) {
                setBufferedEnd(vid.buffered.end(vid.buffered.length - 1));
              }
            }}
            onProgress={(e) => {
              const vid = e.currentTarget;
              if (vid.buffered.length > 0) {
                setBufferedEnd(vid.buffered.end(vid.buffered.length - 1));
              }
            }}
            onError={() => {
              setBuffering(false);
              if (fallbackSrc && activeSrc !== fallbackSrc) {
                setActiveSrc(fallbackSrc);
                return;
              }
              setStreamError(true);
            }}
            className="h-full w-full object-contain"
          />
        )}

        {/* Interactive Click/Tap Layer */}
        {!streamError && (
          <div
            onClick={handleSurfaceTap}
            onDoubleClick={(event) => {
              const rect = event.currentTarget.getBoundingClientRect();
              const xRatio = (event.clientX - rect.left) / Math.max(1, rect.width);
              if (xRatio >= 0.32 && xRatio <= 0.68) {
                void toggleFullscreen();
              }
            }}
            className="absolute inset-0 z-10 cursor-pointer"
          />
        )}

        {/* Double-tap Seek Visual Ripples */}
        {seekRipple && (
          <div
            className={`pointer-events-none absolute top-1/2 z-20 flex -translate-y-1/2 flex-col items-center justify-center rounded-full bg-black/55 px-4 py-3 text-white backdrop-blur-sm ${
              seekRipple.side === "left" ? "left-6 sm:left-12" : "right-6 sm:right-12"
            }`}
          >
            {seekRipple.side === "left" ? (
              <RotateCcw className="size-5" />
            ) : (
              <RotateCw className="size-5" />
            )}
            <span className="mt-1 text-[11px] font-black">10s</span>
          </div>
        )}

        {/* Center Buffering / Play Trigger */}
        {!streamError && (buffering || !playing) && (
          <button
            type="button"
            onClick={() => void togglePlay()}
            aria-label={playing ? "Pause video" : "Play video"}
            className="absolute left-1/2 top-1/2 z-20 grid size-14 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-black/65 text-white shadow-xl backdrop-blur-md transition hover:scale-105 hover:bg-[#7259e8] sm:size-16"
          >
            {buffering ? (
              <LoaderCircle className="size-7 animate-spin" />
            ) : (
              <Play className="ml-1 size-7 fill-white" />
            )}
          </button>
        )}

        {/* Top Bar Inside Player (Title in fullscreen) */}
        {isFullscreen && !streamError && (
          <div
            className={`pointer-events-none absolute inset-x-0 top-0 z-20 bg-gradient-to-b from-black/75 to-transparent px-4 py-3 text-white transition-opacity duration-200 ${
              controlsVisible ? "opacity-100" : "opacity-0"
            }`}
          >
            <p className="truncate text-sm font-extrabold drop-shadow">{title}</p>
          </div>
        )}

        {/* Optional Live Narration Captions Overlay */}
        {!streamError && captionsOn && activeCaption && (
          <div
            className={`pointer-events-none absolute inset-x-4 z-20 flex justify-center transition-all duration-200 ${
              controlsVisible ? "bottom-16 sm:bottom-20" : "bottom-4 sm:bottom-6"
            }`}
          >
            <p className="max-w-2xl rounded-lg bg-black/75 px-3 py-1.5 text-center text-[11px] font-semibold leading-snug text-white shadow-md backdrop-blur-sm sm:text-xs">
              {activeCaption}
            </p>
          </div>
        )}

        {/* YouTube-Style Bottom Gradient Control Bar */}
        {!streamError && (
          <div
            onClick={(e) => e.stopPropagation()}
            className={`absolute inset-x-0 bottom-0 z-30 bg-gradient-to-t from-black/90 via-black/60 to-transparent px-3 pb-2.5 pt-8 text-white transition-opacity duration-200 sm:px-4 sm:pb-3 ${
              controlsVisible || !playing ? "opacity-100" : "pointer-events-none opacity-0"
            }`}
          >
            {/* Scrubbable Progress Bar */}
            <div
              ref={progressBarRef}
              onPointerDown={handleProgressPointerDown}
              onPointerMove={handleProgressPointerMove}
              onPointerUp={handleProgressPointerUp}
              onPointerLeave={() => {
                if (!isScrubbing) setHoverTime(null);
              }}
              className="group/bar relative mb-2 flex h-5 cursor-pointer touch-none items-center"
              role="slider"
              aria-label="Seek video timeline"
              aria-valuemin={0}
              aria-valuemax={Math.round(duration || 0)}
              aria-valuenow={Math.round(currentTime)}
            >
              {hoverTime && (
                <div
                  style={{ left: `${Math.min(92, Math.max(8, hoverTime.ratio * 100))}%` }}
                  className="pointer-events-none absolute -top-6 -translate-x-1/2 rounded bg-black/90 px-1.5 py-0.5 text-[10px] font-bold text-white shadow"
                >
                  {formatPlayerTime(hoverTime.seconds)}
                </div>
              )}
              <div className="relative h-1 w-full overflow-hidden rounded-full bg-white/25 transition-all group-hover/bar:h-1.5">
                <div
                  className="absolute inset-y-0 left-0 bg-white/40"
                  style={{ width: `${bufferedPercent}%` }}
                />
                <div
                  className="absolute inset-y-0 left-0 bg-[#8d76ff]"
                  style={{ width: `${playedPercent}%` }}
                />
              </div>
              <span
                className="pointer-events-none absolute size-3 -translate-x-1/2 rounded-full bg-[#b4a4ff] opacity-90 shadow transition-transform group-hover/bar:scale-125 sm:size-3.5"
                style={{ left: `${playedPercent}%` }}
              />
            </div>

            {/* Bottom Controls Row */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1 sm:gap-2">
                <button
                  type="button"
                  onClick={() => void togglePlay()}
                  aria-label={playing ? "Pause" : "Play"}
                  className="grid size-8 place-items-center rounded-lg hover:bg-white/15 sm:size-9"
                >
                  {playing ? (
                    <Pause className="size-4 fill-white sm:size-5" />
                  ) : (
                    <Play className="size-4 fill-white sm:size-5" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => skipBy(-10)}
                  aria-label="Rewind 10 seconds"
                  title="Rewind 10s (J)"
                  className="grid size-8 place-items-center rounded-lg hover:bg-white/15 sm:size-9"
                >
                  <RotateCcw className="size-4" />
                </button>

                <button
                  type="button"
                  onClick={() => skipBy(10)}
                  aria-label="Forward 10 seconds"
                  title="Forward 10s (L)"
                  className="grid size-8 place-items-center rounded-lg hover:bg-white/15 sm:size-9"
                >
                  <RotateCw className="size-4" />
                </button>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={toggleMute}
                    aria-label={muted ? "Unmute audio" : "Mute audio"}
                    title={muted ? "Unmute (M)" : "Mute (M)"}
                    className="grid size-8 place-items-center rounded-lg hover:bg-white/15 sm:size-9"
                  >
                    {muted || volume === 0 ? (
                      <VolumeX className="size-4 text-rose-300 sm:size-5" />
                    ) : (
                      <Volume2 className="size-4 sm:size-5" />
                    )}
                  </button>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={muted ? 0 : volume}
                    onChange={(e) => handleVolumeChange(Number(e.target.value))}
                    aria-label="Volume"
                    className="hidden h-1 w-16 cursor-pointer accent-[#8d76ff] sm:block"
                  />
                </div>

                <span className="ml-1 text-[11px] font-bold tabular-nums text-white/90 sm:text-xs">
                  {formatPlayerTime(currentTime)} <span className="text-white/50">/</span>{" "}
                  {formatPlayerTime(duration || storyboard?.estimatedDurationSeconds || 0)}
                </span>
              </div>

              <div className="relative flex items-center gap-1 sm:gap-1.5">
                {cues.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setCaptionsOn((prev) => !prev)}
                    aria-label="Toggle narration captions"
                    title="Captions (C)"
                    className={`grid size-8 place-items-center rounded-lg transition hover:bg-white/15 sm:size-9 ${
                      captionsOn ? "text-[#b7a6ff] underline decoration-2 underline-offset-4" : "text-white/75"
                    }`}
                  >
                    <Captions className="size-4 sm:size-5" />
                  </button>
                )}

                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setSpeedOpen((prev) => !prev)}
                    aria-label="Playback speed"
                    className="h-8 rounded-lg px-2 text-[11px] font-extrabold text-white/90 hover:bg-white/15 sm:h-9"
                  >
                    {playbackRate}x
                  </button>
                  {speedOpen && (
                    <div className="absolute bottom-10 right-0 z-40 w-24 overflow-hidden rounded-xl border border-white/15 bg-[#161326]/95 py-1 shadow-xl backdrop-blur-md">
                      {[0.75, 1, 1.25, 1.5, 2].map((rate) => (
                        <button
                          key={rate}
                          type="button"
                          onClick={() => handleSpeedSelect(rate)}
                          className={`flex w-full items-center justify-between px-3 py-1.5 text-left text-xs font-bold hover:bg-white/10 ${
                            playbackRate === rate ? "text-[#b7a6ff]" : "text-white"
                          }`}
                        >
                          <span>{rate}x</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {onDownload && (
                  <button
                    type="button"
                    disabled={downloading}
                    onClick={onDownload}
                    aria-label="Download MP4"
                    title="Download MP4"
                    className="grid size-8 place-items-center rounded-lg text-white/90 hover:bg-white/15 disabled:opacity-50 sm:size-9"
                  >
                    {downloading ? (
                      <LoaderCircle className="size-4 animate-spin" />
                    ) : (
                      <Download className="size-4 sm:size-5" />
                    )}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => void toggleFullscreen()}
                  aria-label={isFullscreen ? "Exit full screen" : "Watch in full screen"}
                  title={isFullscreen ? "Exit fullscreen (F)" : "Fullscreen (F)"}
                  className="grid size-8 place-items-center rounded-lg hover:bg-white/15 sm:size-9"
                >
                  {isFullscreen ? (
                    <Minimize className="size-4 sm:size-5" />
                  ) : (
                    <Maximize className="size-4 sm:size-5" />
                  )}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
