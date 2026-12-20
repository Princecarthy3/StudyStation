import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import {
  dispatchGitHubVideoJob,
  missingVideoWorkerSecrets,
} from "../src/lib/github-video-worker-dispatch";
import {
  canDispatchVideoJob,
  claimQueuedVideoJob,
  finalizeVideoArtifacts,
  markVideoJobFailed,
} from "../src/lib/video-worker-finalization";

const jobId = "6ba7b810-9dad-41d1-80b4-00c04fd430c8";
const config = { token: "test-token", repository: "Princecarthy3/StudyStation", workflow: "video-worker.yml" };

function mockResponse(status: number): Response {
  return { status, ok: status >= 200 && status < 300 } as unknown as Response;
}

test("successful workflow dispatch passes the job ID and keeps token server-side", async () => {
  let capturedUrl = "";
  let capturedInit: RequestInit | undefined;
  const dispatched = await dispatchGitHubVideoJob(jobId, config, async (input, init) => {
    capturedUrl = String(input);
    capturedInit = init;
    return mockResponse(204);
  });
  assert.equal(dispatched, true);
  assert.match(capturedUrl, /repos\/Princecarthy3\/StudyStation\/actions\/workflows\/video-worker\.yml\/dispatches$/);
  assert.equal((capturedInit?.headers as Record<string, string>).Authorization, "Bearer test-token");
  assert.deepEqual(JSON.parse(String(capturedInit?.body)), { ref: "main", inputs: { job_id: jobId } });
  assert.equal(JSON.stringify(capturedInit?.body).includes("test-token"), false);
});

test("missing GitHub token does not make a request", async () => {
  let called = false;
  assert.equal(await dispatchGitHubVideoJob(jobId, {}, async () => { called = true; return mockResponse(204); }), false);
  assert.equal(called, false);
});

test("invalid job ID is rejected before the GitHub API call", async () => {
  let called = false;
  await assert.rejects(dispatchGitHubVideoJob("not-a-uuid", config, async () => { called = true; return mockResponse(204); }), /invalid job ID/i);
  assert.equal(called, false);
});

test("dispatch is authorized only for the owning StudyStation user", () => {
  assert.equal(canDispatchVideoJob("user-a", "user-a"), true);
  assert.equal(canDispatchVideoJob("user-a", "user-b"), false);
});

test("GitHub authentication failures return a safe actionable error", async () => {
  await assert.rejects(dispatchGitHubVideoJob(jobId, config, async () => mockResponse(401)), /authentication failed/i);
});

test("GitHub API rate limiting is reported clearly", async () => {
  await assert.rejects(dispatchGitHubVideoJob(jobId, config, async () => mockResponse(429)), /rate limit/i);
});

test("GitHub server errors preserve the HTTP status without response secrets", async () => {
  await assert.rejects(dispatchGitHubVideoJob(jobId, config, async () => mockResponse(500)), /HTTP 500/);
});

test("duplicate dispatch attempts can only claim a queued job once", async () => {
  let status = "queued";
  const claim = () => claimQueuedVideoJob({
    findQueued: async () => status === "queued" ? { id: jobId } : null,
    claimIfQueued: async (id) => {
      if (status !== "queued" || id !== jobId) return null;
      status = "preparing_scenes";
      return { id };
    },
  });
  const claims = await Promise.all([claim(), claim()]);
  assert.equal(claims.filter(Boolean).length, 1);
  assert.equal(status, "preparing_scenes");
});

test("successful R2 upload and Supabase completion update run in order", async () => {
  const calls: string[] = [];
  await finalizeVideoArtifacts({
    uploadVideo: async () => { calls.push("r2-upload"); },
    uploadThumbnail: async () => { calls.push("thumbnail-upload"); },
    markCompleted: async () => { calls.push("supabase-completed"); },
    cleanupVideo: async () => { calls.push("r2-cleanup"); },
  });
  assert.deepEqual(calls, ["r2-upload", "thumbnail-upload", "supabase-completed"]);
});

test("Supabase completion failure cleans up the uploaded R2 object", async () => {
  const calls: string[] = [];
  await assert.rejects(finalizeVideoArtifacts({
    uploadVideo: async () => { calls.push("r2-upload"); },
    uploadThumbnail: async () => { calls.push("thumbnail-upload"); },
    markCompleted: async () => { calls.push("supabase-update"); throw new Error("database unavailable"); },
    cleanupVideo: async () => { calls.push("r2-delete"); },
  }), /database unavailable/);
  assert.deepEqual(calls, ["r2-upload", "thumbnail-upload", "supabase-update", "r2-delete"]);
});

test("failed worker execution records a bounded useful error", async () => {
  let recorded = "";
  const message = await markVideoJobFailed(new Error("render failed"), async (error) => { recorded = error; });
  assert.equal(message, "render failed");
  assert.equal(recorded, "render failed");
});

test("missing required Actions secrets are identified without exposing values", () => {
  const missing = missingVideoWorkerSecrets({ SUPABASE_URL: "https://example.supabase.co" });
  assert.deepEqual(missing, [
    "SUPABASE_SERVICE_ROLE_KEY", "VIDEO_WORKER_SECRET", "R2_ACCESS_KEY_ID",
    "R2_SECRET_ACCESS_KEY", "R2_BUCKET_NAME", "R2_ACCOUNT_ID or R2_ENDPOINT",
  ]);
  assert.equal(missing.join(" ").includes("example.supabase.co"), false);
});

test("workflow restricts checkout permissions, validates input, and does not echo secrets", async () => {
  const workflow = await readFile(new URL("../.github/workflows/video-worker.yml", import.meta.url), "utf8");
  assert.match(workflow, /permissions:\s+contents:\s+read/);
  assert.match(workflow, /Dockerfile\.video-worker/);
  assert.match(workflow, /VIDEO_JOB_ID[\s\S]*UUID/);
  assert.match(workflow, /video-worker-\$\{\{ inputs\.job_id/);
  assert.match(workflow, /SUPABASE_KEY_ROLE[\s\S]*service_role/);
  assert.match(workflow, /Skipping interrupted-job cleanup/);
  assert.doesNotMatch(workflow, /echo\s+\$\{?(SUPABASE|R2|GEMINI|OPENROUTER|DEEPSEEK|VIDEO_WORKER)/i);
});

test("dispatch credentials and repository/workflow inputs are server-side constants", async () => {
  const server = await readFile(new URL("../src/lib/video-studio-server.ts", import.meta.url), "utf8");
  const route = await readFile(new URL("../src/app/api/video-studio/route.ts", import.meta.url), "utf8");
  assert.match(server, /GITHUB_ACTIONS_TOKEN/);
  assert.match(route, /canDispatchVideoJob\(\(queuedRow as VideoGenerationRow\)\.user_id, user\.id\)/);
  assert.match(route, /await dispatchVideoRenderJob\(jobId\)/);
  assert.doesNotMatch(route, /GITHUB_ACTIONS_TOKEN|GITHUB_REPOSITORY|GITHUB_VIDEO_WORKFLOW/);
});
