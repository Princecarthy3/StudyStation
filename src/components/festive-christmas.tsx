"use client";

import { useSyncExternalStore } from "react";
import { Snowflake, Sparkles, X } from "lucide-react";
import { isHolidaySeason } from "@/lib/seasonal-brand";

const SNOW_STORAGE_KEY = "studystation_christmas_snow_v1";
const BANNER_DISMISSED_KEY = "studystation_holiday_banner_dismissed_v1";

const noopSubscribe = () => () => {};

function useIsClient() {
  return useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false
  );
}

function subscribeBannerDismissed(callback: () => void) {
  if (typeof window === "undefined") return () => {};
  const onStorage = (event: StorageEvent) => {
    if (event.key === BANNER_DISMISSED_KEY) callback();
  };
  const onCustom = () => callback();
  window.addEventListener("storage", onStorage);
  window.addEventListener("studystation-holiday-banner-change", onCustom);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener("studystation-holiday-banner-change", onCustom);
  };
}

function getBannerDismissedSnapshot() {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(BANNER_DISMISSED_KEY) === "1";
  } catch {
    return false;
  }
}

function subscribeSnowPreference(callback: () => void) {
  if (typeof window === "undefined") return () => {};
  const onStorage = (event: StorageEvent) => {
    if (event.key === SNOW_STORAGE_KEY) callback();
  };
  const onCustom = () => callback();
  window.addEventListener("storage", onStorage);
  window.addEventListener("studystation-snow-change", onCustom);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener("studystation-snow-change", onCustom);
  };
}

function getSnowSnapshot() {
  if (typeof window === "undefined") return true;
  try {
    return window.localStorage.getItem(SNOW_STORAGE_KEY) !== "off";
  } catch {
    return true;
  }
}

export function useChristmasSnowPreference() {
  // Snow stays on for the full holiday window — no header toggle.
  return {
    snowEnabled: isHolidaySeason(),
    toggleSnow: () => {},
  };
}

type SnowFlakeSpec = {
  id: number;
  leftPct: number;
  sizePx: number;
  durationSec: number;
  delaySec: number;
  driftPx: number;
  opacity: number;
  crystalline: boolean;
};

// Deterministic snowflake table to avoid Math.random() calls during render
const HERO_FLAKES: SnowFlakeSpec[] = Array.from({ length: 42 }, (_, i) => ({
  id: i,
  leftPct: ((i * 37 + 11) % 98) + 1,
  sizePx: 8 + ((i * 5) % 14),
  durationSec: 9 + ((i * 1.7) % 10),
  delaySec: -((i * 1.35) % 14),
  driftPx: ((i % 2 === 0 ? 1 : -1) * (16 + ((i * 7) % 30))),
  opacity: 0.5 + ((i % 5) * 0.1),
  crystalline: true,
}));

const APP_FLAKES: SnowFlakeSpec[] = Array.from({ length: 36 }, (_, i) => ({
  id: i,
  leftPct: ((i * 29 + 5) % 97) + 1.5,
  sizePx: 8 + ((i * 4) % 14),
  durationSec: 10 + ((i * 1.6) % 12),
  delaySec: -((i * 1.4) % 16),
  driftPx: ((i % 2 === 0 ? 1 : -1) * (18 + ((i * 6) % 28))),
  opacity: 0.45 + ((i % 5) * 0.1),
  crystalline: true,
}));

const BULB_PALETTE = [
  { color: "#ff4d6d", glow: "rgba(255, 77, 109, 0.72)" },
  { color: "#ffd166", glow: "rgba(255, 209, 102, 0.75)" },
  { color: "#2ec4b6", glow: "rgba(46, 196, 182, 0.7)" },
  { color: "#a78bfa", glow: "rgba(167, 139, 250, 0.72)" },
  { color: "#60a5fa", glow: "rgba(96, 165, 250, 0.72)" },
  { color: "#ff5c7a", glow: "rgba(255, 92, 122, 0.72)" },
  { color: "#34d399", glow: "rgba(52, 211, 153, 0.72)" },
];

export function ChristmasSnowfall({
  variant = "hero",
  enabled = true,
  className = "",
}: {
  variant?: "hero" | "app";
  enabled?: boolean;
  className?: string;
}) {
  const mounted = useIsClient();

  if (!isHolidaySeason() || !mounted || !enabled) return null;

  const flakes = variant === "hero" ? HERO_FLAKES : APP_FLAKES;
  const isFixed = variant === "app";

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none overflow-hidden select-none ${
        isFixed ? "fixed inset-0 z-[22]" : "absolute inset-0 z-[4]"
      } ${className}`}
    >
      {flakes.map((flake) => (
        <span
          key={flake.id}
          className="christmas-snowflake"
          style={{
            left: `${flake.leftPct}%`,
            width: `${flake.sizePx}px`,
            height: `${flake.sizePx}px`,
            opacity: flake.opacity,
            animationDuration: `${flake.durationSec}s`,
            animationDelay: `${flake.delaySec}s`,
            ["--snow-drift" as string]: `${flake.driftPx}px`,
          }}
        >
          {flake.crystalline ? (
            <svg
              viewBox="0 0 24 24"
              className="christmas-flake-svg h-full w-full"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.55"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M12 2v20" />
              <path d="M4.2 7.2l15.6 9.6" />
              <path d="M19.8 7.2L4.2 16.8" />
              <path d="M12 2l-1.6 2.4M12 2l1.6 2.4" />
              <path d="M12 22l-1.6-2.4M12 22l1.6-2.4" />
              <path d="M4.2 7.2l2.5.2M4.2 7.2l1.1 2.3" />
              <path d="M19.8 7.2l-2.5.2M19.8 7.2l-1.1 2.3" />
              <path d="M4.2 16.8l2.5-.2M4.2 16.8l1.1-2.3" />
              <path d="M19.8 16.8l-2.5-.2M19.8 16.8l-1.1-2.3" />
            </svg>
          ) : (
            <span className="block h-full w-full rounded-full bg-white shadow-[0_0_8px_rgba(255,255,255,0.95),0_0_12px_rgba(186,230,253,0.55)]" />
          )}
        </span>
      ))}
    </div>
  );
}

export function ChristmasFairyLights({
  variant = "header",
  className = "",
}: {
  variant?: "header" | "sidebar" | "compact";
  className?: string;
}) {
  if (!isHolidaySeason()) return null;

  const count = variant === "header" ? 22 : variant === "sidebar" ? 8 : 12;
  const height = variant === "header" ? 26 : 22;

  // Gentle scalloped garland curve coordinates in a 0..1000 viewBox
  const step = 1000 / count;
  const cordSegments = Array.from({ length: count }, (_, i) => {
    const x1 = i * step;
    const x2 = (i + 1) * step;
    const cx = (x1 + x2) / 2;
    return `M ${x1.toFixed(1)} 3 Q ${cx.toFixed(1)} 13 ${x2.toFixed(1)} 3`;
  }).join(" ");

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none w-full overflow-hidden select-none ${className}`}
      style={{ height: `${height}px` }}
    >
      <svg
        viewBox={`0 0 1000 ${height}`}
        preserveAspectRatio="none"
        className="h-full w-full overflow-visible"
      >
        <path
          d={cordSegments}
          fill="none"
          stroke={variant === "sidebar" ? "rgba(96, 175, 130, 0.55)" : "rgba(31, 92, 61, 0.42)"}
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        {Array.from({ length: count }, (_, i) => {
          const cx = (i + 0.5) * step;
          const cy = 11.5;
          const palette = BULB_PALETTE[i % BULB_PALETTE.length];
          const dur = 2 + (i % 4) * 0.45;
          const delay = (i * 0.27) % 2.4;
          return (
            <g
              key={i}
              className="christmas-bulb"
              style={{
                animationDuration: `${dur}s`,
                animationDelay: `${delay}s`,
                transformOrigin: `${cx}px ${cy - 4}px`,
              }}
            >
              <rect
                x={cx - 2.3}
                y={cy - 5}
                width="4.6"
                height="3.6"
                rx="1.2"
                fill={variant === "sidebar" ? "#3b4259" : "#244335"}
              />
              <circle
                cx={cx}
                cy={cy + 3}
                r="8.5"
                fill={palette.glow}
                opacity="0.26"
              />
              <ellipse
                cx={cx}
                cy={cy + 2.5}
                rx="4.1"
                ry="5.6"
                fill={palette.color}
              />
              <ellipse
                cx={cx - 1.1}
                cy={cy + 1}
                rx="1.1"
                ry="2"
                fill="#ffffff"
                opacity="0.72"
              />
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function ChristmasCornerOrnaments() {
  if (!isHolidaySeason()) return null;

  return (
    <div aria-hidden="true" className="pointer-events-none select-none">
      {/* Left hanging pine & ruby bauble */}
      <svg
        viewBox="0 0 180 210"
        className="christmas-sway-left absolute -left-2 top-2 z-[6] hidden h-40 w-36 drop-shadow-[0_12px_24px_rgba(23,19,45,0.14)] md:block lg:left-4 lg:h-48 lg:w-44"
      >
        <defs>
          <radialGradient id="bauble-red" cx="35%" cy="30%" r="70%">
            <stop offset="0%" stopColor="#ff94a8" />
            <stop offset="48%" stopColor="#dc2626" />
            <stop offset="100%" stopColor="#7f1d1d" />
          </radialGradient>
          <linearGradient id="pine-grad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#22c55e" />
            <stop offset="100%" stopColor="#14532d" />
          </linearGradient>
        </defs>
        {/* Evergreen corner sprig */}
        <path d="M0,12 Q46,42 96,18 Q58,52 10,64 Z" fill="url(#pine-grad)" opacity="0.92" />
        <path d="M0,34 Q38,76 74,78 Q34,92 0,88 Z" fill="#166534" opacity="0.88" />
        {/* Holly berries */}
        <circle cx="38" cy="36" r="6" fill="#ef4444" />
        <circle cx="49" cy="43" r="5.5" fill="#dc2626" />
        <circle cx="35" cy="48" r="5" fill="#b91c1c" />
        {/* Gold string & ornament */}
        <line x1="74" y1="24" x2="74" y2="108" stroke="#f59e0b" strokeWidth="2.2" />
        <rect x="65" y="106" width="18" height="10" rx="3" fill="#fbbf24" />
        <circle cx="74" cy="144" r="32" fill="url(#bauble-red)" />
        {/* Snow / gold stripe band */}
        <path d="M44,141 Q74,155 104,141" fill="none" stroke="#fde68a" strokeWidth="3.5" strokeLinecap="round" opacity="0.9" />
        <ellipse cx="62" cy="130" rx="7" ry="11" fill="#ffffff" opacity="0.28" transform="rotate(-20 62 130)" />
        {/* Tiny gold bauble */}
        <line x1="120" y1="8" x2="120" y2="62" stroke="#f59e0b" strokeWidth="1.8" />
        <circle cx="120" cy="80" r="18" fill="#fbbf24" />
        <circle cx="114" cy="74" r="4.5" fill="#ffffff" opacity="0.45" />
      </svg>

      {/* Right hanging lavender & gold ornament */}
      <svg
        viewBox="0 0 180 210"
        className="christmas-sway-right absolute -right-2 top-2 z-[6] hidden h-40 w-36 drop-shadow-[0_12px_24px_rgba(23,19,45,0.14)] md:block lg:right-4 lg:h-48 lg:w-44"
      >
        <defs>
          <radialGradient id="bauble-violet" cx="35%" cy="30%" r="70%">
            <stop offset="0%" stopColor="#d8ccff" />
            <stop offset="50%" stopColor="#7259e8" />
            <stop offset="100%" stopColor="#3b2896" />
          </radialGradient>
        </defs>
        <path d="M180,12 Q134,42 84,18 Q122,52 170,64 Z" fill="#15803d" opacity="0.9" />
        <path d="M180,34 Q142,76 106,78 Q146,92 180,88 Z" fill="#166534" opacity="0.88" />
        <circle cx="142" cy="36" r="6" fill="#ef4444" />
        <circle cx="131" cy="43" r="5.5" fill="#dc2626" />
        <line x1="106" y1="22" x2="106" y2="112" stroke="#f59e0b" strokeWidth="2.2" />
        <rect x="97" y="110" width="18" height="10" rx="3" fill="#fbbf24" />
        <circle cx="106" cy="148" r="31" fill="url(#bauble-violet)" />
        {/* Snowflake motif inside bauble */}
        <path d="M106 134v28M94 141l24 14M118 141l-24 14" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" opacity="0.82" />
        <ellipse cx="94" cy="134" rx="6.5" ry="10.5" fill="#ffffff" opacity="0.28" transform="rotate(-18 94 134)" />
        {/* Secondary emerald bauble */}
        <line x1="58" y1="8" x2="58" y2="56" stroke="#f59e0b" strokeWidth="1.8" />
        <circle cx="58" cy="73" r="17" fill="#10b981" />
        <circle cx="52" cy="67" r="4" fill="#ffffff" opacity="0.4" />
      </svg>
    </div>
  );
}

export function WorkspaceChristmasSnow() {
  const { snowEnabled } = useChristmasSnowPreference();
  return <ChristmasSnowfall variant="app" enabled={snowEnabled} />;
}

export function SnowToggleButton({
  className = "",
  variant = "app",
}: {
  className?: string;
  variant?: "app" | "header";
}) {
  const mounted = useIsClient();
  const { snowEnabled, toggleSnow } = useChristmasSnowPreference();

  if (!isHolidaySeason() || !mounted) return null;

  return (
    <button
      type="button"
      onClick={toggleSnow}
      aria-pressed={snowEnabled}
      aria-label={snowEnabled ? "Pause festive snowfall" : "Enable festive snowfall"}
      title={snowEnabled ? "Snowfall on · Click to pause" : "Snowfall paused · Click to enable"}
      className={
        variant === "header"
          ? `inline-flex h-10 items-center gap-1.5 rounded-xl border px-3 text-[12px] font-bold transition ${
              snowEnabled
                ? "border-[#bfdcf8] bg-[#eef7ff]/85 text-[#1d5fa7] shadow-sm hover:bg-[#e1f1ff]"
                : "border-[#ded9ee]/80 bg-white/60 text-[#6c6580] hover:bg-white/90"
            } ${className}`
          : `festive-snow-btn relative grid size-9 place-items-center rounded-xl border shadow-sm transition ${
              snowEnabled
                ? "border-[#bfdcf8] bg-[#eef7ff] text-[#2563eb] hover:bg-[#e0efff]"
                : "border-[#e3dff0] bg-white text-[#7e7792] hover:bg-[#f3f0ff]"
            } ${className}`
      }
    >
      <Snowflake className={`size-4 ${snowEnabled ? "christmas-gentle-spin" : "opacity-65"}`} />
      {variant === "header" && <span className="hidden lg:inline">{snowEnabled ? "Snow" : "Calm"}</span>}
    </button>
  );
}

function getHolidayStatusMessage(): { badge: string; headline: string; subcopy: string } {
  const now = new Date();
  const month = now.getMonth();
  const day = now.getDate();

  if (month === 11 && day < 25) {
    const daysLeft = 25 - day;
    return {
      badge: daysLeft === 1 ? "Christmas Eve · Cozy Study Mode" : `${daysLeft} days to Christmas`,
      headline: "Warm holiday study vibes",
      subcopy: "Wrap up your winter notes, flashcards, and quizzes before the celebrations begin.",
    };
  }
  if (month === 11 && day === 25) {
    return {
      badge: "Merry Christmas from StudyStation",
      headline: "Wishing you joy & peace",
      subcopy: "Take a festive breather or squeeze in a quick flashcard review whenever you want.",
    };
  }
  if (month === 11 && day >= 26) {
    return {
      badge: "Season's Greetings · Year-End Prep",
      headline: "Finish the year strong",
      subcopy: "Organize your semester notes and glide into the new year ahead of schedule.",
    };
  }
  return {
    badge: "Happy New Year · Winter Term",
    headline: "Fresh start for your courses",
    subcopy: "Your festive study space is ready for crisp transcripts, flashcards, and winter goals.",
  };
}

export function WorkspaceHolidayBanner({
  firstName,
  onAskAssistant,
  onOpenPlanner,
}: {
  firstName: string;
  onAskAssistant?: () => void;
  onOpenPlanner?: () => void;
}) {
  const mounted = useIsClient();
  const dismissed = useSyncExternalStore(
    subscribeBannerDismissed,
    getBannerDismissedSnapshot,
    () => false
  );

  if (!isHolidaySeason() || !mounted || dismissed) return null;

  const { badge, headline, subcopy } = getHolidayStatusMessage();

  const dismiss = () => {
    try {
      window.localStorage.setItem(BANNER_DISMISSED_KEY, "1");
      window.dispatchEvent(new Event("studystation-holiday-banner-change"));
    } catch {
      // Ignore storage failures
    }
  };

  return (
    <section
      aria-label="Seasonal holiday greeting"
      className="festive-dashboard-banner relative overflow-hidden rounded-[22px] border p-4 sm:px-6 sm:py-4"
    >
      {/* Decorative soft winter glows */}
      <div className="pointer-events-none absolute -right-8 -top-10 size-36 rounded-full bg-[#ffd166]/20 blur-2xl" />
      <div className="pointer-events-none absolute -bottom-10 left-1/3 size-32 rounded-full bg-[#34d399]/15 blur-2xl" />

      <div className="relative flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3.5 min-w-0">
          <span
            aria-hidden="true"
            className="festive-emblem grid size-11 shrink-0 place-items-center rounded-2xl text-xl shadow-sm"
          >
            🎄
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="festive-badge inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider">
                <Sparkles className="size-3" /> {badge}
              </span>
            </div>
            <p className="festive-banner-title mt-1.5 text-[14px] font-black tracking-tight sm:text-[15px]">
              {headline}, {firstName}!
            </p>
            <p className="festive-banner-copy mt-0.5 text-[11px] leading-relaxed sm:text-[12px]">
              {subcopy}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2 self-end sm:self-center">
          {onAskAssistant && (
            <button
              type="button"
              onClick={onAskAssistant}
              className="festive-cta-btn inline-flex h-8 items-center gap-1.5 rounded-xl px-3 text-[11px] font-extrabold transition"
            >
              <Sparkles className="size-3.5" /> Holiday tutor
            </button>
          )}
          {onOpenPlanner && (
            <button
              type="button"
              onClick={onOpenPlanner}
              className="festive-secondary-btn inline-flex h-8 items-center rounded-xl px-3 text-[11px] font-bold transition"
            >
              Winter plan
            </button>
          )}
          <button
            type="button"
            onClick={dismiss}
            aria-label="Dismiss holiday greeting"
            className="festive-dismiss-btn grid size-8 place-items-center rounded-xl transition"
          >
            <X className="size-3.5" />
          </button>
        </div>
      </div>
    </section>
  );
}
