import { GetObjectCommand } from "@aws-sdk/client-s3";
import { Upload } from "@aws-sdk/lib-storage";
import { createClient } from "@supabase/supabase-js";
import dotenv from "dotenv";
import { existsSync } from "fs";
import path from "path";

type MigrationRow = {
  id: string;
  user_id: string;
  video_storage_path: string;
  generation_status: string;
};

const envLocalPath = path.resolve(process.cwd(), ".env.local");
if (existsSync(envLocalPath)) dotenv.config({ path: envLocalPath, override: false });
const { getFilebaseClient, getFilebaseObjectKey, headFilebaseObject } = await import("@/lib/filebase");
const { createR2StoragePath, deleteR2Object, getR2BucketName, getR2Client, headR2Object } =
  await import("@/lib/r2");

function isMissingObject(error: unknown): boolean {
  const value = error as { name?: string; $metadata?: { httpStatusCode?: number } };
  return value?.$metadata?.httpStatusCode === 404 ||
    value?.name === "NoSuchKey" ||
    value?.name === "NotFound";
}

function getAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) {
    throw new Error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY before running the migration.");
  }
  return createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

async function migrateRow(admin: ReturnType<typeof getAdminClient>, row: MigrationRow) {
  const key = getFilebaseObjectKey(row.video_storage_path);
  const expectedKey = `${row.user_id}/videos/${row.id}.mp4`;
  if (key !== expectedKey) throw new Error("Filebase path does not match the expected user-scoped video key.");

  const original = await headFilebaseObject(key);
  if (typeof original.ContentLength !== "number") {
    throw new Error("Filebase did not return the object's content length.");
  }

  let targetExists = false;
  try {
    const target = await headR2Object(key);
    targetExists = true;
    if (target.ContentLength !== original.ContentLength) {
      throw new Error("An R2 object already exists at this key with a different content length.");
    }
    console.log(`SKIP COPY ${row.id}: matching R2 object already exists; updating the database path.`);
  } catch (error) {
    if (targetExists || !isMissingObject(error)) throw error;

    const result = await getFilebaseClient().send(
      new GetObjectCommand({ Bucket: process.env.FILEBASE_BUCKET?.trim() || "studystation-videos", Key: key })
    );
    if (!result.Body) throw new Error("Filebase returned an empty object body.");
    let uploaded = false;
    try {
      await new Upload({
        client: getR2Client(),
        params: {
          Bucket: getR2BucketName(),
          Key: key,
          Body: result.Body,
          ContentType: "video/mp4",
        },
        partSize: 16 * 1024 * 1024,
        queueSize: 2,
        leavePartsOnError: false,
      }).done();
      uploaded = true;

      const verified = await headR2Object(key);
      if (verified.ContentLength !== original.ContentLength) {
        await deleteR2Object(key).catch(() => undefined);
        throw new Error("R2 verification failed: content length differs from Filebase.");
      }
      console.log(`COPIED ${row.id}: ${original.ContentLength} bytes verified in R2.`);
    } catch (error) {
      if (uploaded) await deleteR2Object(key).catch(() => undefined);
      throw error;
    }
  }

  const nextPath = createR2StoragePath(key);
  const { data: updated, error } = await admin
    .from("video_generations")
    .update({ video_storage_path: nextPath, updated_at: new Date().toISOString() })
    .eq("id", row.id)
    .eq("user_id", row.user_id)
    .eq("generation_status", "completed")
    .eq("video_storage_path", row.video_storage_path)
    .select("id")
    .maybeSingle();

  if (error) throw new Error(`Database path update failed: ${error.message}`);
  if (!updated) {
    throw new Error("Database row changed before update; verified R2 object was kept so migration can resume safely.");
  }
  console.log(`MIGRATED ${row.id}; original Filebase object was retained.`);
}

async function main() {
  const args = new Set(process.argv.slice(2));
  if (args.has("--apply") && args.has("--dry-run")) {
    throw new Error("Choose either --dry-run or --apply, not both.");
  }
  const apply = args.has("--apply");
  if ([...args].some((arg) => arg !== "--apply" && arg !== "--dry-run")) {
    throw new Error("Usage: npm run migrate:videos:filebase-to-r2 -- [--dry-run|--apply]");
  }

  const admin = getAdminClient();
  let lastId = "";
  const pageSize = 500;
  let candidateCount = 0;
  let failedCount = 0;
  while (true) {
    let query = admin
      .from("video_generations")
      .select("id, user_id, video_storage_path, generation_status")
      .eq("generation_status", "completed")
      .like("video_storage_path", "filebase://%")
      .order("id", { ascending: true });
    if (lastId) query = query.gt("id", lastId);
    const { data, error } = await query.range(0, pageSize - 1);
    if (error) throw new Error(`Could not list Filebase videos: ${error.message}`);
    const rows = (data ?? []) as MigrationRow[];
    if (!rows.length) break;

    for (const row of rows) {
      candidateCount += 1;
      if (!apply) {
        console.log(`DRY RUN ${row.id}: ${row.video_storage_path} -> r2://${getFilebaseObjectKey(row.video_storage_path)}`);
        continue;
      }
      try {
        await migrateRow(admin, row);
      } catch (error) {
        failedCount += 1;
        console.error(`FAILED ${row.id}: ${error instanceof Error ? error.message : "Migration failed."}`);
      }
    }
    lastId = rows[rows.length - 1].id;
    if (rows.length < pageSize) break;
  }

  if (!apply) {
    console.log(`DRY RUN complete: ${candidateCount} completed Filebase video(s) would be checked. No storage or database records were changed.`);
  } else {
    console.log(`Migration complete: ${candidateCount} candidate(s), ${failedCount} failure(s). Filebase originals were not deleted.`);
    if (failedCount) process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "Migration failed.");
  process.exitCode = 1;
});
