# GitHub Actions video worker

StudyStation creates and authorizes the video-generation job in Supabase. The server then dispatches `video-worker.yml` with that job UUID. A GitHub-hosted Ubuntu runner builds `Dockerfile.video-worker`, starts one container for that job, and exits when rendering completes or fails. The existing worker performs the conditional queued-job claim, Remotion render, progress updates, storage upload, and completion/failure updates. Duplicate workflow runs for the same job share a concurrency group; distinct jobs can run in parallel up to the repository's GitHub Actions concurrency allowance. The container step has an 85-minute limit within a 90-minute job timeout. An always-run finalizer marks that run's still-active job failed after interruption; the worker also requeues stale interrupted claims at its next start. Renders are not automatically retried by the workflow.

New renders use private Cloudflare R2. Keep the existing `FILEBASE_*` settings in the app for playback of older Filebase objects. `VIDEO_STORAGE_PROVIDER=r2` is explicitly set for the runner. Supabase storage remains supported by the worker for deployments that intentionally use it.

## Configure StudyStation's server environment

Set these in the server-side Vercel environment (Production and Preview as appropriate), and restart/redeploy the app after changing them:

```dotenv
GITHUB_ACTIONS_TOKEN=github_fine_grained_token
GITHUB_REPOSITORY=Princecarthy3/StudyStation
GITHUB_VIDEO_WORKFLOW=video-worker.yml
```

Create a fine-grained personal access token at GitHub **Settings → Developer settings → Personal access tokens → Fine-grained tokens**. Restrict resource owner to `Princecarthy3`, repository access to `StudyStation`, and grant **Actions: Read and write**. No contents write permission is needed. Set an expiration and rotate the token when it expires. Do not use a classic token or expose this token through a `NEXT_PUBLIC_` variable.

The existing video creation route authenticates the StudyStation user, writes the job with that user's ID, and dispatches only the new job UUID. The worker only claims queued jobs, so replaying a workflow after the job was claimed/completed cannot generate a second video. If dispatch is unavailable, the API reports the error and marks the job failed.

## Configure repository Actions secrets

In `Princecarthy3/StudyStation`, open **Settings → Secrets and variables → Actions → New repository secret** and add:

- `SUPABASE_URL` (the project URL; mapped to `NEXT_PUBLIC_SUPABASE_URL` inside the worker container)
- `SUPABASE_SERVICE_ROLE_KEY` (the matching project's `service_role` JWT or `sb_secret_` key; an `anon`/publishable key cannot claim or update video jobs)
- `VIDEO_WORKER_SECRET` (a long random value; retained for compatibility with the worker API)
- `R2_ACCOUNT_ID`
- `R2_ACCESS_KEY_ID`
- `R2_SECRET_ACCESS_KEY`
- `R2_BUCKET_NAME`
- `R2_ENDPOINT` (optional if the worker can derive it from account ID)
- `R2_REGION` (usually `auto`)
- `GEMINI_API_KEY`
- `OPENROUTER_API_KEY`
- `DEEPSEEK_API_KEY`

The worker uses the configured AI provider integrations and narrator voice selection already stored in the job. At least one provider key needed by the existing lesson/TTS pipeline must be configured. Optional model/provider settings can be added as repository secrets and explicitly mapped into the workflow if required. Filebase keys are not needed to render new R2 videos; Filebase playback remains an app-side concern. Secrets are injected as container environment variables and are never workflow inputs or echoed to logs. The workflow fails early if required Supabase or R2 credentials are absent.

If a render reports that `SUPABASE_SERVICE_ROLE_KEY` has JWT role `anon`, replace that repository secret with the project's service-role key. The workflow validates JWT roles before starting the container; its interrupted-job finalizer skips calls using an invalid non-service key because that key cannot update Supabase.

For local development, keep credentials in the ignored `.env.local`. To exercise the worker locally, use `npm run worker:video:once -- --job=<queued-job-uuid>` with the same provider/storage environment; this does not dispatch GitHub Actions. The web app dispatches GitHub only when `GITHUB_ACTIONS_TOKEN` is configured.

## Manual test and logs

After adding secrets and enabling Actions, open **Actions → Video worker → Run workflow**. Select the branch containing the workflow. Enter a queued job UUID to render that job; leave `job_id` blank to claim and render at most one queued job. Invalid UUIDs are rejected. View build and render output in the resulting run's job log. Do not paste secrets into workflow inputs or log output.

For a failed render, inspect the Supabase row's `error_message` and the workflow log. A render failure sets the job to `failed`; the worker does not loop or retry indefinitely. A user can submit a new generation request. To manually retry the same job, requeue it only after reviewing the failure and confirming it has no active runner; then dispatch the workflow with that UUID. The atomic queued claim prevents two runs from claiming it simultaneously.

## Usage and cost

Runners are temporary and render one job per run. GitHub Actions enforces the repository/account's concurrent-run allowance; configure that allowance in GitHub if you need a lower cap. Each run stops after 90 minutes. Actions usage is subject to the repository/account plan. Private repositories have included monthly usage limits; usage beyond those limits can incur charges depending on plan and billing settings. This setup does not enable paid usage or upgrade the account. Review Actions usage and billing in GitHub before enabling the integration at scale.

## Disable

Remove `GITHUB_ACTIONS_TOKEN` from the server environment to stop app-triggered runs. On Vercel, new requests then fail with a clear worker-configuration error and are marked failed; re-enable by restoring the token. You can also disable the workflow in the repository's Actions settings. Neither action deletes existing videos or changes playback.
