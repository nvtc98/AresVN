import { isLocalMode } from "./db";

export interface Storage {
  put(name: string, data: Buffer): Promise<string>;
  del(urls: string[]): Promise<void>;
}

const PREFIX = "community/";

const blob: Storage = {
  async put(name, data) {
    const { put } = await import("@vercel/blob");
    const r = await put(PREFIX + name, data, {
      access: "public",
      contentType: "image/webp",
      cacheControlMaxAge: 60 * 60 * 24 * 365,
      addRandomSuffix: true,
    });
    return r.url;
  },
  async del(urls) {
    const { del } = await import("@vercel/blob");
    await del(urls);
  },
};

// Chỉ khi chạy trên máy: để trong public/ cho next dev phục vụ luôn (đã gitignore).
const LOCAL_DIR = "public/uploads-dev";
const local: Storage = {
  async put(name, data) {
    const fs = await import("node:fs/promises");
    await fs.mkdir(LOCAL_DIR, { recursive: true });
    await fs.writeFile(`${LOCAL_DIR}/${name}`, data);
    return `/uploads-dev/${name}`;
  },
  async del(urls) {
    const fs = await import("node:fs/promises");
    await Promise.all(urls.map((u) => fs.rm(`public${u}`, { force: true })));
  },
};

export function getStorage(): Storage | null {
  if (isLocalMode()) return local;
  return process.env.BLOB_STORE_ID || process.env.BLOB_READ_WRITE_TOKEN ? blob : null;
}
