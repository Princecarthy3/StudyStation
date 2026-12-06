export type VideoStorageProvider = "r2" | "filebase" | "supabase" | "device-cache";

/** New uploads default to R2; the old VIDEO_STORAGE_MODE variable remains supported. */
export function getVideoStorageProvider(): VideoStorageProvider {
  const configured = (
    process.env.VIDEO_STORAGE_PROVIDER?.trim() ||
    process.env.VIDEO_STORAGE_MODE?.trim() ||
    "r2"
  ).toLowerCase();
  if (configured === "supabase") return "supabase";
  if (configured === "filebase") return "filebase";
  if (configured === "device-cache" || configured === "local-only") return "device-cache";
  return "r2";
}
