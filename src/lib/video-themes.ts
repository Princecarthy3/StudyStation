import type { SceneThemeAccent } from "./video-storyboard";

export type VideoThemeId =
  | "midnight-studio"
  | "academic-paper"
  | "chalkboard-classic"
  | "ocean-blueprint"
  | "warm-seminar"
  | "carbon-code";

export type ThemeAccentPalette = {
  primary: string;
  secondary: string;
  soft: string;
  border: string;
  glow: string;
  badgeText: string;
};

export type VideoThemePalette = {
  isDark: boolean;
  bgDeep: string;
  bgSurface: string;
  bgCard: string;
  bgCardSolid: string;
  ink: string;
  muted: string;
  subtleLine: string;
  gridLine: string;
  orbSecondary: string;
  cardBorder: string;
  cardShadow: string;
  chipBg: string;
  chipBorder: string;
  chipText: string;
  headerChipBg: string;
  headerChipBorder: string;
  headerChipText: string;
  captionBg: string;
  captionBorder: string;
  captionText: string;
  progressTrack: string;
  brandDot: string;
  brandGlow: string;
  codeBg: string;
  codeHeaderBg: string;
  codeInk: string;
  svgNodeBgLeft: string;
  svgNodeStrokeLeft: string;
  svgNodeBgRight: string;
  svgNodeStrokeRight: string;
  svgNodeText: string;
  verifiedBg: string;
  verifiedBorder: string;
  verifiedLabel: string;
  verifiedText: string;
};

export type VideoThemeTemplate = {
  id: VideoThemeId;
  name: string;
  tagline: string;
  previewSwatches: [string, string, string];
  fontSans: string;
  fontMono: string;
  gridStyle: "grid" | "dots" | "chalk" | "clean";
  cardRadius: number;
  palette: VideoThemePalette;
  accents: Record<SceneThemeAccent, ThemeAccentPalette>;
};

export const FONT_SANS_DEFAULT =
  "'Plus Jakarta Sans', 'Inter', 'Segoe UI', system-ui, -apple-system, sans-serif";
export const FONT_SERIF_ACADEMIC =
  "'Georgia', 'Cambria', 'Times New Roman', serif";
export const FONT_MONO_DEFAULT =
  "'JetBrains Mono', 'Fira Code', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";

export const VIDEO_THEME_TEMPLATES: Record<VideoThemeId, VideoThemeTemplate> = {
  "midnight-studio": {
    id: "midnight-studio",
    name: "Midnight Studio",
    tagline: "Deep indigo studio dark with vibrant violet highlights",
    previewSwatches: ["#0e0c1d", "#7259e8", "#34d399"],
    fontSans: FONT_SANS_DEFAULT,
    fontMono: FONT_MONO_DEFAULT,
    gridStyle: "grid",
    cardRadius: 18,
    palette: {
      isDark: true,
      bgDeep: "#0e0c1d",
      bgSurface: "#17142e",
      bgCard: "rgba(27, 23, 52, 0.90)",
      bgCardSolid: "#1b1734",
      ink: "#f8f7ff",
      muted: "#b8b2d8",
      subtleLine: "rgba(255, 255, 255, 0.1)",
      gridLine: "rgba(255, 255, 255, 0.035)",
      orbSecondary: "rgba(114, 89, 232, 0.22)",
      cardBorder: "rgba(255, 255, 255, 0.12)",
      cardShadow: "0 10px 26px rgba(0, 0, 0, 0.28)",
      chipBg: "rgba(255, 255, 255, 0.06)",
      chipBorder: "rgba(255, 255, 255, 0.14)",
      chipText: "#e6e1ff",
      headerChipBg: "rgba(255, 255, 255, 0.05)",
      headerChipBorder: "rgba(255, 255, 255, 0.1)",
      headerChipText: "#e5e0ff",
      captionBg: "rgba(9, 8, 22, 0.92)",
      captionBorder: "rgba(255, 255, 255, 0.14)",
      captionText: "#f8f7ff",
      progressTrack: "rgba(255, 255, 255, 0.08)",
      brandDot: "#9b87ff",
      brandGlow: "#7259e8",
      codeBg: "#0a0d1a",
      codeHeaderBg: "rgba(255, 255, 255, 0.05)",
      codeInk: "#cbd5e1",
      svgNodeBgLeft: "#241e48",
      svgNodeStrokeLeft: "#9b87ff",
      svgNodeBgRight: "#132e35",
      svgNodeStrokeRight: "#2dd4bf",
      svgNodeText: "#ffffff",
      verifiedBg: "rgba(52, 211, 153, 0.14)",
      verifiedBorder: "rgba(52, 211, 153, 0.45)",
      verifiedLabel: "#6ee7b7",
      verifiedText: "#ecfdf5",
    },
    accents: {
      lavender: {
        primary: "#8b74ff",
        secondary: "#c4b5fd",
        soft: "rgba(114, 89, 232, 0.18)",
        border: "rgba(139, 116, 255, 0.4)",
        glow: "rgba(114, 89, 232, 0.34)",
        badgeText: "#e0d7ff",
      },
      teal: {
        primary: "#2dd4bf",
        secondary: "#99f6e4",
        soft: "rgba(45, 212, 191, 0.15)",
        border: "rgba(45, 212, 191, 0.38)",
        glow: "rgba(45, 212, 191, 0.28)",
        badgeText: "#ccfbf1",
      },
      amber: {
        primary: "#fbbf24",
        secondary: "#fde68a",
        soft: "rgba(251, 191, 36, 0.16)",
        border: "rgba(251, 191, 36, 0.38)",
        glow: "rgba(251, 191, 36, 0.28)",
        badgeText: "#fef3c7",
      },
      rose: {
        primary: "#fb7185",
        secondary: "#fecdd3",
        soft: "rgba(251, 113, 133, 0.16)",
        border: "rgba(251, 113, 133, 0.38)",
        glow: "rgba(251, 113, 133, 0.28)",
        badgeText: "#ffe4e6",
      },
      sky: {
        primary: "#38bdf8",
        secondary: "#bae6fd",
        soft: "rgba(56, 189, 248, 0.16)",
        border: "rgba(56, 189, 248, 0.38)",
        glow: "rgba(56, 189, 248, 0.28)",
        badgeText: "#e0f2fe",
      },
      emerald: {
        primary: "#34d399",
        secondary: "#a7f3d0",
        soft: "rgba(52, 211, 153, 0.16)",
        border: "rgba(52, 211, 153, 0.38)",
        glow: "rgba(52, 211, 153, 0.28)",
        badgeText: "#d1fae5",
      },
    },
  },

  "academic-paper": {
    id: "academic-paper",
    name: "Academic Paper",
    tagline: "Crisp light ivory lecture deck with deep slate ink",
    previewSwatches: ["#f8fafc", "#4338ca", "#0f766e"],
    fontSans: FONT_SANS_DEFAULT,
    fontMono: FONT_MONO_DEFAULT,
    gridStyle: "clean",
    cardRadius: 16,
    palette: {
      isDark: false,
      bgDeep: "#f8fafc",
      bgSurface: "#eef2ff",
      bgCard: "#ffffff",
      bgCardSolid: "#ffffff",
      ink: "#0f172a",
      muted: "#475569",
      subtleLine: "rgba(15, 23, 42, 0.1)",
      gridLine: "rgba(15, 23, 42, 0.04)",
      orbSecondary: "rgba(79, 70, 229, 0.10)",
      cardBorder: "rgba(15, 23, 42, 0.12)",
      cardShadow: "0 8px 24px rgba(15, 23, 42, 0.06)",
      chipBg: "#eef2ff",
      chipBorder: "#c7d2fe",
      chipText: "#312e81",
      headerChipBg: "#ffffff",
      headerChipBorder: "rgba(15, 23, 42, 0.12)",
      headerChipText: "#1e293b",
      captionBg: "rgba(15, 23, 42, 0.92)",
      captionBorder: "rgba(255, 255, 255, 0.16)",
      captionText: "#f8fafc",
      progressTrack: "rgba(15, 23, 42, 0.09)",
      brandDot: "#4f46e5",
      brandGlow: "#6366f1",
      codeBg: "#0f172a",
      codeHeaderBg: "rgba(255, 255, 255, 0.07)",
      codeInk: "#e2e8f0",
      svgNodeBgLeft: "#eef2ff",
      svgNodeStrokeLeft: "#4f46e5",
      svgNodeBgRight: "#f0fdfa",
      svgNodeStrokeRight: "#0d9488",
      svgNodeText: "#0f172a",
      verifiedBg: "#ecfdf5",
      verifiedBorder: "#10b981",
      verifiedLabel: "#047857",
      verifiedText: "#064e3b",
    },
    accents: {
      lavender: {
        primary: "#4f46e5",
        secondary: "#4338ca",
        soft: "#eef2ff",
        border: "#c7d2fe",
        glow: "rgba(79, 70, 229, 0.16)",
        badgeText: "#312e81",
      },
      teal: {
        primary: "#0d9488",
        secondary: "#0f766e",
        soft: "#f0fdfa",
        border: "#99f6e4",
        glow: "rgba(13, 148, 136, 0.16)",
        badgeText: "#115e59",
      },
      amber: {
        primary: "#d97706",
        secondary: "#b45309",
        soft: "#fffbeb",
        border: "#fde68a",
        glow: "rgba(217, 119, 6, 0.16)",
        badgeText: "#78350f",
      },
      rose: {
        primary: "#e11d48",
        secondary: "#be123c",
        soft: "#fff1f2",
        border: "#fecdd3",
        glow: "rgba(225, 29, 72, 0.16)",
        badgeText: "#881337",
      },
      sky: {
        primary: "#0284c7",
        secondary: "#0369a1",
        soft: "#f0f9ff",
        border: "#bae6fd",
        glow: "rgba(2, 132, 199, 0.16)",
        badgeText: "#0c4a6e",
      },
      emerald: {
        primary: "#059669",
        secondary: "#047857",
        soft: "#ecfdf5",
        border: "#a7f3d0",
        glow: "rgba(5, 150, 105, 0.16)",
        badgeText: "#064e3b",
      },
    },
  },

  "chalkboard-classic": {
    id: "chalkboard-classic",
    name: "Chalkboard",
    tagline: "Lecture hall green-slate board with warm chalk colors",
    previewSwatches: ["#0f241c", "#fde047", "#4ade80"],
    fontSans: FONT_SANS_DEFAULT,
    fontMono: FONT_MONO_DEFAULT,
    gridStyle: "chalk",
    cardRadius: 16,
    palette: {
      isDark: true,
      bgDeep: "#0e221b",
      bgSurface: "#142e25",
      bgCard: "rgba(20, 46, 37, 0.90)",
      bgCardSolid: "#142e25",
      ink: "#f4f7f2",
      muted: "#b9cdc2",
      subtleLine: "rgba(244, 247, 242, 0.12)",
      gridLine: "rgba(244, 247, 242, 0.04)",
      orbSecondary: "rgba(74, 222, 128, 0.16)",
      cardBorder: "rgba(244, 247, 242, 0.16)",
      cardShadow: "0 10px 24px rgba(0, 0, 0, 0.3)",
      chipBg: "rgba(255, 255, 255, 0.08)",
      chipBorder: "rgba(244, 247, 242, 0.18)",
      chipText: "#f0fdf4",
      headerChipBg: "rgba(255, 255, 255, 0.07)",
      headerChipBorder: "rgba(244, 247, 242, 0.16)",
      headerChipText: "#ecfdf5",
      captionBg: "rgba(8, 20, 16, 0.93)",
      captionBorder: "rgba(244, 247, 242, 0.18)",
      captionText: "#f4f7f2",
      progressTrack: "rgba(244, 247, 242, 0.1)",
      brandDot: "#fde047",
      brandGlow: "#4ade80",
      codeBg: "#0a1712",
      codeHeaderBg: "rgba(255, 255, 255, 0.06)",
      codeInk: "#dcfce7",
      svgNodeBgLeft: "#16392c",
      svgNodeStrokeLeft: "#fde047",
      svgNodeBgRight: "#123438",
      svgNodeStrokeRight: "#4ade80",
      svgNodeText: "#f4f7f2",
      verifiedBg: "rgba(74, 222, 128, 0.15)",
      verifiedBorder: "rgba(74, 222, 128, 0.5)",
      verifiedLabel: "#86efac",
      verifiedText: "#f0fdf4",
    },
    accents: {
      lavender: {
        primary: "#fde047",
        secondary: "#fef08a",
        soft: "rgba(253, 224, 71, 0.14)",
        border: "rgba(253, 224, 71, 0.42)",
        glow: "rgba(253, 224, 71, 0.24)",
        badgeText: "#fef9c3",
      },
      teal: {
        primary: "#4ade80",
        secondary: "#bbf7d0",
        soft: "rgba(74, 222, 128, 0.14)",
        border: "rgba(74, 222, 128, 0.4)",
        glow: "rgba(74, 222, 128, 0.24)",
        badgeText: "#dcfce7",
      },
      amber: {
        primary: "#fb923c",
        secondary: "#fed7aa",
        soft: "rgba(251, 146, 60, 0.15)",
        border: "rgba(251, 146, 60, 0.42)",
        glow: "rgba(251, 146, 60, 0.24)",
        badgeText: "#ffedd5",
      },
      rose: {
        primary: "#fda4af",
        secondary: "#ffe4e6",
        soft: "rgba(253, 164, 175, 0.15)",
        border: "rgba(253, 164, 175, 0.42)",
        glow: "rgba(253, 164, 175, 0.24)",
        badgeText: "#fff1f2",
      },
      sky: {
        primary: "#7dd3fc",
        secondary: "#e0f2fe",
        soft: "rgba(125, 211, 252, 0.14)",
        border: "rgba(125, 211, 252, 0.42)",
        glow: "rgba(125, 211, 252, 0.24)",
        badgeText: "#e0f2fe",
      },
      emerald: {
        primary: "#5eead4",
        secondary: "#ccfbf1",
        soft: "rgba(94, 234, 212, 0.14)",
        border: "rgba(94, 234, 212, 0.42)",
        glow: "rgba(94, 234, 212, 0.24)",
        badgeText: "#ccfbf1",
      },
    },
  },

  "ocean-blueprint": {
    id: "ocean-blueprint",
    name: "Blueprint Lab",
    tagline: "Precision navy schematic template for STEM & CS",
    previewSwatches: ["#07172b", "#38bdf8", "#a5f3fc"],
    fontSans: FONT_SANS_DEFAULT,
    fontMono: FONT_MONO_DEFAULT,
    gridStyle: "grid",
    cardRadius: 12,
    palette: {
      isDark: true,
      bgDeep: "#07172b",
      bgSurface: "#0c223f",
      bgCard: "rgba(12, 34, 63, 0.90)",
      bgCardSolid: "#0c223f",
      ink: "#f0f9ff",
      muted: "#9ec5e5",
      subtleLine: "rgba(56, 189, 248, 0.18)",
      gridLine: "rgba(56, 189, 248, 0.075)",
      orbSecondary: "rgba(56, 189, 248, 0.18)",
      cardBorder: "rgba(56, 189, 248, 0.24)",
      cardShadow: "0 10px 24px rgba(2, 12, 27, 0.4)",
      chipBg: "rgba(56, 189, 248, 0.12)",
      chipBorder: "rgba(56, 189, 248, 0.28)",
      chipText: "#e0f2fe",
      headerChipBg: "rgba(56, 189, 248, 0.08)",
      headerChipBorder: "rgba(56, 189, 248, 0.24)",
      headerChipText: "#bae6fd",
      captionBg: "rgba(4, 13, 26, 0.93)",
      captionBorder: "rgba(56, 189, 248, 0.26)",
      captionText: "#f0f9ff",
      progressTrack: "rgba(56, 189, 248, 0.12)",
      brandDot: "#38bdf8",
      brandGlow: "#0284c7",
      codeBg: "#040e1c",
      codeHeaderBg: "rgba(56, 189, 248, 0.08)",
      codeInk: "#bae6fd",
      svgNodeBgLeft: "#0e2b4e",
      svgNodeStrokeLeft: "#38bdf8",
      svgNodeBgRight: "#0c3540",
      svgNodeStrokeRight: "#2dd4bf",
      svgNodeText: "#f0f9ff",
      verifiedBg: "rgba(34, 211, 238, 0.14)",
      verifiedBorder: "rgba(34, 211, 238, 0.45)",
      verifiedLabel: "#67e8f9",
      verifiedText: "#ecfeff",
    },
    accents: {
      lavender: {
        primary: "#38bdf8",
        secondary: "#bae6fd",
        soft: "rgba(56, 189, 248, 0.16)",
        border: "rgba(56, 189, 248, 0.42)",
        glow: "rgba(56, 189, 248, 0.28)",
        badgeText: "#e0f2fe",
      },
      teal: {
        primary: "#22d3ee",
        secondary: "#a5f3fc",
        soft: "rgba(34, 211, 238, 0.15)",
        border: "rgba(34, 211, 238, 0.4)",
        glow: "rgba(34, 211, 238, 0.26)",
        badgeText: "#cffafe",
      },
      amber: {
        primary: "#fbbf24",
        secondary: "#fde68a",
        soft: "rgba(251, 191, 36, 0.15)",
        border: "rgba(251, 191, 36, 0.4)",
        glow: "rgba(251, 191, 36, 0.24)",
        badgeText: "#fef3c7",
      },
      rose: {
        primary: "#fb7185",
        secondary: "#fecdd3",
        soft: "rgba(251, 113, 133, 0.15)",
        border: "rgba(251, 113, 133, 0.4)",
        glow: "rgba(251, 113, 133, 0.24)",
        badgeText: "#ffe4e6",
      },
      sky: {
        primary: "#60a5fa",
        secondary: "#bfdbfe",
        soft: "rgba(96, 165, 250, 0.16)",
        border: "rgba(96, 165, 250, 0.42)",
        glow: "rgba(96, 165, 250, 0.28)",
        badgeText: "#dbeafe",
      },
      emerald: {
        primary: "#34d399",
        secondary: "#a7f3d0",
        soft: "rgba(52, 211, 153, 0.15)",
        border: "rgba(52, 211, 153, 0.4)",
        glow: "rgba(52, 211, 153, 0.25)",
        badgeText: "#d1fae5",
      },
    },
  },

  "warm-seminar": {
    id: "warm-seminar",
    name: "Warm Seminar",
    tagline: "Soft parchment editorial slides for humanities & reading",
    previewSwatches: ["#fbf7ef", "#c2410c", "#0f766e"],
    fontSans: FONT_SANS_DEFAULT,
    fontMono: FONT_MONO_DEFAULT,
    gridStyle: "dots",
    cardRadius: 20,
    palette: {
      isDark: false,
      bgDeep: "#fbf7ef",
      bgSurface: "#f3ece0",
      bgCard: "#fffdf9",
      bgCardSolid: "#fffdf9",
      ink: "#1c1917",
      muted: "#57534e",
      subtleLine: "rgba(28, 25, 23, 0.1)",
      gridLine: "rgba(180, 83, 9, 0.06)",
      orbSecondary: "rgba(217, 119, 6, 0.10)",
      cardBorder: "rgba(120, 113, 108, 0.22)",
      cardShadow: "0 8px 22px rgba(41, 37, 36, 0.06)",
      chipBg: "#ffedd5",
      chipBorder: "#fed7aa",
      chipText: "#9a3412",
      headerChipBg: "#fffaf2",
      headerChipBorder: "rgba(120, 113, 108, 0.2)",
      headerChipText: "#44403c",
      captionBg: "rgba(28, 25, 23, 0.92)",
      captionBorder: "rgba(255, 255, 255, 0.16)",
      captionText: "#fafaf9",
      progressTrack: "rgba(28, 25, 23, 0.09)",
      brandDot: "#c2410c",
      brandGlow: "#ea580c",
      codeBg: "#1c1917",
      codeHeaderBg: "rgba(255, 255, 255, 0.06)",
      codeInk: "#f5f5f4",
      svgNodeBgLeft: "#ffedd5",
      svgNodeStrokeLeft: "#c2410c",
      svgNodeBgRight: "#f0fdfa",
      svgNodeStrokeRight: "#0f766e",
      svgNodeText: "#1c1917",
      verifiedBg: "#ecfdf5",
      verifiedBorder: "#059669",
      verifiedLabel: "#047857",
      verifiedText: "#064e3b",
    },
    accents: {
      lavender: {
        primary: "#c2410c",
        secondary: "#9a3412",
        soft: "#fff7ed",
        border: "#fed7aa",
        glow: "rgba(194, 65, 12, 0.16)",
        badgeText: "#7c2d12",
      },
      teal: {
        primary: "#0f766e",
        secondary: "#115e59",
        soft: "#f0fdfa",
        border: "#99f6e4",
        glow: "rgba(15, 118, 110, 0.16)",
        badgeText: "#134e4a",
      },
      amber: {
        primary: "#b45309",
        secondary: "#92400e",
        soft: "#fffbeb",
        border: "#fde68a",
        glow: "rgba(180, 83, 9, 0.16)",
        badgeText: "#78350f",
      },
      rose: {
        primary: "#be123c",
        secondary: "#9f1239",
        soft: "#fff1f2",
        border: "#fecdd3",
        glow: "rgba(190, 18, 60, 0.16)",
        badgeText: "#881337",
      },
      sky: {
        primary: "#1d4ed8",
        secondary: "#1e40af",
        soft: "#eff6ff",
        border: "#bfdbfe",
        glow: "rgba(29, 78, 216, 0.16)",
        badgeText: "#1e3a8a",
      },
      emerald: {
        primary: "#15803d",
        secondary: "#166534",
        soft: "#f0fdf4",
        border: "#bbf7d0",
        glow: "rgba(21, 128, 61, 0.16)",
        badgeText: "#14532d",
      },
    },
  },

  "carbon-code": {
    id: "carbon-code",
    name: "Developer Dark",
    tagline: "High-contrast obsidian theme built for coding & algorithms",
    previewSwatches: ["#09090b", "#22c55e", "#38bdf8"],
    fontSans: FONT_SANS_DEFAULT,
    fontMono: FONT_MONO_DEFAULT,
    gridStyle: "dots",
    cardRadius: 14,
    palette: {
      isDark: true,
      bgDeep: "#09090b",
      bgSurface: "#141418",
      bgCard: "rgba(24, 24, 29, 0.92)",
      bgCardSolid: "#18181d",
      ink: "#fafafa",
      muted: "#a1a1aa",
      subtleLine: "rgba(255, 255, 255, 0.1)",
      gridLine: "rgba(255, 255, 255, 0.04)",
      orbSecondary: "rgba(34, 197, 94, 0.14)",
      cardBorder: "rgba(255, 255, 255, 0.12)",
      cardShadow: "0 10px 26px rgba(0, 0, 0, 0.4)",
      chipBg: "rgba(255, 255, 255, 0.07)",
      chipBorder: "rgba(255, 255, 255, 0.14)",
      chipText: "#e4e4e7",
      headerChipBg: "rgba(255, 255, 255, 0.06)",
      headerChipBorder: "rgba(255, 255, 255, 0.12)",
      headerChipText: "#e4e4e7",
      captionBg: "rgba(9, 9, 11, 0.94)",
      captionBorder: "rgba(255, 255, 255, 0.16)",
      captionText: "#fafafa",
      progressTrack: "rgba(255, 255, 255, 0.08)",
      brandDot: "#22c55e",
      brandGlow: "#16a34a",
      codeBg: "#050507",
      codeHeaderBg: "rgba(255, 255, 255, 0.05)",
      codeInk: "#e4e4e7",
      svgNodeBgLeft: "#18181b",
      svgNodeStrokeLeft: "#a78bfa",
      svgNodeBgRight: "#0f221b",
      svgNodeStrokeRight: "#22c55e",
      svgNodeText: "#fafafa",
      verifiedBg: "rgba(34, 197, 94, 0.14)",
      verifiedBorder: "rgba(34, 197, 94, 0.45)",
      verifiedLabel: "#4ade80",
      verifiedText: "#f0fdf4",
    },
    accents: {
      lavender: {
        primary: "#a78bfa",
        secondary: "#ddd6fe",
        soft: "rgba(167, 139, 250, 0.15)",
        border: "rgba(167, 139, 250, 0.38)",
        glow: "rgba(167, 139, 250, 0.28)",
        badgeText: "#ede9fe",
      },
      teal: {
        primary: "#2dd4bf",
        secondary: "#99f6e4",
        soft: "rgba(45, 212, 191, 0.15)",
        border: "rgba(45, 212, 191, 0.38)",
        glow: "rgba(45, 212, 191, 0.25)",
        badgeText: "#ccfbf1",
      },
      amber: {
        primary: "#facc15",
        secondary: "#fef08a",
        soft: "rgba(250, 204, 21, 0.15)",
        border: "rgba(250, 204, 21, 0.38)",
        glow: "rgba(250, 204, 21, 0.25)",
        badgeText: "#fef9c3",
      },
      rose: {
        primary: "#f472b6",
        secondary: "#fbcfe8",
        soft: "rgba(244, 114, 182, 0.15)",
        border: "rgba(244, 114, 182, 0.38)",
        glow: "rgba(244, 114, 182, 0.25)",
        badgeText: "#fce7f3",
      },
      sky: {
        primary: "#38bdf8",
        secondary: "#bae6fd",
        soft: "rgba(56, 189, 248, 0.15)",
        border: "rgba(56, 189, 248, 0.38)",
        glow: "rgba(56, 189, 248, 0.25)",
        badgeText: "#e0f2fe",
      },
      emerald: {
        primary: "#22c55e",
        secondary: "#bbf7d0",
        soft: "rgba(34, 197, 94, 0.15)",
        border: "rgba(34, 197, 94, 0.38)",
        glow: "rgba(34, 197, 94, 0.25)",
        badgeText: "#dcfce7",
      },
    },
  },
};

export const VIDEO_THEME_LIST: VideoThemeTemplate[] = Object.values(VIDEO_THEME_TEMPLATES);
export const VIDEO_THEME_IDS = Object.keys(VIDEO_THEME_TEMPLATES) as VideoThemeId[];

export function normalizeVideoThemeId(raw: unknown): VideoThemeId {
  if (typeof raw === "string") {
    const cleaned = raw.trim().toLowerCase() as VideoThemeId;
    if (cleaned in VIDEO_THEME_TEMPLATES) {
      return cleaned;
    }
  }
  return "midnight-studio";
}

export function resolveVideoThemeTemplate(themeId?: unknown): VideoThemeTemplate {
  return VIDEO_THEME_TEMPLATES[normalizeVideoThemeId(themeId)];
}

export function recommendThemeForSubject(subjectOrTopic: string): VideoThemeId {
  const s = subjectOrTopic.toLowerCase();
  if (/(code|program|java|python|javascript|typescript|algorithm|software|web|api|database|sql)/.test(s)) {
    return "carbon-code";
  }
  if (/(calculus|algebra|discrete|math|physics|engineering|circuit|network|architecture)/.test(s)) {
    return "ocean-blueprint";
  }
  if (/(biology|chemistry|health|medicine|anatomy|ecology)/.test(s)) {
    return "chalkboard-classic";
  }
  if (/(history|literature|philosophy|ethics|sociology|economics|writing|art)/.test(s)) {
    return "warm-seminar";
  }
  return "midnight-studio";
}
