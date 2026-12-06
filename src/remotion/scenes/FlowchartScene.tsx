import React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import type { FlowchartProcessVisual, SceneThemeAccent } from "@/lib/video-storyboard";
import { useVideoTheme } from "../theme";

type Props = {
  visual: FlowchartProcessVisual;
  accent?: SceneThemeAccent;
};

export const FlowchartScene: React.FC<Props> = ({ visual, accent = "teal" }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const theme = useVideoTheme();
  const P = theme.palette;
  const palette = theme.accents[accent] ?? theme.accents.teal;

  const nodes = visual.nodes.slice(0, 6);
  const columns = nodes.length <= 3 ? nodes.length : 3;

  return (
    <div
      style={{
        flex: 1,
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        gap: 20,
      }}
    >
      <div
        style={{
          display: "grid",
          gridTemplateColumns: `repeat(${Math.max(1, columns)}, minmax(0, 1fr))`,
          gap: 18,
          alignItems: "stretch",
        }}
      >
        {nodes.map((node, idx) => {
          const anim = spring({
            frame: Math.max(0, frame - idx * 13),
            fps,
            config: { damping: 18, stiffness: 115 },
          });
          const edgeFromNode = visual.edges.find((e) => e.from === node.id);
          const isSpecial = node.kind === "start" || node.kind === "end" || node.kind === "decision";

          return (
            <div
              key={node.id}
              style={{
                position: "relative",
                padding: "20px 20px",
                borderRadius: node.kind === "decision" ? 22 : theme.cardRadius,
                backgroundColor: isSpecial ? palette.soft : P.bgCard,
                border: isSpecial
                  ? `1.5px solid ${palette.primary}`
                  : `1px solid ${P.cardBorder}`,
                opacity: anim,
                transform: `translateY(${interpolate(anim, [0, 1], [18, 0])}px)`,
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
                gap: 8,
              }}
            >
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                <span
                  style={{
                    fontSize: 12,
                    fontWeight: 900,
                    textTransform: "uppercase",
                    letterSpacing: "0.08em",
                    color: palette.secondary,
                  }}
                >
                  Step {idx + 1} {node.kind ? `· ${node.kind}` : ""}
                </span>
                {idx < nodes.length - 1 && (
                  <span style={{ fontSize: 18, fontWeight: 900, color: palette.primary }}>
                    →
                  </span>
                )}
              </div>
              <div style={{ fontSize: 21, fontWeight: 800, color: P.ink, lineHeight: 1.28 }}>
                {node.label}
              </div>
              {node.sublabel && (
                <p style={{ margin: 0, fontSize: 16, color: P.muted, lineHeight: 1.38 }}>
                  {node.sublabel}
                </p>
              )}
              {edgeFromNode?.label && (
                <div
                  style={{
                    marginTop: 6,
                    fontSize: 13,
                    fontWeight: 700,
                    color: palette.badgeText,
                    padding: "4px 10px",
                    borderRadius: 8,
                    backgroundColor: P.chipBg,
                    alignSelf: "flex-start",
                  }}
                >
                  Next: {edgeFromNode.label}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
