"use client";

import { brandLogoSrc } from "@/lib/seasonal-brand";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Clock,
  LoaderCircle,
  Play,
  RotateCcw,
  Sparkles,
  Timer,
} from "lucide-react";
import { isQuestionAnswered, isQuestionCorrect, type QuizQuestion as SharedQuizQuestion } from "@/lib/study-lab-validation";
import { ShortAnswerQuestion } from "@/components/short-answer-question";

type QuizQuestion = SharedQuizQuestion;

type QuizPayload = {
  title: string;
  topic?: string | null;
  course?: string | null;
  questionCount: number;
  questions: QuizQuestion[];
  createdAt?: string;
};

type Phase = "loading" | "ready" | "active" | "results" | "error";

export function SharedQuizClient({ token }: { token: string }) {
  const [phase, setPhase] = useState<Phase>("loading");
  const [error, setError] = useState("");
  const [quiz, setQuiz] = useState<QuizPayload | null>(null);
  const [mode, setMode] = useState<"practice" | "test">("practice");
  const [answers, setAnswers] = useState<Record<number, number | string>>({});
  const [checkedWritten, setCheckedWritten] = useState<Record<number, boolean>>({});
  const [showResults, setShowResults] = useState(false);
  const [timerRunning, setTimerRunning] = useState(false);
  const [timeLeft, setTimeLeft] = useState(0);
  const [currentIndex, setCurrentIndex] = useState(0);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/quiz-share/${encodeURIComponent(token)}`, { cache: "no-store" });
        const data = (await res.json().catch(() => null)) as (QuizPayload & { error?: string }) | null;
        if (!res.ok || !data?.questions?.length) {
          throw new Error(data?.error || "This shared quiz could not be loaded.");
        }
        if (!cancelled) {
          setQuiz({
            title: data.title || "Practice Quiz",
            topic: data.topic || data.title || "Practice Quiz",
            course: data.course || null,
            questionCount: data.questionCount || data.questions.length,
            questions: data.questions,
            createdAt: data.createdAt,
          });
          setPhase("ready");
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Could not load quiz.");
          setPhase("error");
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token]);

  const questionCount = quiz?.questions.length ?? 0;
  const defaultSeconds = Math.max(5 * 60, questionCount * 60);

  const startQuiz = useCallback(
    (nextMode: "practice" | "test") => {
      setMode(nextMode);
      setAnswers({});
      setCheckedWritten({});
      setShowResults(false);
      setCurrentIndex(0);
      setPhase("active");
      if (nextMode === "test") {
        setTimeLeft(defaultSeconds);
        setTimerRunning(true);
      } else {
        setTimerRunning(false);
      }
    },
    [defaultSeconds]
  );

  useEffect(() => {
    if (!timerRunning || mode !== "test" || phase !== "active") return;
    const id = window.setTimeout(() => {
      if (timeLeft <= 1) {
        setTimeLeft(0);
        setShowResults(true);
        setTimerRunning(false);
        setPhase("results");
      } else {
        setTimeLeft((t) => t - 1);
      }
    }, 1000);
    return () => window.clearTimeout(id);
  }, [timerRunning, timeLeft, mode, phase]);

  const score = useMemo(() => {
    if (!quiz) return 0;
    return quiz.questions.reduce((sum, q, i) => sum + (isQuestionCorrect(answers[i], q) ? 1 : 0), 0);
  }, [quiz, answers]);

  const answeredCount = useMemo(() => {
    if (!quiz) return 0;
    return quiz.questions.filter((q, i) => isQuestionAnswered(answers[i], q)).length;
  }, [quiz, answers]);

  function finishQuiz() {
    setShowResults(true);
    setTimerRunning(false);
    setPhase("results");
  }

  if (phase === "loading") {
    return (
      <Shell>
        <div className="flex flex-col items-center justify-center gap-3 py-24 text-[#6b6478]">
          <LoaderCircle className="size-8 animate-spin text-[#7259e8]" />
          <p className="text-sm font-semibold">Loading shared quiz…</p>
        </div>
      </Shell>
    );
  }

  if (phase === "error" || !quiz) {
    return (
      <Shell>
        <div className="mx-auto max-w-lg rounded-3xl border border-[#f3cac6] bg-[#fff7f5] p-8 text-center">
          <p className="text-lg font-black text-[#b4413c]">Quiz unavailable</p>
          <p className="mt-2 text-sm text-[#6b6478]">{error || "This link may be invalid or turned off."}</p>
          <Link
            href="/auth/register"
            className="mt-6 inline-flex h-11 items-center justify-center rounded-xl bg-[#7259e8] px-5 text-sm font-extrabold text-white hover:bg-[#624bda]"
          >
            Create a free StudyStation account
          </Link>
        </div>
      </Shell>
    );
  }

  if (phase === "ready") {
    return (
      <Shell>
        <div className="mx-auto max-w-xl rounded-[28px] border border-[#e9e5ef] bg-white p-7 shadow-sm sm:p-9">
          <div className="mb-4 flex justify-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={brandLogoSrc()} alt="StudyStation" className="size-14 rounded-2xl object-contain" />
          </div>
          <p className="text-center text-[10px] font-black uppercase tracking-[.16em] text-[#7259e8]">Try out this quiz</p>
          <h1 className="mt-2 text-center text-2xl font-black tracking-[-0.6px] text-[#17132d] sm:text-3xl">{quiz.title}</h1>
          <div className="mt-3 flex flex-wrap items-center justify-center gap-2 text-[11px] font-bold text-[#6f687c]">
            {quiz.topic ? (
              <span className="rounded-full border border-[#e8e3f4] bg-[#faf8ff] px-2.5 py-1">Topic: {quiz.topic}</span>
            ) : null}
            {quiz.course ? (
              <span className="rounded-full border border-[#e8e3f4] bg-[#faf8ff] px-2.5 py-1">Course: {quiz.course}</span>
            ) : null}
            <span className="rounded-full border border-[#e8e3f4] bg-[#faf8ff] px-2.5 py-1">{quiz.questionCount} questions</span>
          </div>
          <div className="mt-7 grid gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => startQuiz("practice")}
              className="flex h-12 items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#7259e8] to-[#8f77ff] text-sm font-black text-white shadow-[0_10px_28px_rgba(114,89,232,0.28)]"
            >
              <Play className="size-4 fill-current" /> Practice mode
            </button>
            <button
              type="button"
              onClick={() => startQuiz("test")}
              className="flex h-12 items-center justify-center gap-2 rounded-2xl border border-[#dcd4f5] bg-[#f7f4ff] text-sm font-black text-[#5e47c4]"
            >
              <Timer className="size-4" /> Timed test
            </button>
          </div>
          <p className="mt-4 text-center text-[11px] text-[#8a8494]">
            Practice shows feedback as you go. Timed test hides answers until you finish.
          </p>
        </div>
      </Shell>
    );
  }

  const questions = quiz.questions;
  const isTest = mode === "test";
  const reveal = showResults || (mode === "practice" && showResults);

  return (
    <Shell wide>
      <div className="mx-auto w-full max-w-3xl">
        <div className="sticky top-0 z-10 -mx-1 mb-5 flex flex-wrap items-center gap-2 rounded-2xl border border-[#e9e5ef] bg-white/95 px-4 py-3 shadow-sm backdrop-blur">
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-black text-[#17132d]">{quiz.title}</p>
            <p className="text-[10px] font-bold text-[#8a8494]">
              {mode === "practice" ? "Practice mode" : "Timed test"} · {answeredCount}/{questionCount} answered
            </p>
          </div>
          {isTest && timerRunning && (
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-black ${
                timeLeft < 60
                  ? "border-[#fca5a5] bg-[#fef2f2] text-[#dc2626]"
                  : "border-[#dcd4f5] bg-[#f5f2ff] text-[#7259e8]"
              }`}
            >
              <Clock className="size-3.5" />
              {Math.floor(timeLeft / 60)}:{String(timeLeft % 60).padStart(2, "0")}
            </span>
          )}
          {showResults && (
            <span className="rounded-full bg-[#f3f0ff] px-2.5 py-1 text-[11px] font-extrabold text-[#7259e8]">
              Score {score}/{questionCount}
            </span>
          )}
        </div>

        <div className="space-y-4">
          {questions.map((item, index) => {
            const isShortAnswer = item.type === "short_answer" || (item.choices.length === 0 && Boolean(item.sampleAnswer));
            const selected = answers[index];
            const isCorrect = isQuestionCorrect(selected, item);
            const showFeedback = isShortAnswer
              ? showResults || (mode === "practice" && Boolean(checkedWritten[index]))
              : showResults || (mode === "practice" && selected !== undefined);

            return (
              <div
                key={index}
                className={`rounded-2xl border p-5 shadow-sm ${
                  showFeedback
                    ? isCorrect
                      ? "border-[#a7e8c7] bg-[#f9fdfa]"
                      : "border-[#f7c2be] bg-[#fffbfb]"
                    : "border-[#ebe7f2] bg-white"
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-[#f0edff] text-xs font-black text-[#7259e8]">
                      {index + 1}
                    </span>
                    <p className="text-[15px] font-extrabold leading-snug text-[#17132d]">{item.question}</p>
                  </div>
                  {isShortAnswer && (
                    <span className="shrink-0 rounded-md border border-sky-200 bg-sky-50 px-2 py-0.5 text-[9px] font-black uppercase tracking-wide text-sky-700">
                      Short Answer
                    </span>
                  )}
                </div>
                {isShortAnswer ? (
                  <ShortAnswerQuestion
                    item={item}
                    value={typeof selected === "string" ? selected : ""}
                    onChange={(nextVal) => {
                      if (showResults) return;
                      setAnswers((prev) => ({ ...prev, [index]: nextVal }));
                      setCheckedWritten((prev) => ({ ...prev, [index]: false }));
                      setCurrentIndex(index);
                    }}
                    showFeedback={showFeedback}
                    canCheck={mode === "practice" && !showResults}
                    onCheck={() => setCheckedWritten((prev) => ({ ...prev, [index]: true }))}
                    disabled={showResults && mode === "test"}
                  />
                ) : (
                  <>
                    <div className="mt-4 space-y-2">
                      {item.choices.map((choice, choiceIndex) => {
                        const isSelected = selected === choiceIndex;
                        let style = "border-[#e7e3ec] bg-white hover:border-[#cfc6f5]";
                        if (showFeedback) {
                          if (choiceIndex === item.correctIndex) style = "border-[#86efac] bg-[#f0fdf4]";
                          else if (isSelected && !isCorrect) style = "border-[#fca5a5] bg-[#fef2f2]";
                          else style = "border-[#f0ecf5] bg-white opacity-60";
                        } else if (isSelected) {
                          style = "border-[#9a88ec] bg-[#f4f1ff] ring-1 ring-[#d9d1fb]";
                        }
                        return (
                          <button
                            key={choiceIndex}
                            type="button"
                            disabled={showResults && mode === "test"}
                            onClick={() => {
                              if (showResults) return;
                              setAnswers((prev) => ({ ...prev, [index]: choiceIndex }));
                              setCurrentIndex(index);
                            }}
                            className={`flex w-full items-start gap-3 rounded-xl border px-3.5 py-3 text-left text-sm transition ${style} disabled:cursor-default`}
                          >
                            <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-lg bg-[#f5f2ff] text-[11px] font-black text-[#7259e8]">
                              {String.fromCharCode(65 + choiceIndex)}
                            </span>
                            <span className="font-semibold text-[#2f2a3d]">{choice}</span>
                          </button>
                        );
                      })}
                    </div>
                    {showFeedback && (
                      <div
                        className={`mt-3 rounded-xl px-3.5 py-3 text-sm ${
                          isCorrect ? "bg-[#f0fdf4] text-[#166534]" : "bg-[#fff7ed] text-[#9a3412]"
                        }`}
                      >
                        <p className="font-extrabold">
                          {isCorrect
                            ? "Correct"
                            : selected === undefined
                              ? "Not answered"
                              : `Incorrect — correct answer: ${item.choices[item.correctIndex]}`}
                        </p>
                        <p className="mt-1 leading-relaxed text-[#453f52]">{item.explanation}</p>
                      </div>
                    )}
                  </>
                )}
              </div>
            );
          })}
        </div>

        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
          {!showResults ? (
            <button
              type="button"
              onClick={finishQuiz}
              className="flex h-12 flex-1 items-center justify-center gap-2 rounded-2xl bg-[#7259e8] text-sm font-black text-white shadow-sm hover:bg-[#624bda]"
            >
              <CheckCircle2 className="size-4" />
              {mode === "practice"
                ? `Finish & see score (${answeredCount}/${questionCount})`
                : `Submit test (${answeredCount}/${questionCount})`}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => startQuiz(mode)}
              className="flex h-12 flex-1 items-center justify-center gap-2 rounded-2xl border border-[#dcd4f5] bg-white text-sm font-black text-[#5e47c4]"
            >
              <RotateCcw className="size-4" /> Try again
            </button>
          )}
        </div>

        {showResults && (
          <div className="mt-8 overflow-hidden rounded-[28px] border border-[#ddd4ff] bg-gradient-to-br from-[#f7f4ff] via-white to-[#f0ebff] p-6 sm:p-8">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-[10px] font-black uppercase tracking-[.16em] text-[#7259e8]">Finished</p>
                <h2 className="mt-1 text-xl font-black text-[#17132d]">
                  You scored {score}/{questionCount}
                </h2>
                <p className="mt-1.5 max-w-md text-sm leading-6 text-[#6f687c]">
                  Create a free StudyStation account to generate quizzes from your own lectures, track attempts, and share more with classmates.
                </p>
              </div>
              <div className="flex shrink-0 flex-col gap-2 sm:items-end">
                <Link
                  href="/auth/register"
                  className="inline-flex h-12 items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#7259e8] to-[#8f77ff] px-5 text-sm font-black text-white shadow-[0_10px_28px_rgba(114,89,232,0.28)]"
                >
                  <Sparkles className="size-4" /> Create free account
                </Link>
                <Link href="/auth/login" className="text-center text-xs font-bold text-[#7259e8] hover:underline">
                  Already have an account? Sign in
                </Link>
              </div>
            </div>
          </div>
        )}
      </div>
    </Shell>
  );
}

function Shell({ children, wide }: { children: React.ReactNode; wide?: boolean }) {
  return (
    <div className="min-h-screen bg-[#f7f5fb] text-[#17132d]">
      <header className="border-b border-[#e9e5ef] bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2 text-sm font-black tracking-tight text-[#17132d]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={brandLogoSrc()} alt="" className="size-8 rounded-xl object-contain" />
            StudyStation
          </Link>
          <Link href="/auth/register" className="text-xs font-extrabold text-[#7259e8] hover:underline">
            Create account
          </Link>
        </div>
      </header>
      <main className={`mx-auto px-4 py-8 sm:px-6 ${wide ? "max-w-5xl" : "max-w-3xl"}`}>{children}</main>
    </div>
  );
}
