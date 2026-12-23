import { PLAYERS, type Provider } from "./types";

// COMMUNITY_MEMBERS="steam:7656...=h1enle,discord:1234=D O R M"
// COMMUNITY_ADMINS="steam:7656...,discord:1234"
// Gán theo ID chứ không theo tên, vì ai cũng đặt được tên Discord/Steam trùng thành viên.
const list = (v: string | undefined) =>
  (v ?? "").split(",").map((s) => s.trim()).filter(Boolean);

export interface Account {
  provider: Provider;
  id: string;
}

const key = (a: Account) => `${a.provider}:${a.id}`;

export function playerFor(accounts: Account[]): string | null {
  const map = new Map(
    list(process.env.COMMUNITY_MEMBERS).map((s) => {
      const at = s.indexOf("=");
      return [s.slice(0, at).trim(), s.slice(at + 1).trim()] as const;
    }),
  );
  for (const a of accounts) {
    const name = map.get(key(a));
    if (name && PLAYERS.includes(name)) return name;
  }
  return null;
}

export function isAdmin(accounts: Account[]): boolean {
  const admins = new Set(list(process.env.COMMUNITY_ADMINS));
  return accounts.some((a) => admins.has(key(a)));
}
