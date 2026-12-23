import { SCHEMA } from "./schema";

export type Row = Record<string, any>;
export type Statement = [text: string, params?: unknown[]];

export interface Db {
  query(text: string, params?: unknown[]): Promise<Row[]>;
  /** Chạy các câu lệnh nối tiếp trong một transaction, trả kết quả của từng câu. */
  tx(statements: Statement[]): Promise<Row[][]>;
}

export const databaseUrl = () => process.env.DATABASE_URL || process.env.POSTGRES_URL;

/** Chạy trên máy mà không có DB thật: dùng Postgres nhúng, dữ liệu nằm trong .data/. */
export const isLocalMode = () => process.env.NODE_ENV !== "production" && !databaseUrl();

export const isConfigured = () => !!databaseUrl() || isLocalMode();

export async function connectNeon(url: string): Promise<Db> {
  const { neon } = await import("@neondatabase/serverless");
  const sql = neon(url);
  return {
    query: (text, params = []) => sql.query(text, params),
    // Read committed: câu lệnh sau khóa phải thấy dữ liệu mà người giữ khóa trước vừa ghi.
    tx: (list) =>
      sql.transaction(
        list.map(([text, params = []]) => sql.query(text, params)),
        { isolationLevel: "ReadCommitted" },
      ),
  };
}

export async function connectLocal(dir?: string): Promise<Db> {
  const { PGlite } = await import("@electric-sql/pglite");
  if (dir) (await import("node:fs")).mkdirSync(dir, { recursive: true });
  const pg = new PGlite(dir);
  return {
    query: async (text, params = []) => (await pg.query<Row>(text, params)).rows,
    tx: (list) =>
      pg.transaction(async (t) => {
        const out: Row[][] = [];
        for (const [text, params = []] of list) out.push((await t.query<Row>(text, params)).rows);
        return out;
      }),
  };
}

export async function migrate(db: Db) {
  await db.tx(SCHEMA.map((s) => [s]));
  return db;
}

// Giữ trên globalThis để hot reload không mở thêm kết nối.
const store = globalThis as { __communityDb?: Promise<Db> };

export function getDb(): Promise<Db> {
  store.__communityDb ??= (async () => {
    const url = databaseUrl();
    if (url) return migrate(await connectNeon(url));
    if (process.env.NODE_ENV !== "production") return migrate(await connectLocal(".data/pglite"));
    throw new Error("Cộng đồng: thiếu DATABASE_URL");
  })().catch((e) => {
    store.__communityDb = undefined; // lần sau thử lại
    throw e;
  });
  return store.__communityDb;
}
