import { readJson, route } from "@/lib/community/http";
import { setReaction } from "@/lib/community/store";

export const PUT = route({ write: true }, async ({ req, db, viewer, params }) =>
  setReaction(db, viewer, params.id, (await readJson(req)).kind),
);
