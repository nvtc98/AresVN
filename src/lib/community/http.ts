import { cookies, headers } from "next/headers";
import { type NextRequest, NextResponse } from "next/server";
import { type Db, getDb, isConfigured } from "./db";
import { CommunityError } from "./errors";
import { guestsAllowed } from "./guest";
import { enabledProviders } from "./oauth";
import { readSession, SESSION_COOKIE, SESSION_DAYS, type Viewer } from "./session";
import type { TargetKind } from "./store";
import type { Me } from "./types";

export const STATE_COOKIE = "cm_oauth";

export function originOf(req: NextRequest): string {
  const proto = req.headers.get("x-forwarded-proto")?.split(",")[0] ?? req.nextUrl.protocol.replace(":", "");
  return `${proto}://${req.headers.get("host")}`;
}

export function openSession(res: NextResponse, origin: string, token: string) {
  res.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: origin.startsWith("https:"),
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_DAYS * 86400,
  });
}

/** Chỉ quay về trang Cộng đồng, không nhận địa chỉ lạ. */
export const safeNext = (s: string | null | undefined) =>
  s && /^\/community(\/[\w-]{1,40})?$/.test(s) ? s : "/community";

/** Vercel tự ghi đè hai header này nên người gửi không giả được. */
export async function clientIp(): Promise<string> {
  const h = await headers();
  return h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0].trim() ?? "local";
}

export async function currentViewer(db: Db): Promise<Viewer | null> {
  return readSession(db, (await cookies()).get(SESSION_COOKIE)?.value, await clientIp());
}

export function assertSameOrigin(req: NextRequest) {
  if (req.headers.get("origin") !== originOf(req)) throw new CommunityError(403, "Yêu cầu không đến từ trang này.");
}

export const toMe = (v: Viewer | null): Me | null =>
  v && { name: v.name, player: v.player, via: v.via, admin: v.admin, banned: v.banned };

export const loginOptions = () => ({ ...enabledProviders(), guest: guestsAllowed() });

type Ctx = { params: Promise<Record<string, string>> };

/** Bọc route: mở DB, đọc phiên, đổi lỗi thành JSON. `write` thì bắt buộc đăng nhập và cùng nguồn. */
export function route(
  opts: { write: boolean },
  run: (a: { req: NextRequest; db: Db; viewer: Viewer; params: Record<string, string> }) => Promise<unknown>,
): (req: NextRequest, ctx: Ctx) => Promise<Response>;
export function route(
  opts: { write?: false },
  run: (a: { req: NextRequest; db: Db; viewer: Viewer | null; params: Record<string, string> }) => Promise<unknown>,
): (req: NextRequest, ctx: Ctx) => Promise<Response>;
export function route(opts: { write?: boolean }, run: (a: any) => Promise<unknown>) {
  return async (req: NextRequest, ctx: Ctx) => {
    try {
      if (!isConfigured()) throw new CommunityError(503, "Cộng đồng chưa mở.");
      if (opts.write) assertSameOrigin(req);
      const db = await getDb();
      const viewer = await currentViewer(db);
      if (opts.write && !viewer) throw new CommunityError(401, "Đăng nhập đã nhé.");
      if (opts.write && viewer!.banned) throw new CommunityError(403, "Tài khoản này đã bị khóa.");
      if (opts.write && viewer!.via === "guest" && !guestsAllowed())
        throw new CommunityError(403, "Trang đang tạm ngừng nhận khách.");
      const out = await run({ req, db, viewer, params: await ctx.params });
      if (out instanceof Response) return out;
      return NextResponse.json(out ?? { ok: true }, { headers: { "Cache-Control": "no-store" } });
    } catch (e) {
      if (e instanceof CommunityError) return NextResponse.json({ error: e.message }, { status: e.status });
      console.error("Cộng đồng:", e);
      return NextResponse.json({ error: "Có lỗi phía máy chủ. Thử lại sau." }, { status: 500 });
    }
  };
}

export async function readJson(req: NextRequest): Promise<Record<string, unknown>> {
  const j = await req.json().catch(() => null);
  if (!j || typeof j !== "object") throw new CommunityError(400, "Dữ liệu gửi lên không đúng.");
  return j;
}

export async function readTarget(req: NextRequest): Promise<{ kind: TargetKind; id: string }> {
  const { kind, id } = await readJson(req);
  if ((kind !== "post" && kind !== "comment") || typeof id !== "string")
    throw new CommunityError(400, "Dữ liệu gửi lên không đúng.");
  return { kind, id };
}
