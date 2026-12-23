import { readJson, readTarget, route } from "@/lib/community/http";
import { approve, listQueue, setBanned } from "@/lib/community/store";

/** Danh sách chờ duyệt. Quyền admin được kiểm trong store. */
export const GET = route({}, async ({ db, viewer }) => (viewer ? listQueue(db, viewer) : { posts: [], comments: [] }));

/** Duyệt cho hiện một bài hoặc bình luận. */
export const POST = route({ write: true }, async ({ req, db, viewer }) => {
  const { kind, id } = await readTarget(req);
  await approve(db, viewer, kind, id);
});

/** Khóa hoặc mở khóa tài khoản. */
export const PUT = route({ write: true }, async ({ req, db, viewer }) => {
  const { userId, banned } = await readJson(req);
  await setBanned(db, viewer, String(userId), banned === true);
});
