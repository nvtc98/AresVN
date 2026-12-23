// Dùng chung cho cả máy chủ và trình duyệt: không import gì chỉ chạy trên máy chủ ở đây.
import { getActivePlayers } from "@/data/players";

export const REACTIONS = ["GG", "EAT!", "Clutch", "AFK", "Disband"] as const;
export type Reaction = (typeof REACTIONS)[number];

export const LIMITS = {
  postChars: 1000,
  commentChars: 300,
  imagesPerPost: 4,
  postsPerHour: 5,
  commentsPer10Min: 20,
  imagesPerUserPerDay: 10,
  // Gói Hobby của Vercel Blob: 2.000 lượt ghi/tháng và 1 GB. Vượt là mất Blob tới 30 ngày.
  imagesPerDay: 50,
  // Khách lập tài khoản dễ, nên cả nhóm khách chỉ được dùng một phần, chừa chỗ cho thành viên.
  guestImagesPerDay: 20,
  guestsPerHour: 10,
  guestNameChars: 24,
  storageBytes: 800 * 1024 * 1024,
  reportsToHide: 3,
  imageEdge: 1600,
  bodyBytes: 4.4 * 1024 * 1024,
  pageSize: 15,
  commentPreview: 4,
} as const;

export type Provider = "discord" | "steam" | "guest";
export type State = "live" | "pending" | "hidden";

export interface Author {
  /** Chỉ admin mới nhận được id và trạng thái khóa. */
  id?: string;
  banned?: boolean;
  name: string;
  player: string | null;
  via: Provider;
}

export interface Comment {
  id: string;
  at: number;
  text: string;
  state: State;
  own: boolean;
  author: Author;
  reports?: number;
}

export interface Post {
  id: string;
  seq: number;
  at: number;
  text: string;
  state: State;
  own: boolean;
  author: Author;
  images: { url: string; w: number; h: number }[];
  reactions: Partial<Record<Reaction, number>>;
  mine: Reaction | null;
  comments: Comment[];
  commentCount: number;
  /** Số người báo cáo, chỉ admin nhận được. */
  reports?: number;
}

export interface Page {
  posts: Post[];
  next: number | null;
}

export interface Queue {
  posts: Post[];
  comments: (Comment & { postId: string })[];
}

export interface Me {
  name: string;
  player: string | null;
  via: Provider;
  admin: boolean;
  banned: boolean;
}

const COLORS: Record<string, string> = {
  h1enle: "#fbbf24",
  Hyle: "#f87171",
  Breezee: "#fb923c",
  env1: "#a78bfa",
  "D O R M": "#60a5fa",
  Nomad: "#5eead4",
  sund0wn: "#f0abfc",
  TrieuIkoma: "#86efac",
};

export const PLAYERS = getActivePlayers().map((p) => p.name);

export const colorOf = (player: string | null) =>
  player ? (COLORS[player] ?? "#67e8f9") : "#cbd5e1";

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, " ?");
/** So tên không kể hoa thường và dấu cách, để "@dorm" cũng ra "D O R M". */
export const squash = (s: string) => s.replace(/ /g, "").toLowerCase();
// Tên dài trước để "@D O R M" không bị cắt cụt nếu sau này có người tên "D".
const TAG = new RegExp(
  `@(${[...PLAYERS].sort((a, b) => b.length - a.length).map(escape).join("|")})(?![\\p{L}\\p{N}_])`,
  "giu",
);

/** Tách chữ thành đoạn thường và đoạn gắn thẻ, để hiển thị mà không cần HTML. */
export function splitTags(text: string): (string | { player: string })[] {
  const out: (string | { player: string })[] = [];
  let from = 0;
  for (const m of text.matchAll(TAG)) {
    if (m.index > from) out.push(text.slice(from, m.index));
    out.push({ player: PLAYERS.find((p) => squash(p) === squash(m[1]))! });
    from = m.index + m[0].length;
  }
  if (from < text.length) out.push(text.slice(from));
  return out;
}
