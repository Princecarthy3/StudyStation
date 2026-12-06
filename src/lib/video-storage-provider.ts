export type VideoStorageProvider = "r2" | "filebase" | "supabase" | "device-cache";

function hasR2Config(): boolean {
  return Boolean(
    process.env.R2_ACCESS_KEY_ID?.trim() &&
      process.env.R2_SECRET_ACCESS_KEY?.trim() &&
      (process.env.R2_ENDPOINT?.trim() || process.env.R2_ACCOUNT_ID?.trim())
  );
}

function hasFilebaseConfig(): boolean {
  return Boolean(
    process.env.FILEBASE_ACCESS_KEY?.trim() && process.env.FILEBASE_SECRET_KEY?.trim()
  );
}

/**
 * Selects active video media storage backend cleanly:
 * uses explicit env configuration if provided; otherwise picks the first configured
 * remote backend (R2 -> Filebase -> Supabase rolling relay -> local device-cache).
 */
export function getVideoStorageProvider(): VideoStorageProvider {
  const configured = (
    process.env.VIDEO_STORAGE_PROVIDER?.trim() ||
    process.env.VIDEO_STORAGE_MODE?.trim() ||
    ""
  ).toLowerCase();

  if (configured === "r2") return "r2";
  if (configured === "supabase") return "supabase";
  if (configured === "filebase") return "filebase";
  if (configured === "device-cache" || configured === "local-only") return "device-cache";

  if (hasR2Config()) return "r2";
  if (hasFilebaseConfig()) return "filebase";
  if (process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() && process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()) {
    return "supabase";
  }
  return "device-cache";
}
