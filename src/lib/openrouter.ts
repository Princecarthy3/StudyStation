import { parseJsonObjectSafe } from "@/lib/safe-json";

export { parseJsonObjectSafe };

type Message = {
  role: "system" | "user" | "assistant";
  content: unknown;
};

type OpenRouterResponse = {
  model?: string;
  choices?: Array<{
    message?: { content?: string | Array<{ type?: string; text?: string }> };
    finish_reason?: string | null;
  }>;
  error?: { message?: string };
};

const OPENROUTER_URL = "https://openrouter.ai/api/v1";

function headers() {
  const key = process.env.OPENROUTER_API_KEY;
  if (!key) throw new Error("OPENROUTER_API_KEY is not configured");

  return {
    Authorization: `Bearer ${key}`,
    "Content-Type": "application/json",
    "HTTP-Referer": process.env.APP_URL ?? "http://localhost:3000",
    "X-OpenRouter-Title": "StudyStation",
  };
}

export function hasOpenRouterKey() {
  return Boolean(process.env.OPENROUTER_API_KEY);
}

export type OpenRouterChatResult = { text: string; model: string; finishReason?: string };

export async function openRouterChatResult(
  messages: Message[],
  options?: { model?: string; temperature?: number; maxTokens?: number; timeoutMs?: number; jsonMode?: boolean },
): Promise<OpenRouterChatResult> {
  const response = await fetch(`${OPENROUTER_URL}/chat/completions`, {
    method: "POST",
    headers: headers(),
    body: JSON.stringify({
      model: options?.model ?? process.env.OPENROUTER_MODEL ?? "google/gemini-2.5-flash-lite",
      messages,
      temperature: options?.temperature ?? 0.25,
      max_tokens: options?.maxTokens ?? (process.env.OPENROUTER_MAX_TOKENS ? Number(process.env.OPENROUTER_MAX_TOKENS) : 4096),
      ...(options?.jsonMode === false ? {} : { response_format: { type: "json_object" } }),
    }),
    signal: AbortSignal.timeout(options?.timeoutMs ?? 90_000),
  });

  const data = await response.json().catch(() => null) as OpenRouterResponse | null;
  if (!data) throw new Error(`OpenRouter returned an unreadable response (HTTP ${response.status})`);
  if (data.error) throw new Error(`${data.error.message ?? "OpenRouter returned an API error"} (HTTP ${response.status})`);
  if (!response.ok) throw new Error(`OpenRouter request failed (HTTP ${response.status})`);
  const content = data.choices?.[0]?.message?.content;
  const text = typeof content === "string"
    ? content
    : Array.isArray(content)
      ? content.map((part) => part.text ?? "").join("")
      : "";
  return {
    text,
    model: typeof data.model === "string" ? data.model : options?.model ?? process.env.OPENROUTER_MODEL ?? "google/gemini-2.5-flash-lite",
    finishReason: data.choices?.[0]?.finish_reason ?? undefined,
  };
}

export async function openRouterChat(
  messages: Message[],
  options?: { model?: string; temperature?: number; maxTokens?: number; jsonMode?: boolean },
) {
  return (await openRouterChatResult(messages, { ...options, jsonMode: options?.jsonMode ?? true })).text;
}

export async function openRouterTranscribe(data: string, format: string) {
  const response = await fetch(`${OPENROUTER_URL}/audio/transcriptions`, {
    method: "POST",
    headers: headers(),
    body: JSON.stringify({
      model: process.env.OPENROUTER_TRANSCRIPTION_MODEL ?? "openai/whisper-large-v3",
      input_audio: { data, format },
      response_format: "json",
      temperature: 0,
    }),
    signal: AbortSignal.timeout(180_000),
  });

  const result = await response.json() as { text?: string; error?: { message?: string }; usage?: Record<string, number> };
  if (!response.ok) throw new Error(result.error?.message ?? `Transcription failed (${response.status})`);
  if (!result.text) throw new Error("The transcription model returned no text");
  return { ...result, text: result.text };
}

/**
 * Robust JSON object parser that safely extracts JSON from AI responses,
 * repairing LaTeX unescaped backslashes and truncated structures.
 */
export function parseJsonObject<T>(value: string): T {
  return parseJsonObjectSafe<T>(value);
}

