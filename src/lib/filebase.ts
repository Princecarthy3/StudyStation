
import {
    S3Client,
    PutObjectCommand,
    DeleteObjectCommand,
    HeadObjectCommand,
    GetObjectCommand,
} from "@aws-sdk/client-s3";

import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

const FILEBASE_ENDPOINT =
    process.env.FILEBASE_ENDPOINT || "https://s3.filebase.io";

const FILEBASE_REGION =
    process.env.FILEBASE_REGION || "auto";

export const FILEBASE_BUCKET =
    process.env.FILEBASE_BUCKET || "studystation-videos";

let filebaseClient: S3Client | null = null;

export function getFilebaseClient(): S3Client {
    const accessKeyId = process.env.FILEBASE_ACCESS_KEY_ID;
    const secretAccessKey = process.env.FILEBASE_SECRET_ACCESS_KEY;

    if (!accessKeyId || !secretAccessKey) {
        throw new Error(
            "Filebase credentials are missing. Check FILEBASE_ACCESS_KEY_ID and FILEBASE_SECRET_ACCESS_KEY."
        );
    }

    if (!filebaseClient) {
        filebaseClient = new S3Client({
            endpoint: FILEBASE_ENDPOINT,
            region: FILEBASE_REGION,
            credentials: {
                accessKeyId,
                secretAccessKey,
            },
        });
    }

    return filebaseClient;
}

/**
 * Filebase paths are stored in the database with this prefix
 * so they can be distinguished from legacy Supabase paths.
 */
export const FILEBASE_PATH_PREFIX = "filebase://";

export function createFilebaseStoragePath(key: string): string {
    return `${FILEBASE_PATH_PREFIX}${key}`;
}

export function isFilebaseStoragePath(
    storagePath: string | null | undefined
): boolean {
    return Boolean(
        storagePath && storagePath.startsWith(FILEBASE_PATH_PREFIX)
    );
}

export function getFilebaseObjectKey(storagePath: string): string {
    if (!isFilebaseStoragePath(storagePath)) {
        throw new Error("Invalid Filebase storage path.");
    }

    const key = storagePath.slice(FILEBASE_PATH_PREFIX.length);

    if (
        !key ||
        key.startsWith("/") ||
        key.split("/").some((part) => part === "..")
    ) {
        throw new Error("Invalid Filebase object key.");
    }

    return key;
}

/**
 * Upload a generated MP4 or other object to the private Filebase bucket.
 */
export async function uploadFilebaseObject({
    key,
    body,
    contentType,
}: {
    key: string;
    body: Buffer | Uint8Array;
    contentType: string;
}): Promise<void> {
    await getFilebaseClient().send(
        new PutObjectCommand({
            Bucket: FILEBASE_BUCKET,
            Key: key,
            Body: body,
            ContentLength: body.length,
            ContentType: contentType,
        })
    );
}

/**
 * Generate a short-lived URL for private playback or downloading.
 */
export async function createFilebaseDownloadUrl({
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
    const safeFilename = (filename || key.split("/").pop() || "video.mp4").replace(/["\\]/g, "_") ||
        "video.mp4";

    const command = new GetObjectCommand({
        Bucket: FILEBASE_BUCKET,
        Key: key,
        ResponseContentType: "video/mp4",
        ResponseContentDisposition: download
            ? `attachment; filename="${safeFilename}"`
            : "inline",
    });

    return getSignedUrl(getFilebaseClient(), command, {
        expiresIn,
    });
}

export async function createFilebaseHeadUrl(
    key: string,
    { download = false, filename, expiresIn = 300 }: { download?: boolean; filename?: string; expiresIn?: number } = {}
): Promise<string> {
    return getSignedUrl(getFilebaseClient(), new HeadObjectCommand({
        Bucket: FILEBASE_BUCKET,
        Key: key,
        ...(download ? { ResponseContentDisposition: `attachment; filename="${(filename || "video.mp4").replace(/["\\]/g, "_")}"` } : {}),
    }), { expiresIn });
}

/**
 * Check whether an object exists and retrieve its metadata.
 */
export async function headFilebaseObject(key: string) {
    return getFilebaseClient().send(
        new HeadObjectCommand({
            Bucket: FILEBASE_BUCKET,
            Key: key,
        })
    );
}

/**
 * Delete an object from Filebase.
 */
export async function deleteFilebaseObject(key: string): Promise<void> {
    await getFilebaseClient().send(
        new DeleteObjectCommand({
            Bucket: FILEBASE_BUCKET,
            Key: key,
        })
    );
}
