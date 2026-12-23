import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { connectLocal, type Db, migrate } from "./db";
import { signInGuest } from "./guest";
import { ipActor, readSession, signIn, type Viewer } from "./session";
import type { Storage } from "./storage";
import {
  addComment, approve, createPost, deleteComment, deletePost, getPost, listPosts, listQueue,
  type ReadyImage, report, setBanned, setReaction,
} from "./store";
import { splitTags } from "./types";

let db: Db;
let n = 0;
const files = new Set<string>();
const storage: Storage = {
  put: async (name) => { files.add(name); return name; },
  del: async (urls) => urls.forEach((u) => files.delete(u)),
};
const img = (bytes = 10): ReadyImage => ({ data: Buffer.alloc(bytes), w: 16, h: 9 });
const imgs = (k: number) => Array.from({ length: k }, () => img());

async function user(name = "khach"): Promise<Viewer> {
  const id = String(1000 + n++);
  return (await readSession(db, await signIn(db, { provider: "discord", id, name, avatar: null })))!;
}
async function guest(ip = "1.2.3.4", name = "khách qua đường") {
  return (await readSession(db, await signInGuest(db, name, ip), ip))!;
}
async function admin() {
  const id = String(1000 + n++);
  vi.stubEnv("COMMUNITY_ADMINS", `discord:${id}`);
  return (await readSession(db, await signIn(db, { provider: "discord", id, name: "sep", avatar: null })))!;
}
const say = (v: Viewer, text: string, images: ReadyImage[] = []) => createPost(db, storage, v, { text, images });

beforeAll(async () => { db = await migrate(await connectLocal()); }, 30000);
beforeEach(async () => {
  await db.query(`truncate users, accounts, sessions, posts, post_images, hits, comments, reactions, reports cascade`);
  files.clear();
});
afterEach(() => vi.unstubAllEnvs());

describe("đăng bài", () => {
  it("bài chữ lên ngay, khách chưa đăng nhập đọc được và không thấy id người đăng", async () => {
    const p = await say(await user("an"), "  xin chào <b>cả nhà</b>\u202e  ");
    expect(p).toMatchObject({ text: "xin chào <b>cả nhà</b>", state: "live", own: true });
    const seen = (await listPosts(db, null)).posts[0];
    expect(seen).toMatchObject({ id: p.id, own: false, author: { name: "an", player: null, via: "discord" } });
    expect(seen.author).not.toHaveProperty("id");
  });

  it("từ chối bài trống, quá dài, quá 4 hình", async () => {
    const u = await user();
    await expect(say(u, "  ")).rejects.toMatchObject({ status: 400 });
    await expect(say(u, "a".repeat(1001))).rejects.toMatchObject({ status: 400 });
    await expect(say(u, "x", imgs(5))).rejects.toMatchObject({ status: 400 });
  });

  it("gửi 8 bài cùng lúc cũng chỉ lên 5", async () => {
    const u = await user();
    const r = await Promise.allSettled(Array.from({ length: 8 }, (_, i) => say(u, `bài ${i}`)));
    expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(5);
    expect(r.find((x) => x.status === "rejected")).toMatchObject({ reason: { status: 429 } });
  });

  it("phân trang không trùng, không sót", async () => {
    const u = await user();
    for (let i = 0; i < 20; i++)
      await db.query(`insert into posts (id, user_id, body) values ($1, $2, 'x')`, [`p${i}`, u.id]);
    const a = await listPosts(db, null);
    const b = await listPosts(db, null, { before: a.next! });
    expect([a.posts.length, b.posts.length, b.next]).toEqual([15, 5, null]);
    expect(new Set([...a.posts, ...b.posts].map((p) => p.id)).size).toBe(20);
  });
});

describe("hình", () => {
  it("người lạ đăng hình thì chờ duyệt; duyệt rồi lần sau lên ngay", async () => {
    const [u, a] = [await user(), await admin()];
    const p = await say(u, "hình", imgs(2));
    expect(p.state).toBe("pending");
    expect((await listPosts(db, null)).posts).toHaveLength(0);
    expect(await getPost(db, await user(), p.id)).toBeNull();
    expect((await listPosts(db, u)).posts).toHaveLength(1);
    expect((await listQueue(db, a)).posts.map((x) => x.id)).toEqual([p.id]);
    await approve(db, a, "post", p.id);
    expect((await listPosts(db, null)).posts[0].images).toHaveLength(2);
    expect((await say(u, "nữa", imgs(1))).state).toBe("live");
  });

  it("thành viên đội đăng hình lên ngay", async () => {
    vi.stubEnv("COMMUNITY_MEMBERS", `discord:${1000 + n}=h1enle`);
    const m = await user("tên gì cũng được");
    expect(m.player).toBe("h1enle");
    expect((await say(m, "", imgs(1))).state).toBe("live");
  });

  it("xóa bài không trả lại lượt hình trong ngày", async () => {
    const u = await user();
    for (const k of [4, 4]) {
      const p = await say(u, "x", imgs(k));
      await deletePost(db, storage, u, p.id);
    }
    expect(files.size).toBe(0);
    await expect(say(u, "x", imgs(3))).rejects.toMatchObject({ status: 429, message: expect.stringContaining("10 hình") });
    expect((await say(u, "x", imgs(2))).images).toHaveLength(2);
  });

  it("toàn site 50 hình mỗi ngày, chữ vẫn đăng được", async () => {
    await db.query(`insert into hits (actor, kind) select 'ai đó', 'image' from generate_series(1, 48)`);
    const u = await user();
    await expect(say(u, "x", imgs(3))).rejects.toMatchObject({ status: 429, message: expect.stringContaining("Hôm nay") });
    expect(files.size).toBe(0);
    await say(u, "chỉ chữ");
  });

  it("kho đầy thì ngừng nhận hình", async () => {
    const u = await user();
    const p = await say(u, "x", imgs(1));
    await db.query(`update post_images set bytes = 800 * 1024 * 1024 where post_id = $1`, [p.id]);
    await expect(say(u, "x", imgs(1))).rejects.toMatchObject({ message: expect.stringContaining("Kho hình") });
  });

  it("tải hình lỗi giữa chừng: không có bài dở, hình đã tải được dọn", async () => {
    const u = await user();
    let k = 0;
    const flaky: Storage = { ...storage, put: async (x) => { if (k++ === 1) throw new Error("mạng"); return storage.put(x, Buffer.alloc(0)); } };
    await expect(createPost(db, flaky, u, { text: "x", images: imgs(3) })).rejects.toThrow("mạng");
    expect(files.size).toBe(0);
    expect((await listPosts(db, u)).posts).toHaveLength(0);
  });
});

describe("quyền", () => {
  it("chỉ chủ bài hoặc admin xóa được", async () => {
    const [u, other, a] = [await user(), await user(), await admin()];
    const [p, q] = [await say(u, "1"), await say(u, "2")];
    await expect(deletePost(db, storage, other, p.id)).rejects.toMatchObject({ status: 404 });
    await deletePost(db, storage, u, p.id);
    await deletePost(db, storage, a, q.id);
    expect((await listPosts(db, u)).posts).toHaveLength(0);
  });

  it("chỉ chủ bình luận hoặc admin xóa được", async () => {
    const [u, other] = [await user(), await user()];
    const p = await say(u, "1");
    const c = await addComment(db, other, p.id, "hi");
    await expect(deleteComment(db, u, c.id)).rejects.toMatchObject({ status: 404 });
    await deleteComment(db, other, c.id);
    expect((await getPost(db, null, p.id))!.commentCount).toBe(0);
  });

  it("người thường không dùng được công cụ admin", async () => {
    const u = await user("sep");
    for (const f of [() => listQueue(db, u), () => approve(db, u, "post", "x"), () => setBanned(db, u, "x", true)])
      await expect(f()).rejects.toMatchObject({ status: 403 });
  });

  it("khóa có hiệu lực ngay cả với phiên đang mở; không khóa được admin", async () => {
    const [u, a] = [await user(), await admin()];
    await setBanned(db, a, u.id, true);
    await expect(say(u, "x")).rejects.toBeTruthy();
    await setBanned(db, a, u.id, false);
    await say(u, "x");
    await expect(setBanned(db, a, a.id, true)).rejects.toMatchObject({ status: 400 });
  });
});

describe("cảm xúc, bình luận, báo cáo", () => {
  it("mỗi người một cảm xúc, đổi và bỏ được", async () => {
    const [u, w] = [await user(), await user()];
    const p = await say(u, "x");
    await setReaction(db, u, p.id, "GG");
    await setReaction(db, w, p.id, "GG");
    await setReaction(db, w, p.id, "AFK");
    expect(await getPost(db, w, p.id)).toMatchObject({ reactions: { GG: 1, AFK: 1 }, mine: "AFK" });
    await setReaction(db, w, p.id, null);
    expect(await getPost(db, w, p.id)).toMatchObject({ reactions: { GG: 1 }, mine: null });
    await expect(setReaction(db, u, p.id, "hack")).rejects.toMatchObject({ status: 400 });
  });

  it("không bình luận hay thả cảm xúc vào bài đang chờ duyệt", async () => {
    const [u, w] = [await user(), await user()];
    const p = await say(u, "x", imgs(1));
    await expect(addComment(db, w, p.id, "hi")).rejects.toMatchObject({ status: 404 });
    await expect(setReaction(db, w, p.id, "GG")).rejects.toMatchObject({ status: 404 });
  });

  it("20 bình luận mỗi 10 phút, trang chính chỉ kèm 4 cái mới nhất theo thứ tự", async () => {
    const u = await user();
    const p = await say(u, "x");
    const r = await Promise.allSettled(Array.from({ length: 22 }, (_, i) => addComment(db, u, p.id, `c${i}`)));
    expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(20);
    const [seen] = (await listPosts(db, null)).posts;
    expect(seen.commentCount).toBe(20);
    expect(seen.comments).toHaveLength(4);
    const full = (await getPost(db, null, p.id))!.comments;
    expect(seen.comments.map((c) => c.id)).toEqual(full.slice(-4).map((c) => c.id));
  });

  it("3 người khác nhau báo cáo thì ẩn; một người báo nhiều lần không tính", async () => {
    const [u, a, x, y, z] = [await user(), await admin(), await user(), await user(), await user()];
    const p = await say(u, "x");
    for (const v of [u, x, x, x, y]) await report(db, v, "post", p.id);
    expect((await getPost(db, null, p.id))?.state).toBe("live");
    await report(db, z, "post", p.id);
    expect(await getPost(db, null, p.id)).toBeNull();
    await approve(db, a, "post", p.id);
    await report(db, a, "post", p.id);
    expect((await getPost(db, null, p.id))?.state).toBe("live");
  });

  it("bình luận bị báo cáo cũng ẩn và vào danh sách của admin", async () => {
    const [u, a] = [await user(), await admin()];
    const p = await say(u, "x");
    const c = await addComment(db, u, p.id, "bậy");
    for (let i = 0; i < 3; i++) await report(db, await user(), "comment", c.id);
    expect((await getPost(db, null, p.id))!.comments).toHaveLength(0);
    expect((await listQueue(db, a)).comments).toMatchObject([{ id: c.id, postId: p.id }]);
  });
});

it("gắn thẻ nhận tên có dấu cách, không phân biệt hoa thường, không nhận tên dài hơn", () => {
  const names = (t: string) => splitTags(t).flatMap((x) => (typeof x === "string" ? [] : [x.player]));
  expect(names("@D O R M và @hyle, @Hylex @ai @dorm")).toEqual(["D O R M", "Hyle", "D O R M"]);
  expect(splitTags("a @env1!")).toEqual(["a ", { player: "env1" }, "!"]);
});

describe("khách", () => {
  it("chỉ cần tên là đăng chữ được ngay, hình thì chờ duyệt", async () => {
    const g = await guest();
    expect(await say(g, "chào")).toMatchObject({ state: "live", author: { via: "guest", player: null } });
    expect((await say(g, "", imgs(1))).state).toBe("pending");
  });

  it("từ chối tên trống và quá dài", async () => {
    for (const bad of ["", "   ", "...", null, "a".repeat(25)])
      await expect(signInGuest(db, bad, "1.1.1.1")).rejects.toMatchObject({ status: 400 });
  });

  it("khách được dùng tên thành viên nhưng không được quyền thành viên", async () => {
    expect(await user("h1enle")).toMatchObject({ name: "h1enle", player: null });
  });

  it("đổi tên khách không lách được giới hạn, xóa bài cũng không; mạng khác thì không bị ảnh hưởng", async () => {
    const [a, b] = [await guest(), await guest("1.2.3.4", "tên khác")];
    for (let i = 0; i < 3; i++) await say(a, `a${i}`);
    const p = await say(b, "b");
    await deletePost(db, storage, b, p.id);
    await say(b, "b2");
    await expect(say(b, "b3")).rejects.toMatchObject({ status: 429 });
    await say(await guest("5.6.7.8"), "mạng khác");
  });

  it("mỗi mạng tạo tối đa 10 khách mỗi giờ", async () => {
    for (let i = 0; i < 10; i++) await guest();
    await expect(guest()).rejects.toMatchObject({ status: 429 });
  });

  it("cả nhóm khách dùng tối đa 20 hình mỗi ngày, người có tài khoản vẫn đăng được", async () => {
    await db.query(`insert into hits (actor, kind) select 'ip:x', 'image' from generate_series(1, 20)`);
    await expect(say(await guest(), "x", imgs(1))).rejects.toMatchObject({ message: expect.stringContaining("khách đã đăng đủ") });
    await say(await user(), "x", imgs(1));
  });

  it("nhiều khách báo cáo không ẩn được bài, nhưng admin thấy; bỏ qua thì hết", async () => {
    const [u, a] = [await user(), await admin()];
    const p = await say(u, "x");
    const c = await addComment(db, u, p.id, "y");
    for (let i = 0; i < 5; i++) {
      const g = await guest();
      await report(db, g, "post", p.id);
      await report(db, g, "comment", c.id);
    }
    const seen = (await getPost(db, null, p.id))!;
    expect(seen).toMatchObject({ state: "live", comments: [{ state: "live" }] });
    expect(seen).not.toHaveProperty("reports");
    expect(seen.comments[0]).not.toHaveProperty("reports");
    expect(await listQueue(db, a)).toMatchObject({ posts: [{ id: p.id, reports: 5 }], comments: [{ id: c.id, reports: 5 }] });
    await approve(db, a, "post", p.id);
    await approve(db, a, "comment", c.id);
    expect(await listQueue(db, a)).toEqual({ posts: [], comments: [] });
  });

  it("COMMUNITY_GUESTS=off thì ngừng nhận khách", async () => {
    vi.stubEnv("COMMUNITY_GUESTS", "off");
    await expect(guest()).rejects.toMatchObject({ status: 403 });
  });

  it("không lưu IP thật; IPv6 cùng nhà tính là một", () => {
    expect(ipActor("1.2.3.4")).not.toContain("1.2.3.4");
    expect(ipActor("2001:db8:1:2::9")).toBe(ipActor("2001:0db8:0001:0002:aaaa:bbbb:cccc:dddd"));
    expect(ipActor("2001:db8:1:2::9")).not.toBe(ipActor("2001:db8:1:3::9"));
  });
});
