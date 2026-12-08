const VIDEO_JOB_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export type GitHubDispatchConfig = {
  token?: string;
  repository?: string;
  workflow?: string;
  ref?: string;
};

export const REQUIRED_VIDEO_WORKER_SECRETS = [
  "SUPABASE_URL",
  "SUPABASE_SERVICE_ROLE_KEY",
  "VIDEO_WORKER_SECRET",
  "R2_ACCESS_KEY_ID",
  "R2_SECRET_ACCESS_KEY",
  "R2_BUCKET_NAME",
] as const;

export function missingVideoWorkerSecrets(secrets: Record<string, string | undefined>): string[] {
  const missing: string[] = REQUIRED_VIDEO_WORKER_SECRETS.filter((name) => !secrets[name]?.trim());
  if (!secrets.R2_ACCOUNT_ID?.trim() && !secrets.R2_ENDPOINT?.trim()) missing.push("R2_ACCOUNT_ID or R2_ENDPOINT");
  return missing;
}

export function isVideoJobId(value: string): boolean {
  return VIDEO_JOB_ID_PATTERN.test(value);
}

/** Dispatch one owned video job through GitHub's workflow_dispatch API. */
export async function dispatchGitHubVideoJob(
  jobId: string,
  config: GitHubDispatchConfig,
  fetcher: typeof fetch = fetch,
): Promise<boolean> {
  const token = config.token?.trim();
  if (!token) return false;
  if (!isVideoJobId(jobId)) throw new Error("Cannot dispatch video worker: invalid job ID.");

  const repository = config.repository?.trim() || "Princecarthy3/StudyStation";
  const workflow = config.workflow?.trim() || "video-worker.yml";
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repository) || !/^[A-Za-z0-9_.-]+$/.test(workflow)) {
    throw new Error("GitHub Actions repository or workflow configuration is invalid.");
  }

  const response = await fetcher(
    `https://api.github.com/repos/${repository}/actions/workflows/${workflow}/dispatches`,
    {
      method: "POST",
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${token}`,
        "X-GitHub-Api-Version": "2022-11-28",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ ref: config.ref?.trim() || "main", inputs: { job_id: jobId } }),
      signal: AbortSignal.timeout(10_000),
    },
  );
  if (response.status === 204) return true;
  if (response.status === 401) {
    throw new Error("GitHub Actions authentication failed. Check GITHUB_ACTIONS_TOKEN and its repository access.");
  }
  if (response.status === 403 || response.status === 429) {
    throw new Error("GitHub Actions could not be triggered because of a permission or API rate limit. Check the repository token and Actions usage limits, then retry.");
  }
  throw new Error(`GitHub Actions workflow dispatch failed (HTTP ${response.status}). Check the repository, workflow name, token permissions, and Actions configuration.`);
}
