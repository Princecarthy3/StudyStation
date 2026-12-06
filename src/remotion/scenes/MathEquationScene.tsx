import React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import type { MathEquationVisual, SceneThemeAccent } from "@/lib/video-storyboard";
import { useVideoTheme } from "../theme";
import { MathFormula } from "../components/MathFormula";

type Props = {
  visual: MathEquationVisual;
  accent?: SceneThemeAccent;
};

export const MathEquationScene: React.FC<Props> = ({ visual, accent = "sky" }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const theme = useVideoTheme();
  const P = theme.palette;
  const palette = theme.accents[accent] ?? theme.accents.sky;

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
      {/* Primary equations showcase */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: visual.equations.length > 1 ? "1fr 1fr" : "1fr",
          gap: 16,
        }}
      >
        {visual.equations.map((eq, idx) => {
          const anim = spring({
            frame: Math.max(0, frame - idx * 14),
            fps,
            config: { damping: 18, stiffness: 115 },
          });
          return (
            <div
              key={idx}
              style={{
                padding: "18px 22px",
                borderRadius: theme.cardRadius,
                backgroundColor: P.bgCard,
                border: eq.highlight
                  ? `1.5px solid ${palette.primary}`
                  : `1px solid ${P.cardBorder}`,
                boxShadow: eq.highlight ? `0 0 24px ${palette.glow}` : undefined,
                opacity: anim,
                transform: `scale(${interpolate(anim, [0, 1], [0.95, 1])})`,
                display: "flex",
                flexDirection: "column",
                justifyContent: "center",
                alignItems: "center",
              }}
            >
              {eq.label && (
                <div
                  style={{
                    fontSize: 13,
                    fontWeight: 800,
                    textTransform: "uppercase",
                    letterSpacing: "0.08em",
                    color: palette.secondary,
                    marginBottom: 8,
                  }}
                >
                  {eq.label}
                </div>
              )}
              <MathFormula latex={eq.latex} fontSize={28} />
            </div>
          );
        })}
      </div>

      {/* Breakdown steps */}
      {visual.steps.length > 0 && (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: visual.steps.length > 1 ? "1fr 1fr" : "1fr",
            gap: 14,
          }}
        >
          {visual.steps.map((step, idx) => {
            const anim = spring({
              frame: Math.max(0, frame - (20 + idx * 16)),
              fps,
              config: { damping: 18, stiffness: 110 },
            });
            return (
              <div
                key={idx}
                style={{
                  padding: "14px 18px",
                  borderRadius: 14,
                  backgroundColor: P.bgCard,
                  border: `1px solid ${P.cardBorder}`,
                  opacity: anim,
                  transform: `translateY(${interpolate(anim, [0, 1], [16, 0])}px)`,
                }}
              >
                <div style={{ fontSize: 16, fontWeight: 800, color: palette.primary, marginBottom: 4 }}>
                  {step.title}
                </div>
                {step.latex && (
                  <div style={{ margin: "6px 0" }}>
                    <MathFormula latex={step.latex} displayMode={false} fontSize={21} />
                  </div>
                )}
                <p style={{ margin: 0, fontSize: 16, color: P.muted, lineHeight: 1.4 }}>
                  {step.explanation}
                </p>
              </div>
            );
          })}
        </div>
      )}

      {visual.conclusion && (
        <div
          style={{
            padding: "12px 20px",
            borderRadius: 14,
            backgroundColor: palette.soft,
            border: `1px solid ${palette.border}`,
            fontSize: 18,
            fontWeight: 700,
            color: palette.badgeText,
            textAlign: "center",
          }}
        >
          {visual.conclusion}
        </div>
      )}
    </div>
  );
};
