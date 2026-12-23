"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { colorOf, LIMITS, type Me, type Page, type Post, type Queue } from "@/lib/community/types";
import { ApiError, api } from "./client";
import { Composer } from "./Composer";
import { type Actions, CommentLine, PostItem } from "./PostItem";
import s from "./Community.module.scss";

interface Props {
  me: Me | null;
  first: Page;
  login: { discord: boolean; steam: boolean; guest: boolean };
  waiting: number;
  /** Trang của riêng một bài. */
  single?: boolean;
}

export function Community({ me, first, login, waiting, single }: Props) {
  const router = useRouter();
  const [posts, setPosts] = useState(first.posts);
  const [next, setNext] = useState(first.next);
  /** Khác null là admin đang xem danh sách chờ duyệt. */
  const [queue, setQueue] = useState<Queue | null>(null);
  const [count, setCount] = useState(waiting);
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState("");
  const [zoom, setZoom] = useState<{ url: string; alt: string } | null>(null);
  const loginBox = useRef<HTMLDialogElement>(null);
  const viewBox = useRef<HTMLDialogElement>(null);
  const turn = useRef(0);
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState("");

  const toast = useCallback((m: string) => setMsg(m), []);
  useEffect(() => {
    if (!msg) return;
    const k = setTimeout(() => setMsg(""), 3200);
    return () => clearTimeout(k);
  }, [msg]);

  const openLogin = useCallback(() => loginBox.current?.showModal(), []);
  const onError = useCallback(
    (e: unknown) => {
      if (e instanceof ApiError && e.status === 401) openLogin();
      toast(e instanceof Error ? e.message : "Có lỗi. Thử lại sau.");
    },
    [openLogin, toast],
  );

  useEffect(() => {
    const u = new URL(location.href);
    if (!u.searchParams.has("loi")) return;
    u.searchParams.delete("loi");
    history.replaceState(null, "", u);
    toast("Đăng nhập chưa được. Thử lại nhé.");
  }, [toast]);

  const load = async (what: "feed" | "queue", before?: number) => {
    const mine = ++turn.current; // bấm nhanh nhiều lần thì chỉ giữ kết quả cuối
    setLoading(true);
    try {
      if (what === "queue") {
        const q = await api<Queue>("admin");
        if (mine !== turn.current) return;
        setQueue(q);
        setCount(q.posts.length + q.comments.length);
        setPosts(q.posts);
        setNext(null);
        return;
      }
      const page = await api<Page>(before ? `posts?before=${before}` : "posts");
      if (mine !== turn.current) return;
      setQueue(null);
      setPosts((old) => (before ? [...old, ...page.posts.filter((p) => !old.some((o) => o.id === p.id))] : page.posts));
      setNext(page.next);
    } catch (e) {
      if (mine === turn.current) onError(e);
    } finally {
      if (mine === turn.current) setLoading(false);
    }
  };

  const join = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const name = new FormData(e.currentTarget).get("name");
    setJoining(true);
    try {
      await api("auth/guest", "POST", { name });
      loginBox.current?.close();
      router.refresh(); // máy chủ trả lại `me` mới, danh sách bài đang xem giữ nguyên
    } catch (x) {
      setJoinError(x instanceof Error ? x.message : "Có lỗi. Thử lại sau.");
    } finally {
      setJoining(false);
    }
  };

  const actions: Actions = {
    loggedIn: !!me,
    admin: !!me?.admin,
    login: openLogin,
    toast,
    error: onError,
    view: (url, alt) => {
      setZoom({ url, alt });
      viewBox.current?.showModal();
    },
    change: (p) => setPosts((old) => old.map((o) => (o.id === p.id ? p : o))),
    remove: (id) => {
      if (single) return router.push("/community");
      setPosts((old) => old.filter((o) => o.id !== id));
      if (queue) setCount((c) => c - 1);
    },
    reload: () => (single ? api<Post>(`posts/${posts[0].id}`).then((p) => setPosts([p]), onError) : load(queue ? "queue" : "feed")),
  };

  const logout = async () => {
    if (me?.via === "guest" && !confirm("Thoát tên khách này? Bạn sẽ không xóa được các bài đã đăng nữa.")) return;
    await api("auth/logout", "POST").catch(onError);
    location.reload();
  };

  const back = `next=${single ? `/community/${posts[0]?.id}` : "/community"}`;
  const accounts = login.discord || login.steam;

  return (
    <div className={s.page}>
      <header className={s.top}>
        <h1>{single ? <Link href="/community">Cộng đồng</Link> : "Cộng đồng"}</h1>
        <div className={s.me}>
          {me ? (
            <>
              {me.admin && !single && (
                <button type="button" className={s.link} onClick={() => load(queue ? "feed" : "queue")}>
                  {queue ? "Xem tất cả bài" : `Chờ duyệt${count ? ` (${count})` : ""}`}
                </button>
              )}
              <span style={{ color: colorOf(me.player) }}>{me.player ?? me.name}</span>
              <button type="button" className={s.link} onClick={logout}>
                Đăng xuất
              </button>
            </>
          ) : (
            <button type="button" className={s.link} onClick={openLogin}>
              Đăng nhập
            </button>
          )}
        </div>
      </header>

      <main className={s.main} aria-busy={loading}>
        {me?.banned ? (
          <p className={s.empty}>Tài khoản này đã bị khóa. Bạn vẫn xem được bài.</p>
        ) : (
          !single &&
          !queue && (
            <Composer
              loggedIn={!!me}
              onLogin={openLogin}
              onError={onError}
              toast={toast}
              onPosted={(p) => {
                setPosts((old) => [p, ...old]);
                if (p.state === "pending") toast("Đã gửi, chờ admin duyệt");
              }}
            />
          )
        )}

        {queue && queue.comments.length > 0 && (
          <ul className={`${s.chat} ${s.queue}`}>
            {queue.comments.map((c) => (
              <CommentLine key={c.id} c={c} a={actions} onGone={() => load("queue")} />
            ))}
          </ul>
        )}

        <div className={loading ? s.dim : undefined}>
          {posts.map((p) => (
            <PostItem key={p.id} p={p} a={actions} />
          ))}
        </div>

        {!posts.length && !loading && !queue?.comments.length && (
          <p className={s.empty}>
            {queue ? "Không có gì chờ duyệt." : "Chưa ai nói gì. Bạn mở lời trước đi."}
          </p>
        )}
        {next && (
          <button type="button" className={`${s.link} ${s.older}`} disabled={loading} onClick={() => load("feed", next)}>
            {loading ? "Đang tải" : "Xem bài cũ hơn"}
          </button>
        )}
        {single && (
          <Link href="/community" className={`${s.link} ${s.older}`}>
            Xem tất cả bài
          </Link>
        )}
      </main>

      <dialog ref={loginBox} className={s.login} aria-labelledby="community-login">
        <h2 id="community-login">Vào nói chuyện</h2>
        <p>
          {!accounts && !login.guest
            ? "Trang đang tạm ngừng nhận bài mới. Bạn vẫn xem được mọi bài."
            : "Đọc thì không cần đăng nhập. Muốn đăng bài thì chọn một cách dưới đây."}
        </p>
        {login.discord && (
          <a className={`${s.prov} ${s.discord}`} href={`/api/community/auth/discord?${back}`}>
            Tiếp tục với Discord
          </a>
        )}
        {login.steam && (
          <a className={`${s.prov} ${s.steam}`} href={`/api/community/auth/steam?${back}`}>
            Tiếp tục với Steam
          </a>
        )}
        {login.guest && (
          <form className={s.guest} onSubmit={join}>
            <label htmlFor="community-name">{accounts ? "Hoặc chỉ cần một cái tên" : "Tên của bạn"}</label>
            <div>
              <input
                id="community-name"
                name="name"
                required
                maxLength={LIMITS.guestNameChars}
                autoComplete="nickname"
                aria-describedby="community-name-note"
                onChange={() => setJoinError("")}
              />
              <button className={s.send} disabled={joining}>
                Vào
              </button>
            </div>
            <small id="community-name-note" role={joinError ? "alert" : undefined} className={joinError ? s.bad : undefined}>
              {joinError || "Tên này chỉ nhớ trên trình duyệt đang dùng. Hình đầu tiên cần admin duyệt."}
            </small>
          </form>
        )}
        <button type="button" className={s.later} onClick={() => loginBox.current?.close()}>
          Để sau, xem tiếp
        </button>
      </dialog>

      <dialog
        ref={viewBox}
        className={s.view}
        aria-label="Xem hình lớn"
        onClick={() => viewBox.current?.close()}
        onClose={() => setZoom(null)}
      >
        {zoom && <img src={zoom.url} alt={zoom.alt} />}
        <button type="button" className={s.close}>
          Đóng
        </button>
      </dialog>

      <div role="status" className={`${s.toast} ${msg ? s.on : ""}`}>
        {msg}
      </div>
    </div>
  );
}
