import type { Metadata } from "next";
import { createAdminClient } from "@/lib/supabase/admin";
import { getSiteUrl } from "@/lib/site-url";
import { brandLogoSrc } from "@/lib/seasonal-brand";
import { SharedQuizClient } from "./shared-quiz-client";

export const dynamic = "force-dynamic";

type PageProps = { params: Promise<{ token: string }> };

async function loadShareMeta(token: string) {
  try {
    const admin = createAdminClient();
    const { data } = await admin
      .from("quiz_share_links")
      .select("title, topic_label, course_label, question_count, questions, is_active")
      .eq("token", token)
      .maybeSingle();
    if (!data || !data.is_active) return null;
    const count =
      data.question_count ||
      (Array.isArray(data.questions) ? data.questions.length : 0);
    return {
      title: data.title || "Practice Quiz",
      topic: data.topic_label || data.title || "Practice Quiz",
      course: data.course_label || null,
      questionCount: count,
    };
  } catch {
    return null;
  }
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { token } = await params;
  const meta = await loadShareMeta(token);
  const site = getSiteUrl();
  const logo = `${site}${brandLogoSrc()}`;

  if (!meta) {
    return {
      title: "Try out this quiz · StudyStation",
      description: "Take a shared StudyStation practice quiz.",
      robots: { index: false, follow: false },
      openGraph: {
        title: "Try out this quiz · StudyStation",
        description: "AI-powered practice quiz on StudyStation.",
        images: [{ url: logo, width: 512, height: 512, alt: "StudyStation" }],
        type: "website",
        siteName: "StudyStation",
      },
      twitter: {
        card: "summary",
        title: "Try out this quiz · StudyStation",
        description: "AI-powered practice quiz on StudyStation.",
        images: [logo],
      },
    };
  }

  const ogTitle = `Try out this quiz: ${meta.title}`;
  const parts = [
    meta.questionCount ? `${meta.questionCount} questions` : null,
    meta.topic ? `Topic: ${meta.topic}` : null,
    meta.course ? `Course: ${meta.course}` : null,
  ].filter(Boolean);
  const ogDescription = parts.join(" · ") || "Practice quiz on StudyStation";

  return {
    title: ogTitle,
    description: ogDescription,
    robots: { index: false, follow: false },
    openGraph: {
      title: ogTitle,
      description: ogDescription,
      url: `${site}/q/${token}`,
      siteName: "StudyStation",
      type: "website",
      images: [{ url: logo, width: 512, height: 512, alt: "StudyStation" }],
    },
    twitter: {
      card: "summary_large_image",
      title: ogTitle,
      description: ogDescription,
      images: [logo],
    },
  };
}

export default async function SharedQuizPage({ params }: PageProps) {
  const { token } = await params;
  return <SharedQuizClient token={token} />;
}
