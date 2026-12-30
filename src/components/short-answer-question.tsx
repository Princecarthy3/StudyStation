"use client";

import { Check, Sparkles, X } from "lucide-react";
import { evaluateShortAnswer } from "@/lib/study-lab-validation";

export type ShortAnswerQuestionItem = {
  question: string;
  explanation: string;
  sampleAnswer?: string;
  keyPoints?: string[];
};

export function ShortAnswerQuestion({
  item,
  value,
  onChange,
  showFeedback,
  canCheck,
  onCheck,
  disabled = false,
  compact = false,
  fullscreen = false,
}: {
  item: ShortAnswerQuestionItem;
  value: string;
  onChange: (nextValue: string) => void;
  showFeedback: boolean;
  canCheck: boolean;
  onCheck: () => void;
  disabled?: boolean;
  compact?: boolean;
  fullscreen?: boolean;
}) {
  const evaluation = evaluateShortAnswer(value, item);
  const trimmedLen = value.trim().length;

  return (
    <div className="mt-3 space-y-2.5">
      <textarea
        rows={fullscreen ? 4 : compact ? 3 : 3}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        placeholder="Type your written answer (definition, explanation, comparison, or key points)…"
        className={`w-full resize-y rounded-xl border border-[#dfd9ee] bg-white px-3.5 py-2.5 font-medium text-[#17132d] outline-none transition placeholder:text-[#9c95ac] focus:border-[#7259e8] focus:ring-2 focus:ring-[#7259e8]/15 disabled:cursor-default disabled:opacity-80 ${
          fullscreen ? "text-sm sm:text-[15px] leading-6" : compact ? "text-[11px] leading-5" : "text-xs leading-5"
        }`}
      />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className={`${fullscreen ? "text-xs" : "text-[10px]"} font-semibold text-[#847d94]`}>
          {trimmedLen > 0 ? `${trimmedLen} characters` : "Write 1–3 concise sentences covering the core idea"}
        </span>
        {canCheck && !disabled && (
          <button
            type="button"
            disabled={trimmedLen < 2}
            onClick={onCheck}
            className={`inline-flex items-center gap-1.5 rounded-lg bg-[#7259e8] font-extrabold text-white shadow-2xs transition hover:bg-[#5f47d6] disabled:cursor-not-allowed disabled:opacity-45 ${
              fullscreen ? "h-9 px-3.5 text-xs" : "h-7 px-3 text-[10px]"
            }`}
          >
            <Sparkles className="size-3" /> Check answer
          </button>
        )}
      </div>

      {showFeedback && (
        <div
          className={`space-y-2.5 rounded-xl border ${
            evaluation.isCorrect
              ? "border-[#a7e8c7] bg-[#f4fbf7]"
              : "border-[#f3d4b8] bg-[#fffaf3]"
          } ${fullscreen ? "p-4 text-sm leading-relaxed" : "p-3 text-[11px] leading-relaxed"}`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span
              className={`inline-flex items-center gap-1.5 font-black ${
                evaluation.isCorrect ? "text-[#1e734b]" : "text-[#9a4a1a]"
              }`}
            >
              {evaluation.isCorrect ? (
                <>
                  <Check className="size-3.5" />
                  Strong answer!
                </>
              ) : trimmedLen === 0 ? (
                <>
                  <X className="size-3.5" />
                  Not answered
                </>
              ) : (
                <>
                  <X className="size-3.5" />
                  Compare with the model answer
                </>
              )}
            </span>
            {item.keyPoints && item.keyPoints.length > 0 && (
              <span className="rounded-full bg-white/90 px-2.5 py-0.5 text-[10px] font-extrabold text-[#5a536b] shadow-2xs">
                {evaluation.matchedPoints.length}/{item.keyPoints.length} key points
              </span>
            )}
          </div>

          {item.sampleAnswer && (
            <div className="rounded-lg border border-black/5 bg-white/85 px-3 py-2">
              <p className="text-[10px] font-black uppercase tracking-wider text-[#6e56da]">Model answer</p>
              <p className="mt-0.5 font-semibold text-[#1f1a33]">{item.sampleAnswer}</p>
            </div>
          )}

          {item.keyPoints && item.keyPoints.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {evaluation.matchedPoints.map((kp) => (
                <span
                  key={`hit-${kp}`}
                  className="inline-flex items-center gap-1 rounded-md border border-[#9ce2bd] bg-[#eaf9f0] px-2 py-0.5 text-[10px] font-bold text-[#176841]"
                >
                  <Check className="size-2.5" /> {kp}
                </span>
              ))}
              {evaluation.missedPoints.map((kp) => (
                <span
                  key={`miss-${kp}`}
                  className="inline-flex items-center gap-1 rounded-md border border-[#f2c8b8] bg-[#fff3ee] px-2 py-0.5 text-[10px] font-bold text-[#9c4221]"
                >
                  <X className="size-2.5" /> {kp}
                </span>
              ))}
            </div>
          )}

          {item.explanation && (
            <p className="text-[#5e566e]">{item.explanation}</p>
          )}
        </div>
      )}
    </div>
  );
}
