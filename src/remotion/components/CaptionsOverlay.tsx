import React, { useMemo } from "react";
import { interpolate, useCurrentFrame } from "remotion";
import { useVideoTheme } from "../theme";

type CaptionsOverlayProps = {
  narration: string;
  durationInFrames: number;
};

function splitIntoCaptionChunks(text: string, maxWordsPerChunk = 12): string[] {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return [];
  const words = clean.split(" ");
  const chunks: string[] = [];
  for (let i = 0; i < words.length; i += maxWordsPerChunk) {
    chunks.push(words.slice(i, i + maxWordsPerChunk).join(" "));
  }
  return chunks;
}

export const CaptionsOverlay: React.FC<CaptionsOverlayProps> = ({
  narration,
  durationInFrames,
}) => {
  const frame = useCurrentFrame();
  const theme = useVideoTheme();
  const P = theme.palette;
  const chunks = useMemo(() => splitIntoCaptionChunks(narration, 13), [narration]);

  if (!chunks.length) return null;

  const progress = Math.min(0.9999, Math.max(0, frame / Math.max(1, durationInFrames)));
  const chunkIndex = Math.min(chunks.length - 1, Math.floor(progress * chunks.length));
  const currentChunk = chunks[chunkIndex];

  const chunkFrames = durationInFrames / chunks.length;
  const localFrame = frame - chunkIndex * chunkFrames;
  const opacity = interpolate(localFrame, [0, 6, Math.max(7, chunkFrames - 4), chunkFrames], [0, 1, 1, 0.85], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <div
      style={{
        position: "absolute",
        left: 64,
        right: 64,
        bottom: 24,
        display: "flex",
        justifyContent: "center",
        pointerEvents: "none",
        opacity,
      }}
    >
      <div
        style={{
          background: P.captionBg,
          border: `1px solid ${P.captionBorder}`,
          borderRadius: 16,
          padding: "10px 22px",
          maxWidth: 960,
          boxShadow: "0 8px 20px rgba(0,0,0,0.28)",
        }}
      >
        <p
          style={{
            margin: 0,
            fontFamily: theme.fontSans,
            fontSize: 21,
            fontWeight: 600,
            lineHeight: 1.38,
            color: P.captionText,
            textAlign: "center",
            letterSpacing: "-0.01em",
          }}
        >
          {currentChunk}
        </p>
      </div>
    </div>
  );
};
