"use client";

import { createContext, useContext, useEffect, useSyncExternalStore, type ReactNode } from "react";

export type ThemePreference = "light" | "dark" | "system";

type ThemeContextValue = {
  theme: ThemePreference;
  setTheme: (theme: ThemePreference) => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);
let fallbackTheme: ThemePreference = "system";

const LIGHT_SURFACE = "#fbfaff";
const DARK_SURFACE = "#000000";

function currentTheme(): ThemePreference {
  if (typeof window === "undefined") return "system";
  try {
    const storedTheme = window.localStorage.getItem("studystation-theme");
    if (storedTheme === "light" || storedTheme === "dark" || storedTheme === "system") return storedTheme;
  } catch {
    return fallbackTheme;
  }
  return fallbackTheme;
}

function subscribeToTheme(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener("studystation-theme-change", onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener("studystation-theme-change", onChange);
  };
}

function saveTheme(theme: ThemePreference) {
  fallbackTheme = theme;
  try {
    window.localStorage.setItem("studystation-theme", theme);
  } catch {
    fallbackTheme = theme;
  }
  window.dispatchEvent(new Event("studystation-theme-change"));
}

function resolvedMode(theme: ThemePreference, systemDark: boolean): "light" | "dark" {
  if (theme === "system") return systemDark ? "dark" : "light";
  return theme;
}

function ensureMeta(name: string, content: string) {
  let el = document.querySelector(`meta[name="${name}"]`) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute("name", name);
    document.head.appendChild(el);
  }
  el.setAttribute("content", content);
}

function applyChrome(mode: "light" | "dark") {
  const surface = mode === "dark" ? DARK_SURFACE : LIGHT_SURFACE;
  const root = document.documentElement;
  root.dataset.theme = mode;
  root.style.colorScheme = mode;
  root.style.backgroundColor = surface;
  document.body.style.backgroundColor = surface;

  // Browser chrome / mobile status bar area
  ensureMeta("theme-color", surface);
  // black-translucent lets content control the area under the status bar on iOS PWAs
  ensureMeta("apple-mobile-web-app-status-bar-style", mode === "dark" ? "black-translucent" : "default");

  // Update any theme-color media variants Next may inject
  document.querySelectorAll('meta[name="theme-color"]').forEach((node) => {
    (node as HTMLMetaElement).setAttribute("content", surface);
  });
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const theme = useSyncExternalStore(subscribeToTheme, currentTheme, (): ThemePreference => "system");

  useEffect(() => {
    const systemDark = window.matchMedia("(prefers-color-scheme: dark)");
    const applyTheme = () => {
      applyChrome(resolvedMode(theme, systemDark.matches));
    };
    applyTheme();
    systemDark.addEventListener("change", applyTheme);
    return () => systemDark.removeEventListener("change", applyTheme);
  }, [theme]);

  return <ThemeContext.Provider value={{ theme, setTheme: saveTheme }}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) throw new Error("useTheme must be used within ThemeProvider.");
  return context;
}
