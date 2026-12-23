"use client";

import Link from "next/link";
import { type CSSProperties, useState } from "react";
import {
  type Author, type Comment, colorOf, LIMITS, type Post, REACTIONS, type Reaction, splitTags,
} from "@/lib/community/types";
import { ago, api } from "./client";
import s from "./Community.module.scss";

export interface Actions {
  loggedIn: boolean;
  admin: boolean;
  login: () => void;
  view: (url: string, alt: string) => void;
  toast: (m: string) => void;
  error: (e: unknown) => void;
  change: (p: Post) => void;
  remove: (id: string) => void;
  /** Tải lại danh sách sau khi admin đổi trạng thái. */
  reload: () => void;
}

const color = (a: Author) => ({ "--c": colorOf(a.player) }) as CSSProperties;
/** Thành viên hiện tên trong đội; người ngoài hiện tên Discord/Steam của họ. */
const nameOf = (a: Author) => a.player ?? a.name;

const VIA = { discord: "từ Discord", steam: "từ Steam", guest: "khách" };

function Rich({ text }: { text: string }) {
  return splitTags(text).map((x, i) =>
    typeof x === "string" ? (
      x
    ) : (
      <span key={i} className={s.tag} style={{ "--c": colorOf(x.player) } as CSSProperties}>
        @{x.player}
      </span>
    ),
  );
}

/** Các việc phụ ở góc bài hoặc cuối bình luận. */
function Extras({ kind, item, a, onGone }: { kind: "post" | "comment"; item: Post | Comment; a: Actions; onGone: () => void }) {
  const what = kind === "post" ? "bài" : "bình luận";
  const run = (f: () => Promise<unknown>, done?: string) => async () => {
    try {
      await f();
      if (done) a.toast(done);
    } catch (e) {
      a.error(e);
    }
  };
  const del = () => {
    if (!confirm(`Xóa ${what} này? Không lấy lại được.`)) return;
    run(async () => {
      await api(`${kind === "post" ? "posts" : "comments"}/${item.id}`, "DELETE");
      onGone();
    }, `Đã xóa ${what}`)();
  };
  const ban = () => {
    const banned = !item.author.banned;
    if (banned && !confirm(`Khóa ${nameOf(item.author)}? Người này sẽ không đăng hay bình luận được nữa.`)) return;
    run(async () => {
      await api("admin", "PUT", { userId: item.author.id, banned });
      a.reload();
    }, banned ? "Đã khóa" : "Đã mở khóa")();
  };
  return (
    <span className={s.extras}>
      {a.admin && (item.state !== "live" || !!item.reports) && (
        <button
          type="button"
          className={s.link}
          onClick={run(async () => {
            await api("admin", "POST", { kind, id: item.id });
            a.reload();
          }, item.state === "live" ? "Đã bỏ qua báo cáo" : "Đã cho hiện")}
        >
          {item.state === "live" ? "Bỏ qua báo cáo" : "Cho hiện"}
        </button>
      )}
      {a.admin && !item.own && (
        <button type="button" onClick={ban}>
          {item.author.banned ? "Mở khóa" : "Khóa người này"}
        </button>
      )}
      {item.own || a.admin ? (
        <button type="button" onClick={del}>
          Xóa
        </button>
      ) : (
        <button
          type="button"
          onClick={() =>
            a.loggedIn ? run(() => api("reports", "POST", { kind, id: item.id }), "Đã gửi báo cáo")() : a.login()
          }
        >
          Báo cáo
        </button>
      )}
    </span>
  );
}

export function CommentLine({ c, a, onGone }: { c: Comment; a: Actions; onGone: () => void }) {
  return (
    <li>
      <b style={color(c.author)}>{nameOf(c.author)}</b>: <Rich text={c.text} />
      {c.state === "hidden" && <em className={s.note}> Đang ẩn vì bị báo cáo.</em>}
      {c.state === "live" && !!c.reports && <em className={s.note}> {c.reports} người báo cáo.</em>}
      <Extras kind="comment" item={c} a={a} onGone={onGone} />
    </li>
  );
}

const NOTE = {
  live: null,
  pending: "Đang chờ duyệt. Bài có hình đầu tiên của bạn cần admin xem qua, sau đó sẽ lên ngay.",
  hidden: "Đang ẩn vì bị báo cáo, chờ admin xem lại.",
};

export function PostItem({ p, a }: { p: Post; a: Actions }) {
  const [reply, setReply] = useState("");
  const [busy, setBusy] = useState(false);
  const [hit, setHit] = useState<Reaction | null>(null);
  const live = p.state === "live";

  const react = async (kind: Reaction) => {
    if (!a.loggedIn) return a.login();
    const next = p.mine === kind ? null : kind;
    const reactions = { ...p.reactions };
    if (p.mine) reactions[p.mine] = (reactions[p.mine] ?? 1) - 1;
    if (next) reactions[next] = (reactions[next] ?? 0) + 1;
    setHit(next);
    a.change({ ...p, reactions, mine: next });
    try {
      await api(`posts/${p.id}/reaction`, "PUT", { kind: next });
    } catch (e) {
      a.change(p);
      a.error(e);
    }
  };

  const send = async () => {
    if (!reply.trim() || busy) return;
    setBusy(true);
    try {
      const c = await api<Comment>(`posts/${p.id}/comments`, "POST", { text: reply });
      setReply("");
      a.change({ ...p, comments: [...p.comments, c], commentCount: p.commentCount + 1 });
    } catch (e) {
      a.error(e);
    } finally {
      setBusy(false);
    }
  };

  const showAll = async () => {
    try {
      a.change(await api<Post>(`posts/${p.id}`));
    } catch (e) {
      a.error(e);
    }
  };

  return (
    <article className={s.post} style={color(p.author)}>
      <div className={s.who}>
        <b>{nameOf(p.author)}</b>
        {!p.author.player && <span>{VIA[p.author.via]}</span>}
        <Link href={`/community/${p.id}`} className={s.time}>
          <time dateTime={new Date(p.at).toISOString()} suppressHydrationWarning>
            {ago(p.at)}
          </time>
        </Link>
        <Extras kind="post" item={p} a={a} onGone={() => a.remove(p.id)} />
      </div>
      {!live && <p className={s.note}>{p.state === "pending" && !p.own ? "Đang chờ duyệt." : NOTE[p.state]}</p>}
      {live && !!p.reports && <p className={s.note}>{p.reports} người báo cáo bài này.</p>}
      {p.text && (
        <p className={`${s.txt} ${!p.images.length && p.text.length < 48 ? s.big : ""}`}>
          <Rich text={p.text} />
        </p>
      )}
      {p.images.length > 0 && (
        <div className={s.pics} data-n={p.images.length}>
          {p.images.map((img, i) => {
            const alt = `Hình ${i + 1} của ${nameOf(p.author)}`;
            return (
              <button
                key={img.url}
                type="button"
                onClick={() => a.view(img.url, alt)}
                // Một hình thì giữ gần đúng khổ gốc, chỉ cắt bớt hình quá dài.
                style={p.images.length === 1 ? { aspectRatio: Math.max(img.w / img.h, 0.8) } : undefined}
              >
                <img src={img.url} alt={alt} width={img.w} height={img.h} loading="lazy" />
              </button>
            );
          })}
        </div>
      )}
      {live && (
        <div className={s.acts}>
          {REACTIONS.map((r) => (
            <button
              key={r}
              type="button"
              aria-pressed={p.mine === r}
              className={hit === r && p.mine === r ? s.hit : undefined}
              onClick={() => react(r)}
            >
              {r}
              <i>{p.reactions[r] || ""}</i>
            </button>
          ))}
        </div>
      )}
      {p.commentCount > p.comments.length && (
        <button type="button" className={`${s.link} ${s.all}`} onClick={showAll}>
          Xem đủ {p.commentCount} bình luận
        </button>
      )}
      {p.comments.length > 0 && (
        <ul className={s.chat}>
          {p.comments.map((c) => (
            <CommentLine
              key={c.id}
              c={c}
              a={a}
              onGone={() =>
                a.change({
                  ...p,
                  comments: p.comments.filter((x) => x.id !== c.id),
                  commentCount: p.commentCount - 1,
                })
              }
            />
          ))}
        </ul>
      )}
      {live &&
        (a.loggedIn ? (
          <form
            className={s.reply}
            onSubmit={(e) => {
              e.preventDefault();
              send();
            }}
          >
            <label htmlFor={`r-${p.id}`}>Trả lời:</label>
            <input
              id={`r-${p.id}`}
              value={reply}
              maxLength={LIMITS.commentChars}
              autoComplete="off"
              enterKeyHint="send"
              onChange={(e) => setReply(e.target.value)}
            />
          </form>
        ) : (
          <button type="button" className={`${s.reply} ${s.replyGuest}`} onClick={a.login}>
            Trả lời
          </button>
        ))}
    </article>
  );
}
