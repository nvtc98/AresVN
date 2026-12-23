import { CommunityError } from "./errors";
import type { Profile } from "./session";
import type { Provider } from "./types";

type Fetch = typeof fetch;

export const callbackUrl = (origin: string, p: Provider) => `${origin}/api/community/auth/${p}/callback`;

export const enabledProviders = () => ({
  discord: !!(process.env.DISCORD_CLIENT_ID && process.env.DISCORD_CLIENT_SECRET),
  steam: !!process.env.STEAM_API_KEY,
});

const denied = (why: string) => new CommunityError(401, why);
const wait = () => AbortSignal.timeout(8000);

/* ---------- Discord: OAuth2 ---------- */

export function discordStart(origin: string, state: string): string {
  const u = new URL("https://discord.com/oauth2/authorize");
  u.search = new URLSearchParams({
    client_id: process.env.DISCORD_CLIENT_ID!,
    response_type: "code",
    redirect_uri: callbackUrl(origin, "discord"),
    scope: "identify",
    state,
  }).toString();
  return u.toString();
}

export async function discordFinish(origin: string, q: URLSearchParams, http: Fetch = fetch): Promise<Profile> {
  const code = q.get("code");
  if (!code) throw denied("discord: không có code");
  const t = await http("https://discord.com/api/oauth2/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: process.env.DISCORD_CLIENT_ID!,
      client_secret: process.env.DISCORD_CLIENT_SECRET!,
      grant_type: "authorization_code",
      code,
      redirect_uri: callbackUrl(origin, "discord"),
    }),
    signal: wait(),
  });
  if (!t.ok) throw denied(`discord: đổi code lỗi ${t.status}`);
  const { access_token } = await t.json();
  const r = await http("https://discord.com/api/users/@me", {
    headers: { Authorization: `Bearer ${access_token}` },
    signal: wait(),
  });
  if (!r.ok) throw denied(`discord: đọc hồ sơ lỗi ${r.status}`);
  const u = await r.json();
  if (!/^\d+$/.test(u.id ?? "")) throw denied("discord: hồ sơ thiếu id");
  return {
    provider: "discord",
    id: u.id,
    name: u.global_name || u.username || "",
    avatar: u.avatar ? `https://cdn.discordapp.com/avatars/${u.id}/${u.avatar}.png?size=96` : null,
  };
}

/* ---------- Steam: OpenID 2.0 ---------- */

const STEAM = "https://steamcommunity.com/openid/login";
const NS = "http://specs.openid.net/auth/2.0";
const steamReturn = (origin: string, state: string) =>
  `${callbackUrl(origin, "steam")}?state=${encodeURIComponent(state)}`;

export function steamStart(origin: string, state: string): string {
  const u = new URL(STEAM);
  u.search = new URLSearchParams({
    "openid.ns": NS,
    "openid.mode": "checkid_setup",
    "openid.return_to": steamReturn(origin, state),
    "openid.realm": origin,
    "openid.identity": `${NS}/identifier_select`,
    "openid.claimed_id": `${NS}/identifier_select`,
  }).toString();
  return u.toString();
}

const MUST_SIGN = ["op_endpoint", "claimed_id", "identity", "return_to", "response_nonce"];

export async function steamFinish(origin: string, q: URLSearchParams, http: Fetch = fetch): Promise<Profile> {
  const get = (k: string) => q.get(`openid.${k}`) ?? "";
  // Tham số lặp lại có thể khiến ta đọc một giá trị còn Steam ký một giá trị khác.
  const keys = [...q.keys()];
  if (new Set(keys).size !== keys.length) throw denied("steam: tham số lặp");
  if (get("mode") !== "id_res") throw denied("steam: không hoàn tất");
  if (get("ns") !== NS || get("op_endpoint") !== STEAM) throw denied("steam: sai nơi cấp");
  if (get("return_to") !== steamReturn(origin, q.get("state") ?? "")) throw denied("steam: sai nơi nhận");
  const signed = get("signed").split(",");
  if (!MUST_SIGN.every((f) => signed.includes(f))) throw denied("steam: thiếu trường được ký");
  const id = get("claimed_id").match(/^https?:\/\/steamcommunity\.com\/openid\/id\/(\d{17})$/)?.[1];
  if (!id || get("identity") !== get("claimed_id")) throw denied("steam: sai định danh");

  // Địa chỉ trả về là do trình duyệt đưa, nên phải hỏi lại Steam xem đúng Steam ký không.
  const body = new URLSearchParams([...q].filter(([k]) => k.startsWith("openid.")));
  body.set("openid.mode", "check_authentication");
  const r = await http(STEAM, { method: "POST", body, signal: wait() });
  const ok = r.ok && (await r.text()).split("\n").some((l) => l.trim() === "is_valid:true");
  if (!ok) throw denied("steam: Steam không xác nhận");

  // Đã xác thực xong; không lấy được tên thì vẫn cho vào.
  let name = `steam ${id.slice(-4)}`;
  let avatar: string | null = null;
  try {
    const u = new URL("https://api.steampowered.com/ISteamUser/GetPlayerSummaries/v2/");
    u.search = new URLSearchParams({ key: process.env.STEAM_API_KEY ?? "", steamids: id }).toString();
    const p = (await (await http(u, { signal: wait() })).json())?.response?.players?.[0];
    name = p?.personaname || name;
    avatar = p?.avatarmedium ?? null;
  } catch {
    console.error("Cộng đồng: không lấy được tên Steam");
  }
  return { provider: "steam", id, name, avatar };
}
