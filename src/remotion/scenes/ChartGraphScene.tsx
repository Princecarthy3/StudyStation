import React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import type { ChartGraphVisual, SceneThemeAccent } from "@/lib/video-storyboard";
import { useVideoTheme } from "../theme";

type Props = {
  visual: ChartGraphVisual;
  accent?: SceneThemeAccent;
};

export const ChartGraphScene: React.FC<Props> = ({ visual, accent = "teal" }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const theme = useVideoTheme();
  const P = theme.palette;
  const palette = theme.accents[accent] ?? theme.accents.teal;

  const points = visual.points.slice(0, 10);
  const ys = points.map((p) => p.y);
  const minY = Math.min(0, ...ys);
  const maxY = Math.max(10, ...ys);
  const spanY = Math.max(1, maxY - minY);

  const width = 820;
  const height = 360;
  const padL = 78;
  const padR = 40;
  const padT = 36;
  const padB = 58;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const coords = points.map((pt, idx) => {
    const x =
      points.length <= 1
        ? padL + plotW / 2
        : padL + (idx / (points.length - 1)) * plotW;
    const y = padT + plotH - ((pt.y - minY) / spanY) * plotH;
    return { ...pt, px: x, py: y };
  });

  const lineProgress = interpolate(frame, [10, 55], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const polyPath = coords
    .map((c, i) => `${i === 0 ? "M" : "L"} ${c.px.toFixed(1)} ${c.py.toFixed(1)}`)
    .join(" ");

  return (
    <div
      style={{
        flex: 1,
        display: "grid",
        gridTemplateColumns: visual.formulaNote || points.some((p) => p.annotation) ? "1.55fr 0.75fr" : "1fr",
        gap: 20,
        alignItems: "center",
      }}
    >
      <div
        style={{
          padding: 18,
          borderRadius: theme.cardRadius,
          backgroundColor: P.bgCard,
          border: `1px solid ${P.cardBorder}`,
        }}
      >
        <svg viewBox={`0 0 ${width} ${height}`} style={{ width: "100%", height: "auto", display: "block" }}>
          {/* Horizontal gridlines */}
          {[0, 0.25, 0.5, 0.75, 1].map((t, i) => {
            const gy = padT + plotH - t * plotH;
            const labelVal = Math.round(minY + t * spanY);
            return (
              <g key={i}>
                <line
                  x1={padL}
                  y1={gy}
                  x2={width - padR}
                  y2={gy}
                  stroke={P.subtleLine}
                  strokeDasharray="4 4"
                />
                <text x={padL - 12} y={gy + 4} textAnchor="end" fill={P.muted} fontSize="13">
                  {labelVal}
                </text>
              </g>
            );
          })}

          {/* Axes */}
          <line x1={padL} y1={padT} x2={padL} y2={padT + plotH} stroke={P.muted} strokeWidth="2" />
          <line x1={padL} y1={padT + plotH} x2={width - padR} y2={padT + plotH} stroke={P.muted} strokeWidth="2" />

          {/* Axis Labels */}
          <text
            x={padL + plotW / 2}
            y={height - 12}
            textAnchor="middle"
            fill={palette.secondary}
            fontSize="15"
            fontWeight="700"
          >
            {visual.xLabel}
          </text>
          <text
            x={22}
            y={padT + plotH / 2}
            textAnchor="middle"
            fill={palette.secondary}
            fontSize="15"
            fontWeight="700"
            transform={`rotate(-90, 22, ${padT + plotH / 2})`}
          >
            {visual.yLabel}
          </text>

          {visual.chartType === "bar" ? (
            coords.map((c, idx) => {
              const barAnim = spring({
                frame: Math.max(0, frame - (8 + idx * 6)),
                fps,
                config: { damping: 18, stiffness: 120 },
              });
              const barW = Math.min(54, plotW / Math.max(2, coords.length) * 0.58);
              const fullH = padT + plotH - c.py;
              const currentH = fullH * barAnim;
              return (
                <g key={idx}>
                  <rect
                    x={c.px - barW / 2}
                    y={padT + plotH - currentH}
                    width={barW}
                    height={Math.max(2, currentH)}
                    rx={8}
                    fill={palette.primary}
                    opacity={0.9}
                  />
                  <text
                    x={c.px}
                    y={padT + plotH + 22}
                    textAnchor="middle"
                    fill={P.muted}
                    fontSize="13"
                  >
                    {String(c.x)}
                  </text>
                </g>
              );
            })
          ) : (
            <>
              <path
                d={polyPath}
                fill="none"
                stroke={palette.primary}
                strokeWidth="4"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeDasharray={1600}
                strokeDashoffset={1600 * (1 - lineProgress)}
              />
              {coords.map((c, idx) => {
                const ptAnim = spring({
                  frame: Math.max(0, frame - (14 + idx * 7)),
                  fps,
                  config: { damping: 16, stiffness: 130 },
                });
                return (
                  <g key={idx} opacity={ptAnim}>
                    <circle cx={c.px} cy={c.py} r={7} fill={P.bgDeep} stroke={palette.primary} strokeWidth="3" />
                    <text
                      x={c.px}
                      y={padT + plotH + 22}
                      textAnchor="middle"
                      fill={P.muted}
                      fontSize="13"
                    >
                      {String(c.x)}
                    </text>
                  </g>
                );
              })}
            </>
          )}
        </svg>
      </div>

      {/* Right sidebar insights */}
      {(visual.formulaNote || points.some((p) => p.annotation)) && (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {visual.seriesName && (
            <div style={{ fontSize: 16, fontWeight: 800, color: palette.primary }}>
              {visual.seriesName}
            </div>
          )}
          {visual.formulaNote && (
            <div
              style={{
                padding: "14px 18px",
                borderRadius: 16,
                backgroundColor: palette.soft,
                border: `1px solid ${palette.border}`,
                fontSize: 17,
                fontWeight: 700,
                color: P.ink,
              }}
            >
              {visual.formulaNote}
            </div>
          )}
          {points
            .filter((p) => p.annotation)
            .slice(0, 4)
            .map((p, idx) => (
              <div
                key={idx}
                style={{
                  padding: "12px 16px",
                  borderRadius: 14,
                  backgroundColor: P.bgCard,
                  border: `1px solid ${P.cardBorder}`,
                }}
              >
                <div style={{ fontSize: 13, fontWeight: 800, color: palette.secondary }}>
                  ({String(p.x)}, {p.y})
                </div>
                <div style={{ fontSize: 15, color: P.muted, marginTop: 4 }}>
                  {p.annotation}
                </div>
              </div>
            ))}
        </div>
      )}
    </div>
  );
};
