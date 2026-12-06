# Video worker and R2 storage

## Cloudflare setup

1. In Cloudflare, open **R2 Object Storage** and create a private bucket named `studystation-videos` (or choose another bucket and set `R2_BUCKET_NAME`). Do not enable public access or a public bucket policy.
2. Create an R2 S3 API token with object read/write access scoped to this bucket. Keep the generated access key ID and secret private. The account ID is shown in the R2 overview. The standard S3 endpoint is `https://<ACCOUNT_ID>.r2.cloudflarestorage.com`; the app constructs this unless `R2_ENDPOINT` is explicitly set.
3. Keep Filebase credentials during the migration period. The app uses each record's saved `r2://` or `filebase://` path to select its storage provider, so changing the default does not change where existing videos are read.

Cloudflare documents the S3 endpoint, `auto` region, and presigned URL flow in its [R2 S3 API guide](https://developers.cloudflare.com/r2/get-started/s3/) and [presigned URL guide](https://developers.cloudflare.com/r2/api/s3/presigned-urls/). R2's multipart upload guidance recommends multipart for video and other large objects: [upload objects](https://developers.cloudflare.com/r2/objects/upload-objects/).

## Local development

Put server-only credentials in `.env.local` (ignored by Git):

```env
R2_ACCOUNT_ID=...
R2_ACCESS_KEY_ID=...
R2_SECRET_ACCESS_KEY=...
R2_BUCKET_NAME=studystation-videos
R2_REGION=auto
VIDEO_STORAGE_PROVIDER=r2
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SERVICE_ROLE_KEY=...
```

`R2_ENDPOINT` is optional. Set it only when using a custom S3-compatible R2 endpoint. Filebase settings can remain configured while old records and the migration script need them. `VIDEO_STORAGE_PROVIDER` accepts `r2`, `filebase`, `supabase`, and `device-cache`. If it is unset, the legacy `VIDEO_STORAGE_MODE` is honored; otherwise new uploads default to R2. Run the worker with `npm run worker:video` or let local development auto-spawn it.

## Vercel

Add `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, and `R2_REGION` as server environment variables. Set `VIDEO_STORAGE_PROVIDER=r2`. Do not prefix any R2 credential with `NEXT_PUBLIC_`. Set Supabase server variables as before. Retain Filebase settings until all old Filebase rows have migrated and you no longer need to serve or delete them.

## Cloud Run worker

Build `Dockerfile.video-worker`. Configure the same R2 credentials and `VIDEO_STORAGE_PROVIDER=r2` as server-side environment variables/secrets in the Job, along with `NEXT_PUBLIC_SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`. Keep the bucket private. Filebase credentials are optional for rendering new R2 videos, but needed if the worker must process legacy Filebase content. Cloud Run has not been deployed or configured by this project change.

## Migrate existing Filebase videos

The migration is opt-in and never deletes original Filebase objects. Make sure `.env.local` has Supabase service-role settings, Filebase credentials, and R2 credentials. First inspect candidates with a dry run:

```powershell
npm run migrate:videos:filebase-to-r2 -- --dry-run
```

Then perform the copy and conditional database path update:

```powershell
npm run migrate:videos:filebase-to-r2 -- --apply
```

The script streams each Filebase object into a multipart R2 upload, compares source and destination content lengths, then updates only the still-completed row whose path still matches the original. It logs skipped, migrated, and failed record IDs. If interrupted, run it again: matching R2 copies are reused and their database rows can be updated. Conflicting R2 objects with a different size are left untouched and reported as failures. Do not run `--apply` until you have reviewed the dry-run list and tested R2 access.

Verify migrated objects in the R2 dashboard or by running the migration again; matching objects are reported as present and the database paths no longer appear among Filebase candidates. The application also checks R2 metadata before migration updates rows.

## Rollback

Set `VIDEO_STORAGE_PROVIDER=filebase` to send new worker uploads to Filebase again, and ensure Filebase credentials are configured. This does not rewrite or relocate records: videos already marked `r2://` continue to play and download from R2. Keep R2 credentials configured until no `r2://` records remain or you have separately copied them back. Never delete Filebase originals until you have verified every migrated video and established your own backup policy.
