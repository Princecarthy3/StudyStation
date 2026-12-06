import type { VideoStoryboard } from "@/lib/video-storyboard";

export const SAMPLE_RELATION_STORYBOARD: VideoStoryboard = {
  version: 1,
  title: "What Is a Relation in Discrete Mathematics?",
  description:
    "Understand sets, Cartesian products, ordered pairs, and arrow diagrams through step-by-step visual examples.",
  subject: "Discrete Mathematics",
  targetAudience: "First-year university students",
  durationTier: "short",
  introduction:
    "Welcome to StudyStation Video Studio. Today we explore one of the foundational ideas in discrete mathematics: what a mathematical relation is, and how it connects elements between sets.",
  learningObjectives: [
    "Define sets and ordered pairs clearly",
    "Understand the Cartesian product A x B",
    "Represent a binary relation using arrow diagrams and set notation",
  ],
  conclusion:
    "Whenever objects in one set are paired with objects in another under a rule, you have a relation—a subset of A times B.",
  estimatedDurationSeconds: 78,
  scenes: [
    {
      id: "scene-1",
      index: 0,
      type: "title_intro",
      title: "What Is a Relation?",
      subtitle: "Sets, Ordered Pairs & Visual Mappings",
      onScreenText: ["Discrete Mathematics", "Foundations of Relations"],
      visualDescription: "Animated StudyStation title card introducing relations",
      narration:
        "Welcome to StudyStation. In this short lesson, we will build an intuition for relations in discrete mathematics from scratch.",
      durationSeconds: 8,
      themeAccent: "lavender",
      visual: {
        tags: ["Discrete Mathematics", "First-Year Foundations", "Visual Lesson"],
        courseLabel: "MATH 101 · Discrete Structures",
      },
    },
    {
      id: "scene-2",
      index: 1,
      type: "learning_objectives",
      title: "What You Will Learn",
      subtitle: "Core milestones for this lesson",
      onScreenText: [
        "Sets & Ordered Pairs",
        "Cartesian Product A × B",
        "Visual Mapping Diagrams",
      ],
      visualDescription: "Three sequential learning objectives",
      narration:
        "By the end of this video, you will know how ordered pairs work, how the Cartesian product pairs sets together, and how a relation selects specific pairs.",
      durationSeconds: 12,
      themeAccent: "teal",
      visual: {
        objectives: [
          "Understand ordered pairs (a, b) and why order matters",
          "Construct the Cartesian product A × B of two sets",
          "Visualize any binary relation R ⊆ A × B using mapping arrows",
        ],
      },
    },
    {
      id: "scene-3",
      index: 2,
      type: "math_equation",
      title: "From Sets to the Cartesian Product",
      subtitle: "Building every possible pair",
      onScreenText: ["Order matters: (a, b) ≠ (b, a)", "R ⊆ A × B"],
      visualDescription: "LaTeX formulas showing Cartesian product and relation subset rule",
      narration:
        "Before defining a relation, take two sets A and B. Their Cartesian product, written A cross B, collects every possible ordered pair where the first item comes from A and the second comes from B. A binary relation R is simply any subset of A cross B.",
      durationSeconds: 18,
      themeAccent: "sky",
      visual: {
        equations: [
          {
            latex: "A \\times B = \\{ (a, b) \\mid a \\in A \\text{ and } b \\in B \\}",
            label: "Cartesian Product",
            highlight: true,
          },
          {
            latex: "R \\subseteq A \\times B",
            label: "Definition of a Binary Relation",
            highlight: true,
          },
        ],
        steps: [
          {
            title: "Ordered Pair",
            latex: "(1, 4) \\neq (4, 1)",
            explanation: "Position encodes direction from domain A to codomain B.",
          },
          {
            title: "Subset Selection",
            explanation: "A relation picks only the pairs that satisfy a rule or connection.",
          },
        ],
        conclusion: "Every relation from A to B lives inside A × B.",
      },
    },
    {
      id: "scene-4",
      index: 3,
      type: "set_relation_mapping",
      title: "Visualizing a Relation with Arrows",
      subtitle: "Example: \"is a factor of\"",
      onScreenText: ["Domain A = {2, 3, 5}", "Codomain B = {4, 6, 10}"],
      visualDescription: "Two set ovals connected by directional mapping arrows",
      narration:
        "Let set A be 2, 3, 5 and set B be 4, 6, 10. Define the relation R to mean 'a divides b evenly'. Two divides 4, 6, and 10. Three divides 6. Five divides 10. Each arrow represents one ordered pair in R.",
      durationSeconds: 20,
      highlightCue: "Each arrow = 1 ordered pair (a, b) ∈ R",
      themeAccent: "amber",
      visual: {
        leftSetName: "Set A (Domain)",
        leftElements: ["2", "3", "5"],
        rightSetName: "Set B (Codomain)",
        rightElements: ["4", "6", "10"],
        mappings: [
          { from: "2", to: "4", label: "2 | 4", highlight: true },
          { from: "2", to: "6", label: "2 | 6" },
          { from: "2", to: "10", label: "2 | 10" },
          { from: "3", to: "6", label: "3 | 6", highlight: true },
          { from: "5", to: "10", label: "5 | 10" },
        ],
        orderedPairs: ["(2, 4)", "(2, 6)", "(2, 10)", "(3, 6)", "(5, 10)"],
        notation: "R = {(a, b) ∈ A × B | a divides b}",
        relationRule: "a | b (a divides b with zero remainder)",
      },
    },
    {
      id: "scene-5",
      index: 4,
      type: "worked_example",
      title: "Worked Example: Checking Membership",
      subtitle: "Testing ordered pairs against R",
      onScreenText: ["Test (3, 6) and (3, 10)", "Verify the condition"],
      visualDescription: "Step-by-step verification of relation membership",
      narration:
        "How do we check if a pair belongs to R? Test (3, 6): 6 divided by 3 equals 2 with no remainder, so (3, 6) is in R. Test (3, 10): 10 divided by 3 leaves remainder 1, so (3, 10) is not in R.",
      durationSeconds: 12,
      themeAccent: "emerald",
      visual: {
        problemStatement: "Given R = {(a, b) ∈ A × B | a divides b}, determine whether (3, 6) ∈ R and (3, 10) ∈ R.",
        given: ["A = {2, 3, 5}", "B = {4, 6, 10}"],
        steps: [
          {
            stepNumber: 1,
            title: "Check (3, 6)",
            mathOrCode: "6 \\div 3 = 2 \\text{ (remainder } 0\\text{)}",
            explanation: "3 divides 6 evenly, therefore (3, 6) ∈ R.",
          },
          {
            stepNumber: 2,
            title: "Check (3, 10)",
            mathOrCode: "10 = 3 \\times 3 + 1 \\text{ (remainder } 1\\text{)}",
            explanation: "Non-zero remainder, therefore (3, 10) ∉ R.",
          },
        ],
        finalAnswer: "(3, 6) ∈ R, while (3, 10) ∉ R",
      },
    },
    {
      id: "scene-6",
      index: 5,
      type: "recap_conclusion",
      title: "Key Takeaways",
      subtitle: "Summary of Relations",
      onScreenText: ["R ⊆ A × B", "Arrows represent pairs", "Functions are special relations"],
      visualDescription: "Closing recap of relations",
      narration:
        "To recap: a relation is any subset of ordered pairs from A cross B, which we can visualize cleanly with arrow diagrams. Next, explore how functions add one extra rule to relations.",
      durationSeconds: 8,
      themeAccent: "lavender",
      visual: {
        keyTakeaways: [
          "A binary relation R from A to B is a subset of A × B.",
          "Ordered pairs (a, b) preserve direction from Set A to Set B.",
          "Mapping diagrams show relationships clearly as directed arrows.",
        ],
        nextSteps: ["Practice checking reflexive, symmetric, and transitive properties"],
        closingQuestion: "When does a relation become a function?",
      },
    },
  ],
};
