import React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import type { SceneThemeAccent, WorkedExampleVisual } from "@/lib/video-storyboard";
import { useVideoTheme } from "../theme";
import { MathFormula } from "../components/MathFormula";

type Props = {
  visual: WorkedExampleVisual;
  accent?: SceneThemeAccent;
};

export const WorkedExampleScene: React.FC<Props> = ({ visual, accent = "emerald" }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const theme = useVideoTheme();
  const P = theme.palette;
  const palette = theme.accents[accent] ?? theme.accents.emerald;

  const problemAnim = spring({ frame, fps, config: { damping: 18, stiffness: 115 } });
  const answerAnim = spring({
    frame: Math.max(0, frame - (20 + visual.steps.length * 14)),
    fps,
    config: { damping: 18, stiffness: 115 },
  });

  return (
    <div style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "center", gap: 14 }}>
      {/* Problem Statement */}
      <div
        style={{
          padding: "14px 20px",
          borderRadius: 16,
          backgroundColor: palette.soft,
          border: `1.5px solid ${palette.border}`,
          opacity: problemAnim,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, marginBottom: 6 }}>
          <span style={{ fontSize: 12, fontWeight: 900, textTransform: "uppercase", letterSpacing: "0.08em", color: palette.secondary }}>
            Problem Statement
          </span>
          {visual.given && visual.given.length > 0 && (
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {visual.given.map((g, i) => (
                <span
                  key={i}
                  style={{
                    fontSize: 13,
                    fontWeight: 700,
                    padding: "3px 10px",
                    borderRadius: 99,
                    backgroundColor: P.chipBg,
                    border: `1px solid ${P.chipBorder}`,
                    color: P.chipText,
                  }}
                >
                  {g}
                </span>
              ))}
            </div>
          )}
        </div>
        <p style={{ margin: 0, fontSize: 20, fontWeight: 700, color: P.ink, lineHeight: 1.35 }}>
          {visual.problemStatement}
        </p>
      </div>

      {/* Solution Steps */}
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {visual.steps.slice(0, 4).map((step, idx) => {
          const anim = spring({
            frame: Math.max(0, frame - (10 + idx * 14)),
            fps,
            config: { damping: 18, stiffness: 115 },
          });
          return (
            <div
              key={idx}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 16,
                padding: "12px 18px",
                borderRadius: 14,
                backgroundColor: P.bgCard,
                border: `1px solid ${P.cardBorder}`,
                opacity: anim,
                transform: `translateY(${interpolate(anim, [0, 1], [14, 0])}px)`,
              }}
            >
              <div
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 10,
                  backgroundColor: palette.soft,
                  border: `1px solid ${palette.border}`,
                  color: palette.primary,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: 16,
                  fontWeight: 900,
                  flexShrink: 0,
                }}
              >
                {step.stepNumber || idx + 1}
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 16, fontWeight: 800, color: P.ink }}>
                  {step.title}
                </div>
                <div style={{ fontSize: 15, color: P.muted, marginTop: 2 }}>
                  {step.explanation}
                </div>
              </div>
              {step.mathOrCode && (
                <div
                  style={{
                    padding: "6px 14px",
                    borderRadius: 10,
                    backgroundColor: P.chipBg,
                    border: `1px solid ${P.cardBorder}`,
                  }}
                >
                  <MathFormula latex={step.mathOrCode} displayMode={false} fontSize={19} />
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Final Answer */}
      <div
        style={{
          padding: "13px 20px",
          borderRadius: 14,
          backgroundColor: P.verifiedBg,
          border: `1.5px solid ${P.verifiedBorder}`,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          opacity: answerAnim,
          transform: `scale(${interpolate(answerAnim, [0, 1], [0.96, 1])})`,
        }}
      >
        <span style={{ fontSize: 14, fontWeight: 900, textTransform: "uppercase", letterSpacing: "0.08em", color: P.verifiedLabel }}>
          Verified Result
        </span>
        <span style={{ fontSize: 20, fontWeight: 800, color: P.verifiedText }}>{visual.finalAnswer}</span>
      </div>
    </div>
  );
};
