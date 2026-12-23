import React from "react";
import { AbsoluteFill, Img, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import type { SceneThemeAccent } from "@/lib/video-storyboard";
import { brandLogoFile } from "@/lib/seasonal-brand";
import { useVideoTheme } from "../theme";
import { CaptionsOverlay } from "./CaptionsOverlay";

type SceneFrameProps = {
  sceneIndex: number;
  totalScenes: number;
  durationInFrames: number;
  title: string;
  subtitle?: string;
  subject: string;
  narration: string;
  highlightCue?: string;
  accent?: SceneThemeAccent;
  hideHeader?: boolean;
  children: React.ReactNode;
};

export const SceneFrame: React.FC<SceneFrameProps> = ({
  sceneIndex,
  totalScenes,
  durationInFrames,
  title,
  subtitle,
  subject,
  narration,
  highlightCue,
  accent = "lavender",
  hideHeader = false,
  children,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const theme = useVideoTheme();
  const P = theme.palette;
  const palette = theme.accents[accent] ?? theme.accents.lavender;

  const enterOpacity = interpolate(frame, [0, 12], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const exitOpacity = interpolate(
    frame,
    [Math.max(12, durationInFrames - 10), durationInFrames],
    [1, 0],
    {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    }
  );
  const titleProgress = spring({
    frame,
    fps,
    config: { damping: 18, stiffness: 120 },
  });

  const lessonPercent = ((sceneIndex + frame / Math.max(1, durationInFrames)) / Math.max(1, totalScenes)) * 100;

  const backgroundPattern =
    theme.gridStyle === "dots"
      ? `radial-gradient(${P.gridLine} 1.5px, transparent 1.5px)`
      : theme.gridStyle === "chalk"
        ? `linear-gradient(to bottom, ${P.gridLine} 1px, transparent 1px)`
        : theme.gridStyle === "clean"
          ? `linear-gradient(to bottom, ${P.gridLine} 1px, transparent 1px)`
          : `linear-gradient(to right, ${P.gridLine} 1px, transparent 1px), linear-gradient(to bottom, ${P.gridLine} 1px, transparent 1px)`;
  const backgroundPatternSize =
    theme.gridStyle === "dots"
      ? "28px 28px"
      : theme.gridStyle === "chalk" || theme.gridStyle === "clean"
        ? "100% 44px"
        : "48px 48px";

  return (
    <AbsoluteFill
      style={{
        backgroundColor: P.bgDeep,
        fontFamily: theme.fontSans,
        color: P.ink,
        overflow: "hidden",
      }}
    >
      {/* Subtle animated ambient background (gradient-only for fast rasterization) */}
      <div
        style={{
          position: "absolute",
          top: -160,
          left: -120,
          width: 620,
          height: 620,
          borderRadius: "9999px",
          background: `radial-gradient(circle, ${palette.glow} 0%, transparent 68%)`,
          transform: `translate(${Math.sin(frame / 45) * 18}px, ${Math.cos(frame / 55) * 14}px)`,
        }}
      />
      <div
        style={{
          position: "absolute",
          bottom: -200,
          right: -120,
          width: 580,
          height: 580,
          borderRadius: "9999px",
          background: `radial-gradient(circle, ${P.orbSecondary} 0%, transparent 70%)`,
        }}
      />

      {/* Template pattern backdrop */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          backgroundImage: backgroundPattern,
          backgroundSize: backgroundPatternSize,
        }}
      />

      {/* Main animated canvas */}
      <div
        style={{
          position: "relative",
          width: "100%",
          height: "100%",
          padding: hideHeader ? "42px 56px 94px" : "32px 56px 96px",
          display: "flex",
          flexDirection: "column",
          opacity: Math.min(enterOpacity, exitOpacity),
        }}
      >
        {!hideHeader && (
          <header
            style={{
              display: "flex",
              alignItems: "flex-start",
              justifyContent: "space-between",
              gap: 24,
              marginBottom: 20,
              transform: `translateY(${interpolate(titleProgress, [0, 1], [14, 0])}px)`,
            }}
          >
            <div style={{ flex: 1 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
                <span
                  style={{
                    fontSize: 13,
                    fontWeight: 800,
                    letterSpacing: "0.1em",
                    textTransform: "uppercase",
                    padding: "4px 12px",
                    borderRadius: 999,
                    backgroundColor: palette.soft,
                    border: `1px solid ${palette.border}`,
                    color: palette.badgeText,
                  }}
                >
                  {subject}
                </span>
                <span style={{ fontSize: 13, fontWeight: 700, color: P.muted }}>
                  Scene {sceneIndex + 1} / {totalScenes}
                </span>
              </div>
              <h2
                style={{
                  margin: 0,
                  fontSize: 34,
                  fontWeight: 800,
                  letterSpacing: "-0.025em",
                  lineHeight: 1.15,
                  color: P.ink,
                }}
              >
                {title}
              </h2>
              {subtitle && (
                <p
                  style={{
                    margin: "6px 0 0",
                    fontSize: 18,
                    fontWeight: 500,
                    color: P.muted,
                  }}
                >
                  {subtitle}
                </p>
              )}
            </div>

            <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 8 }}>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  padding: "6px 12px",
                  borderRadius: 12,
                  background: P.headerChipBg,
                  border: `1px solid ${P.headerChipBorder}`,
                }}
              >
                <Img
                  src={staticFile(brandLogoFile())}
                  style={{
                    width: 24,
                    height: 24,
                    borderRadius: 6,
                    objectFit: "cover",
                  }}
                />
                <span style={{ fontSize: 14, fontWeight: 800, color: P.headerChipText }}>StudyStation</span>
              </div>
              {highlightCue && (
                <div
                  style={{
                    padding: "6px 14px",
                    borderRadius: 10,
                    background: palette.soft,
                    border: `1px solid ${palette.border}`,
                    color: palette.badgeText,
                    fontSize: 14,
                    fontWeight: 700,
                    maxWidth: 340,
                    textAlign: "right",
                  }}
                >
                  {highlightCue}
                </div>
              )}
            </div>
          </header>
        )}

        <div style={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column" }}>
          {children}
        </div>
      </div>

      {/* Synchronized subtitles */}
      <CaptionsOverlay narration={narration} durationInFrames={durationInFrames} />

      {/* Bottom progress track */}
      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          bottom: 0,
          height: 5,
          backgroundColor: P.progressTrack,
        }}
      >
        <div
          style={{
            height: "100%",
            width: `${Math.min(100, Math.max(0, lessonPercent))}%`,
            background: `linear-gradient(90deg, ${P.brandDot}, ${palette.primary})`,
          }}
        />
      </div>
    </AbsoluteFill>
  );
};
