import { CommunityError } from "@/lib/community/errors";
import { route } from "@/lib/community/http";
import { getStorage } from "@/lib/community/storage";
import { deletePost, getPost } from "@/lib/community/store";

export const GET = route({}, async ({ db, viewer, params }) => {
  const post = await getPost(db, viewer, params.id);
  if (!post) throw new CommunityError(404, "Bài này không còn nữa.");
  return post;
});

export const DELETE = route({ write: true }, ({ db, viewer, params }) =>
  deletePost(db, getStorage(), viewer, params.id),
);
