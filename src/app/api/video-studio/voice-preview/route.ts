import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { synthesizeGeminiNarratorPreview } from "@/lib/video-tts";
import { isGeminiNarratorVoice } from "@/lib/video-narrator-voices";
import { isUserVideoStudioEnabled } from "@/lib/video-studio-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const previewCache = new Map<string, Promise<{ buffer: Buffer; mimeType: string }>>();

export async function POST(request: Request) {
  let supabase;
  try {
    supabase = await createClient();
  } catch {
    return NextResponse.json({ error: "Voice preview is unavailable." }, { status: 503 });
  }

  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) {
    return NextResponse.json({ error: "Sign in to preview narrator voices." }, { status: 401 });
  }

  if (!(await isUserVideoStudioEnabled(user.id, user.app_metadata))) {
    return NextResponse.json({ error: "Video Studio is currently disabled for your account." }, { status: 403 });
  }

  let voice: unknown;
  try {
    voice = (await request.json() as { voice?: unknown }).voice;
  } catch {
    return NextResponse.json({ error: "Invalid preview request." }, { status: 400 });
  }
  if (!isGeminiNarratorVoice(voice)) {
    return NextResponse.json({ error: "Select a supported narrator voice." }, { status: 400 });
  }

  let preview = previewCache.get(voice);
  if (!preview) {
    preview = synthesizeGeminiNarratorPreview(voice).then(({ buffer, mimeType }) => ({ buffer, mimeType }));
    previewCache.set(voice, preview);
    if (previewCache.size > 5) {
      const oldestVoice = previewCache.keys().next().value;
      if (oldestVoice) previewCache.delete(oldestVoice);
    }
    preview.catch(() => {
      if (previewCache.get(voice) === preview) previewCache.delete(voice);
    });
  }

  try {
    const { buffer, mimeType } = await preview;
    return new Response(new Uint8Array(buffer), {
      headers: {
        "Content-Type": mimeType,
        "Content-Length": String(buffer.length),
        "Cache-Control": "private, max-age=86400",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (previewError) {
    const message = previewError instanceof Error ? previewError.message : "Gemini voice preview failed.";
    const status = /GEMINI_API_KEY is not configured/.test(message) ? 503 : 502;
    return NextResponse.json({ error: status === 503 ? "Narrator previews require GEMINI_API_KEY on the server." : "Gemini could not generate this voice preview." }, { status });
  }
}
