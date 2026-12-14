/**
 * Prefer the platform share sheet (iOS/Android), fall back to clipboard.
 * Returns: "shared" | "copied" | "cancelled" | "failed"
 */
export async function shareLink(options: {
  url: string;
  title?: string;
  text?: string;
}): Promise<"shared" | "copied" | "cancelled" | "failed"> {
  const { url, title, text } = options;

  if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
    try {
      await navigator.share({
        title: title || "StudyStation",
        text: text || title || "Try this on StudyStation",
        url,
      });
      return "shared";
    } catch (err) {
      // User dismissed the sheet — not an error to surface
      if (err instanceof DOMException && err.name === "AbortError") {
        return "cancelled";
      }
      // Some browsers throw if share data is invalid; fall through to clipboard
    }
  }

  try {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(url);
      return "copied";
    }
  } catch {
    // ignore
  }

  return "failed";
}
