import { route } from "@/lib/community/http";
import { deleteComment } from "@/lib/community/store";

export const DELETE = route({ write: true }, ({ db, viewer, params }) => deleteComment(db, viewer, params.id));
