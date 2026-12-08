export type VideoArtifactFinalization = {
  uploadVideo: () => Promise<void>;
  uploadThumbnail: () => Promise<void>;
  markCompleted: () => Promise<void>;
  cleanupVideo: () => Promise<void>;
};

/** Upload artifacts before marking a job complete, and remove the video if finalization fails. */
export async function finalizeVideoArtifacts(steps: VideoArtifactFinalization): Promise<void> {
  try {
    await steps.uploadVideo();
    await steps.uploadThumbnail();
    await steps.markCompleted();
  } catch (error) {
    await steps.cleanupVideo().catch(() => undefined);
    throw error;
  }
}

export async function markVideoJobFailed(
  error: unknown,
  markFailed: (message: string) => Promise<void>,
): Promise<string> {
  const message = (error instanceof Error ? error.message : String(error)).slice(0, 500);
  await markFailed(message);
  return message;
}

export function canDispatchVideoJob(jobUserId: string, authenticatedUserId: string): boolean {
  return Boolean(jobUserId && authenticatedUserId && jobUserId === authenticatedUserId);
}

export async function claimQueuedVideoJob<T extends { id: string }>(args: {
  findQueued: () => Promise<T | null>;
  claimIfQueued: (jobId: string) => Promise<T | null>;
}): Promise<T | null> {
  const candidate = await args.findQueued();
  if (!candidate) return null;
  return args.claimIfQueued(candidate.id);
}
