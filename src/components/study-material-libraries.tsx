"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { BookOpen, CheckCircle2, ChevronLeft, ChevronRight, CircleHelp, Clock, Layers3, LoaderCircle, Maximize2, RotateCcw, Share2, Sparkles, X } from "lucide-react";
import { isQuestionAnswered, isQuestionCorrect, type FlashcardsOutput, type QuizOutput } from "@/lib/study-lab-validation";
import { ShortAnswerQuestion } from "@/components/short-answer-question";
import { cleanFlashcardText } from "@/lib/clean-flashcard";
import { shareLink } from "@/lib/native-share";

type StudyMaterial = {
  id: string;
  type: "flashcards" | "quiz";
  title: string;
  sourceTitle: string;
  createdAt: string;
  output: FlashcardsOutput | QuizOutput;
};

type LoadState = {
  loading: boolean;
  error: string;
  materials: StudyMaterial[];
};

function useStudyMaterials() {
  const [state, setState] = useState<LoadState>({ loading: true, error: "", materials: [] });
  useEffect(() => {
    let active = true;
    void fetch("/api/study-materials", { cache: "no-store" })
      .then(async (response) => {
        const body = await response.json() as { materials?: StudyMaterial[]; error?: string };
        if (!response.ok) throw new Error(body.error || "Generated study materials could not be loaded.");
        return body;
      })
      .then((body) => {
        if (active) setState({ loading: false, error: "", materials: body.materials ?? [] });
      })
      .catch((cause: unknown) => {
        if (active) setState({
          loading: false,
          error: cause instanceof Error ? cause.message : "Generated study materials could not be loaded.",
          materials: [],
        });
      });
    return () => {
      active = false;
    };
  }, []);
  return state;
}

export function GeneratedFlashcardsLibrary({ onOpenStudyLab }: { onOpenStudyLab: () => void }) {
  const { loading, error, materials } = useStudyMaterials();
  const decks = materials.filter((material): material is StudyMaterial & { output: FlashcardsOutput } =>
    material.type === "flashcards" && "cards" in material.output);
  const [selectedId, setSelectedId] = useState("");
  const [cardIndex, setCardIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [masteredCount, setMasteredCount] = useState(0);
  const [slideDir, setSlideDir] = useState<"next" | "prev">("next");
  const [knowBurstKey, setKnowBurstKey] = useState(0);
  const selected = decks.find((deck) => deck.id === selectedId) ?? decks[0] ?? null;

  function moveCard(direction: number) {
    if (!selected) return;
    setSlideDir(direction >= 0 ? "next" : "prev");
    setCardIndex((index) => (index + direction + selected.output.cards.length) % selected.output.cards.length);
    setFlipped(false);
  }

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[10px] font-black uppercase tracking-[.15em] text-[#7259e8]">AI STUDY LAB LIBRARY</p>
          <h2 className="mt-1 text-lg font-black text-[#17132d]">Generated flashcard decks</h2>
          <p className="mt-1 text-xs leading-5 text-[#7d7789]">Decks created in AI Study Lab show up here automatically.</p>
        </div>
        <button type="button" onClick={onOpenStudyLab} className="inline-flex h-9 items-center gap-2 rounded-xl bg-[#7259e8] px-3 text-[10px] font-extrabold text-white">
          <Sparkles className="size-3.5" /> Create in AI Study Lab
        </button>
      </div>

      {error ? <p role="alert" className="rounded-xl bg-[#fff1ef] p-3 text-xs text-[#a44e48]">{error}</p>
        : loading ? <div className="flex items-center gap-2 rounded-2xl border border-[#e9e5ef] bg-white p-5 text-xs font-semibold text-[#817b8e]"><LoaderCircle className="size-4 animate-spin" /> Loading your generated flashcards…</div>
          : decks.length === 0 ? <div className="rounded-2xl border border-dashed border-[#dcd6e8] bg-white/70 p-8 text-center"><Layers3 className="mx-auto size-8 text-[#7259e8]/60" /><h3 className="mt-3 text-sm font-black text-[#17132d]">No generated flashcards yet</h3><p className="mx-auto mt-1 max-w-md text-xs leading-5 text-[#868093]">Open AI Study Lab, choose Flashcards, and generate a deck from one of your lectures. It will appear here when saved.</p></div>
            : <>
              <div className="flex gap-2 overflow-x-auto pb-1">
                {decks.map((deck) => (
                  <button key={deck.id} type="button" onClick={() => { setSelectedId(deck.id); setCardIndex(0); setFlipped(false); }} className={`min-w-[170px] rounded-xl border px-3 py-2.5 text-left ${selected?.id === deck.id ? "border-[#a99aed] bg-[#f4f1ff]" : "border-[#e9e5ef] bg-white"}`}>
                    <span className="block truncate text-[10px] font-extrabold text-[#28233a]">{deck.title}</span>
                    <span className="mt-1 block truncate text-[9px] text-[#85808d]">{deck.output.cards.length} cards · {deck.sourceTitle}</span>
                  </button>
                ))}
              </div>

              {selected && (
                <div className="grid gap-4 lg:grid-cols-[1fr_280px]">
                  <div className="flashcard-stage rounded-[24px] border border-[#e9e5ef] bg-white p-5 sm:p-7">
                    <div className="flex items-center justify-between gap-3">
                      <span className="rounded-full bg-[#eeeaff] px-3 py-1 text-[9px] font-black text-[#7259e8]">CARD {cardIndex + 1} OF {selected.output.cards.length}</span>
                      <span
                        key={knowBurstKey}
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold text-[#1f6b48] bg-[#e9f7ef] transition ${knowBurstKey > 0 ? "flashcard-know-pop" : ""}`}
                      >
                        {masteredCount} marked as known
                      </span>
                    </div>

                    {/* Smooth animated deck progress bar */}
                    <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[#efeafd]">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#7259e8] to-[#34d399] transition-all duration-300 ease-out"
                        style={{ width: `${((cardIndex + 1) / Math.max(1, selected.output.cards.length)) * 100}%` }}
                      />
                    </div>

                    {/* 3D Flip Stage */}
                    <div
                      key={`${selected.id}-${cardIndex}`}
                      className={`flashcard-3d-scene mt-5 ${slideDir === "next" ? "flashcard-slide-next" : "flashcard-slide-prev"}`}
                    >
                      <button
                        type="button"
                        onClick={() => setFlipped((value) => !value)}
                        className={`flashcard-3d-inner min-h-[220px] ${flipped ? "is-flipped" : ""}`}
                        aria-label={flipped ? "Show question" : "Flip flashcard to reveal answer"}
                      >
                        {/* Front: Question */}
                        <div className="flashcard-3d-face flex min-h-[220px] flex-col items-center justify-center p-6 text-center">
                          <span className="flashcard-chip rounded-full px-3 py-1 text-[9px] font-black shadow-xs">
                            QUESTION · TAP TO FLIP
                          </span>
                          <p className="flashcard-text mt-5 text-base font-extrabold leading-7">
                            {selected.output.cards[cardIndex].front}
                          </p>
                        </div>
                        {/* Back: Answer */}
                        <div className="flashcard-3d-face flashcard-3d-back flex min-h-[220px] flex-col items-center justify-center p-6 text-center">
                          <span className="rounded-full bg-[#7259e8] px-3 py-1 text-[9px] font-black text-white shadow-xs">
                            ANSWER
                          </span>
                          <p className="flashcard-text mt-5 text-base font-extrabold leading-7">
                            {cleanFlashcardText(selected.output.cards[cardIndex].back)}
                          </p>
                        </div>
                      </button>
                    </div>

                    <div className="mt-5 flex items-center justify-between gap-2">
                      <button type="button" onClick={() => moveCard(-1)} className="flashcard-nav inline-flex h-9 items-center gap-1 rounded-xl border border-[#e9e5ef] px-3 text-[10px] font-bold text-[#3d3650] transition hover:bg-[#faf9fe]"><ChevronLeft className="size-4" /> Previous</button>
                      <button type="button" onClick={() => { setMasteredCount((count) => count + 1); setKnowBurstKey((k) => k + 1); moveCard(1); }} className="flashcard-know inline-flex h-9 items-center gap-1 rounded-xl px-3.5 text-[10px] font-extrabold transition hover:brightness-95"><CheckCircle2 className="size-4" /> Got it</button>
                      <button type="button" onClick={() => moveCard(1)} className="flashcard-nav inline-flex h-9 items-center gap-1 rounded-xl border border-[#e9e5ef] px-3 text-[10px] font-bold text-[#3d3650] transition hover:bg-[#faf9fe]">Next <ChevronRight className="size-4" /></button>
                    </div>
                  </div>
                  <aside className="rounded-[24px] bg-[#17132d] p-5 text-white">
                    <span className="grid size-10 place-items-center rounded-xl bg-[#7259e8]"><BookOpen className="size-4" /></span>
                    <h3 className="mt-4 text-sm font-black">{selected.title}</h3>
                    <p className="mt-1 text-[10px] leading-5 text-white/60">Generated from {selected.sourceTitle}. Review the prompt, reveal the answer, then mark it as known or keep practicing.</p>
                    <button type="button" onClick={() => { setCardIndex(0); setFlipped(false); setMasteredCount(0); }} className="mt-4 inline-flex h-9 items-center gap-2 rounded-xl bg-white/10 px-3 text-[10px] font-extrabold text-white hover:bg-white/15"><RotateCcw className="size-3.5" /> Restart deck</button>
                  </aside>
                </div>
              )}
            </>}
    </section>
  );
}

export function GeneratedQuizLibrary() {
  const router = useRouter();
  const { loading, error, materials } = useStudyMaterials();
  const quizzes = materials.filter((material): material is StudyMaterial & { output: QuizOutput } =>
    material.type === "quiz" && "questions" in material.output);
  const [selectedId, setSelectedId] = useState("");
  const [answers, setAnswers] = useState<Record<number, number | string>>({});
  const [checkedWritten, setCheckedWritten] = useState<Record<number, boolean>>({});
  const [checked, setChecked] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [requestError, setRequestError] = useState("");
  const [quizFullscreen, setQuizFullscreen] = useState(false);
  const [quizMode, setQuizMode] = useState<"practice" | "test">("practice");
  const [timedDurationMinutes, setTimedDurationMinutes] = useState(15);
  const [testTimeLeftSeconds, setTestTimeLeftSeconds] = useState(900);
  const [testTimerRunning, setTestTimerRunning] = useState(false);
  const [shareBusy, setShareBusy] = useState(false);
  const [shareUrl, setShareUrl] = useState("");
  const [shareError, setShareError] = useState("");
  const [shareCopied, setShareCopied] = useState(false);

  const selected = quizzes.find((quiz) => quiz.id === selectedId) ?? quizzes[0] ?? null;

  useEffect(() => {
    if (quizMode !== "test" || !testTimerRunning) return;
    const interval = setInterval(() => {
      setTestTimeLeftSeconds((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          setTestTimerRunning(false);
          setChecked(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [quizMode, testTimerRunning]);

  useEffect(() => {
    if (!quizFullscreen) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setQuizFullscreen(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [quizFullscreen]);


  async function shareQuiz(generationId: string) {
    setShareBusy(true);
    setShareError("");
    setShareCopied(false);
    try {
      const res = await fetch("/api/quiz-share", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ generationId }),
      });
      const data = (await res.json().catch(() => null)) as {
        url?: string;
        title?: string;
        topic?: string;
        course?: string;
        error?: string;
      } | null;
      if (!res.ok || !data?.url) {
        throw new Error(data?.error || "Could not create share link.");
      }
      setShareUrl(data.url);
      const quizTitle = data.title || selected?.title || "Practice Quiz";
      const detail = [data.topic, data.course].filter(Boolean).join(" · ");
      const result = await shareLink({
        url: data.url,
        title: `Try out this quiz: ${quizTitle}`,
        text: detail
          ? `Try out this quiz on StudyStation — ${detail}`
          : `Try out this quiz on StudyStation: ${quizTitle}`,
      });
      if (result === "copied" || result === "shared") {
        setShareCopied(true);
      }
    } catch (err) {
      setShareError(err instanceof Error ? err.message : "Could not share quiz.");
    } finally {
      setShareBusy(false);
    }
  }

  function selectQuiz(id: string) {
    setSelectedId(id);
    setAnswers({});
    setCheckedWritten({});
    setChecked(false);
    setMessage("");
    setRequestError("");
    setQuizFullscreen(false);
    setTestTimerRunning(false);
    setShareUrl("");
    setShareError("");
    setShareCopied(false);
  }

  async function saveAttempt() {
    if (!selected) return;
    const selectedAnswers = selected.output.questions.map((_, index) => answers[index]);
    if (selectedAnswers.some((answer, idx) => !isQuestionAnswered(answer, selected.output.questions[idx]))) {
      setRequestError("Answer every question before saving your attempt.");
      return;
    }
    setChecked(true);
    setSaving(true);
    setRequestError("");
    setMessage("");
    try {
      const response = await fetch(`/api/study-lab/${selected.id}/attempt`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answers: selectedAnswers }),
      });
      const body = await response.json() as { error?: string; attempt?: { score: number; total: number } };
      if (!response.ok || !body.attempt) throw new Error(body.error || "Your quiz result could not be saved.");
      setMessage(`Saved to your progress: ${body.attempt.score} / ${body.attempt.total}.`);
      router.refresh();
    } catch (cause) {
      setRequestError(cause instanceof Error ? cause.message : "Your quiz result could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="mt-5 rounded-[24px] border border-[#e9e5ef] bg-white p-5 sm:p-6">
      <div className="flex items-center gap-3">
        <span className="grid size-10 place-items-center rounded-xl bg-[#f3f0ff] text-[#7259e8]"><CircleHelp className="size-4.5" /></span>
        <div><p className="text-[9px] font-black uppercase tracking-[.12em] text-[#9a94a3]">AI STUDY LAB LIBRARY</p><h2 className="mt-0.5 text-[15px] font-extrabold text-[#17132d]">Generated practice quizzes</h2></div>
      </div>
      {error ? <p role="alert" className="mt-4 rounded-xl bg-[#fff1ef] p-3 text-xs text-[#a44e48]">{error}</p>
        : loading ? <div className="mt-4 flex items-center gap-2 text-xs text-[#817b8e]"><LoaderCircle className="size-4 animate-spin" /> Loading your generated quizzes…</div>
          : quizzes.length === 0 ? <p className="mt-4 rounded-xl border border-dashed border-[#e3deeb] bg-[#fbfaff] p-4 text-center text-xs leading-5 text-[#8a8494]">No quizzes yet. Create and save one in AI Study Lab to see it here.</p>
            : <>
              <label className="mt-4 block text-[10px] font-extrabold text-[#5d5768]">SELECT A QUIZ
                <select value={selected?.id ?? ""} onChange={(event) => selectQuiz(event.target.value)} className="mt-1.5 h-10 w-full rounded-xl border border-[#e7e3ec] bg-white px-3 text-xs font-semibold text-[#302a40] outline-none focus:border-[#aa9af0]">
                  {quizzes.map((quiz) => <option key={quiz.id} value={quiz.id}>{quiz.title} · {quiz.sourceTitle}</option>)}
                </select>
              </label>
              {selected && <div className="mt-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <p className="text-[10px] text-[#85808d]">From {selected.sourceTitle} · {selected.output.questions.length} questions</p>
                    {/* Mode selector */}
                    <div className="flex rounded-lg border border-[#e2dcf2] bg-[#f8f6fc] p-0.5 text-[9px] font-bold">
                      <button
                        type="button"
                        onClick={() => { setQuizMode("practice"); setTestTimerRunning(false); }}
                        className={`px-2 py-0.5 rounded-md transition ${quizMode === "practice" ? "bg-[#7259e8] text-white shadow-2xs" : "text-[#625b73]"}`}
                      >
                        Practice
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setQuizMode("test");
                          setTestTimeLeftSeconds(timedDurationMinutes * 60);
                          setTestTimerRunning(true);
                        }}
                        className={`px-2 py-0.5 rounded-md transition ${quizMode === "test" ? "bg-[#7259e8] text-white shadow-2xs" : "text-[#625b73]"}`}
                      >
                        Timed Test ⏱️
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {quizMode === "test" && (
                      <>
                        <select
                          aria-label="Timed test duration"
                          value={timedDurationMinutes}
                          onChange={(e) => {
                            const mins = Number(e.target.value);
                            setTimedDurationMinutes(mins);
                            setTestTimeLeftSeconds(mins * 60);
                            setTestTimerRunning(true);
                          }}
                          className="h-7 rounded-lg border border-[#e2dcf2] bg-white px-1.5 text-[10px] font-bold text-[#4e4661] outline-none"
                        >
                          {[5, 10, 15, 20, 30, 45].map((m) => (
                            <option key={m} value={m}>{m}m</option>
                          ))}
                        </select>
                        <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-black tabular-nums ${
                          testTimeLeftSeconds < 60
                            ? "bg-[#fff1ef] text-[#dc2626] animate-pulse"
                            : "bg-[#f5f2ff] text-[#7259e8]"
                        }`}>
                          <Clock className="size-3" />
                          {Math.floor(testTimeLeftSeconds / 60)}:{String(testTimeLeftSeconds % 60).padStart(2, "0")}
                        </span>
                      </>
                    )}
                    <button
                      type="button"
                      disabled={shareBusy}
                      onClick={() => selected && void shareQuiz(selected.id)}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#e6e2eb] bg-white px-2.5 text-[10px] font-extrabold text-[#534e60] hover:bg-[#faf9fd] disabled:opacity-60"
                    >
                      {shareBusy ? <LoaderCircle className="size-3.5 animate-spin" /> : <Share2 className="size-3.5" />} Share
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (quizMode === "test" && !testTimerRunning) {
                          setTestTimeLeftSeconds(timedDurationMinutes * 60);
                          setTestTimerRunning(true);
                        }
                        setQuizFullscreen(true);
                      }}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#e6e2eb] bg-white px-2.5 text-[10px] font-extrabold text-[#534e60] hover:bg-[#faf9fd]"
                    >
                      <Maximize2 className="size-3.5" /> Full screen
                    </button>
                  </div>
                </div>
                {(shareUrl || shareError) && (
                  <div className="mb-2 rounded-xl border border-[#dcd4f5] bg-[#faf8ff] px-3 py-2">
                    {shareUrl && (
                      <p className="text-[10px] font-semibold text-[#453f52]">
                        <span className="font-black text-[#5e47c4]">{shareCopied ? "Link ready — " : "Share link: "}</span>
                        <span className="break-all">{shareUrl}</span>
                      </p>
                    )}
                    {shareError && <p className="text-[10px] font-semibold text-[#b4413c]">{shareError}</p>}
                  </div>
                )}
                {selected.output.questions.map((question, index) => {
                  const isShortAnswer = question.type === "short_answer" || (question.choices.length === 0 && Boolean(question.sampleAnswer));
                  const showFeedback = isShortAnswer
                    ? checked || (quizMode === "practice" && Boolean(checkedWritten[index]))
                    : checked || (quizMode === "practice" && answers[index] !== undefined);
                  const isCorrect = isQuestionCorrect(answers[index], question);

                  return (
                  <fieldset key={`${selected.id}-${index}`} className="rounded-xl border border-[#ebe7f0] p-3">
                    <div className="flex items-start justify-between gap-2">
                      <legend className="px-1 text-[10px] font-extrabold text-[#28233a]">Q{index + 1}. {question.question}</legend>
                      {isShortAnswer && (
                        <span className="shrink-0 rounded-md border border-sky-200 bg-sky-50 px-1.5 py-0.5 text-[8px] font-black uppercase tracking-wide text-sky-700">
                          Short Answer
                        </span>
                      )}
                    </div>
                    {isShortAnswer ? (
                      <ShortAnswerQuestion
                        item={question}
                        value={typeof answers[index] === "string" ? (answers[index] as string) : ""}
                        onChange={(nextVal) => {
                          setAnswers((previous) => ({ ...previous, [index]: nextVal }));
                          setCheckedWritten((prev) => ({ ...prev, [index]: false }));
                          if (quizMode !== "practice") setChecked(false);
                          setMessage("");
                          setRequestError("");
                        }}
                        showFeedback={showFeedback}
                        canCheck={quizMode === "practice" && !checked}
                        onCheck={() => setCheckedWritten((prev) => ({ ...prev, [index]: true }))}
                        compact
                      />
                    ) : (
                      <>
                        <div className="mt-2 space-y-1.5">
                          {question.choices.map((choice, choiceIndex) => {
                            const isSelected = answers[index] === choiceIndex;
                            const isChoiceCorrect = choiceIndex === question.correctIndex;
                            let cls = isSelected ? "bg-[#f3f0ff]" : "hover:bg-[#faf9fc]";
                            if (showFeedback) {
                              if (isChoiceCorrect) cls = "bg-[#e9f7ef] font-bold";
                              else if (isSelected) cls = "bg-[#fff1ef] line-through";
                              else cls = "opacity-60";
                            }
                            return (
                              <label key={`${choiceIndex}-${choice}`} className={`flex cursor-pointer items-start gap-2 rounded-lg p-2 text-[9px] leading-4 ${cls}`}>
                                <input type="radio" name={`generated-quiz-${selected.id}-${index}`} checked={isSelected} onChange={() => { setAnswers((previous) => ({ ...previous, [index]: choiceIndex })); if (quizMode !== "practice") setChecked(false); setMessage(""); setRequestError(""); }} className="mt-0.5 accent-[#7259e8]" />
                                <span>{choice}</span>
                              </label>
                            );
                          })}
                        </div>
                        {showFeedback && (
                          <p className={`mt-2 rounded-lg p-2 text-[9px] leading-4 ${isCorrect ? "bg-[#e9f7ef] text-[#287451]" : "bg-[#fff1ef] text-[#a44e48]"}`}>
                            <b>{isCorrect ? "Right answer." : `Wrong answer. Correct answer: ${question.choices[question.correctIndex]}.`}</b> {question.explanation}
                          </p>
                        )}
                      </>
                    )}
                  </fieldset>
                  );
                })}
                {requestError && <p role="alert" className="rounded-lg bg-[#fff1ef] p-2.5 text-[9px] font-semibold text-[#a44e48]">{requestError}</p>}
                {message && <p role="status" className="rounded-lg bg-[#e9f7ef] p-2.5 text-[9px] font-semibold text-[#287451]">{message}</p>}
                <button type="button" disabled={saving} onClick={() => void saveAttempt()} className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#17132d] py-2.5 text-[10px] font-extrabold text-white disabled:opacity-60">{saving && <LoaderCircle className="size-3.5 animate-spin" />} {checked ? "Save another attempt" : "Check answers and save attempt"}</button>
              </div>}
            </>}
      {quizFullscreen && selected && (
        <div className="fixed inset-0 z-[110] flex flex-col bg-white">
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[#ece8f4] bg-[#faf9fc] px-4 py-3 sm:px-6">
            <div className="min-w-0">
              <p className="text-[9px] font-black uppercase tracking-[.14em] text-[#7259e8]">
                {quizMode === "test" ? "Timed Test Mode" : "Practice Quiz"}
              </p>
              <h2 className="truncate text-sm font-black text-[#17132d] sm:text-base">{selected.title}</h2>
              <p className="mt-0.5 truncate text-[10px] text-[#85808d]">From {selected.sourceTitle} · {selected.output.questions.length} questions</p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <div className="flex rounded-lg border border-[#e2dcf2] bg-white p-0.5 text-[9px] font-bold">
                <button
                  type="button"
                  onClick={() => { setQuizMode("practice"); setTestTimerRunning(false); }}
                  className={`px-2 py-0.5 rounded-md transition ${quizMode === "practice" ? "bg-[#7259e8] text-white shadow-2xs" : "text-[#625b73]"}`}
                >
                  Practice
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setQuizMode("test");
                    setTestTimeLeftSeconds(timedDurationMinutes * 60);
                    setTestTimerRunning(true);
                  }}
                  className={`px-2 py-0.5 rounded-md transition ${quizMode === "test" ? "bg-[#7259e8] text-white shadow-2xs" : "text-[#625b73]"}`}
                >
                  Timed Test ⏱️
                </button>
              </div>

              {quizMode === "test" && (
                <div className="flex items-center gap-1.5">
                  <select
                    aria-label="Timed test duration"
                    value={timedDurationMinutes}
                    onChange={(e) => {
                      const mins = Number(e.target.value);
                      setTimedDurationMinutes(mins);
                      setTestTimeLeftSeconds(mins * 60);
                      setTestTimerRunning(true);
                    }}
                    className="h-8 rounded-lg border border-[#e2dcf2] bg-white px-2 text-xs font-bold text-[#4e4661] outline-none"
                  >
                    {[5, 10, 15, 20, 30, 45].map((m) => (
                      <option key={m} value={m}>{m} min</option>
                    ))}
                  </select>
                  <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-black tabular-nums ${
                    testTimeLeftSeconds < 60
                      ? "bg-[#fff1ef] text-[#dc2626] animate-pulse"
                      : "bg-[#f5f2ff] text-[#7259e8]"
                  }`}>
                    <Clock className="size-3.5" />
                    {Math.floor(testTimeLeftSeconds / 60)}:{String(testTimeLeftSeconds % 60).padStart(2, "0")}
                  </span>
                </div>
              )}

              <button
                type="button"
                disabled={shareBusy || !selected}
                onClick={() => selected && void shareQuiz(selected.id)}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#ded7f4] bg-white px-3 text-[10px] font-bold text-[#574f67] hover:bg-[#f6f4fd] disabled:opacity-60"
                aria-label="Share quiz"
                title="Share quiz"
              >
                {shareBusy ? <LoaderCircle className="size-3.5 animate-spin" /> : <Share2 className="size-3.5" />}
                <span className="hidden sm:inline">Share</span>
              </button>
              <button type="button" onClick={() => setQuizFullscreen(false)} className="grid size-9 shrink-0 place-items-center rounded-xl border border-[#e6e2eb] bg-white text-[#5f586d] hover:bg-[#f4f1fb]" aria-label="Exit full screen quiz">
                <X className="size-4" />
              </button>
            </div>
          </div>
          {(shareUrl || shareError) && (
            <div className="shrink-0 border-b border-[#ece8f4] bg-[#faf8ff] px-4 py-2.5 sm:px-6">
              {shareUrl && (
                <p className="text-[11px] font-semibold text-[#453f52]">
                  <span className="font-black text-[#5e47c4]">{shareCopied ? "Link ready — " : "Share link: "}</span>
                  <span className="break-all">{shareUrl}</span>
                </p>
              )}
              {shareError && <p className="text-[11px] font-semibold text-[#b4413c]">{shareError}</p>}
            </div>
          )}
          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-6 sm:px-10 sm:py-8">
            <div className="mx-auto w-full max-w-5xl space-y-5">
              {selected.output.questions.map((question, index) => {
                const isShortAnswer = question.type === "short_answer" || (question.choices.length === 0 && Boolean(question.sampleAnswer));
                const showFeedback = isShortAnswer
                  ? checked || (quizMode === "practice" && Boolean(checkedWritten[index]))
                  : checked || (quizMode === "practice" && answers[index] !== undefined);
                const isCorrect = isQuestionCorrect(answers[index], question);

                return (
                <fieldset key={`fs-${selected.id}-${index}`} className="rounded-2xl border border-[#ebe7f0] p-5 sm:p-6">
                  <div className="flex items-start justify-between gap-2">
                    <legend className="px-1 text-base sm:text-lg font-extrabold leading-relaxed text-[#28233a]">Q{index + 1}. {question.question}</legend>
                    {isShortAnswer && (
                      <span className="shrink-0 rounded-md border border-sky-200 bg-sky-50 px-2 py-0.5 text-[9px] font-black uppercase tracking-wide text-sky-700">
                        Short Answer
                      </span>
                    )}
                  </div>
                  {isShortAnswer ? (
                    <ShortAnswerQuestion
                      item={question}
                      value={typeof answers[index] === "string" ? (answers[index] as string) : ""}
                      onChange={(nextVal) => {
                        setAnswers((previous) => ({ ...previous, [index]: nextVal }));
                        setCheckedWritten((prev) => ({ ...prev, [index]: false }));
                        if (quizMode !== "practice") setChecked(false);
                        setMessage("");
                        setRequestError("");
                      }}
                      showFeedback={showFeedback}
                      canCheck={quizMode === "practice" && !checked}
                      onCheck={() => setCheckedWritten((prev) => ({ ...prev, [index]: true }))}
                      fullscreen
                    />
                  ) : (
                    <>
                      <div className="mt-3 space-y-2.5">
                        {question.choices.map((choice, choiceIndex) => {
                          const isSelected = answers[index] === choiceIndex;
                          const isChoiceCorrect = choiceIndex === question.correctIndex;
                          let cls = isSelected ? "border-[#8e78ea] bg-[#f3f0ff] font-bold" : "border-[#ece8f2] hover:bg-[#faf9fc]";
                          if (showFeedback) {
                            if (isChoiceCorrect) cls = "border-[#83dcaf] bg-[#eefaf3] font-bold text-[#1c6643]";
                            else if (isSelected) cls = "border-[#f5b8b5] bg-[#fff2f1] text-[#9c3833] line-through";
                            else cls = "border-[#f0ecf5] opacity-60";
                          }
                          return (
                            <label key={`fs-${choiceIndex}-${choice}`} className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 sm:p-4 text-sm sm:text-[15px] leading-6 transition ${cls}`}>
                              <input type="radio" name={`fs-generated-quiz-${selected.id}-${index}`} checked={isSelected} onChange={() => { setAnswers((previous) => ({ ...previous, [index]: choiceIndex })); if (quizMode !== "practice") setChecked(false); setMessage(""); setRequestError(""); }} className="mt-1 size-4 shrink-0 accent-[#7259e8]" />
                              <span>{choice}</span>
                            </label>
                          );
                        })}
                      </div>
                      {showFeedback && (
                        <p className={`mt-3 rounded-xl p-3.5 text-sm leading-relaxed ${isCorrect ? "bg-[#e9f7ef] text-[#287451]" : "bg-[#fff1ef] text-[#a44e48]"}`}>
                          <b>{isCorrect ? "Right answer." : `Wrong answer. Correct answer: ${question.choices[question.correctIndex]}.`}</b> {question.explanation}
                        </p>
                      )}
                    </>
                  )}
                </fieldset>
                );
              })}
              {requestError && <p role="alert" className="rounded-xl bg-[#fff1ef] p-3 text-sm font-semibold text-[#a44e48]">{requestError}</p>}
              {message && <p role="status" className="rounded-xl bg-[#e9f7ef] p-3 text-sm font-semibold text-[#287451]">{message}</p>}
              <button type="button" disabled={saving} onClick={() => void saveAttempt()} className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#17132d] py-3.5 text-sm font-extrabold text-white disabled:opacity-60">
                {saving && <LoaderCircle className="size-4 animate-spin" />} {checked ? "Save another attempt" : "Check answers and save attempt"}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

