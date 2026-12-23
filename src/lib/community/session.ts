import { createHash, createHmac, randomBytes, randomUUID } from "node:crypto";
import { type Db, databaseUrl } from "./db";
import { type Account, isAdmin, playerFor } from "./accounts";
import type { Me, Provider } from "./types";

export const SESSION_COOKIE = "cm_session";
export const SESSION_DAYS = 30;

export interface Viewer extends Me {
  id: string;
  /** Danh tính dùng để đếm giới hạn: khách tính theo IP, vì lập tài khoản khách mới quá dễ. */
  actor: string;
}

export interface Profile {
  provider: Provider;
  id: string;
  name: string;
  avatar: string | null;
}

const hash = (token: string) => createHash("sha256").update(token).digest("hex");

/** Băm IP với khóa không nằm trong DB, để lộ DB cũng không dò ngược ra IP. IPv6 gộp theo dải /64 của một nhà. */
export function ipActor(ip: string): string {
  const net = ip.includes(":") && !ip.includes(".") ? expand(ip).slice(0, 4).join(":") : ip;
  return `ip:${createHmac("sha256", databaseUrl() ?? "local").update(net).digest("base64url").slice(0, 22)}`;
}

function expand(ip: string): string[] {
  const [head, tail] = ip.split("::");
  const a = head ? head.split(":") : [];
  const b = tail ? tail.split(":") : [];
  const gap = tail === undefined ? 0 : Math.max(0, 8 - a.length - b.length);
  return [...a, ...Array(gap).fill("0"), ...b].map((x) => x.toLowerCase().replace(/^0+(?=.)/, ""));
}

/** Bỏ ký tự điều khiển và ký tự đảo chiều chữ, vốn dùng để giả tên người khác. */
export function cleanName(raw: string): string {
  const s = raw.normalize("NFC").replace(/\p{C}/gu, "").replace(/\s+/g, " ").trim();
  return [...s].slice(0, 32).join("") || "người chơi";
}

/** Tạo hoặc cập nhật người dùng rồi mở phiên. Trả token gốc, DB chỉ giữ hash. */
export async function signIn(db: Db, p: Profile): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  const id = randomUUID();
  const name = cleanName(p.name);
  const player = playerFor([p]);
  const mine = `(select user_id from accounts where provider = $1 and provider_id = $2)`;
  await db.tx([
    [`select pg_advisory_xact_lock(hashtextextended($1, 0))`, [`login:${p.provider}:${p.id}`]],
    [
      `insert into users (id, name, avatar, player)
       select $3::text, $4::text, $5::text, $6::text
       where not exists (select 1 from accounts where provider = $1 and provider_id = $2)`,
      [p.provider, p.id, id, name, p.avatar, player],
    ],
    [
      `insert into accounts (provider, provider_id, user_id)
       select $1::text, $2::text, id from users where id = $3
       on conflict do nothing`,
      [p.provider, p.id, id],
    ],
    [`update users set name = $3, avatar = $4 where id = ${mine}`, [p.provider, p.id, name, p.avatar]],
    [`delete from sessions where expires_at < now()`],
    [
      `insert into sessions (token_hash, user_id, expires_at)
       select $3::text, ${mine}, now() + interval '${SESSION_DAYS} days'`,
      [p.provider, p.id, hash(token)],
    ],
  ]);
  return token;
}

export async function readSession(
  db: Db,
  token: string | undefined,
  ip = "local",
): Promise<Viewer | null> {
  if (!token) return null;
  const [r] = await db.query(
    `select u.id, u.name, u.player, u.banned_at is not null as banned,
       (select json_agg(json_build_object('provider', a.provider, 'id', a.provider_id) order by a.created_at)
        from accounts a where a.user_id = u.id) as accounts
     from sessions s join users u on u.id = s.user_id
     where s.token_hash = $1 and s.expires_at > now()`,
    [hash(token)],
  );
  if (!r) return null;
  // Tính lại mỗi lần, để đổi danh sách thành viên/admin là có hiệu lực ngay, không đợi đăng nhập lại.
  const accounts = (r.accounts ?? []) as Account[];
  const player = playerFor(accounts);
  if (player !== r.player) await db.query(`update users set player = $2 where id = $1`, [r.id, player]);
  const via = accounts[0]?.provider ?? "guest";
  return {
    id: r.id,
    actor: via === "guest" ? ipActor(ip) : r.id,
    name: r.name,
    player,
    via,
    admin: isAdmin(accounts),
    banned: r.banned,
  };
}

export async function signOut(db: Db, token: string | undefined) {
  if (token) await db.query(`delete from sessions where token_hash = $1`, [hash(token)]);
}

export async function accountsOf(db: Db, userId: string): Promise<Account[]> {
  return (await db.query(
    `select provider, provider_id as id from accounts where user_id = $1 order by created_at`,
    [userId],
  )) as Account[];
}
