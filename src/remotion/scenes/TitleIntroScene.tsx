import React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import type { SceneThemeAccent, TitleIntroVisual } from "@/lib/video-storyboard";
import { useVideoTheme } from "../theme";

type Props = {
  title: string;
  subtitle?: string;
  subject: string;
  visual: TitleIntroVisual;
  accent?: SceneThemeAccent;
};

export const TitleIntroScene: React.FC<Props> = ({
  title,
  subtitle,
  subject,
  visual,
  accent = "lavender",
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const theme = useVideoTheme();
  const P = theme.palette;
  const palette = theme.accents[accent] ?? theme.accents.lavender;

  const badgeSpring = spring({ frame, fps, config: { damping: 16, stiffness: 110 } });
  const headingSpring = spring({ frame: Math.max(0, frame - 6), fps, config: { damping: 18, stiffness: 105 } });
  const subSpring = spring({ frame: Math.max(0, frame - 14), fps, config: { damping: 20, stiffness: 100 } });
  const tags = visual.tags?.length ? visual.tags : [subject, "Interactive Lesson"];

  return (
    <div
      style={{
        flex: 1,
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        alignItems: "center",
        textAlign: "center",
        padding: "0 48px",
      }}
    >
      {/* Animated orbital accent ring */}
      <div
        style={{
          marginBottom: 24,
          padding: "8px 20px",
          borderRadius: 999,
          backgroundColor: palette.soft,
          border: `1px solid ${palette.border}`,
          color: palette.badgeText,
          fontSize: 16,
          fontWeight: 800,
          letterSpacing: "0.08em",
          textTransform: "uppercase",
          opacity: badgeSpring,
          transform: `translateY(${interpolate(badgeSpring, [0, 1], [16, 0])}px) scale(${interpolate(badgeSpring, [0, 1], [0.92, 1])})`,
        }}
      >
        {visual.courseLabel || subject} · StudyStation Video Studio
      </div>

      <h1
        style={{
          margin: 0,
          fontSize: 60,
          fontWeight: 900,
          letterSpacing: "-0.035em",
          lineHeight: 1.08,
          maxWidth: 980,
          color: P.ink,
          opacity: headingSpring,
          transform: `translateY(${interpolate(headingSpring, [0, 1], [24, 0])}px)`,
        }}
      >
        {title}
      </h1>

      {subtitle && (
        <p
          style={{
            margin: "20px 0 0",
            fontSize: 25,
            fontWeight: 500,
            lineHeight: 1.4,
            maxWidth: 820,
            color: P.muted,
            opacity: subSpring,
            transform: `translateY(${interpolate(subSpring, [0, 1], [18, 0])}px)`,
          }}
        >
          {subtitle}
        </p>
      )}

      <div
        style={{
          marginTop: 34,
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "center",
          gap: 12,
        }}
      >
        {tags.map((tag, i) => {
          const itemAnim = spring({
            frame: Math.max(0, frame - (20 + i * 5)),
            fps,
            config: { damping: 18, stiffness: 120 },
          });
          return (
            <span
              key={`${tag}-${i}`}
              style={{
                padding: "9px 18px",
                borderRadius: 12,
                backgroundColor: P.chipBg,
                border: `1px solid ${P.chipBorder}`,
                color: P.chipText,
                fontSize: 16,
                fontWeight: 700,
                opacity: itemAnim,
                transform: `translateY(${interpolate(itemAnim, [0, 1], [14, 0])}px)`,
              }}
            >
              {tag}
            </span>
          );
        })}
      </div>
    </div>
  );
};
