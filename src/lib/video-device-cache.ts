"use client";

export type CachedVideoEntry = {
  id: string;
  videoBlob: Blob;
  thumbBlob?: Blob | null;
  byteLength: number;
  cachedAt: number;
};

export type CachedVideoMediaUrls = {
  id: string;
  videoUrl: string;
  thumbUrl: string | null;
  byteLength: number;
  cachedAt: number;
};

const DB_NAME = "studystation-video-device-cache";
const DB_VERSION = 1;
const STORE_NAME = "media";

function openVideoCacheDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined" || !("indexedDB" in window)) {
      reject(new Error("IndexedDB is not available in this browser."));
      return;
    }
    const req = window.indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("Could not open device video cache."));
  });
}

export async function getCachedVideoEntry(id: string): Promise<CachedVideoEntry | null> {
  try {
    const db = await openVideoCacheDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(id);
      req.onsuccess = () => {
        const entry = (req.result as CachedVideoEntry | undefined) ?? null;
        resolve(entry);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function putCachedVideoEntry(entry: CachedVideoEntry): Promise<void> {
  const db = await openVideoCacheDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    const store = tx.objectStore(STORE_NAME);
    const req = store.put(entry);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

export async function deleteCachedVideoEntry(id: string): Promise<void> {
  try {
    const db = await openVideoCacheDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      const req = store.delete(id);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {
    /* ignore */
  }
}

export async function clearAllCachedVideos(): Promise<void> {
  try {
    const db = await openVideoCacheDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      const req = store.clear();
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {
    /* ignore */
  }
}

export async function getDeviceVideoCacheStats(): Promise<{
  count: number;
  totalBytes: number;
  ids: string[];
}> {
  try {
    const db = await openVideoCacheDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const rows = (req.result as CachedVideoEntry[] | undefined) ?? [];
        const totalBytes = rows.reduce((sum, r) => sum + (r.byteLength || 0), 0);
        resolve({
          count: rows.length,
          totalBytes,
          ids: rows.map((r) => r.id),
        });
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return { count: 0, totalBytes: 0, ids: [] };
  }
}

/**
 * Downloads the rendered MP4 + optional thumbnail from the server temporary cache,
 * persists it inside this browser's IndexedDB device cache, and returns local Blob URLs.
 */
export async function syncVideoToDeviceCache(params: {
  id: string;
  mediaUrl: string;
  thumbUrl?: string | null;
  purgeServerTempAfterCache?: boolean;
}): Promise<CachedVideoMediaUrls | null> {
  const existing = await getCachedVideoEntry(params.id);
  if (existing && existing.videoBlob.size > 0) {
    const typedVideo =
      existing.videoBlob.type === "video/mp4"
        ? existing.videoBlob
        : new Blob([existing.videoBlob], { type: "video/mp4" });
    const typedThumb = existing.thumbBlob
      ? existing.thumbBlob.type === "image/png"
        ? existing.thumbBlob
        : new Blob([existing.thumbBlob], { type: "image/png" })
      : null;
    return {
      id: existing.id,
      videoUrl: URL.createObjectURL(typedVideo),
      thumbUrl: typedThumb ? URL.createObjectURL(typedThumb) : null,
      byteLength: existing.byteLength,
      cachedAt: existing.cachedAt,
    };
  }

  const [mp4Res, thumbRes] = await Promise.all([
    fetch(params.mediaUrl, { cache: "no-store" }),
    params.thumbUrl ? fetch(params.thumbUrl, { cache: "no-store" }).catch(() => null) : Promise.resolve(null),
  ]);

  if (!mp4Res.ok) {
    return null;
  }

  const rawVideoBlob = await mp4Res.blob();
  if (!rawVideoBlob || rawVideoBlob.size === 0) {
    return null;
  }
  const videoBlob = new Blob([rawVideoBlob], { type: "video/mp4" });

  const rawThumbBlob = thumbRes && thumbRes.ok ? await thumbRes.blob().catch(() => null) : null;
  const thumbBlob = rawThumbBlob && rawThumbBlob.size > 0 ? new Blob([rawThumbBlob], { type: "image/png" }) : null;
  const byteLength = videoBlob.size + (thumbBlob?.size ?? 0);
  const cachedAt = Date.now();

  await putCachedVideoEntry({
    id: params.id,
    videoBlob,
    thumbBlob,
    byteLength,
    cachedAt,
  });

  if (params.purgeServerTempAfterCache === true) {
    void fetch(`/api/video-studio/${params.id}/media`, { method: "DELETE" }).catch(() => undefined);
  }

  return {
    id: params.id,
    videoUrl: URL.createObjectURL(videoBlob),
    thumbUrl: thumbBlob ? URL.createObjectURL(thumbBlob) : null,
    byteLength,
    cachedAt,
  };
}
