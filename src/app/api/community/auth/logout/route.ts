import { type NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/community/db";
import { originOf } from "@/lib/community/http";
import { SESSION_COOKIE, signOut } from "@/lib/community/session";

export async function POST(req: NextRequest) {
  if (req.headers.get("origin") !== originOf(req)) return NextResponse.json({}, { status: 403 });
  await signOut(await getDb(), req.cookies.get(SESSION_COOKIE)?.value);
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, "", { path: "/", maxAge: 0 });
  return res;
}
