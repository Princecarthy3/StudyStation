import React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import type { LearningObjectivesVisual, SceneThemeAccent } from "@/lib/video-storyboard";
import { useVideoTheme } from "../theme";

type Props = {
  visual: LearningObjectivesVisual;
  accent?: SceneThemeAccent;
};

export const ObjectivesScene: React.FC<Props> = ({ visual, accent = "teal" }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const theme = useVideoTheme();
  const P = theme.palette;
  const palette = theme.accents[accent] ?? theme.accents.teal;
  const objectives = visual.objectives.slice(0, 5);

  return (
    <div
      style={{
        flex: 1,
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        gap: 16,
        maxWidth: 1020,
        margin: "0 auto",
        width: "100%",
      }}
    >
      {objectives.map((objective, idx) => {
        const anim = spring({
          frame: Math.max(0, frame - idx * 14),
          fps,
          config: { damping: 18, stiffness: 115 },
        });
        return (
          <div
            key={idx}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 20,
              padding: "18px 24px",
              borderRadius: theme.cardRadius,
              backgroundColor: P.bgCard,
              border: `1px solid ${palette.border}`,
              boxShadow: P.cardShadow,
              opacity: anim,
              transform: `translateX(${interpolate(anim, [0, 1], [-28, 0])}px)`,
            }}
          >
            <div
              style={{
                width: 44,
                height: 44,
                borderRadius: 14,
                backgroundColor: palette.soft,
                border: `1px solid ${palette.border}`,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 20,
                fontWeight: 900,
                color: palette.primary,
                flexShrink: 0,
              }}
            >
              {idx + 1}
            </div>
            <p
              style={{
                margin: 0,
                fontSize: 23,
                fontWeight: 700,
                lineHeight: 1.35,
                color: P.ink,
              }}
            >
              {objective}
            </p>
          </div>
        );
      })}
    </div>
  );
};
