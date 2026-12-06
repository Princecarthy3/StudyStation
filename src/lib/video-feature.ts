/**
 * Controls whether Video Studio lesson generation is active in the UI & API.
 * Defaults to false ("Coming soon") until NEXT_PUBLIC_VIDEO_GENERATION_ENABLED="true" is set.
 */
export function isVideoGenerationEnabled(): boolean {
  return process.env.NEXT_PUBLIC_VIDEO_GENERATION_ENABLED === "true";
}
