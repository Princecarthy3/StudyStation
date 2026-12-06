import React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import type { LabeledDiagramVisual, SceneThemeAccent } from "@/lib/video-storyboard";
import { useVideoTheme } from "../theme";

type Props = {
  visual: LabeledDiagramVisual;
  accent?: SceneThemeAccent;
};

const NODE_COLORS = ["#8b74ff", "#2dd4bf", "#fbbf24", "#38bdf8", "#34d399", "#fb7185"];

export const LabeledDiagramScene: React.FC<Props> = ({ visual, accent = "emerald" }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const theme = useVideoTheme();
  const P = theme.palette;
  const palette = theme.accents[accent] ?? theme.accents.emerald;
  const parts = visual.parts.slice(0, 6);

  const svgAnim = spring({ frame, fps, config: { damping: 18, stiffness: 105 } });

  return (
    <div
      style={{
        flex: 1,
        display: "grid",
        gridTemplateColumns: "1fr 1.15fr",
        gap: 24,
        alignItems: "center",
      }}
    >
      {/* Left: Dynamic Subject SVG Illustration */}
      <div
        style={{
          padding: 20,
          borderRadius: theme.cardRadius,
          backgroundColor: P.bgCard,
          border: `1px solid ${palette.border}`,
          opacity: svgAnim,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 10,
        }}
      >
        <div style={{ fontSize: 16, fontWeight: 800, color: palette.badgeText }}>
          {visual.diagramTitle}
        </div>
        <svg viewBox="0 0 360 300" style={{ width: "100%", maxWidth: 360, height: "auto" }}>
          {visual.diagramShape === "layered_stack" ? (
            parts.map((part, idx) => {
              const color = part.color || NODE_COLORS[idx % NODE_COLORS.length];
              const y = 32 + idx * 42;
              return (
                <g key={part.id}>
                  <rect
                    x={40}
                    y={y}
                    width={280}
                    height={34}
                    rx={10}
                    fill={`${color}28`}
                    stroke={color}
                    strokeWidth="2"
                  />
                  <text x={180} y={y + 22} textAnchor="middle" fill={P.ink} fontSize="14" fontWeight="700">
                    {part.label}
                  </text>
                </g>
              );
            })
          ) : visual.diagramShape === "wave" ? (
            <>
              <line x1={20} y1={150} x2={340} y2={150} stroke={P.subtleLine} strokeWidth="2" />
              <path
                d={Array.from({ length: 65 })
                  .map((_, i) => {
                    const x = 20 + i * 5;
                    const y = 150 + Math.sin((i / 64) * Math.PI * 4 + frame * 0.08) * 65;
                    return `${i === 0 ? "M" : "L"} ${x} ${y.toFixed(1)}`;
                  })
                  .join(" ")}
                fill="none"
                stroke={palette.primary}
                strokeWidth="4"
              />
            </>
          ) : visual.diagramShape === "force_vector" ? (
            <>
              <rect x={135} y={115} width={90} height={70} rx={14} fill={palette.soft} stroke={palette.primary} strokeWidth="2.5" />
              <text x={180} y={155} textAnchor="middle" fill={P.ink} fontSize="14" fontWeight="800">
                System
              </text>
              <line x1={225} y1={150} x2={325} y2={150} stroke="#34d399" strokeWidth="4" />
              <polygon points="325,143 340,150 325,157" fill="#34d399" />
              <line x1={180} y1={115} x2={180} y2={35} stroke="#38bdf8" strokeWidth="4" />
              <polygon points="173,35 180,20 187,35" fill="#38bdf8" />
              <line x1={180} y1={185} x2={180} y2={265} stroke="#fb7185" strokeWidth="4" />
              <polygon points="173,265 180,280 187,265" fill="#fb7185" />
            </>
          ) : (
            /* Cycle / Cell / Network radial diagram */
            <>
              <circle
                cx={180}
                cy={150}
                r={92}
                fill="rgba(114, 89, 232, 0.08)"
                stroke={palette.border}
                strokeWidth="2.5"
                strokeDasharray="6 6"
              />
              <circle cx={180} cy={150} r={38} fill={palette.soft} stroke={palette.primary} strokeWidth="2.5" />
              <text x={180} y={155} textAnchor="middle" fill={P.ink} fontSize="13" fontWeight="800">
                Core
              </text>
              {parts.map((part, idx) => {
                const angle = (idx / Math.max(1, parts.length)) * Math.PI * 2 - Math.PI / 2;
                const nx = 180 + Math.cos(angle) * 95;
                const ny = 150 + Math.sin(angle) * 95;
                const color = part.color || NODE_COLORS[idx % NODE_COLORS.length];
                return (
                  <g key={part.id}>
                    <line x1={180} y1={150} x2={nx} y2={ny} stroke={color} strokeWidth="2" opacity="0.6" />
                    <circle cx={nx} cy={ny} r={24} fill={P.bgCardSolid} stroke={color} strokeWidth="2.5" />
                    <text x={nx} y={ny + 5} textAnchor="middle" fill={P.ink} fontSize="13" fontWeight="800">
                      {idx + 1}
                    </text>
                  </g>
                );
              })}
            </>
          )}
        </svg>
      </div>

      {/* Right: Labeled Components */}
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        {parts.map((part, idx) => {
          const anim = spring({
            frame: Math.max(0, frame - idx * 12),
            fps,
            config: { damping: 18, stiffness: 115 },
          });
          const color = part.color || NODE_COLORS[idx % NODE_COLORS.length];
          return (
            <div
              key={part.id}
              style={{
                display: "flex",
                alignItems: "flex-start",
                gap: 14,
                padding: "13px 16px",
                borderRadius: 14,
                backgroundColor: P.bgCard,
                border: `1px solid ${P.cardBorder}`,
                opacity: anim,
                transform: `translateX(${interpolate(anim, [0, 1], [22, 0])}px)`,
              }}
            >
              <span
                style={{
                  width: 30,
                  height: 30,
                  borderRadius: 10,
                  backgroundColor: `${color}28`,
                  border: `1px solid ${color}`,
                  color: P.ink,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: 14,
                  fontWeight: 900,
                  flexShrink: 0,
                }}
              >
                {idx + 1}
              </span>
              <div>
                <div style={{ fontSize: 18, fontWeight: 800, color: P.ink }}>
                  {part.label}
                </div>
                <div style={{ fontSize: 15, color: P.muted, lineHeight: 1.38, marginTop: 2 }}>
                  {part.role}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
