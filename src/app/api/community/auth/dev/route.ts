import { type NextRequest, NextResponse } from "next/server";
import { getDb, isLocalMode } from "@/lib/community/db";
import { openSession, originOf, safeNext } from "@/lib/community/http";
import { signIn } from "@/lib/community/session";

/** Đăng nhập thử khi chạy trên máy với DB nhúng. Bản production luôn trả 404. */
export async function GET(req: NextRequest) {
  if (process.env.NODE_ENV === "production" || !isLocalMode()) return new NextResponse(null, { status: 404 });
  const q = req.nextUrl.searchParams;
  const name = (q.get("as") || "ban").slice(0, 32);
  const origin = originOf(req);
  const token = await signIn(await getDb(), { provider: "discord", id: `dev-${name}`, name, avatar: null });
  const res = NextResponse.redirect(origin + safeNext(q.get("next")));
  openSession(res, origin, token);
  return res;
}
