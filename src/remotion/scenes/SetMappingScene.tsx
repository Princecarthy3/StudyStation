import React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import type { SceneThemeAccent, SetRelationMappingVisual } from "@/lib/video-storyboard";
import { useVideoTheme } from "../theme";

type Props = {
  visual: SetRelationMappingVisual;
  accent?: SceneThemeAccent;
};

export const SetMappingScene: React.FC<Props> = ({ visual, accent = "amber" }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const theme = useVideoTheme();
  const P = theme.palette;
  const palette = theme.accents[accent] ?? theme.accents.amber;

  const leftItems = visual.leftElements.slice(0, 6);
  const rightItems = visual.rightElements.slice(0, 6);

  const svgWidth = 760;
  const svgHeight = 360;
  const leftCx = 165;
  const rightCx = 595;

  const getItemY = (index: number, total: number) => {
    const top = 86;
    const bottom = 310;
    if (total <= 1) return (top + bottom) / 2;
    return top + ((bottom - top) * index) / (total - 1);
  };

  const containerAnim = spring({ frame, fps, config: { damping: 18, stiffness: 105 } });

  return (
    <div
      style={{
        flex: 1,
        display: "grid",
        gridTemplateColumns: "1.45fr 0.85fr",
        gap: 24,
        alignItems: "center",
      }}
    >
      {/* Animated Set Ovals & Mapping Arrows */}
      <div
        style={{
          padding: 18,
          borderRadius: theme.cardRadius,
          backgroundColor: P.bgCard,
          border: `1px solid ${P.cardBorder}`,
          opacity: containerAnim,
        }}
      >
        <svg
          viewBox={`0 0 ${svgWidth} ${svgHeight}`}
          style={{ width: "100%", height: "auto", display: "block" }}
        >
          <defs>
            <marker
              id="arrow-default"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="7"
              markerHeight="7"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill={P.svgNodeStrokeLeft} />
            </marker>
            <marker
              id="arrow-highlight"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="7"
              markerHeight="7"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill={palette.primary} />
            </marker>
          </defs>

          {/* Left Set Oval */}
          <text
            x={leftCx}
            y={30}
            textAnchor="middle"
            fill={palette.secondary}
            fontSize="18"
            fontWeight="800"
          >
            {visual.leftSetName}
          </text>
          <ellipse
            cx={leftCx}
            cy={196}
            rx={110}
            ry={146}
            fill="rgba(114, 89, 232, 0.14)"
            stroke="rgba(155, 135, 255, 0.65)"
            strokeWidth="2.5"
          />

          {/* Right Set Oval */}
          <text
            x={rightCx}
            y={30}
            textAnchor="middle"
            fill={theme.accents.teal.secondary}
            fontSize="18"
            fontWeight="800"
          >
            {visual.rightSetName}
          </text>
          <ellipse
            cx={rightCx}
            cy={196}
            rx={110}
            ry={146}
            fill={theme.accents.teal.soft}
            stroke={P.svgNodeStrokeRight}
            strokeWidth="2.5"
          />

          {/* Mapping Arrows animated sequentially */}
          {visual.mappings.map((mapping, idx) => {
            const fromIdx = leftItems.indexOf(mapping.from);
            const toIdx = rightItems.indexOf(mapping.to);
            if (fromIdx === -1 || toIdx === -1) return null;

            const y1 = getItemY(fromIdx, leftItems.length);
            const y2 = getItemY(toIdx, rightItems.length);
            const x1 = leftCx + 42;
            const x2 = rightCx - 42;
            const cx = (x1 + x2) / 2;
            const curveY = (y1 + y2) / 2 + (idx % 2 === 0 ? -24 : 24);
            // Distribute label positions along the quadratic Bezier curve so nearby arrows don't overlap labels
            const t = [0.3, 0.7, 0.5, 0.35, 0.65][idx % 5];
            const oneMinusT = 1 - t;
            const labelX = oneMinusT * oneMinusT * x1 + 2 * oneMinusT * t * cx + t * t * x2;
            const labelY = oneMinusT * oneMinusT * y1 + 2 * oneMinusT * t * curveY + t * t * y2;

            const drawProgress = interpolate(
              frame,
              [18 + idx * 14, 34 + idx * 14],
              [0, 1],
              { extrapolateLeft: "clamp", extrapolateRight: "clamp" }
            );
            const pathLen = 520;
            const dashOffset = pathLen * (1 - drawProgress);

            return (
              <g key={`${mapping.from}-${mapping.to}-${idx}`} opacity={drawProgress > 0 ? 1 : 0}>
                <path
                  d={`M ${x1} ${y1} Q ${cx} ${curveY} ${x2} ${y2}`}
                  fill="none"
                  stroke={mapping.highlight ? palette.primary : P.svgNodeStrokeLeft}
                  strokeWidth={mapping.highlight ? 3.5 : 2.6}
                  strokeDasharray={pathLen}
                  strokeDashoffset={dashOffset}
                  markerEnd={mapping.highlight ? "url(#arrow-highlight)" : "url(#arrow-default)"}
                />
                {mapping.label && drawProgress > 0.7 && (
                  <g>
                    <rect
                      x={labelX - Math.max(24, mapping.label.length * 4.5 + 8)}
                      y={labelY - 11}
                      width={Math.max(48, mapping.label.length * 9 + 16)}
                      height={22}
                      rx={7}
                      fill={P.bgCardSolid}
                      stroke={mapping.highlight ? palette.primary : P.svgNodeStrokeLeft}
                      strokeWidth="1.2"
                    />
                    <text
                      x={labelX}
                      y={labelY + 4}
                      textAnchor="middle"
                      fill={mapping.highlight ? palette.badgeText : P.ink}
                      fontSize="12"
                      fontWeight="700"
                    >
                      {mapping.label}
                    </text>
                  </g>
                )}
              </g>
            );
          })}

          {/* Left Elements */}
          {leftItems.map((el, idx) => {
            const y = getItemY(idx, leftItems.length);
            const itemAnim = spring({
              frame: Math.max(0, frame - idx * 6),
              fps,
              config: { damping: 18, stiffness: 130 },
            });
            return (
              <g key={`left-${el}-${idx}`} opacity={itemAnim}>
                <circle
                  cx={leftCx}
                  cy={y}
                  r={22}
                  fill={P.svgNodeBgLeft}
                  stroke={P.svgNodeStrokeLeft}
                  strokeWidth="2"
                />
                <text
                  x={leftCx}
                  y={y + 6}
                  textAnchor="middle"
                  fill={P.svgNodeText}
                  fontSize="17"
                  fontWeight="800"
                >
                  {el}
                </text>
              </g>
            );
          })}

          {/* Right Elements */}
          {rightItems.map((el, idx) => {
            const y = getItemY(idx, rightItems.length);
            const itemAnim = spring({
              frame: Math.max(0, frame - idx * 6),
              fps,
              config: { damping: 18, stiffness: 130 },
            });
            return (
              <g key={`right-${el}-${idx}`} opacity={itemAnim}>
                <circle
                  cx={rightCx}
                  cy={y}
                  r={22}
                  fill={P.svgNodeBgRight}
                  stroke={P.svgNodeStrokeRight}
                  strokeWidth="2"
                />
                <text
                  x={rightCx}
                  y={y + 6}
                  textAnchor="middle"
                  fill={P.svgNodeText}
                  fontSize="17"
                  fontWeight="800"
                >
                  {el}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Formal Notation & Ordered Pairs Panel */}
      <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        {visual.notation && (
          <div
            style={{
              padding: "16px 18px",
              borderRadius: 16,
              backgroundColor: palette.soft,
              border: `1px solid ${palette.border}`,
            }}
          >
            <div
              style={{
                fontSize: 12,
                fontWeight: 800,
                textTransform: "uppercase",
                letterSpacing: "0.08em",
                color: palette.secondary,
                marginBottom: 6,
              }}
            >
              Set Notation
            </div>
            <div
              style={{
                fontFamily: theme.fontMono,
                fontSize: 17,
                fontWeight: 700,
                color: P.ink,
                lineHeight: 1.4,
              }}
            >
              {visual.notation}
            </div>
          </div>
        )}

        {visual.relationRule && (
          <div
            style={{
              padding: "14px 18px",
              borderRadius: 16,
              backgroundColor: P.bgCard,
              border: `1px solid ${P.cardBorder}`,
            }}
          >
            <div style={{ fontSize: 12, fontWeight: 800, color: P.muted, textTransform: "uppercase", marginBottom: 4 }}>
              Rule
            </div>
            <div style={{ fontSize: 17, fontWeight: 700, color: P.ink }}>
              {visual.relationRule}
            </div>
          </div>
        )}

        <div
          style={{
            padding: "16px 18px",
            borderRadius: 16,
            backgroundColor: P.bgCard,
            border: `1px solid ${P.cardBorder}`,
          }}
        >
          <div style={{ fontSize: 12, fontWeight: 800, color: P.muted, textTransform: "uppercase", marginBottom: 10 }}>
            Ordered Pairs in R
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            {(visual.orderedPairs?.length
              ? visual.orderedPairs
              : visual.mappings.map((m) => `(${m.from}, ${m.to})`)
            ).map((pair, idx) => {
              const pairAnim = spring({
                frame: Math.max(0, frame - (20 + idx * 12)),
                fps,
                config: { damping: 18, stiffness: 120 },
              });
              return (
                <span
                  key={`${pair}-${idx}`}
                  style={{
                    padding: "6px 12px",
                    borderRadius: 10,
                    backgroundColor: P.chipBg,
                    border: `1px solid ${P.chipBorder}`,
                    fontFamily: theme.fontMono,
                    fontSize: 16,
                    fontWeight: 700,
                    color: palette.badgeText,
                    opacity: pairAnim,
                    transform: `scale(${interpolate(pairAnim, [0, 1], [0.85, 1])})`,
                  }}
                >
                  {pair}
                </span>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
