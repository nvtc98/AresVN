import { type NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/community/db";
import { openSession, originOf, safeNext, STATE_COOKIE } from "@/lib/community/http";
import { discordFinish, steamFinish } from "@/lib/community/oauth";
import { signIn } from "@/lib/community/session";

export async function GET(req: NextRequest, { params }: { params: Promise<{ provider: string }> }) {
  const { provider } = await params;
  const origin = originOf(req);
  const [state, next] = (req.cookies.get(STATE_COOKIE)?.value ?? "").split("|");
  const q = req.nextUrl.searchParams;
  let res: NextResponse;
  try {
    // State phải khớp cookie của chính trình duyệt này, nếu không ai đó có thể gài bạn vào tài khoản của họ.
    if (!state || q.get("state") !== state) throw new Error("state không khớp");
    const finish = provider === "discord" ? discordFinish : provider === "steam" ? steamFinish : null;
    if (!finish) throw new Error("nơi đăng nhập lạ");
    const token = await signIn(await getDb(), await finish(origin, q));
    res = NextResponse.redirect(origin + safeNext(next));
    openSession(res, origin, token);
  } catch (e) {
    console.error("Cộng đồng đăng nhập:", e instanceof Error ? e.message : e);
    res = NextResponse.redirect(`${origin}${safeNext(next)}?loi=1`);
  }
  res.cookies.set(STATE_COOKIE, "", { path: "/api/community/auth", maxAge: 0 });
  return res;
}
