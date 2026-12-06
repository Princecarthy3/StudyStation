import React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import type { RecapConclusionVisual, SceneThemeAccent } from "@/lib/video-storyboard";
import { useVideoTheme } from "../theme";

type Props = {
  visual: RecapConclusionVisual;
  accent?: SceneThemeAccent;
};

export const RecapScene: React.FC<Props> = ({ visual, accent = "lavender" }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const theme = useVideoTheme();
  const P = theme.palette;
  const palette = theme.accents[accent] ?? theme.accents.lavender;

  return (
    <div style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "center", gap: 16 }}>
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        {visual.keyTakeaways.slice(0, 4).map((takeaway, idx) => {
          const anim = spring({
            frame: Math.max(0, frame - idx * 12),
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
                padding: "16px 20px",
                borderRadius: Math.max(12, theme.cardRadius - 2),
                backgroundColor: P.bgCard,
                border: `1px solid ${palette.border}`,
                opacity: anim,
                transform: `translateY(${interpolate(anim, [0, 1], [16, 0])}px)`,
              }}
            >
              <div
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 999,
                  backgroundColor: P.verifiedBg,
                  border: `1px solid ${P.verifiedBorder}`,
                  color: P.verifiedLabel,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: 18,
                  fontWeight: 900,
                  flexShrink: 0,
                }}
              >
                ✓
              </div>
              <p style={{ margin: 0, fontSize: 20, fontWeight: 700, color: P.ink, lineHeight: 1.35 }}>
                {takeaway}
              </p>
            </div>
          );
        })}
      </div>

      {visual.closingQuestion && (
        <div
          style={{
            padding: "14px 20px",
            borderRadius: 16,
            backgroundColor: palette.soft,
            border: `1px solid ${palette.border}`,
            fontSize: 18,
            fontWeight: 700,
            color: palette.badgeText,
            textAlign: "center",
          }}
        >
          Reflect & Practice: {visual.closingQuestion}
        </div>
      )}
    </div>
  );
};
