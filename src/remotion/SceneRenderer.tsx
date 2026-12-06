import React from "react";
import type {
  ChartGraphVisual,
  CodeWalkthroughVisual,
  ComparisonTableVisual,
  ConceptExplanationVisual,
  FlowchartProcessVisual,
  LabeledDiagramVisual,
  LearningObjectivesVisual,
  MathEquationVisual,
  RecapConclusionVisual,
  SetRelationMappingVisual,
  TitleIntroVisual,
  WorkedExampleVisual,
  VideoScene,
} from "@/lib/video-storyboard";
import { SceneFrame } from "./components/SceneFrame";
import { TitleIntroScene } from "./scenes/TitleIntroScene";
import { ObjectivesScene } from "./scenes/ObjectivesScene";
import { ConceptScene } from "./scenes/ConceptScene";
import { MathEquationScene } from "./scenes/MathEquationScene";
import { SetMappingScene } from "./scenes/SetMappingScene";
import { FlowchartScene } from "./scenes/FlowchartScene";
import { CodeScene } from "./scenes/CodeScene";
import { ChartGraphScene } from "./scenes/ChartGraphScene";
import { LabeledDiagramScene } from "./scenes/LabeledDiagramScene";
import { WorkedExampleScene } from "./scenes/WorkedExampleScene";
import { ComparisonScene } from "./scenes/ComparisonScene";
import { RecapScene } from "./scenes/RecapScene";

type SceneRendererProps = {
  scene: VideoScene;
  totalScenes: number;
  subject: string;
  durationInFrames: number;
};

export const SceneRenderer: React.FC<SceneRendererProps> = ({
  scene,
  totalScenes,
  subject,
  durationInFrames,
}) => {
  const accent = scene.themeAccent ?? "lavender";

  const renderBody = () => {
    switch (scene.type) {
      case "title_intro":
        return (
          <TitleIntroScene
            title={scene.title}
            subtitle={scene.subtitle}
            subject={subject}
            visual={scene.visual as TitleIntroVisual}
            accent={accent}
          />
        );
      case "learning_objectives":
        return (
          <ObjectivesScene
            visual={scene.visual as LearningObjectivesVisual}
            accent={accent}
          />
        );
      case "math_equation":
        return (
          <MathEquationScene
            visual={scene.visual as MathEquationVisual}
            accent={accent}
          />
        );
      case "set_relation_mapping":
        return (
          <SetMappingScene
            visual={scene.visual as SetRelationMappingVisual}
            accent={accent}
          />
        );
      case "flowchart_process":
        return (
          <FlowchartScene
            visual={scene.visual as FlowchartProcessVisual}
            accent={accent}
          />
        );
      case "code_walkthrough":
        return (
          <CodeScene
            visual={scene.visual as CodeWalkthroughVisual}
            accent={accent}
          />
        );
      case "chart_graph":
        return (
          <ChartGraphScene
            visual={scene.visual as ChartGraphVisual}
            accent={accent}
          />
        );
      case "labeled_diagram":
        return (
          <LabeledDiagramScene
            visual={scene.visual as LabeledDiagramVisual}
            accent={accent}
          />
        );
      case "worked_example":
        return (
          <WorkedExampleScene
            visual={scene.visual as WorkedExampleVisual}
            accent={accent}
          />
        );
      case "comparison_table":
        return (
          <ComparisonScene
            visual={scene.visual as ComparisonTableVisual}
            accent={accent}
          />
        );
      case "recap_conclusion":
        return (
          <RecapScene
            visual={scene.visual as RecapConclusionVisual}
            accent={accent}
          />
        );
      case "concept_explanation":
      default:
        return (
          <ConceptScene
            visual={scene.visual as ConceptExplanationVisual}
            accent={accent}
          />
        );
    }
  };

  return (
    <SceneFrame
      sceneIndex={scene.index}
      totalScenes={totalScenes}
      durationInFrames={durationInFrames}
      title={scene.title}
      subtitle={scene.subtitle}
      subject={subject}
      narration={scene.narration}
      highlightCue={scene.highlightCue}
      accent={accent}
      hideHeader={scene.type === "title_intro"}
    >
      {renderBody()}
    </SceneFrame>
  );
};
