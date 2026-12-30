"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { ArrowLeft, ArrowRight, X } from "lucide-react";
import { isVideoGenerationEnabled } from "@/lib/video-feature";
import { brandLogoSrc } from "@/lib/seasonal-brand";

const TOUR_STORAGE_PREFIX = "studystation-app-tour-v2:";

export type TourStep = {
  id: string;
  title: string;
  body: string;
  target: string;
  view?: string;
};

function buildTourSteps(videoEnabled: boolean): TourStep[] {
  return [
  {
    id: "overview",
    target: "dashboard",
    view: "dashboard",
    title: "Your Overview",
    body: "Your home base. See today’s study pulse, upcoming deadlines, recent lectures, and quick launch shortcuts.",
  },
  {
    id: "courses",
    target: "courses",
    view: "courses",
    title: "My Courses",
    body: "Keep every module organized in one place. Lectures, AI notes, tasks, and revision materials stay grouped by course.",
  },
  {
    id: "notes",
    target: "notes",
    view: "notes",
    title: "Notes Library",
    body: "Record or upload lectures, open structured AI notes immediately, read in wide full-screen mode, and export PDFs.",
  },
  {
    id: "flashcards",
    target: "flashcards",
    view: "flashcards",
    title: "Flashcards",
    body: "Review animated 3D flip cards built from your lectures with spaced repetition and confidence tracking.",
  },
  {
    id: "quizzes",
    target: "quizzes",
    view: "quizzes",
    title: "Practice Quizzes",
    body: "Take untimed or custom-timed practice tests in wide full-screen mode with instant grading and answer explanations.",
  },
  {
    id: "study-lab",
    target: "study-lab",
    view: "study-lab",
    title: "AI Study Lab",
    body: videoEnabled
      ? "Generate flashcards, quizzes, or narrated HD AI video lessons from your lectures."
      : "Generate flashcards and practice quizzes from your lectures. Video lessons are in early access.",
  },
  {
    id: "video-studio",
    target: "video-studio",
    view: "video-studio",
    title: "Video Studio",
    body: videoEnabled
      ? "Watch, replay, and download your generated study videos—saved for crisp, instant playback."
      : "Early access — narrated lesson videos unlock here once an admin enables Video Studio for your account.",
  },
  {
    id: "groups",
    target: "study-groups",
    view: "study-groups",
    title: "Study Groups",
    body: "Create or join peer groups, share study resources, chat, and start live study calls without leaving StudyStation.",
  },
  {
    id: "planner",
    target: "planner",
    view: "planner",
    title: "Study Planner",
    body: "Schedule revision blocks, exam countdowns, and daily tasks so nothing slips before finals.",
  },
  {
    id: "assistant",
    target: "assistant",
    view: "assistant",
    title: "Ask StudyStation",
    body: "Chat anytime with your 24/7 AI tutor grounded directly in your uploaded courses, lectures, and notes.",
  },
  ];
}

type Rect = { top: number; left: number; width: number; height: number };
type SidebarBounds = { right: number; bottom: number } | null;
type Phase = "welcome" | "steps";

function storageKey(userId?: string | null) {
  return `${TOUR_STORAGE_PREFIX}${userId || "anon"}`;
}

function readLocalCompleted(userId?: string | null) {
  try {
    return window.localStorage.getItem(storageKey(userId)) === "1";
  } catch {
    return false;
  }
}

function markLocalCompleted(userId?: string | null) {
  try {
    window.localStorage.setItem(storageKey(userId), "1");
  } catch {
    // ignore
  }
}

function LogoMark({ size = 36 }: { size?: number }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={brandLogoSrc()}
      alt=""
      width={size}
      height={size}
      className="shrink-0 rounded-[11px] object-cover"
      style={{ width: size, height: size }}
    />
  );
}

export function AppTour({
  userId,
  firstName,
  tourCompleted = false,
  videoStudioEnabled = false,
  onNavigate,
  onOpenSidebar,
  onCloseSidebar,
}: {
  userId?: string | null;
  firstName?: string;
  /** From the server profile. False for new accounts. */
  tourCompleted?: boolean;
  videoStudioEnabled?: boolean;
  onNavigate: (view: string) => void;
  onOpenSidebar?: () => void;
  onCloseSidebar?: () => void;
}) {
  const TOUR_STEPS = useMemo(
    () => buildTourSteps(isVideoGenerationEnabled(videoStudioEnabled)),
    [videoStudioEnabled]
  );
  const [active, setActive] = useState(false);
  const [phase, setPhase] = useState<Phase>("welcome");
  const [stepIndex, setStepIndex] = useState(0);
  const [targetRect, setTargetRect] = useState<Rect | null>(null);
  const [sidebarBounds, setSidebarBounds] = useState<SidebarBounds>(null);
  const [viewport, setViewport] = useState<{ w: number; h: number }>({ w: 1280, h: 720 });
  const [cardHeight, setCardHeight] = useState(250);
  const cardRef = useRef<HTMLDivElement | null>(null);

  const step = TOUR_STEPS[stepIndex];
  const total = TOUR_STEPS.length;
  const rawName = firstName?.trim() || "";
  const greetingName = !rawName || /^studystation$/i.test(rawName) ? "there" : rawName;

  const measure = useCallback(() => {
    setViewport({ w: window.innerWidth, h: window.innerHeight });

    if (cardRef.current) {
      setCardHeight(cardRef.current.offsetHeight);
    }

    const aside = document.querySelector<HTMLElement>("aside");
    if (aside) {
      const aRect = aside.getBoundingClientRect();
      if (aRect.right > 40 && aRect.width > 120) {
        setSidebarBounds({ right: aRect.right, bottom: aRect.bottom });
      } else {
        setSidebarBounds(null);
      }
    } else {
      setSidebarBounds(null);
    }

    if (phase !== "steps" || !step) return;
    const el = document.querySelector<HTMLElement>(`[data-tour-id="${step.target}"]`);
    if (!el) {
      setTargetRect(null);
      return;
    }

    el.scrollIntoView({ block: "center", inline: "nearest", behavior: "auto" });
    const rect = el.getBoundingClientRect();
    setTargetRect({
      top: rect.top,
      left: rect.left,
      width: rect.width,
      height: rect.height,
    });
  }, [phase, step]);

  // Start automatically for accounts that have not finished the tour.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const force = params.get("tour") === "1" || params.get("tour") === "true";
    const localDone = readLocalCompleted(userId);
    const shouldStart = force || (!tourCompleted && !localDone);

    if (!shouldStart) return;

    const timer = window.setTimeout(() => {
      setPhase("welcome");
      setStepIndex(0);
      setActive(true);
    }, 400);

    return () => window.clearTimeout(timer);
  }, [tourCompleted, userId]);

  useEffect(() => {
    if (!active || phase !== "steps" || !step) return;
    onOpenSidebar?.();
    if (step.view) onNavigate(step.view);
    const frame = window.requestAnimationFrame(() => measure());
    const onResize = () => measure();
    window.addEventListener("resize", onResize);
    window.addEventListener("scroll", onResize, true);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("scroll", onResize, true);
    };
  }, [active, phase, step, measure, onNavigate, onOpenSidebar]);

  useEffect(() => {
    if (!active || phase !== "steps") return;
    const t1 = window.setTimeout(measure, 180);
    const t2 = window.setTimeout(measure, 380);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [active, phase, stepIndex, measure]);

  const finish = useCallback(() => {
    markLocalCompleted(userId);
    setActive(false);
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      onCloseSidebar?.();
    }
    void fetch("/api/workspace-tour", { method: "POST", cache: "no-store" }).catch(() => {
      // local completion is enough to stop reopening on this device
    });
  }, [onCloseSidebar, userId]);

  const startSteps = useCallback(() => {
    setPhase("steps");
    setStepIndex(0);
  }, []);

  const goNext = useCallback(() => {
    if (stepIndex >= total - 1) {
      finish();
      return;
    }
    setStepIndex((value) => value + 1);
  }, [finish, stepIndex, total]);

  const goBack = useCallback(() => {
    if (stepIndex === 0) {
      setPhase("welcome");
      setTargetRect(null);
      return;
    }
    setStepIndex((value) => Math.max(0, value - 1));
  }, [stepIndex]);

  useEffect(() => {
    if (!active) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") finish();
      if (phase === "steps" && event.key === "ArrowRight") goNext();
      if (phase === "steps" && event.key === "ArrowLeft") goBack();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [active, finish, goBack, goNext, phase]);

  const tooltipStyle = useMemo<CSSProperties>(() => {
    if (phase === "welcome") {
      return {
        top: "50%",
        left: "50%",
        transform: "translate(-50%, -50%)",
      };
    }

    const vw = viewport.w;
    const vh = viewport.h;
    const estHeight = Math.max(220, Math.min(cardHeight || 260, vh - 40));

    // Reserve safe sidebar corridor so the walkthrough card NEVER overlaps sidebar tabs.
    const sidebarRight = sidebarBounds?.right ?? (vw >= 1024 ? 252 : 0);
    const spaceRightOfSidebar = vw - sidebarRight - 24;

    // On phones the open drawer leaves little room beside it — prefer centered overlay card.
    if (targetRect && sidebarRight > 40 && spaceRightOfSidebar >= 280 && vw >= 640) {
      const cardWidth = Math.min(370, spaceRightOfSidebar - 16);
      const left = Math.round(sidebarRight + 20);
      const bottomSafeMargin = vw < 1024 ? 88 : 20;
      const maxTop = Math.max(16, vh - estHeight - bottomSafeMargin);
      const desiredTop = targetRect.top - 18;
      return {
        top: Math.max(16, Math.min(desiredTop, maxTop)),
        left,
        width: cardWidth,
        transform: "none",
      };
    }

    // Fallback for narrow portrait phones (< ~530px where sidebar occupies 0..252px):
    // dock cleanly at opposite vertical half from target so the active tab remains visible.
    const mobileWidth = Math.min(360, vw - 24);
    const centeredLeft = Math.max(12, Math.round((vw - mobileWidth) / 2));

    if (!targetRect) {
      return {
        bottom: 20,
        left: centeredLeft,
        width: mobileWidth,
        transform: "none",
      };
    }

    const targetCenterY = targetRect.top + targetRect.height / 2;
    const placeAtBottom = targetCenterY < vh * 0.54;

    if (placeAtBottom) {
      return {
        bottom: vw < 1024 ? 20 : 24,
        left: centeredLeft,
        width: mobileWidth,
        transform: "none",
      };
    }

    return {
      top: 16,
      left: centeredLeft,
      width: mobileWidth,
      transform: "none",
    };
  }, [cardHeight, phase, sidebarBounds, targetRect, viewport]);

  if (!active) return null;

  const pad = 6;
  const highlight =
    phase === "steps" && targetRect
      ? {
          top: Math.max(6, targetRect.top - pad),
          left: Math.max(6, targetRect.left - pad),
          width: targetRect.width + pad * 2,
          height: targetRect.height + pad * 2,
        }
      : null;

  const cardBody =
    phase === "welcome" ? (
      <>
        <div className="flex items-start justify-between gap-3">
          <div className="inline-flex items-center gap-2.5">
            <LogoMark size={40} />
            <div>
              <p className="app-tour-kicker text-[10px] font-black uppercase tracking-[.14em]">
                StudyStation
              </p>
              <p className="app-tour-sub text-[11px] font-semibold">Your guided workspace tour</p>
            </div>
          </div>
          <button
            type="button"
            onClick={finish}
            className="app-tour-close grid size-8 place-items-center rounded-lg transition"
            aria-label="Skip tour"
          >
            <X className="size-4" />
          </button>
        </div>

        <h2 id="app-tour-title" className="app-tour-title mt-5 text-[22px] font-black tracking-[-0.6px]">
          {greetingName === "there" ? "Welcome to your workspace!" : `Welcome, ${greetingName}!`}
        </h2>
        <p className="app-tour-body mt-2 text-[13px] leading-6">
          You’re in your study workspace. We’ll walk through each tab cleanly—from notes, 3D flashcards, and quizzes to
          AI Study Lab and Video Studio.
        </p>

        <div className="mt-6 flex flex-col gap-3">
          <button
            type="button"
            onClick={startSteps}
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#7259e8] px-5 text-sm font-extrabold text-white shadow-[0_10px_24px_rgba(114,89,232,.32)] transition hover:bg-[#6248d5]"
          >
            Start tour <ArrowRight className="size-4" />
          </button>
          <button type="button" onClick={finish} className="app-tour-skip text-center text-[11px] font-semibold transition">
            Skip for now
          </button>
        </div>
      </>
    ) : (
      <>
        <div className="flex items-start justify-between gap-3">
          <div className="app-tour-step-pill inline-flex items-center gap-2 rounded-full px-2.5 py-1 text-[10px] font-black uppercase tracking-[.12em]">
            <LogoMark size={18} />
            Step {stepIndex + 1} of {total}
          </div>
          <button
            type="button"
            onClick={finish}
            className="app-tour-close grid size-8 place-items-center rounded-lg transition"
            aria-label="Skip tour"
          >
            <X className="size-4" />
          </button>
        </div>

        <h2 id="app-tour-title" className="app-tour-title mt-3 text-lg font-black tracking-[-0.4px]">
          {step?.title}
        </h2>
        <p className="app-tour-body mt-2 text-[13px] leading-6">{step?.body}</p>

        <div className="mt-5 flex flex-col gap-3">
          <div className="flex items-center gap-1.5">
            {TOUR_STEPS.map((item, index) => (
              <span
                key={item.id}
                className={`h-1.5 rounded-full transition-all duration-300 ${
                  index === stepIndex
                    ? "app-tour-dot-active w-5"
                    : index < stepIndex
                      ? "app-tour-dot-done w-2.5"
                      : "app-tour-dot w-2.5"
                }`}
              />
            ))}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={goBack}
              className="app-tour-back inline-flex h-10 min-w-0 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-3 text-xs font-extrabold transition"
            >
              <ArrowLeft className="size-3.5 shrink-0" />
              <span>Back</span>
            </button>
            <button
              type="button"
              onClick={goNext}
              className="inline-flex h-10 min-w-0 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-[#7259e8] px-3.5 text-xs font-extrabold text-white shadow-[0_10px_24px_rgba(114,89,232,.32)] transition hover:bg-[#6248d5]"
            >
              <span>{stepIndex >= total - 1 ? "Finish" : "Next"}</span>
              {stepIndex < total - 1 && <ArrowRight className="size-3.5 shrink-0" />}
            </button>
          </div>
        </div>

        <button type="button" onClick={finish} className="app-tour-skip mt-3 text-[11px] font-semibold transition">
          Skip tour
        </button>
      </>
    );

  return (
    <div className="app-tour-root fixed inset-0 z-[120]">
      <div
        className={`absolute inset-0 ${highlight ? "bg-transparent" : "bg-[#120f22]/58 backdrop-blur-[2px]"}`}
        onClick={finish}
      />

      {highlight && (
        <div
          className="app-tour-spotlight pointer-events-none fixed z-[120] rounded-xl border-2 border-[#a998ff] shadow-[0_0_0_9999px_rgba(12,10,24,0.56),0_0_0_5px_rgba(114,89,232,0.4)] transition-all duration-300 ease-out"
          style={{
            top: highlight.top,
            left: highlight.left,
            width: highlight.width,
            height: highlight.height,
          }}
        />
      )}

      {phase === "welcome" ? (
        <div className="pointer-events-none absolute inset-0 z-[122] flex items-center justify-center p-4">
          <div
            ref={cardRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="app-tour-title"
            className="app-tour-card-welcome pointer-events-auto w-full max-w-[390px] rounded-[22px] p-5 sm:p-6"
          >
            {cardBody}
          </div>
        </div>
      ) : (
        <div
          ref={cardRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby="app-tour-title"
          className="app-tour-card fixed z-[122] rounded-[22px] p-5 sm:p-6"
          style={tooltipStyle}
        >
          {cardBody}
        </div>
      )}
    </div>
  );
}

export function resetAppTour(userId?: string | null) {
  try {
    window.localStorage.removeItem(storageKey(userId));
  } catch {
    // ignore
  }
}
