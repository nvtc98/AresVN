import { NextResponse } from "next/server";
import { signInGuest } from "@/lib/community/guest";
import { assertSameOrigin, clientIp, openSession, originOf, readJson, route } from "@/lib/community/http";

/** Vào bằng tên. Chưa có phiên nên không dùng `write`, nhưng vẫn phải cùng nguồn. */
export const POST = route({}, async ({ req, db }) => {
  assertSameOrigin(req);
  const token = await signInGuest(db, (await readJson(req)).name, await clientIp());
  const res = NextResponse.json({ ok: true });
  openSession(res, originOf(req), token);
  return res;
});
