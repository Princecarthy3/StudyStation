import { brandLogoSrc } from "@/lib/seasonal-brand";
import Image from "next/image";

export function SleekLoader({ label = "Loading StudyStation..." }: { label?: string }) {
  return (
    <div
      className="relative flex min-h-screen w-full flex-col items-center justify-center overflow-hidden bg-[#f7f6fb] px-6 py-12 text-[#17132d]"
      role="status"
      aria-live="polite"
    >
      {/* Floating ambient glows */}
      <div
        className="ss-float-slow pointer-events-none absolute -top-24 -left-24 h-80 w-80 rounded-full opacity-55"
        style={{
          background: "radial-gradient(circle, rgba(114,89,232,0.22) 0%, transparent 70%)",
        }}
      />
      <div
        className="ss-float-slow pointer-events-none absolute -right-24 -bottom-24 h-80 w-80 rounded-full opacity-45"
        style={{
          background: "radial-gradient(circle, rgba(56,189,248,0.18) 0%, transparent 70%)",
          animationDelay: "-2.2s",
        }}
      />

      <div className="relative z-10 flex w-full max-w-md flex-col items-center">
        {/* Orbiting logo medallion */}
        <div className="relative grid size-24 place-items-center">
          <div className="ss-spin-halo absolute inset-0 rounded-[28px] bg-gradient-to-tr from-[#7259e8] via-[#a794ff] to-[#34d399] opacity-80 p-[2.5px]">
            <div className="size-full rounded-[25.5px] bg-[#f7f6fb]" />
          </div>
          <div className="ss-float-slow relative grid size-16 place-items-center overflow-hidden rounded-2xl border border-white bg-white shadow-[0_14px_34px_rgba(114,89,232,0.28)]">
            <Image
              src={brandLogoSrc()}
              alt="StudyStation"
              width={64}
              height={64}
              priority
              className="size-full object-cover"
            />
          </div>
        </div>

        <h1 className="mt-6 text-lg font-black tracking-tight text-[#17132d]">
          StudyStation
        </h1>
        <p className="mt-1 text-xs font-bold text-[#756f85]">{label}</p>

        {/* Sleek indeterminate progress bar */}
        <div className="mt-5 h-1.5 w-52 overflow-hidden rounded-full bg-[#e6e1f4]">
          <div className="ss-shimmer-bar h-full w-1/2 rounded-full bg-gradient-to-r from-[#7259e8] via-[#a18cff] to-[#34d399]" />
        </div>

        {/* Minimalist animated skeleton deck */}
        <div className="mt-8 grid w-full grid-cols-3 gap-2.5 opacity-80">
          {[0, 1, 2].map((idx) => (
            <div
              key={idx}
              className="h-16 rounded-2xl border border-[#e7e2f2] bg-white/85 p-3 shadow-xs"
              style={{ animationDelay: `${idx * 140}ms` }}
            >
              <div className="ss-skeleton h-2.5 w-10 rounded-full" />
              <div className="ss-skeleton mt-2.5 h-2 w-full rounded-full" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
