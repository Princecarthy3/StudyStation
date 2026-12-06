import React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import type { ComparisonTableVisual, SceneThemeAccent } from "@/lib/video-storyboard";
import { useVideoTheme } from "../theme";

type Props = {
  visual: ComparisonTableVisual;
  accent?: SceneThemeAccent;
};

export const ComparisonScene: React.FC<Props> = ({ visual, accent = "rose" }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const theme = useVideoTheme();
  const P = theme.palette;
  const palette = theme.accents[accent] ?? theme.accents.rose;

  return (
    <div
      style={{
        flex: 1,
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        gap: 10,
      }}
    >
      {/* Header Row */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "0.9fr 1.2fr 1.2fr",
          gap: 14,
          padding: "12px 18px",
          borderRadius: 14,
          backgroundColor: palette.soft,
          border: `1px solid ${palette.border}`,
        }}
      >
        <div style={{ fontSize: 14, fontWeight: 900, textTransform: "uppercase", color: palette.secondary }}>
          Dimension
        </div>
        <div style={{ fontSize: 18, fontWeight: 800, color: P.ink }}>
          {visual.leftTitle}
        </div>
        <div style={{ fontSize: 18, fontWeight: 800, color: P.ink }}>
          {visual.rightTitle}
        </div>
      </div>

      {/* Rows */}
      {visual.rows.slice(0, 5).map((row, idx) => {
        const anim = spring({
          frame: Math.max(0, frame - (8 + idx * 12)),
          fps,
          config: { damping: 18, stiffness: 115 },
        });
        return (
          <div
            key={idx}
            style={{
              display: "grid",
              gridTemplateColumns: "0.9fr 1.2fr 1.2fr",
              gap: 14,
              padding: "14px 18px",
              borderRadius: 14,
              backgroundColor: P.bgCard,
              border: `1px solid ${P.cardBorder}`,
              opacity: anim,
              transform: `translateY(${interpolate(anim, [0, 1], [14, 0])}px)`,
              alignItems: "center",
            }}
          >
            <div style={{ fontSize: 16, fontWeight: 800, color: palette.primary }}>{row.aspect}</div>
            <div style={{ fontSize: 16, color: P.ink, lineHeight: 1.38 }}>{row.leftValue}</div>
            <div style={{ fontSize: 16, color: P.muted, lineHeight: 1.38 }}>{row.rightValue}</div>
          </div>
        );
      })}
    </div>
  );
};
