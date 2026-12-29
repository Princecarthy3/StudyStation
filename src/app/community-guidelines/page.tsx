import type { Metadata } from "next";
import { InfoPage, type InfoSection } from "@/components/info-page";

export const metadata: Metadata = {
  title: "Community Guidelines",
  description: "Guidelines for respectful, safe, and collaborative StudyStation peer study groups.",
  robots: { index: true, follow: true },
  alternates: {
    canonical: "/community-guidelines",
  },
  openGraph: {
    title: "Community Guidelines · StudyStation",
    description: "Guidelines for respectful and safe StudyStation group collaboration.",
    url: "/community-guidelines",
  },
};

const sections: InfoSection[] = [
  {
    heading: "Learn together respectfully",
    paragraphs: [
      "Study groups work best when members can ask questions, share ideas, and disagree without being demeaned. Treat every student, classmate, and study partner with patience and respect.",
    ],
    bullets: [
      "Do not harass, threaten, bully, or discriminate against other members.",
      "Keep discussion relevant and constructive; do not spam channels or deliberately disrupt live sessions.",
      "Respect different academic backgrounds, viewpoints, and levels of experience.",
    ],
  },
  {
    heading: "Respect privacy and consent",
    paragraphs: [
      "Do not share another person’s personal contact details, private messages, recordings, or coursework without clear permission. Never record, screenshot, or redistribute study group calls without every participant’s explicit consent.",
      "Only upload or share lectures, slide decks, and study documents when you have permission to do so. Respect copyright laws and your university or school’s classroom recording policies.",
    ],
  },
  {
    heading: "Keep academic work honest",
    paragraphs: [
      "Use StudyStation and AI-generated study aids—such as summaries, 3D flashcards, and practice quizzes—to strengthen your own comprehension and exam readiness.",
      "Always follow your institution’s academic-integrity rules, and never present another student’s work or AI-generated output as original coursework where prohibited.",
    ],
  },
  {
    heading: "Safe study calls and resource sharing",
    paragraphs: [
      "Study group resources are visible to active members of that group, and live calls use integrated rooms shared among group participants. Only invite trusted classmates and keep invite links restricted to your study circle.",
    ],
    bullets: [
      "Join calls muted when entering an active discussion and keep screen shares appropriate for academic study.",
      "Avoid posting malicious links, misleading exam leaks, or unauthorized commercial promotions.",
    ],
  },
  {
    heading: "Reporting concerns & enforcement",
    paragraphs: [
      "Group owners and moderators may set additional course-specific rules for their groups. If a group or resource feels unsafe, inappropriate, or violates these guidelines, use the in-app reporting tools or contact studystation.support@gmail.com.",
      "Serious or repeated misuse—including harassment, privacy violations, or unlawful uploads—may result in content removal or account access restrictions.",
    ],
  },
];

export default function CommunityGuidelinesPage() {
  return (
    <InfoPage
      pathname="/community-guidelines"
      title="Community Guidelines"
      description="Help make StudyStation a respectful, useful place for students to learn together."
      sections={sections}
    />
  );
}
