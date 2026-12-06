import React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import type { ConceptExplanationVisual, SceneThemeAccent } from "@/lib/video-storyboard";
import { useVideoTheme } from "../theme";

type Props = {
  visual: ConceptExplanationVisual;
  accent?: SceneThemeAccent;
};

export const ConceptScene: React.FC<Props> = ({ visual, accent = "lavender" }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const theme = useVideoTheme();
  const P = theme.palette;
  const palette = theme.accents[accent] ?? theme.accents.lavender;

  const defAnim = spring({ frame, fps, config: { damping: 18, stiffness: 110 } });

  return (
    <div
      style={{
        flex: 1,
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        gap: 18,
      }}
    >
      {visual.keyDefinition && (
        <div
          style={{
            padding: "18px 24px",
            borderRadius: theme.cardRadius,
            background: `linear-gradient(135deg, ${palette.soft}, ${P.bgCardSolid})`,
            border: `1.5px solid ${palette.border}`,
            opacity: defAnim,
            transform: `translateY(${interpolate(defAnim, [0, 1], [16, 0])}px)`,
          }}
        >
          <div
            style={{
              fontSize: 13,
              fontWeight: 800,
              textTransform: "uppercase",
              letterSpacing: "0.1em",
              color: palette.secondary,
              marginBottom: 6,
            }}
          >
            {visual.headline || "Core Definition"}
          </div>
          <p
            style={{
              margin: 0,
              fontSize: 22,
              fontWeight: 700,
              lineHeight: 1.4,
              color: P.ink,
            }}
          >
            {visual.keyDefinition}
          </p>
        </div>
      )}

      <div
        style={{
          display: "grid",
          gridTemplateColumns: visual.bullets.length >= 3 ? "1fr 1fr" : "1fr",
          gap: 14,
        }}
      >
        {visual.bullets.map((bullet, idx) => {
          const anim = spring({
            frame: Math.max(0, frame - (10 + idx * 14)),
            fps,
            config: { damping: 18, stiffness: 115 },
          });
          return (
            <div
              key={idx}
              style={{
                padding: "16px 20px",
                borderRadius: Math.max(12, theme.cardRadius - 2),
                backgroundColor: P.bgCard,
                border: bullet.highlight
                  ? `1.5px solid ${palette.primary}`
                  : `1px solid ${P.cardBorder}`,
                opacity: anim,
                transform: `translateY(${interpolate(anim, [0, 1], [18, 0])}px)`,
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  marginBottom: 6,
                }}
              >
                <span
                  style={{
                    width: 10,
                    height: 10,
                    borderRadius: 999,
                    backgroundColor: bullet.highlight ? palette.primary : palette.secondary,
                  }}
                />
                <span style={{ fontSize: 18, fontWeight: 800, color: palette.badgeText }}>
                  {bullet.label}
                </span>
              </div>
              <p
                style={{
                  margin: 0,
                  fontSize: 17,
                  fontWeight: 500,
                  lineHeight: 1.42,
                  color: P.muted,
                }}
              >
                {bullet.detail}
              </p>
            </div>
          );
        })}
      </div>

      {visual.callout && (
        <div
          style={{
            padding: "12px 20px",
            borderRadius: 14,
            backgroundColor: theme.accents.amber.soft,
            border: `1px solid ${theme.accents.amber.border}`,
            color: theme.accents.amber.badgeText,
            fontSize: 17,
            fontWeight: 700,
          }}
        >
          Key Insight: {visual.callout}
        </div>
      )}
    </div>
  );
};
