import { randomBytes } from "node:crypto";
import type { Db, Row, Statement } from "./db";
import { isAdmin } from "./accounts";
import { CommunityError } from "./errors";
import { accountsOf, type Viewer } from "./session";
import type { Storage } from "./storage";
import {
  type Author,
  type Comment,
  LIMITS,
  type Page,
  type Post,
  type Queue,
  REACTIONS,
  type Reaction,
} from "./types";

export interface ReadyImage {
  data: Buffer;
  w: number;
  h: number;
}

export type TargetKind = "post" | "comment";

const newId = () => randomBytes(9).toString("base64url");
const lock = (key: string): Statement => [
  `select pg_advisory_xact_lock(hashtextextended($1, 0))`,
  [key],
];

const TOO_MANY_POSTS = `Bạn đã đăng ${LIMITS.postsPerHour} bài trong một giờ. Nghỉ chút rồi đăng tiếp.`;
const GONE = "Bài này không còn nữa.";

export function cleanText(raw: unknown, max: number): string {
  if (typeof raw !== "string") return "";
  const s = raw
    .replace(/\r\n?/g, "\n")
    // Ký tự điều khiển và ký tự đảo chiều chữ
    .replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  if (s.length > max) throw new CommunityError(400, `Dài quá ${max} ký tự.`);
  return s;
}

/* ---------- đọc ---------- */

const AUTHOR = `u.id as user_id, u.name, u.player, u.banned_at is not null as banned,
  (select a.provider from accounts a where a.user_id = u.id order by a.created_at limit 1) as via`;

const author = (r: Row, admin: boolean): Author => ({
  name: r.name,
  player: r.player,
  via: r.via,
  ...(admin && { id: r.user_id, banned: r.banned }),
});

const reportsOn = (kind: TargetKind, id: string) =>
  `(select count(*)::int from reports where kind = '${kind}' and target_id = ${id})`;

const toComment = (r: Row, v: Viewer | null): Comment => ({
  id: r.id,
  at: Number(r.at),
  text: r.body,
  state: r.state,
  own: !!v && r.user_id === v.id,
  author: author(r, !!v?.admin),
  ...(v?.admin && { reports: r.reports ?? 0 }),
});

/** $1 = id người xem, $2 = số bình luận mới nhất cần lấy, $3 = là admin. */
const POST_SELECT = `
  select p.id, p.seq::int as seq, p.body, p.state, (extract(epoch from p.created_at) * 1000)::float8 as at,
    ${AUTHOR}, ${reportsOn("post", "p.id")} as reports,
    (select coalesce(json_agg(json_build_object('url', i.url, 'w', i.w, 'h', i.h) order by i.ord), '[]')
      from post_images i where i.post_id = p.id) as images,
    (select coalesce(json_object_agg(r.kind, r.n), '{}')
      from (select kind, count(*)::int as n from reactions where post_id = p.id group by kind) r) as reactions,
    (select kind from reactions where post_id = p.id and user_id = $1::text) as mine,
    (select count(*)::int from comments c
      where c.post_id = p.id and (c.state = 'live' or c.user_id = $1::text or $3::bool)) as comment_count,
    (select coalesce(json_agg(c order by c.seq), '[]') from (
      select c.id, c.seq, c.body, c.state, (extract(epoch from c.created_at) * 1000)::float8 as at, ${AUTHOR},
        ${reportsOn("comment", "c.id")} as reports
      from comments c join users u on u.id = c.user_id
      where c.post_id = p.id and (c.state = 'live' or c.user_id = $1::text or $3::bool)
      order by c.seq desc limit $2::int) c) as comments
  from posts p join users u on u.id = p.user_id`;

const toPost = (r: Row, v: Viewer | null): Post => ({
  id: r.id,
  seq: r.seq,
  at: Number(r.at),
  text: r.body,
  state: r.state,
  own: !!v && r.user_id === v.id,
  author: author(r, !!v?.admin),
  images: r.images,
  reactions: r.reactions,
  mine: r.mine,
  comments: r.comments.map((c: Row) => toComment(c, v)),
  commentCount: r.comment_count,
  ...(v?.admin && { reports: r.reports }),
});

export async function listPosts(
  db: Db,
  v: Viewer | null,
  { before }: { before?: number } = {},
): Promise<Page> {
  const rows = await db.query(
    `${POST_SELECT}
     where (p.state = 'live' or p.user_id = $1::text)
       and ($4::bigint is null or p.seq < $4::bigint)
     order by p.seq desc limit $5::int`,
    [v?.id ?? null, LIMITS.commentPreview, !!v?.admin, before ?? null, LIMITS.pageSize + 1],
  );
  const posts = rows.slice(0, LIMITS.pageSize).map((r) => toPost(r, v));
  return { posts, next: rows.length > LIMITS.pageSize ? posts[posts.length - 1].seq : null };
}

export async function getPost(db: Db, v: Viewer | null, id: string): Promise<Post | null> {
  const [r] = await db.query(
    `${POST_SELECT} where p.id = $4 and (p.state = 'live' or p.user_id = $1::text or $3::bool)`,
    [v?.id ?? null, 500, !!v?.admin, id],
  );
  return r ? toPost(r, v) : null;
}

/* ---------- viết ---------- */

/** Các lượt gần đây của một actor ($1). */
const recent = (kind: string, span: string) =>
  `actor = $1 and kind = '${kind}' and created_at > now() - interval '${span}'`;

/** Chặn sớm, trước khi tốn công xử lý hình. Giới hạn thật vẫn nằm trong transaction. */
export async function assertCanPost(db: Db, v: Viewer) {
  const [r] = await db.query(
    `select count(*)::int as n from hits where ${recent("post", "1 hour")}`,
    [v.actor],
  );
  if (r.n >= LIMITS.postsPerHour) throw new CommunityError(429, TOO_MANY_POSTS);
}

async function reserveImages(db: Db, v: Viewer, n: number, bytes: number) {
  const all = (extra = "") =>
    `(select count(*)::int from hits where kind = 'image' and created_at > now() - interval '1 day' ${extra})`;
  const mine = `(select count(*)::int from hits where ${recent("image", "1 day")})`;
  const used = `(select coalesce(sum(bytes), 0)::bigint from post_images)`;
  const guest = v.via === "guest";
  const [, , taken, [now]] = await db.tx([
    lock("images"),
    [`delete from hits where created_at < now() - interval '1 day'`],
    [
      `insert into hits (actor, kind)
       select $1::text, 'image' from generate_series(1, $2::int)
       where ${mine} + $2::int <= ${LIMITS.imagesPerUserPerDay}
         and ${all()} + $2::int <= ${LIMITS.imagesPerDay}
         ${guest ? `and ${all("and actor like 'ip:%'")} + $2::int <= ${LIMITS.guestImagesPerDay}` : ""}
         and ${used} + $3::bigint <= ${LIMITS.storageBytes}
       returning id`,
      [v.actor, n, bytes],
    ],
    [`select ${mine} as mine, ${all()} as all, ${used}::float8 as used`, [v.actor]],
  ]);
  if (taken.length) return;
  if (now.mine + n > LIMITS.imagesPerUserPerDay)
    throw new CommunityError(
      429,
      `Mỗi người đăng tối đa ${LIMITS.imagesPerUserPerDay} hình mỗi ngày. Bạn vẫn đăng chữ được.`,
    );
  if (now.used + bytes > LIMITS.storageBytes)
    throw new CommunityError(429, "Kho hình của trang đã đầy. Bạn vẫn đăng chữ được.");
  if (guest && now.all + n <= LIMITS.imagesPerDay)
    throw new CommunityError(429, "Hôm nay khách đã đăng đủ hình. Đăng nhập Discord hoặc Steam, hoặc đăng chữ thôi nhé.");
  throw new CommunityError(429, "Hôm nay trang đã nhận đủ hình. Bạn vẫn đăng chữ được.");
}

export async function createPost(
  db: Db,
  storage: Storage | null,
  v: Viewer,
  input: { text: unknown; images: ReadyImage[] },
): Promise<Post> {
  const text = cleanText(input.text, LIMITS.postChars);
  const { images } = input;
  if (!text && !images.length) throw new CommunityError(400, "Viết gì đó hoặc thêm hình đã.");
  if (images.length > LIMITS.imagesPerPost)
    throw new CommunityError(400, `Tối đa ${LIMITS.imagesPerPost} hình mỗi bài.`);
  if (images.length && !storage) throw new CommunityError(503, "Trang chưa nhận hình được.");

  const id = newId();
  const urls: string[] = [];
  try {
    if (images.length) {
      await reserveImages(db, v, images.length, images.reduce((n, i) => n + i.data.length, 0));
      for (const [i, img] of images.entries()) urls.push(await storage!.put(`${id}-${i}.webp`, img.data));
    }
    const [, made] = await db.tx([
      lock(`post:${v.actor}`),
      [
        // Người ngoài chưa từng được duyệt: bài có hình phải chờ admin.
        `insert into posts (id, user_id, body, state)
         select $1::text, u.id, $3::text,
           case when $4::bool and not $5::bool and u.trusted_at is null then 'pending' else 'live' end
         from users u
         where u.id = $2 and u.banned_at is null
           and (select count(*) from hits where actor = $6 and kind = 'post'
             and created_at > now() - interval '1 hour') < ${LIMITS.postsPerHour}
         returning id`,
        [id, v.id, text, images.length > 0, !!v.player || v.admin, v.actor],
      ],
      [`insert into hits (actor, kind) select $1::text, 'post' from posts where id = $2`, [v.actor, id]],
      ...images.map(
        (img, i): Statement => [
          `insert into post_images (post_id, ord, url, w, h, bytes)
           select id, $2::int, $3::text, $4::int, $5::int, $6::int from posts where id = $1`,
          [id, i, urls[i], img.w, img.h, img.data.length],
        ],
      ),
    ]);
    if (!made.length) throw new CommunityError(429, TOO_MANY_POSTS);
  } catch (e) {
    if (urls.length) await storage!.del(urls).catch((x) => console.error("Cộng đồng: hình mồ côi", urls, x));
    throw e;
  }
  return (await getPost(db, v, id))!;
}

export async function deletePost(db: Db, storage: Storage | null, v: Viewer, id: string) {
  const allowed = `p.id = $1 and (p.user_id = $2 or $3::bool)`;
  const args = [id, v.id, v.admin];
  const [images, , gone] = await db.tx([
    [`select i.url from post_images i join posts p on p.id = i.post_id where ${allowed}`, args],
    [
      `delete from reports r using posts p where ${allowed}
         and ((r.kind = 'post' and r.target_id = p.id)
           or (r.kind = 'comment' and r.target_id in (select c.id from comments c where c.post_id = p.id)))`,
      args,
    ],
    [`delete from posts p where ${allowed} returning p.id`, args],
  ]);
  if (!gone.length) throw new CommunityError(404, GONE);
  const urls = images.map((r) => r.url as string);
  if (urls.length && storage)
    await storage.del(urls).catch((e) => console.error("Cộng đồng: chưa xóa được hình", urls, e));
}

export async function addComment(db: Db, v: Viewer, postId: string, raw: unknown): Promise<Comment> {
  const text = cleanText(raw, LIMITS.commentChars);
  if (!text) throw new CommunityError(400, "Bình luận đang trống.");
  const id = newId();
  const [, [post], made] = await db.tx([
    lock(`comment:${v.actor}`),
    [`select 1 from posts where id = $1 and state = 'live'`, [postId]],
    [
      `insert into comments (id, post_id, user_id, body)
       select $1::text, p.id, u.id, $4::text from posts p, users u
       where p.id = $2 and p.state = 'live' and u.id = $3 and u.banned_at is null
         and (select count(*) from hits where actor = $5 and kind = 'comment'
           and created_at > now() - interval '10 minutes') < ${LIMITS.commentsPer10Min}
       returning id, body, state, (extract(epoch from created_at) * 1000)::float8 as at`,
      [id, postId, v.id, text, v.actor],
    ],
    [`insert into hits (actor, kind) select $1::text, 'comment' from comments where id = $2`, [v.actor, id]],
  ]);
  if (!post) throw new CommunityError(404, GONE);
  if (!made.length) throw new CommunityError(429, "Bạn bình luận hơi nhanh. Chờ vài phút rồi nói tiếp.");
  return toComment({ ...made[0], user_id: v.id, name: v.name, player: v.player, via: v.via, banned: false }, v);
}

export async function deleteComment(db: Db, v: Viewer, id: string) {
  const [gone] = await db.tx([
    [`delete from comments where id = $1 and (user_id = $2 or $3::bool) returning id`, [id, v.id, v.admin]],
    [
      `delete from reports where kind = 'comment' and target_id = $1
         and not exists (select 1 from comments where id = $1)`,
      [id],
    ],
  ]);
  if (!gone.length) throw new CommunityError(404, "Bình luận này không còn nữa.");
}

export async function setReaction(db: Db, v: Viewer, postId: string, kind: unknown) {
  if (kind === null) {
    await db.query(`delete from reactions where post_id = $1 and user_id = $2`, [postId, v.id]);
    return;
  }
  if (!REACTIONS.includes(kind as Reaction)) throw new CommunityError(400, "Không có cảm xúc này.");
  const rows = await db.query(
    `insert into reactions (post_id, user_id, kind)
     select id, $2::text, $3::text from posts where id = $1 and state = 'live'
     on conflict (post_id, user_id) do update set kind = excluded.kind returning kind`,
    [postId, v.id, kind],
  );
  if (!rows.length) throw new CommunityError(404, GONE);
}

const table = (kind: TargetKind) => (kind === "post" ? "posts" : "comments");

export async function report(db: Db, v: Viewer, kind: TargetKind, id: string) {
  const t = table(kind);
  const [, found] = await db.tx([
    lock(`report:${id}`),
    [`select 1 from ${t} where id = $1 and state = 'live'`, [id]],
    [
      `insert into reports (kind, target_id, user_id)
       select $1::text, id, $3::text from ${t} where id = $2 and state = 'live' and user_id <> $3
       on conflict do nothing`,
      [kind, id, v.id],
    ],
    [
      // Chỉ đếm người có tài khoản: một người lập được nhiều khách để dìm bài người khác.
      // Admin đã duyệt rồi thì báo cáo không tự ẩn được nữa.
      `update ${t} set state = 'hidden' where id = $2 and state = 'live' and approved_at is null
         and (select count(*) from reports r where r.kind = $1 and r.target_id = $2
           and exists (select 1 from accounts a where a.user_id = r.user_id and a.provider <> 'guest')) >= ${LIMITS.reportsToHide}`,
      [kind, id],
    ],
  ]);
  if (!found.length) throw new CommunityError(404, GONE);
}

/* ---------- admin ---------- */

function assertAdmin(v: Viewer) {
  if (!v.admin) throw new CommunityError(403, "Chỉ admin làm được việc này.");
}

/** Bài chờ duyệt, bài đang ẩn, và bài còn hiện nhưng có người báo cáo mà admin chưa xem. */
export async function listQueue(db: Db, v: Viewer): Promise<Queue> {
  assertAdmin(v);
  const [posts, comments] = await db.tx([
    [`${POST_SELECT} where p.state <> 'live' or (p.approved_at is null and ${reportsOn("post", "p.id")} > 0) order by p.seq limit 100`, [v.id, LIMITS.commentPreview, true]],
    [
      `select c.id, c.post_id, c.body, c.state, (extract(epoch from c.created_at) * 1000)::float8 as at, ${AUTHOR},
         ${reportsOn("comment", "c.id")} as reports
       from comments c join users u on u.id = c.user_id
       where c.state = 'hidden' or (c.approved_at is null and ${reportsOn("comment", "c.id")} > 0) order by c.seq limit 100`,
    ],
  ]);
  return {
    posts: posts.map((r) => toPost(r, v)),
    comments: comments.map((r) => ({ ...toComment(r, v), postId: r.post_id })),
  };
}

export async function approve(db: Db, v: Viewer, kind: TargetKind, id: string) {
  assertAdmin(v);
  const rows = await db.query(
    `update ${table(kind)} set state = 'live', approved_at = now() where id = $1 returning user_id`,
    [id],
  );
  if (!rows.length) throw new CommunityError(404, GONE);
  if (kind === "post")
    await db.query(`update users set trusted_at = coalesce(trusted_at, now()) where id = $1`, [rows[0].user_id]);
}

export async function setBanned(db: Db, v: Viewer, userId: string, banned: boolean) {
  assertAdmin(v);
  const accounts = await accountsOf(db, userId);
  if (!accounts.length) throw new CommunityError(404, "Không tìm thấy người này.");
  if (isAdmin(accounts)) throw new CommunityError(400, "Không khóa được admin.");
  await db.query(`update users set banned_at = case when $2::bool then now() end where id = $1`, [userId, banned]);
}
