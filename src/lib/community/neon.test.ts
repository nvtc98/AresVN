import { PGlite } from "@electric-sql/pglite";
import { neonConfig } from "@neondatabase/serverless";
import { afterAll, expect, it } from "vitest";
import { connectNeon, migrate } from "./db";
import { readSession, signIn } from "./session";
import { addComment, createPost, listPosts } from "./store";

// Driver Neon thật, nối vào Postgres nhúng qua một máy chủ giả nói đúng giao thức HTTP của Neon.
// Nhờ vậy câu SQL và cách đọc kiểu dữ liệu trên đường production cũng được kiểm tra.
const saved = neonConfig.fetchFunction;
afterAll(() => { neonConfig.fetchFunction = saved; });

it("chạy trọn luồng qua driver Neon", async () => {
  const pg = new PGlite();
  const raw = new Proxy({}, { get: () => (v: string) => v }) as Record<number, (v: string) => string>;
  const levels: unknown[] = [];
  const run = async (c: Pick<PGlite, "query">, q: { query: string; params: unknown[] }) => {
    const r = await c.query(q.query, q.params, { rowMode: "array", parsers: raw });
    return { command: "", rowCount: r.rows.length, rowAsArray: true, fields: r.fields, rows: r.rows };
  };
  neonConfig.fetchFunction = async (_u: string, init: { body: string; headers: Record<string, string> }) => {
    const body = JSON.parse(init.body);
    if (!body.queries) return Response.json(await run(pg, body));
    levels.push(init.headers["Neon-Batch-Isolation-Level"]);
    return Response.json({
      results: await pg.transaction(async (t) => {
        const out = [];
        for (const q of body.queries) out.push(await run(t as unknown as PGlite, q));
        return out;
      }),
    });
  };
  const db = await migrate(await connectNeon("postgresql://u:p@ep-test.neon.tech/db"));
  const v = (await readSession(db, await signIn(db, { provider: "steam", id: "1", name: "an", avatar: null })))!;
  expect(v).toMatchObject({ name: "an", via: "steam", banned: false, admin: false });
  const storage = { put: async (n: string) => n, del: async () => {} };
  const p = await createPost(db, storage, v, { text: "ê @Hyle", images: [{ data: Buffer.alloc(9), w: 16, h: 9 }] });
  expect(p).toMatchObject({ state: "live", images: [{ w: 16, h: 9 }], reactions: {}, seq: 1 });
  const q = await createPost(db, storage, v, { text: "chữ", images: [] });
  await addComment(db, v, q.id, "hi");
  const page = await listPosts(db, null);
  expect(page).toMatchObject({ next: null, posts: [{ text: "chữ", commentCount: 1, comments: [{ text: "hi" }] }, { text: "ê @Hyle" }] });
  expect(Math.abs(page.posts[0].at - Date.now())).toBeLessThan(60000);
  expect(new Set(levels)).toEqual(new Set(["ReadCommitted"]));
}, 30000);
