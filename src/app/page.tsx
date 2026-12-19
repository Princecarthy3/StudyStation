import type { Metadata } from "next";
import { LandingPage } from "@/components/landing-page";

export const metadata: Metadata = {
  title: {
    absolute: "StudyStation — Turn Lectures into Active Learning",
  },
  description:
    "Record or upload lectures, generate structured AI notes, 3D flashcards, practice quizzes, and plan your highest-performing semester study schedule.",
  alternates: {
    canonical: "/",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  openGraph: {
    title: "StudyStation — Turn Lectures into Active Learning",
    description:
      "Transform lectures into high-yield study notes, flashcard decks, practice exam quizzes, and personalized study schedules.",
    url: "/",
  },
};

export default function HomePage() {
  return <LandingPage />;
}
