import { route, toMe } from "@/lib/community/http";
import { accountsOf } from "@/lib/community/session";

/** Xem mình là ai, gồm ID cần điền vào COMMUNITY_MEMBERS / COMMUNITY_ADMINS. */
export const GET = route({}, async ({ db, viewer }) => ({
  me: toMe(viewer),
  accounts: viewer ? (await accountsOf(db, viewer.id)).map((a) => `${a.provider}:${a.id}`) : [],
}));
