type Message = {
  role: "system" | "user" | "assistant";
  content: unknown;
};

type DeepSeekResponse = {
  model?: string;
  choices?: Array<{
    message?: { content?: string };
    finish_reason?: string | null;
  }>;
  error?: { message?: string };
};

export type DeepSeekChatResult = { text: string; model: string; finishReason?: string };

export function hasDeepSeekKey(): boolean {
  return Boolean(process.env.DEEPSEEK_API_KEY?.trim());
}

export async function deepSeekChat(
  messages: Message[],
  options?: { model?: string; temperature?: number; maxTokens?: number; timeoutMs?: number; jsonMode?: boolean },
): Promise<string> {
  return (await deepSeekChatResult(messages, options)).text;
}

export async function deepSeekChatResult(
  messages: Message[],
  options?: { model?: string; temperature?: number; maxTokens?: number; timeoutMs?: number; jsonMode?: boolean },
): Promise<DeepSeekChatResult> {
  const apiKey = process.env.DEEPSEEK_API_KEY?.trim();
  if (!apiKey) throw new Error("DEEPSEEK_API_KEY is not configured");

  const model = options?.model ?? (process.env.DEEPSEEK_MODEL?.trim() || "deepseek-flash");
  const response = await fetch("https://api.deepseek.com/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      messages: messages.map((message) => ({
        ...message,
        content: typeof message.content === "string" ? message.content : JSON.stringify(message.content),
      })),
      temperature: options?.temperature ?? 0.2,
      max_tokens: Math.min(options?.maxTokens ?? 16384, 16384),
      ...(options?.jsonMode === false ? {} : { response_format: { type: "json_object" } }),
    }),
    signal: AbortSignal.timeout(options?.timeoutMs ?? 90_000),
  });

  const data = await response.json().catch(() => null) as DeepSeekResponse | null;
  if (!data) throw new Error(`DeepSeek returned an unreadable response (HTTP ${response.status})`);
  if (data.error) throw new Error(`${data.error.message ?? "DeepSeek returned an API error"} (HTTP ${response.status})`);
  if (!response.ok) throw new Error(`DeepSeek request failed (HTTP ${response.status})`);

  const content = data.choices?.[0]?.message?.content;
  return { text: typeof content === "string" ? content : "", model: typeof data.model === "string" ? data.model : model, finishReason: data.choices?.[0]?.finish_reason ?? undefined };
}
