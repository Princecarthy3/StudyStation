import React from "react";
import { Composition } from "remotion";
import {
  VIDEO_FPS,
  VIDEO_HEIGHT,
  VIDEO_WIDTH,
  computeStoryboardTimeline,
} from "@/lib/video-storyboard";
import { EducationalVideo, type EducationalVideoProps } from "./EducationalVideo";
import { SAMPLE_RELATION_STORYBOARD } from "./sample-storyboard";

export const RemotionRoot: React.FC = () => {
  return (
    <Composition
      id="EducationalLesson"
      component={EducationalVideo}
      durationInFrames={computeStoryboardTimeline(SAMPLE_RELATION_STORYBOARD, VIDEO_FPS).totalDurationInFrames}
      fps={VIDEO_FPS}
      width={VIDEO_WIDTH}
      height={VIDEO_HEIGHT}
      defaultProps={{
        storyboard: SAMPLE_RELATION_STORYBOARD,
      }}
      calculateMetadata={({ props }: { props: EducationalVideoProps }) => {
        const timeline = computeStoryboardTimeline(props.storyboard, VIDEO_FPS);
        return {
          durationInFrames: timeline.totalDurationInFrames,
          fps: VIDEO_FPS,
          width: VIDEO_WIDTH,
          height: VIDEO_HEIGHT,
        };
      }}
    />
  );
};
