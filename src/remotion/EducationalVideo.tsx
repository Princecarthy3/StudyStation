import "katex/dist/katex.min.css";
import React, { useMemo } from "react";
import { AbsoluteFill, Audio, Sequence, staticFile, useVideoConfig } from "remotion";
import { computeStoryboardTimeline, type VideoStoryboard } from "@/lib/video-storyboard";
import { resolveVideoThemeTemplate } from "@/lib/video-themes";
import { SceneRenderer } from "./SceneRenderer";
import { VideoThemeProvider } from "./theme";

export type EducationalVideoProps = {
  storyboard: VideoStoryboard;
};

function resolveAudioSource(src: string): string {
  if (
    src.startsWith("http://") ||
    src.startsWith("https://") ||
    src.startsWith("data:") ||
    src.startsWith("blob:")
  ) {
    return src;
  }
  return staticFile(src.replace(/^\/+/, ""));
}

export const EducationalVideo: React.FC<EducationalVideoProps> = ({ storyboard }) => {
  const { fps } = useVideoConfig();
  const timeline = useMemo(() => computeStoryboardTimeline(storyboard, fps), [storyboard, fps]);
  const totalScenes = storyboard.scenes.length;
  const theme = resolveVideoThemeTemplate(storyboard.themeId);

  return (
    <VideoThemeProvider themeId={storyboard.themeId}>
      <AbsoluteFill style={{ backgroundColor: theme.palette.bgDeep }}>
        {timeline.items.map((item) => (
          <Sequence
            key={`${item.scene.id}-${item.scene.index}`}
            from={item.from}
            durationInFrames={item.durationInFrames}
            name={item.scene.title}
          >
            <SceneRenderer
              scene={item.scene}
              totalScenes={totalScenes}
              subject={storyboard.subject}
              durationInFrames={item.durationInFrames}
            />
            {item.scene.audioSrc ? (
              <Audio src={resolveAudioSource(item.scene.audioSrc)} />
            ) : null}
          </Sequence>
        ))}
      </AbsoluteFill>
    </VideoThemeProvider>
  );
};
