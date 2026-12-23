import Link from "next/link";
import Image from "next/image";
import { brandLogoSrc, isHolidaySeason } from "@/lib/seasonal-brand";

export function Brand({ compact = false, inverse = false }: { compact?: boolean; inverse?: boolean }) {
  const logoSrc = brandLogoSrc();
  const festive = isHolidaySeason();

  return (
    <Link
      href="/"
      className="inline-flex min-w-0 max-w-full items-center gap-2"
      aria-label="StudyStation home"
    >
      <span className="relative inline-flex shrink-0">
        <Image
          src={logoSrc}
          alt=""
          width={36}
          height={36}
          priority
          className={`size-8 shrink-0 object-contain sm:size-9 ${
            festive ? "rounded-none" : "rounded-[10px] object-cover sm:rounded-[11px]"
          }`}
        />
        {festive && (
          <span className="pointer-events-none absolute -right-1 -top-1 text-[10px] leading-none sm:text-xs" aria-hidden>
            ❄️
          </span>
        )}
      </span>
      {!compact && (
        <span
          className={`whitespace-nowrap text-[17px] font-extrabold tracking-[-0.6px] sm:text-[19px] ${
            inverse ? "text-white" : "text-[#17132d]"
          }`}
        >
          StudyStation
          {festive ? (
            <span className="ml-1 text-[13px] font-black text-[#c41e3a] sm:text-[14px]" aria-hidden>
              🎄
            </span>
          ) : null}
        </span>
      )}
    </Link>
  );
}
