import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  HeadObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { Upload } from "@aws-sdk/lib-storage";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import type { Readable } from "stream";

export const R2_PATH_PREFIX = "r2://";
export function getR2BucketName(): string {
  return process.env.R2_BUCKET_NAME?.trim() || "studystation-videos";
}

function normalizeR2Endpoint(rawEndpoint: string | undefined, accountId: string | undefined): string {
  const trimmed = rawEndpoint?.trim();
  if (trimmed) {
    try {
      return new URL(trimmed).origin;
    } catch {
      return trimmed.replace(/\/+$/, "");
    }
  }
  return accountId ? `https://${accountId}.r2.cloudflarestorage.com` : "";
}

function buildCandidateR2Endpoints(primaryEndpoint: string, accountId: string | undefined): string[] {
  const candidates: string[] = [primaryEndpoint];
  const hostMatch = primaryEndpoint.match(/^https:\/\/([a-z0-9-]+?)(?:\.(us|eu|fedramp))?\.r2\.cloudflarestorage\.com$/i);
  const resolvedAccountId = accountId || hostMatch?.[1];
  if (!resolvedAccountId) return candidates;

  const standardAndJurisdictional = [
    `https://${resolvedAccountId}.r2.cloudflarestorage.com`,
    `https://${resolvedAccountId}.us.r2.cloudflarestorage.com`,
    `https://${resolvedAccountId}.eu.r2.cloudflarestorage.com`,
  ];
  for (const ep of standardAndJurisdictional) {
    if (!candidates.includes(ep)) candidates.push(ep);
  }
  return candidates;
}

function isBucketNotFoundError(err: unknown): boolean {
  const e = err as {
    name?: string;
    Code?: string;
    message?: string;
    $metadata?: { httpStatusCode?: number };
  };
  return (
    e?.Code === "NoSuchBucket" ||
    e?.name === "NotFound" ||
    e?.name === "NoSuchBucket" ||
    e?.$metadata?.httpStatusCode === 404 ||
    Boolean(e?.message?.toLowerCase().includes("specified bucket does not exist"))
  );
}

let r2Client: S3Client | null = null;
let r2ClientCacheKey = "";
let resolvedR2ClientPromise: Promise<S3Client> | null = null;
let resolvedR2CacheKey = "";

function getR2Config() {
  const accountId = process.env.R2_ACCOUNT_ID?.trim();
  const endpoint = normalizeR2Endpoint(process.env.R2_ENDPOINT, accountId);
  const accessKeyId = process.env.R2_ACCESS_KEY_ID?.trim();
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY?.trim();
  const region = process.env.R2_REGION?.trim() || "auto";
  const bucket = getR2BucketName();
  if (!endpoint || !accessKeyId || !secretAccessKey) {
    throw new Error("R2 configuration is incomplete. Set R2_ACCOUNT_ID (or R2_ENDPOINT), R2_ACCESS_KEY_ID, and R2_SECRET_ACCESS_KEY.");
  }
  return { accountId, endpoint, accessKeyId, secretAccessKey, region, bucket };
}

function createS3ClientForEndpoint(endpoint: string, region: string, accessKeyId: string, secretAccessKey: string): S3Client {
  return new S3Client({
    endpoint,
    region,
    credentials: { accessKeyId, secretAccessKey },
  });
}

export function getR2Client(): S3Client {
  const { endpoint, accessKeyId, secretAccessKey, region, bucket } = getR2Config();
  const cacheKey = `${endpoint}|${region}|${bucket}|${accessKeyId}`;
  if (!r2Client || r2ClientCacheKey !== cacheKey) {
    r2Client = createS3ClientForEndpoint(endpoint, region, accessKeyId, secretAccessKey);
    r2ClientCacheKey = cacheKey;
  }
  return r2Client;
}

async function resolveR2Client(): Promise<S3Client> {
  const { accountId, endpoint, accessKeyId, secretAccessKey, region, bucket } = getR2Config();
  const cacheKey = `${endpoint}|${region}|${bucket}|${accessKeyId}`;
  if (resolvedR2ClientPromise && resolvedR2CacheKey === cacheKey) {
    return resolvedR2ClientPromise;
  }

  resolvedR2CacheKey = cacheKey;
  resolvedR2ClientPromise = (async () => {
    const candidates = buildCandidateR2Endpoints(endpoint, accountId);
    let lastNotFoundErr: unknown = null;

    for (const candidate of candidates) {
      const client = createS3ClientForEndpoint(candidate, region, accessKeyId, secretAccessKey);
      try {
        await client.send(new HeadBucketCommand({ Bucket: bucket }));
        if (candidate !== endpoint) {
          console.warn(
            `[R2] Bucket "${bucket}" was not found at ${endpoint}; resolved working endpoint ${candidate}.`
          );
        }
        r2Client = client;
        r2ClientCacheKey = cacheKey;
        return client;
      } catch (err) {
        if (isBucketNotFoundError(err)) {
          lastNotFoundErr = err;
          continue;
        }
        // For non-404 errors (transient network timeout, etc.), fall back to primary client on retry.
        resolvedR2ClientPromise = null;
        throw err;
      }
    }

    resolvedR2ClientPromise = null;
    const detail = lastNotFoundErr instanceof Error ? ` (${lastNotFoundErr.message})` : "";
    throw new Error(
      `R2 bucket "${bucket}" was not found at ${candidates.join(", ")}. Verify R2_BUCKET_NAME and R2_ENDPOINT jurisdiction${detail}.`
    );
  })();

  return resolvedR2ClientPromise;
}

export function validateR2ObjectKey(key: string): string {
  if (
    !key ||
    key.length > 1024 ||
    key.startsWith("/") ||
    key.includes("\\") ||
    /[\u0000-\u001f\u007f]/.test(key) ||
    key.split("/").some((part) => !part || part === "." || part === "..")
  ) {
    throw new Error("Invalid R2 object key.");
  }
  return key;
}

export function createR2StoragePath(key: string): string {
  return `${R2_PATH_PREFIX}${validateR2ObjectKey(key)}`;
}

export function isR2StoragePath(storagePath: string | null | undefined): boolean {
  return Boolean(storagePath?.startsWith(R2_PATH_PREFIX));
}

export function getR2ObjectKey(storagePath: string): string {
  if (!isR2StoragePath(storagePath)) throw new Error("Invalid R2 storage path.");
  return validateR2ObjectKey(storagePath.slice(R2_PATH_PREFIX.length));
}

export async function uploadR2Object({
  key,
  body,
  contentType = "video/mp4",
}: {
  key: string;
  body: Buffer | Uint8Array | Readable;
  contentType?: string;
}): Promise<void> {
  const client = await resolveR2Client();
  await new Upload({
    client,
    params: {
      Bucket: getR2BucketName(),
      Key: validateR2ObjectKey(key),
      Body: body,
      ContentType: contentType,
    },
    partSize: 16 * 1024 * 1024,
    queueSize: 2,
    leavePartsOnError: false,
  }).done();
}

export async function createR2DownloadUrl({
  key,
  download = false,
  filename,
  expiresIn = 300,
}: {
  key: string;
  download?: boolean;
  filename?: string;
  expiresIn?: number;
}): Promise<string> {
  const safeFilename = (filename || key.split("/").pop() || "video.mp4").replace(/["\\]/g, "_");
  const client = await resolveR2Client();
  return getSignedUrl(
    client,
    new GetObjectCommand({
      Bucket: getR2BucketName(),
      Key: validateR2ObjectKey(key),
      ResponseContentType: "video/mp4",
      ResponseContentDisposition: download ? `attachment; filename="${safeFilename}"` : "inline",
    }),
    { expiresIn }
  );
}

export async function createR2HeadUrl(key: string, expiresIn = 300): Promise<string> {
  const client = await resolveR2Client();
  return getSignedUrl(
    client,
    new HeadObjectCommand({ Bucket: getR2BucketName(), Key: validateR2ObjectKey(key) }),
    { expiresIn }
  );
}

export async function headR2Object(key: string) {
  const client = await resolveR2Client();
  return client.send(
    new HeadObjectCommand({ Bucket: getR2BucketName(), Key: validateR2ObjectKey(key) })
  );
}

export async function getR2ObjectStream(key: string) {
  const client = await resolveR2Client();
  const result = await client.send(
    new GetObjectCommand({ Bucket: getR2BucketName(), Key: validateR2ObjectKey(key) })
  );
  if (!result.Body) throw new Error("R2 returned an empty object body.");
  return { body: result.Body as Readable, contentLength: result.ContentLength };
}

export async function deleteR2Object(key: string): Promise<void> {
  const client = await resolveR2Client();
  await client.send(
    new DeleteObjectCommand({ Bucket: getR2BucketName(), Key: validateR2ObjectKey(key) })
  );
}
