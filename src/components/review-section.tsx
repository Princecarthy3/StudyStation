"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { MessageSquareQuote, Send, ShieldCheck, Star, X } from "lucide-react";

type StudentReview = {
  id: string;
  display_name: string;
  university?: string | null;
  rating: number;
  review: string;
  created_at: string;
  admin_reply?: string | null;
  admin_reply_at?: string | null;
};

function Stars({ rating, size = "size-4" }: { rating: number; size?: string }) {
  return (
    <span className="inline-flex items-center gap-0.5 text-[#f5a623]" aria-label={`${rating} out of 5 stars`}>
      {Array.from({ length: 5 }, (_, index) => (
        <Star key={index} className={`${size} ${index < rating ? "fill-current" : "text-[#d7d2e0]"}`} />
      ))}
    </span>
  );
}

function ReviewCard({ item }: { item: StudentReview }) {
  return (
    <article
      data-review-card
      className="glass-panel flex min-h-[220px] flex-col justify-between rounded-[24px] p-6 shadow-sm opacity-100"
    >
      <div>
        <Stars rating={item.rating} />
        <MessageSquareQuote className="mt-4 size-5 text-[#7259e8]" />
        <p className="mt-3 text-sm font-semibold leading-6 text-[#3d374a]">&ldquo;{item.review}&rdquo;</p>

        {item.admin_reply && (
          <div className="mt-4 rounded-2xl bg-[#7259e8]/[0.08] border border-[#7259e8]/20 p-3.5 text-xs text-left">
            <div className="flex items-center gap-1.5 font-bold text-[#5d47bd] mb-1">
              <ShieldCheck className="size-3.5 text-[#7259e8]" />
              <span>StudyStation Response</span>
            </div>
            <p className="text-[#4e4859] leading-relaxed italic text-[11px]">&ldquo;{item.admin_reply}&rdquo;</p>
          </div>
        )}
      </div>
      <div className="mt-6 border-t border-[#f0edf5] pt-4">
        <p className="text-xs font-black text-[#17132d]">{item.display_name}</p>
        <p className="mt-1 text-[10px] font-semibold text-[#837d8f]">
          {item.university?.trim() || "StudyStation student"}
          {" · "}
          {new Date(item.created_at).toLocaleDateString()}
        </p>
      </div>
    </article>
  );
}

export function ReviewSection() {
  const [reviews, setReviews] = useState<StudentReview[]>([]);
  const [message, setMessage] = useState("");
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    const loadReviews = () => void fetch("/api/reviews?limit=12", { cache: "no-store" })
      .then(async (response) => {
        const body = await response.json() as { reviews?: StudentReview[]; error?: string };
        if (!response.ok) throw new Error(body.error || "Reviews could not be loaded.");
        return body;
      })
      .then((body) => {
        if (active) setReviews(body.reviews ?? []);
      })
      .catch(() => {
        if (active) {
          setMessage("Reviews are temporarily unavailable.");
          setError(true);
        }
      });
    const onReviewSaved = (event: Event) => {
      const review = (event as CustomEvent<StudentReview>).detail;
      if (!review) return;
      setReviews((current) => [review, ...current.filter((item) => item.id !== review.id)].slice(0, 12));
      setMessage("");
      setError(false);
    };
    loadReviews();
    window.addEventListener("studystation-review-saved", onReviewSaved);
    return () => {
      active = false;
      window.removeEventListener("studystation-review-saved", onReviewSaved);
    };
  }, []);

  const preview = reviews.slice(0, 3);
  const hasMore = reviews.length > 3;

  return (
    <section id="students" className="px-5 py-24 lg:py-32">
      <div className="mx-auto max-w-[1140px]">
        <div data-reveal className="mx-auto max-w-2xl text-center">
          <div className="flex justify-center gap-1 text-[#f5a623]">
            {Array.from({ length: 5 }, (_, index) => <Star key={index} className="size-5 fill-current" />)}
          </div>
          <p className="mt-4 text-[11px] font-black uppercase tracking-[.16em] text-[#7259e8]">Student voices</p>
          <h2 className="mt-2 text-balance text-[34px] font-black tracking-[-1.8px] sm:text-[46px]">
            Made better by the people who study here.
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-sm leading-6 text-[#6c667a]">
            Real feedback from signed-in StudyStation students. Sign in to share your own review from the app.
          </p>
        </div>

        {error && message ? (
          <div className="mt-10 rounded-2xl border border-[#f0c9c4] bg-[#fff7f6] p-6 text-center text-sm text-[#a44e48]">
            {message}
          </div>
        ) : null}

        {preview.length > 0 ? (
          <>
            <div className="mt-12 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {preview.map((item) => (
                <ReviewCard key={item.id} item={item} />
              ))}
            </div>
            {hasMore ? (
              <div className="mt-8 flex justify-center">
                <Link
                  href="/reviews"
                  className="inline-flex h-11 items-center justify-center rounded-xl border border-[#ddd6ff] bg-white px-5 text-sm font-extrabold text-[#5d48ca] shadow-sm transition hover:bg-[#f7f5ff]"
                >
                  View all reviews
                </Link>
              </div>
            ) : null}
          </>
        ) : !error ? (
          <div className="mt-10 rounded-2xl border border-dashed border-[#dcd6e8] bg-white/60 p-6 text-center text-sm text-[#777180]">
            Student reviews will appear here. Sign in to share the first one from your study space.
          </div>
        ) : null}
      </div>
    </section>
  );
}

export function ReviewsGrid({ reviews }: { reviews: StudentReview[] }) {
  if (!reviews.length) {
    return (
      <div className="rounded-2xl border border-dashed border-[#dcd6e8] bg-white/60 p-6 text-center text-sm text-[#777180]">
        No reviews yet.
      </div>
    );
  }
  return (
    <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
      {reviews.map((item) => (
        <ReviewCard key={item.id} item={item} />
      ))}
    </div>
  );
}

export function ReviewComposer({ className = "" }: { className?: string }) {
  const [rating, setRating] = useState(5);
  const [reviewText, setReviewText] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState(false);
  const [saving, setSaving] = useState(false);

  async function submitReview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setMessage("");
    setError(false);
    try {
      const response = await fetch("/api/reviews", {
        method: "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rating, review: reviewText }),
      });
      const body = await response.json() as { review?: StudentReview; error?: string };
      if (response.status === 401) {
        setMessage("Sign in to share a review.");
        setError(true);
        return;
      }
      if (!response.ok || !body.review) throw new Error(body.error || "Your review could not be saved.");
      window.dispatchEvent(new CustomEvent<StudentReview>("studystation-review-saved", { detail: body.review }));
      setReviewText("");
      setMessage("Thanks for sharing your experience. Your review is now on the page.");
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : "Your review could not be saved.");
      setError(true);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submitReview} className={`rounded-[26px] border border-[#e9e5ef] bg-white p-5 shadow-[0_18px_55px_rgba(39,29,74,.07)] sm:p-7 ${className}`}>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-[10px] font-black uppercase tracking-[.15em] text-[#7259e8]">Write a review</p>
          <h3 className="mt-1 text-lg font-black text-[#17132d]">How has StudyStation helped you?</h3>
        </div>
        <div role="radiogroup" aria-label="Your star rating" className="flex items-center gap-1">
          {Array.from({ length: 5 }, (_, index) => {
            const value = index + 1;
            return (
              <button key={value} type="button" role="radio" aria-checked={rating === value} aria-label={`${value} star${value === 1 ? "" : "s"}`} onClick={() => setRating(value)} className="rounded-md p-1 text-[#f5a623] transition hover:scale-110 focus-visible:outline-[#7259e8]">
                <Star className={`size-6 ${value <= rating ? "fill-current" : "text-[#d7d2e0]"}`} />
              </button>
            );
          })}
        </div>
      </div>
      <label className="mt-4 block text-xs font-bold text-[#625b6d]">
        Your review
        <textarea value={reviewText} onChange={(event) => setReviewText(event.target.value)} minLength={10} maxLength={600} required rows={4} placeholder="Tell other students what you like or what helped you study…" className="mt-2 w-full resize-y rounded-xl border border-[#e5e1eb] bg-white p-3 text-sm font-medium text-[#302a40] outline-none placeholder:text-[#aaa4b1] focus:border-[#a99aed]" />
      </label>
      <div className="mt-3 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <span className="text-[10px] text-[#8a8494]">{reviewText.length}/600 · One review per account; you can update it anytime.</span>
        <button type="submit" disabled={saving || reviewText.trim().length < 10} className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[#7259e8] px-4 text-xs font-extrabold text-white transition hover:bg-[#6048d5] disabled:opacity-50">
          <Send className="size-3.5" /> {saving ? "Sharing…" : "Share review"}
        </button>
      </div>
      {message && (
        <p role={error ? "alert" : "status"} className={`mt-4 rounded-xl px-3 py-2.5 text-xs leading-5 ${error ? "bg-[#fff1ef] text-[#a44e48]" : "bg-[#e8f7ef] text-[#2f946f]"}`}>
          {message}
          {error && message.startsWith("Sign in") && <>{" "}<Link rel="nofollow" className="font-extrabold underline" href="/auth/login">Sign in</Link></>}
        </p>
      )}
    </form>
  );
}

export function ReviewModal({ onClose }: { onClose: () => void }) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  return (
    <div
      className="review-modal-overlay fixed inset-0 z-[95] grid place-items-center overflow-y-auto bg-[#17132d]/60 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="workspace-review-title"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section className="review-modal-card my-auto w-full max-w-xl rounded-[28px] border border-white/70 bg-white p-5 shadow-[0_30px_100px_rgba(14,10,34,.32)] sm:p-7">
        <header className="flex items-start justify-between gap-4">
          <div>
            <p className="text-[10px] font-black uppercase tracking-[.15em] text-[#7259e8]">Student voices</p>
            <h2 id="workspace-review-title" className="mt-1 text-xl font-black text-[#17132d]">Share your StudyStation review</h2>
            <p className="mt-1 text-xs leading-5 text-[#7d7789]">Your rating and feedback will appear on the public landing page.</p>
          </div>
          <button type="button" onClick={onClose} className="grid size-9 shrink-0 place-items-center rounded-xl bg-[#f3f0f7] text-[#6b6478] transition hover:bg-[#eae6f2]" aria-label="Close review">
            <X className="size-4" />
          </button>
        </header>
        <ReviewComposer className="mt-5 border-0 p-0 shadow-none" />
      </section>
    </div>
  );
}
