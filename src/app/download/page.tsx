import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Laptop,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import { Brand } from "@/components/brand";
import { SiteHeader } from "@/components/site-header";
import { ForceLightTheme } from "@/components/force-light-theme";
import { ANDROID_APK_URL, ANDROID_VERSION, ANDROID_GITHUB_APK_URL } from "@/lib/android-download";
import { MICROSOFT_STORE_URL } from "@/lib/windows-download";
import { AndroidIcon } from "@/components/android-icon";
import { WindowsIcon } from "@/components/windows-icon";
import { footerLinkGroups } from "@/components/info-page";
import { getSiteUrl } from "@/lib/site-url";

export const metadata: Metadata = {
  title: "Download StudyStation for Android, Windows & Web",
  description:
    "Download StudyStation for Android (APK), Windows 10/11 (Microsoft Store), or install as a web app. Capture lectures, generate AI notes, flashcards, quizzes, and study anywhere.",
  robots: { index: true, follow: true },
  alternates: {
    canonical: "/download",
  },
  openGraph: {
    title: "Download StudyStation · Android, Windows & Web App",
    description:
      "Install StudyStation on Android, Windows, or your browser. Capture lectures, generate AI notes, and organize your semester.",
    url: "/download",
  },
};

const steps = [
  "Tap Download for Android to fetch the latest release APK.",
  "Wait for the APK file download to finish in your mobile browser.",
  "Open the downloaded APK from your notification shade or Files app.",
  "If Android requests permission, allow installation from that browser or source.",
  "Tap Install and wait a few seconds for setup to finish.",
  "Open StudyStation and sign in to sync your courses, lectures, flashcards, and planner.",
];

export default function DownloadPage() {
  const siteUrl = getSiteUrl();
  const downloadSchema = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: "StudyStation",
    applicationCategory: "EducationalApplication",
    operatingSystem: "Android, Windows 10, Windows 11, iOS, macOS, Web",
    softwareVersion: ANDROID_VERSION,
    url: `${siteUrl}/download`,
    downloadUrl: ANDROID_APK_URL,
    offers: {
      "@type": "Offer",
      price: "0",
      priceCurrency: "USD",
    },
  };

  return (
    <div className="public-surface min-h-screen bg-[#fbfaff] text-[#17132d]">
      <ForceLightTheme />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(downloadSchema) }}
      />
      <SiteHeader />

      <main className="mx-auto max-w-3xl px-5 pb-20 pt-12 sm:pt-16">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-[13px] font-bold text-[#6e677c] transition hover:text-[#7259e8]"
        >
          <ArrowLeft className="size-4" /> Back to homepage
        </Link>

        <div className="mt-8 rounded-[28px] border border-[#e8e4f1] bg-white p-6 shadow-sm sm:p-10">
          <div className="flex items-start gap-4">
            <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-[#7259e8] to-[#5b47bd] text-white shadow-lg shadow-[#7259e8]/25">
              <AndroidIcon className="size-8" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-black uppercase tracking-[.14em] text-[#7259e8]">Mobile &amp; Desktop Apps</p>
              <h1 className="mt-1 text-[28px] font-black tracking-tight sm:text-[34px]">
                Download StudyStation for Android &amp; Windows
              </h1>
              <p className="mt-2 text-[15px] leading-relaxed text-[#605a72]">
                Get StudyStation on your Android phone, Windows PC, or tablet so your lectures,
                AI study notes, 3D flashcards, quizzes, and semester schedule stay synced everywhere.
              </p>
            </div>
          </div>

          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
            <a
              href={ANDROID_APK_URL}
              className="inline-flex h-14 items-center justify-center gap-2.5 rounded-2xl bg-gradient-to-r from-[#7259e8] to-[#6147dd] px-7 text-[15px] font-extrabold text-white shadow-[0_16px_36px_rgba(114,89,232,.32)] transition hover:-translate-y-0.5 hover:shadow-[0_20px_44px_rgba(114,89,232,.4)]"
              aria-label="Download StudyStation for Android"
            >
              <AndroidIcon className="size-5" />
              Download for Android
            </a>
            <a
              href={MICROSOFT_STORE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-14 items-center justify-center gap-2.5 rounded-2xl border border-[#cce0f5] bg-[#f4f9fd] px-6 text-[14px] font-extrabold text-[#0078d4] transition hover:bg-[#e7f3fc]"
              aria-label="Get StudyStation on the Microsoft Store"
            >
              <WindowsIcon className="size-4" />
              Get on Windows
            </a>
          </div>
          <p className="mt-3 text-[13px] font-bold text-[#8a8494]">
            Android Version {ANDROID_VERSION} · Direct APK install ·{" "}
            <a href={ANDROID_GITHUB_APK_URL} className="text-[#7259e8] hover:underline">
              Mirror download on GitHub
            </a>
          </p>

          <div className="mt-5 flex items-start gap-2.5 rounded-2xl border border-[#f0e4c8] bg-[#fff9e9] p-4 text-[13px] leading-relaxed text-[#685c41]">
            <ShieldAlert className="mt-0.5 size-4 shrink-0" />
            <p>
              This Android release is a <strong>direct APK installation</strong> rather than a Google Play install. Android may ask for
              permission to install apps downloaded from your browser — that is expected. If you see <strong>App not installed</strong>,
              remove any older StudyStation install, download the APK again, and retry.
            </p>
          </div>

          <div className="mt-10">
            <div className="flex items-center gap-2">
              <Sparkles className="size-4 text-[#7259e8]" />
              <h2 className="text-[15px] font-extrabold">Android installation guide</h2>
            </div>
            <ol className="mt-4 space-y-3">
              {steps.map((step, index) => (
                <li key={step} className="flex gap-3 text-[14px] leading-snug text-[#3d3650]">
                  <span className="grid size-7 shrink-0 place-items-center rounded-full bg-[#eeeaff] text-[12px] font-black text-[#7259e8]">
                    {index + 1}
                  </span>
                  <span className="pt-1">{step}</span>
                </li>
              ))}
            </ol>
          </div>

          <div className="mt-8 grid gap-4 sm:grid-cols-2">
            <div className="rounded-2xl border border-[#ece8f5] bg-[#faf9ff] p-5">
              <p className="flex items-center gap-2 text-[13px] font-black text-[#17132d]">
                <AndroidIcon className="size-4 text-[#7259e8]" /> Android &amp; Mobile Highlights
              </p>
              <ul className="mt-3 space-y-2 text-[13px] text-[#4e4560]">
                {[
                  "Works on Android phones and tablets",
                  "Record live lectures and sync notes to your cloud library",
                  "Review 3D flashcards and practice quizzes offline-friendly",
                ].map((item) => (
                  <li key={item} className="flex gap-2">
                    <Check className="mt-0.5 size-4 shrink-0 text-[#7259e8]" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-2xl border border-[#e3edf7] bg-[#f7fbff] p-5">
              <p className="flex items-center gap-2 text-[13px] font-black text-[#17132d]">
                <Laptop className="size-4 text-[#0078d4]" /> Windows &amp; Web App
              </p>
              <ul className="mt-3 space-y-2 text-[13px] text-[#4e4560]">
                {[
                  "Windows 10 & 11 Microsoft Store app with Desktop Widgets",
                  "Installable PWA in Chrome, Edge, and Safari on iOS/macOS",
                  "Instant sync with the same StudyStation student account",
                ].map((item) => (
                  <li key={item} className="flex gap-2">
                    <Check className="mt-0.5 size-4 shrink-0 text-[#0078d4]" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="mt-8 flex flex-wrap gap-3 border-t border-[#eeeaf2] pt-6">
            <Link
              href="/features"
              className="inline-flex h-11 items-center gap-2 rounded-xl border border-[#e5e1eb] bg-white px-4 text-[13px] font-extrabold text-[#3d3650] transition hover:border-[#7259e8] hover:text-[#7259e8]"
            >
              Explore Features
            </Link>
            <Link
              href="/faq"
              className="inline-flex h-11 items-center gap-2 rounded-xl border border-[#e5e1eb] bg-white px-4 text-[13px] font-extrabold text-[#3d3650] transition hover:border-[#7259e8] hover:text-[#7259e8]"
            >
              Read FAQs
            </Link>
            <Link
              href="/auth/register"
              rel="nofollow"
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#17132d] px-4 text-[13px] font-extrabold text-white"
            >
              Create free account <ArrowRight className="size-4" />
            </Link>
          </div>
        </div>

        <p className="mt-8 text-center text-[12px] text-[#8a8494]">
          Looking for the browser version? You can also{" "}
          <Link href="/" className="font-bold text-[#7259e8]">
            open StudyStation on the web
          </Link>{" "}
          and install it as a progressive web app.
        </p>
      </main>

      <footer className="border-t border-[#ebe8f3] bg-white px-5 py-10">
        <div className="mx-auto flex max-w-5xl flex-col items-center justify-between gap-4 sm:flex-row">
          <Brand />
          <div className="flex flex-wrap justify-center gap-4 text-[12px] font-bold text-[#6e677c]">
            {footerLinkGroups.flatMap((group) => group.links).map(({ href, label }) => (
              <Link key={href} href={href} className="hover:text-[#7259e8]">
                {label}
              </Link>
            ))}
          </div>
        </div>
      </footer>
    </div>
  );
}
