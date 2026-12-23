import { randomBytes } from "node:crypto";
import { type NextRequest, NextResponse } from "next/server";
import { originOf, safeNext, STATE_COOKIE } from "@/lib/community/http";
import { discordStart, enabledProviders, steamStart } from "@/lib/community/oauth";

export async function GET(req: NextRequest, { params }: { params: Promise<{ provider: string }> }) {
  const { provider } = await params;
  const origin = originOf(req);
  const on = enabledProviders();
  if ((provider !== "discord" && provider !== "steam") || !on[provider])
    return NextResponse.redirect(`${origin}/community?loi=1`);
  const state = randomBytes(24).toString("base64url");
  const res = NextResponse.redirect((provider === "discord" ? discordStart : steamStart)(origin, state));
  res.cookies.set(STATE_COOKIE, `${state}|${safeNext(req.nextUrl.searchParams.get("next"))}`, {
    httpOnly: true,
    secure: origin.startsWith("https:"),
    sameSite: "lax",
    path: "/api/community/auth",
    maxAge: 600,
  });
  return res;
}
