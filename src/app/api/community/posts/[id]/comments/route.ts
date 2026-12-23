import { readJson, route } from "@/lib/community/http";
import { addComment } from "@/lib/community/store";

export const POST = route({ write: true }, async ({ req, db, viewer, params }) =>
  addComment(db, viewer, params.id, (await readJson(req)).text),
);
