import { baseURL } from "@/resources";
import { getDb, isConfigured } from "./db";
import { currentViewer, loginOptions, toMe } from "./http";
import { getPost, listPosts, listQueue } from "./store";

/** Tên miền thật khi chạy trên Vercel, để link chia sẻ và ảnh xem trước đúng địa chỉ. */
export const siteUrl = () =>
  process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : baseURL;

export async function feedProps() {
  if (!isConfigured()) return null;
  const db = await getDb();
  const viewer = await currentViewer(db);
  const [first, queue] = await Promise.all([
    listPosts(db, viewer),
    viewer?.admin ? listQueue(db, viewer) : null,
  ]);
  return {
    me: toMe(viewer),
    first,
    login: loginOptions(),
    waiting: queue ? queue.posts.length + queue.comments.length : 0,
  };
}

export async function postProps(id: string) {
  if (!isConfigured()) return null;
  const db = await getDb();
  const viewer = await currentViewer(db);
  const post = await getPost(db, viewer, id);
  return (
    post && {
      me: toMe(viewer),
      first: { posts: [post], next: null },
      login: loginOptions(),
      waiting: 0,
      single: true,
    }
  );
}

/** Bài công khai cho ảnh xem trước: không theo người xem, nên bài đang ẩn không lộ ra. */
export async function publicPost(id: string) {
  return isConfigured() ? getPost(await getDb(), null, id) : null;
}
