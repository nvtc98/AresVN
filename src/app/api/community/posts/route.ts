import { CommunityError } from "@/lib/community/errors";
import { route } from "@/lib/community/http";
import { processImage } from "@/lib/community/images";
import { getStorage } from "@/lib/community/storage";
import { assertCanPost, createPost, listPosts } from "@/lib/community/store";
import { LIMITS } from "@/lib/community/types";

export const GET = route({}, async ({ req, db, viewer }) => {
  const q = req.nextUrl.searchParams;
  const before = Number(q.get("before"));
  return listPosts(db, viewer, {
    before: Number.isSafeInteger(before) && before > 0 ? before : undefined,
  });
});

export const POST = route({ write: true }, async ({ req, db, viewer }) => {
  if (Number(req.headers.get("content-length")) > LIMITS.bodyBytes)
    throw new CommunityError(413, "Hình nặng quá. Bớt hình hoặc chọn hình nhẹ hơn.");
  await assertCanPost(db, viewer);
  const form = await req.formData().catch(() => null);
  if (!form) throw new CommunityError(400, "Dữ liệu gửi lên không đúng.");
  const files = form.getAll("image").filter((f): f is File => f instanceof File);
  if (files.length > LIMITS.imagesPerPost)
    throw new CommunityError(400, `Tối đa ${LIMITS.imagesPerPost} hình mỗi bài.`);
  const images = [];
  // Lần lượt từng hình để không ngốn bộ nhớ.
  for (const f of files) images.push(await processImage(Buffer.from(await f.arrayBuffer())));
  return createPost(db, getStorage(), viewer, { text: form.get("text"), images });
});
