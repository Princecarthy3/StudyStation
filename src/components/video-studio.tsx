"use client";

import { Film, Sparkles, Clock3, ArrowRight } from "lucide-react";

export function VideoStudio({
  onCreateInStudyLab,
}: {
  initialVideoId?: string | null;
  onCreateInStudyLab?: () => void;
} = {}) {
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[10px] font-black uppercase tracking-[.15em] text-[#7259e8]">
            VIDEO LIBRARY & PLAYER
          </p>
          <h1 className="mt-1 flex flex-wrap items-center gap-2 text-[25px] font-black tracking-[-1.1px] text-[#17132d] sm:text-[29px]">
            Video Studio
            <span className="rounded-full bg-gradient-to-r from-[#7259e8] to-[#8f77ff] px-2.5 py-1 text-[10px] font-black uppercase tracking-wider text-white shadow-sm">
              Coming soon
            </span>
          </h1>
          <p className="mt-1.5 max-w-2xl text-[12px] leading-5 text-[#7d7789] sm:text-[13px]">
            Animated, narrated lesson videos from AI Study Lab will live here once the rendering worker is hosted in production.
          </p>
        </div>
      </div>

      <div className="relative overflow-hidden rounded-[28px] border border-[#e4ddfa] bg-gradient-to-br from-[#faf8ff] via-white to-[#f3efff] p-6 shadow-sm sm:p-10">
        <div className="pointer-events-none absolute -right-10 -top-10 size-40 rounded-full bg-[#7259e8]/10 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-12 -left-8 size-36 rounded-full bg-[#8f77ff]/15 blur-2xl" />

        <div className="relative mx-auto flex max-w-lg flex-col items-center text-center">
          <div className="grid size-16 place-items-center rounded-2xl bg-gradient-to-br from-[#7259e8] to-[#8f77ff] text-white shadow-lg shadow-[#7259e8]/25">
            <Film className="size-8" />
          </div>

          <h2 className="mt-5 text-xl font-black tracking-[-0.5px] text-[#17132d] sm:text-2xl">
            Video Studio is coming soon
          </h2>
          <p className="mt-2 text-sm leading-6 text-[#6f687c]">
            The video render worker still runs only on a local machine and is not hosted yet.
            We&apos;re finishing production hosting so you can generate and stream lesson videos reliably.
          </p>

          <div className="mt-6 grid w-full gap-3 sm:grid-cols-2">
            <div className="rounded-2xl border border-[#e8e3f4] bg-white/80 px-4 py-3 text-left backdrop-blur">
              <div className="flex items-center gap-2 text-[11px] font-black uppercase tracking-wider text-[#7259e8]">
                <Sparkles className="size-3.5" />
                What&apos;s next
              </div>
              <p className="mt-1.5 text-xs leading-5 text-[#5c5668]">
                Hosted worker, stable rendering queue, and playback in this library.
              </p>
            </div>
            <div className="rounded-2xl border border-[#e8e3f4] bg-white/80 px-4 py-3 text-left backdrop-blur">
              <div className="flex items-center gap-2 text-[11px] font-black uppercase tracking-wider text-[#7259e8]">
                <Clock3 className="size-3.5" />
                Meanwhile
              </div>
              <p className="mt-1.5 text-xs leading-5 text-[#5c5668]">
                Keep using Lecture Studio, AI Study Lab quizzes &amp; flashcards, and study groups.
              </p>
            </div>
          </div>

          {onCreateInStudyLab && (
            <button
              type="button"
              onClick={onCreateInStudyLab}
              className="mt-7 inline-flex items-center gap-2 rounded-xl border border-[#d9d0f3] bg-white px-4 py-2.5 text-xs font-black text-[#5e47c4] shadow-sm transition hover:bg-[#f7f4ff]"
            >
              Open AI Study Lab
              <ArrowRight className="size-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
