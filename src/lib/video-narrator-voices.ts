export const GEMINI_NARRATOR_VOICES = {
  Charon: { gender: "Male", style: "Informative" },
  Fenrir: { gender: "Male", style: "Excitable" },
  Puck: { gender: "Male", style: "Upbeat" },
  Orus: { gender: "Male", style: "Firm" },
  Kore: { gender: "Female", style: "Firm" },
} as const;

export type GeminiNarratorVoice = keyof typeof GEMINI_NARRATOR_VOICES;
export const DEFAULT_GEMINI_NARRATOR_VOICE: GeminiNarratorVoice = "Charon";

export function isGeminiNarratorVoice(value: unknown): value is GeminiNarratorVoice {
  return typeof value === "string" && Object.hasOwn(GEMINI_NARRATOR_VOICES, value);
}
