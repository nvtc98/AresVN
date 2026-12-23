import { readTarget, route } from "@/lib/community/http";
import { report } from "@/lib/community/store";

export const POST = route({ write: true }, async ({ req, db, viewer }) => {
  const { kind, id } = await readTarget(req);
  await report(db, viewer, kind, id);
});
