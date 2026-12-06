import {
  DeleteObjectCommand,
  GetObjectCommand,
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
let r2Client: S3Client | null = null;

export function getR2Client(): S3Client {
  const accountId = process.env.R2_ACCOUNT_ID?.trim();
  const endpoint = process.env.R2_ENDPOINT?.trim() ||
    (accountId ? `https://${accountId}.r2.cloudflarestorage.com` : "");
  const accessKeyId = process.env.R2_ACCESS_KEY_ID?.trim();
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY?.trim();
  if (!endpoint || !accessKeyId || !secretAccessKey) {
    throw new Error("R2 configuration is incomplete. Set R2_ACCOUNT_ID (or R2_ENDPOINT), R2_ACCESS_KEY_ID, and R2_SECRET_ACCESS_KEY.");
  }
  if (!r2Client) {
    r2Client = new S3Client({
      endpoint,
      region: process.env.R2_REGION?.trim() || "auto",
      credentials: { accessKeyId, secretAccessKey },
    });
  }
  return r2Client;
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
  await new Upload({
    client: getR2Client(),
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
  return getSignedUrl(
    getR2Client(),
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
  return getSignedUrl(
    getR2Client(),
    new HeadObjectCommand({ Bucket: getR2BucketName(), Key: validateR2ObjectKey(key) }),
    { expiresIn }
  );
}

export async function headR2Object(key: string) {
  return getR2Client().send(
    new HeadObjectCommand({ Bucket: getR2BucketName(), Key: validateR2ObjectKey(key) })
  );
}

export async function getR2ObjectStream(key: string) {
  const result = await getR2Client().send(
    new GetObjectCommand({ Bucket: getR2BucketName(), Key: validateR2ObjectKey(key) })
  );
  if (!result.Body) throw new Error("R2 returned an empty object body.");
  return { body: result.Body as Readable, contentLength: result.ContentLength };
}

export async function deleteR2Object(key: string): Promise<void> {
  await getR2Client().send(
    new DeleteObjectCommand({ Bucket: getR2BucketName(), Key: validateR2ObjectKey(key) })
  );
}
