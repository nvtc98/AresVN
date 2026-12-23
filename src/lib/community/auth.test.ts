import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { connectLocal, type Db, migrate } from "./db";
import { safeNext } from "./http";
import { discordFinish, discordStart, steamFinish, steamStart } from "./oauth";
import { cleanName, readSession, signIn, signOut } from "./session";

const O = "https://ares.example";
const SID = "76561198000000001";
beforeEach(() => {
  vi.stubEnv("DISCORD_CLIENT_ID", "cid");
  vi.stubEnv("DISCORD_CLIENT_SECRET", "bi-mat");
  vi.stubEnv("STEAM_API_KEY", "k");
});
afterEach(() => vi.unstubAllEnvs());

describe("Discord", () => {
  it("chỉ xin identify và không lộ secret", () => {
    const u = new URL(discordStart(O, "st"));
    expect(u.searchParams.get("scope")).toBe("identify");
    expect(u.searchParams.get("redirect_uri")).toBe(`${O}/api/community/auth/discord/callback`);
    expect(u.toString()).not.toContain("bi-mat");
  });
  it("đọc hồ sơ sau khi đổi code", async () => {
    const http = vi.fn(async (u: any) =>
      String(u).endsWith("/token")
        ? Response.json({ access_token: "t" })
        : Response.json({ id: "42", username: "an", global_name: "An", avatar: null }));
    expect(await discordFinish(O, new URLSearchParams("code=c"), http as any)).toEqual({ provider: "discord", id: "42", name: "An", avatar: null });
  });
  it("code giả thì từ chối", async () => {
    const http = vi.fn(async () => new Response("{}", { status: 400 }));
    await expect(discordFinish(O, new URLSearchParams("code=gia"), http as any)).rejects.toMatchObject({ status: 401 });
    await expect(discordFinish(O, new URLSearchParams("error=access_denied"), http as any)).rejects.toMatchObject({ status: 401 });
  });
});

describe("Steam", () => {
  const good = (over: Record<string, string> = {}) => {
    const id = `https://steamcommunity.com/openid/id/${SID}`;
    return new URLSearchParams({
      state: "st",
      "openid.ns": "http://specs.openid.net/auth/2.0",
      "openid.mode": "id_res",
      "openid.op_endpoint": "https://steamcommunity.com/openid/login",
      "openid.claimed_id": id,
      "openid.identity": id,
      "openid.return_to": new URL(steamStart(O, "st")).searchParams.get("openid.return_to")!,
      "openid.response_nonce": "2026-12-23T00:00:00Zabc",
      "openid.assoc_handle": "1",
      "openid.signed": "signed,op_endpoint,claimed_id,identity,return_to,response_nonce,assoc_handle",
      "openid.sig": "x",
      ...over,
    });
  };
  const steam = (valid: boolean) =>
    vi.fn(async (u: any, _init?: RequestInit) =>
      String(u).includes("GetPlayerSummaries")
        ? Response.json({ response: { players: [{ personaname: "Chuối", avatarmedium: "a.jpg" }] } })
        : new Response(`ns:http://specs.openid.net/auth/2.0\nis_valid:${valid}\n`));

  it("nhận phản hồi được Steam xác nhận", async () => {
    const http = steam(true);
    expect(await steamFinish(O, good(), http as any)).toEqual({ provider: "steam", id: SID, name: "Chuối", avatar: "a.jpg" });
    const sent = http.mock.calls[0][1]!.body as URLSearchParams;
    expect(sent.get("openid.mode")).toBe("check_authentication");
    expect(sent.get("openid.sig")).toBe("x");
  });
  it("Steam nói không hợp lệ thì từ chối", async () => {
    await expect(steamFinish(O, good(), steam(false) as any)).rejects.toMatchObject({ status: 401 });
  });
  it.each([
    ["nơi cấp giả", { "openid.op_endpoint": "https://evil.example/openid" }],
    ["trả về cho trang khác", { "openid.return_to": "https://evil.example/cb?state=st" }],
    ["state khác", { state: "khac" }],
    ["id của trang khác", { "openid.claimed_id": `https://evil.example/openid/id/${SID}`, "openid.identity": `https://evil.example/openid/id/${SID}` }],
    ["id không được ký", { "openid.signed": "signed,op_endpoint,identity,return_to,response_nonce" }],
    ["người dùng bấm hủy", { "openid.mode": "cancel" }],
  ])("từ chối %s mà không cần hỏi Steam", async (_n, over) => {
    const http = steam(true);
    await expect(steamFinish(O, good(over as unknown as Record<string, string>), http as any)).rejects.toMatchObject({ status: 401 });
    expect(http).not.toHaveBeenCalled();
  });
  it("từ chối tham số lặp", async () => {
    const q = good();
    q.append("openid.claimed_id", "https://steamcommunity.com/openid/id/76561198000000002");
    await expect(steamFinish(O, q, steam(true) as any)).rejects.toMatchObject({ status: 401 });
  });
  it("không lấy được tên vẫn vào được", async () => {
    const http = vi.fn(async (u: any) => {
      if (String(u).includes("GetPlayerSummaries")) throw new Error("hỏng");
      return new Response("is_valid:true\n");
    });
    expect((await steamFinish(O, good(), http as any)).name).toBe("steam 0001");
  });
});

describe("phiên", () => {
  let db: Db;
  beforeAll(async () => { db = await migrate(await connectLocal()); }, 30000);
  const p = { provider: "steam" as const, id: SID, name: "h1enle", avatar: null };

  it("DB không giữ token gốc; đăng xuất là hết hiệu lực", async () => {
    const t = await signIn(db, p);
    expect(JSON.stringify(await db.query("select * from sessions"))).not.toContain(t);
    expect(await readSession(db, t)).toMatchObject({ name: "h1enle", player: null, admin: false });
    await signOut(db, t);
    expect(await readSession(db, t)).toBeNull();
    expect(await readSession(db, "bịa")).toBeNull();
  });
  it("đăng nhập cùng lúc vẫn chỉ ra một người dùng, tên được cập nhật", async () => {
    await Promise.all([1, 2, 3].map(() => signIn(db, { ...p, id: "9" })));
    const t = await signIn(db, { ...p, id: "9", name: "tên mới" });
    expect((await readSession(db, t))!.name).toBe("tên mới");
    expect(await db.query("select user_id from accounts where provider_id = '9'")).toHaveLength(1);
    expect(await db.query("select 1 from users where name = 'h1enle' and not exists (select 1 from accounts a where a.user_id = users.id)")).toHaveLength(0);
  });
  it("hết hạn thì mất phiên", async () => {
    const t = await signIn(db, p);
    await db.query("update sessions set expires_at = now() - interval '1 minute'");
    expect(await readSession(db, t)).toBeNull();
  });
  it("gỡ khỏi danh sách admin/thành viên có hiệu lực ngay", async () => {
    vi.stubEnv("COMMUNITY_ADMINS", `steam:${SID}`);
    vi.stubEnv("COMMUNITY_MEMBERS", `steam:${SID}=D O R M`);
    const t = await signIn(db, p);
    expect(await readSession(db, t)).toMatchObject({ admin: true, player: "D O R M" });
    vi.stubEnv("COMMUNITY_ADMINS", "");
    vi.stubEnv("COMMUNITY_MEMBERS", "");
    expect(await readSession(db, t)).toMatchObject({ admin: false, player: null });
  });
  it("làm sạch tên", () => {
    expect(cleanName("  \u202eevil\u0000   name ")).toBe("evil name");
    expect(cleanName("\u200b")).toBe("người chơi");
    expect([...cleanName("a".repeat(99))]).toHaveLength(32);
  });
});

it("sau đăng nhập chỉ quay về trang Cộng đồng", () => {
  expect(safeNext("/community/abc_-1")).toBe("/community/abc_-1");
  for (const bad of ["https://evil.example", "//evil.example", "/community/../x", "/community//evil", null])
    expect(safeNext(bad)).toBe("/community");
});
