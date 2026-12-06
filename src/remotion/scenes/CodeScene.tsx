import React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import type { CodeWalkthroughVisual, SceneThemeAccent } from "@/lib/video-storyboard";
import { useVideoTheme } from "../theme";

type Props = {
  visual: CodeWalkthroughVisual;
  accent?: SceneThemeAccent;
};

export const CodeScene: React.FC<Props> = ({ visual, accent = "sky" }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const theme = useVideoTheme();
  const P = theme.palette;
  const palette = theme.accents[accent] ?? theme.accents.sky;
  const highlighted = new Set(visual.highlightedLines ?? []);

  return (
    <div
      style={{
        flex: 1,
        display: "grid",
        gridTemplateColumns: visual.annotations.length > 0 ? "1.4fr 0.9fr" : "1fr",
        gap: 20,
        alignItems: "center",
      }}
    >
      {/* Code Panel */}
      <div
        style={{
          borderRadius: theme.cardRadius,
          overflow: "hidden",
          backgroundColor: P.codeBg,
          border: `1px solid ${P.cardBorder}`,
          boxShadow: P.cardShadow,
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "10px 18px",
            backgroundColor: "rgba(255,255,255,0.05)",
            borderBottom: "1px solid rgba(255,255,255,0.08)",
          }}
        >
          <div style={{ display: "flex", gap: 8 }}>
            <span style={{ width: 10, height: 10, borderRadius: 99, backgroundColor: "#fb7185" }} />
            <span style={{ width: 10, height: 10, borderRadius: 99, backgroundColor: "#fbbf24" }} />
            <span style={{ width: 10, height: 10, borderRadius: 99, backgroundColor: "#34d399" }} />
          </div>
          <span style={{ fontFamily: theme.fontMono, fontSize: 13, color: P.codeInk }}>
            {visual.filename || `lesson.${visual.language || "py"}`}
          </span>
        </div>

        <div style={{ padding: "14px 18px" }}>
          {visual.codeLines.map((line, idx) => {
            const lineNum = idx + 1;
            const isHighlighted = highlighted.has(lineNum);
            const anim = spring({
              frame: Math.max(0, frame - idx * 4),
              fps,
              config: { damping: 20, stiffness: 130 },
            });
            return (
              <div
                key={idx}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 14,
                  padding: "4px 10px",
                  borderRadius: 8,
                  backgroundColor: isHighlighted ? palette.soft : "transparent",
                  borderLeft: isHighlighted ? `3px solid ${palette.primary}` : "3px solid transparent",
                  opacity: anim,
                }}
              >
                <span
                  style={{
                    fontFamily: theme.fontMono,
                    fontSize: 14,
                    width: 24,
                    textAlign: "right",
                    color: isHighlighted ? palette.primary : "#64748b",
                    userSelect: "none",
                  }}
                >
                  {lineNum}
                </span>
                <span
                  style={{
                    fontFamily: theme.fontMono,
                    fontSize: 16,
                    color: isHighlighted ? "#ffffff" : "#cbd5e1",
                    whiteSpace: "pre-wrap",
                  }}
                >
                  {line || " "}
                </span>
              </div>
            );
          })}
        </div>

        {visual.outputPreview && (
          <div
            style={{
              padding: "10px 18px",
              backgroundColor: "rgba(52, 211, 153, 0.08)",
              borderTop: "1px solid rgba(52, 211, 153, 0.24)",
              fontFamily: theme.fontMono,
              fontSize: 15,
              color: "#a7f3d0",
            }}
          >
            Output: {visual.outputPreview}
          </div>
        )}
      </div>

      {/* Annotations */}
      {visual.annotations.length > 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {visual.annotations.map((ann, idx) => {
            const anim = spring({
              frame: Math.max(0, frame - (16 + idx * 14)),
              fps,
              config: { damping: 18, stiffness: 115 },
            });
            return (
              <div
                key={idx}
                style={{
                  padding: "14px 18px",
                  borderRadius: 14,
                  backgroundColor: P.bgCard,
                  border: `1px solid ${palette.border}`,
                  opacity: anim,
                  transform: `translateX(${interpolate(anim, [0, 1], [20, 0])}px)`,
                }}
              >
                <div style={{ fontFamily: theme.fontMono, fontSize: 13, fontWeight: 800, color: palette.primary, marginBottom: 4 }}>
                  Line {ann.line}
                </div>
                <p style={{ margin: 0, fontSize: 16, color: P.ink, lineHeight: 1.4 }}>
                  {ann.note}
                </p>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
