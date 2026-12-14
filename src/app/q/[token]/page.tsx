import type { Metadata } from "next";
import { SharedQuizClient } from "./shared-quiz-client";

export const metadata: Metadata = {
  title: "Shared practice quiz · StudyStation",
  description: "Take a shared StudyStation practice quiz — no account required.",
  robots: { index: false, follow: false },
};

export default async function SharedQuizPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  return <SharedQuizClient token={token} />;
}
