/**
 * Controls whether Video Studio lesson generation is active for a given user.
 * Disabled by default for every user until an admin grants access on their profile,
 * unless explicitly disabled globally via NEXT_PUBLIC_VIDEO_GENERATION_ENABLED="false".
 */
export function isVideoGenerationEnabled(userAccessEnabled?: boolean | null): boolean {
  if (process.env.NEXT_PUBLIC_VIDEO_GENERATION_ENABLED === "false") {
    return false;
  }
  return Boolean(userAccessEnabled);
}
