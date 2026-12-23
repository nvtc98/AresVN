import { randomUUID } from "node:crypto";
import type { Db } from "./db";
import { CommunityError } from "./errors";
import { cleanName, ipActor, signIn } from "./session";
import { LIMITS, PLAYERS, squash } from "./types";

/** Đặt COMMUNITY_GUESTS=off để ngừng nhận khách khi bị phá. */
export const guestsAllowed = () => process.env.COMMUNITY_GUESTS !== "off";

/** Vào bằng tên, không cần tài khoản. Mỗi lần là một người dùng mới, gắn với cookie của trình duyệt này. */
export async function signInGuest(db: Db, rawName: unknown, ip: string): Promise<string> {
  if (!guestsAllowed()) throw new CommunityError(403, "Trang đang tạm ngừng nhận khách.");
  const raw = typeof rawName === "string" ? rawName : "";
  const name = raw.trim() ? cleanName(raw) : "";
  if (!/[\p{L}\p{N}]/u.test(name)) throw new CommunityError(400, "Nhập tên của bạn đã.");
  if (name.length > LIMITS.guestNameChars)
    throw new CommunityError(400, `Tên dài quá ${LIMITS.guestNameChars} ký tự.`);
  if (PLAYERS.some((p) => squash(p) === squash(name)))
    throw new CommunityError(400, "Tên này là của thành viên đội. Chọn tên khác nhé.");
  const actor = ipActor(ip);
  const [, , ok] = await db.tx([
    [`select pg_advisory_xact_lock(hashtextextended($1, 0))`, [`guest:${actor}`]],
    [`delete from hits where created_at < now() - interval '1 day'`],
    [
      `insert into hits (actor, kind) select $1::text, 'guest'
       where (select count(*) from hits where actor = $1 and kind = 'guest'
         and created_at > now() - interval '1 hour') < ${LIMITS.guestsPerHour} returning id`,
      [actor],
    ],
  ]);
  if (!ok.length) throw new CommunityError(429, "Mạng này vừa tạo nhiều khách quá. Thử lại sau một giờ.");
  return signIn(db, { provider: "guest", id: randomUUID(), name, avatar: null });
}
