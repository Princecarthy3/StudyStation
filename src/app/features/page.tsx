import type { Metadata } from "next";
import { InfoPage, type InfoSection } from "@/components/info-page";
import { getSiteUrl } from "@/lib/site-url";

export const metadata: Metadata = {
  title: "Features — AI Lecture Notes, Flashcards, Quizzes & Planner",
  description:
    "Explore StudyStation’s complete university toolkit: Lecture Studio recording and multi-format uploads, organized AI notes, 3D flashcards, practice quizzes, semester planner, and peer study groups.",
  robots: { index: true, follow: true },
  alternates: {
    canonical: "/features",
  },
  openGraph: {
    title: "Features · StudyStation AI Study Companion",
    description:
      "Capture lectures, generate structured study notes, active-recall 3D flashcards, practice quizzes, and plan your semester.",
    url: "/features",
  },
};

const sections: InfoSection[] = [
  {
    heading: "1. Lecture Studio & Multi-Format Capture",
    paragraphs: [
      "Record live classes directly in your browser, mobile app, or Windows companion app—even when switching tabs or locking your screen—and upload existing audio, video, PDF, Word, PowerPoint, or text files into course folders.",
    ],
    bullets: [
      "Accurate speech-to-text transcripts paired with your original audio or document preview.",
      "Crash-resilient local recording recovery so long lectures are never lost.",
      "Automatic organization by course code, term, and upload date.",
    ],
  },
  {
    heading: "2. Organized AI Notes & Wide Reading Mode",
    paragraphs: [
      "Transform dense transcripts and lecture slides into clean executive summaries, structured bullet takeaways, bolded key definitions, and KaTeX-formatted mathematical equations.",
    ],
    bullets: [
      "Switch into a distraction-free wide reading view for deep exam revision.",
      "Export polished study notes to PDF with clean typography and printable page breaks.",
      "Edit or regenerate notes anytime while keeping your original transcript untouched.",
    ],
  },
  {
    heading: "3. Active Recall 3D Flashcards & Practice Quizzes",
    paragraphs: [
      "Convert any uploaded lecture into interactive 3D flip flashcards and customizable practice quizzes directly inside AI Study Lab.",
    ],
    bullets: [
      "Choose custom difficulty levels and question counts up to 50 questions per quiz.",
      "Full-screen focused test mode with optional countdown timers, instant answer feedback, and attempt score history.",
      "Share interactive quizzes with classmates using secure read-only share links.",
    ],
  },
  {
    heading: "4. Course-Grounded AI Study Tutor",
    paragraphs: [
      "Ask targeted follow-up questions in a dedicated tutor thread grounded in your selected lecture or entire course library—or attach images of handwritten problems and diagrams for step-by-step explanations.",
      "AI-generated outputs are study aids designed to clarify concepts quickly; always cross-check critical exam formulas and definitions with your primary course materials.",
    ],
  },
  {
    heading: "5. Smart Semester Planner & Timetable Import",
    paragraphs: [
      "Keep coursework, exam dates, study blocks, and daily deadlines synchronized in your local timezone alongside your learning progress metrics.",
    ],
    bullets: [
      "Import CSV timetables or upload course syllabus PDFs/images to extract editable draft schedule events.",
      "Receive timely browser and app push reminders before classes, deadlines, and group sessions.",
      "Review tasks completed, lectures processed, and recent quiz averages at a glance.",
    ],
  },
  {
    heading: "6. Peer Study Groups & Live Study Calls",
    paragraphs: [
      "Create course-focused study groups, exchange selected lecture resources, chat with peers in real time, and start integrated live audio or video study sessions.",
    ],
    bullets: [
      "Invite classmates with private invite links and track upcoming group study sessions on everyone's planner.",
      "Join integrated Jitsi study calls with camera/mic hardware previews and muted-by-default entry.",
    ],
  },
  {
    heading: "7. Web PWA, Windows App & Android Support",
    paragraphs: [
      "Access your study library anywhere across desktop, tablet, and phone with synchronized cloud storage and installable app experiences.",
    ],
    bullets: [
      "Install directly from modern browsers as a Progressive Web App (PWA) with offline fallback.",
      "Get the certified Windows desktop app with Windows 11 desktop widgets or download the official Android APK.",
    ],
  },
  {
    heading: "8. Private Space & Student Data Ownership",
    paragraphs: [
      "Your lectures, transcripts, notes, flashcards, and planner events remain private inside your authenticated account unless you explicitly share a resource into a study group or generate a quiz share link.",
      "You control your account data and can edit your profile, manage notification preferences, or delete materials and accounts at any time.",
    ],
  },
];

export default function FeaturesPage() {
  const siteUrl = getSiteUrl();
  const featureListSchema = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: "StudyStation Platform Features",
    url: `${siteUrl}/features`,
    itemListElement: sections.map((section, idx) => ({
      "@type": "ListItem",
      position: idx + 1,
      name: section.heading,
      description: section.paragraphs.join(" "),
    })),
  };

  return (
    <InfoPage
      pathname="/features"
      title="Study tools for the whole semester"
      description="StudyStation brings lecture capture, structured AI notes, 3D flashcards, practice quizzes, smart planning, and peer study groups into one workspace."
      sections={sections}
      jsonLd={featureListSchema}
    />
  );
}
