import React, { createContext, useContext } from "react";
import type { SceneThemeAccent } from "@/lib/video-storyboard";
import {
  FONT_MONO_DEFAULT,
  FONT_SANS_DEFAULT,
  VIDEO_THEME_TEMPLATES,
  resolveVideoThemeTemplate,
  type ThemeAccentPalette,
  type VideoThemeId,
  type VideoThemeTemplate,
} from "@/lib/video-themes";

export type AccentPalette = ThemeAccentPalette;

const DEFAULT_THEME = VIDEO_THEME_TEMPLATES["midnight-studio"];

export const STUDYSTATION_PALETTE = DEFAULT_THEME.palette;
export const ACCENT_MAP: Record<SceneThemeAccent, AccentPalette> = DEFAULT_THEME.accents;

export const FONT_SANS = FONT_SANS_DEFAULT;
export const FONT_MONO = FONT_MONO_DEFAULT;

const VideoThemeContext = createContext<VideoThemeTemplate>(DEFAULT_THEME);

export const VideoThemeProvider: React.FC<{
  themeId?: VideoThemeId | string | null;
  children: React.ReactNode;
}> = ({ themeId, children }) => {
  const resolved = resolveVideoThemeTemplate(themeId);
  return React.createElement(VideoThemeContext.Provider, { value: resolved }, children);
};

export function useVideoTheme(): VideoThemeTemplate {
  return useContext(VideoThemeContext);
}
