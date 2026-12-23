"use client";

import { type CSSProperties, type KeyboardEvent, useEffect, useRef, useState } from "react";
import { colorOf, LIMITS, PLAYERS, type Post, squash } from "@/lib/community/types";
import { api, shrink } from "./client";
import s from "./Community.module.scss";

const canHover = () => matchMedia("(hover: hover)").matches;

interface Props {
  loggedIn: boolean;
  onLogin: () => void;
  onPosted: (p: Post) => void;
  onError: (e: unknown) => void;
  toast: (m: string) => void;
}

export function Composer({ loggedIn, onLogin, onPosted, onError, toast }: Props) {
  const box = useRef<HTMLTextAreaElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [pics, setPics] = useState<{ blob: Blob; url: string }[]>([]);
  const [tag, setTag] = useState<string | null>(null);
  const [cur, setCur] = useState(0);
  const [busy, setBusy] = useState(false);
  const [mouse, setMouse] = useState(true);

  useEffect(() => setMouse(canHover()), []);

  // Phím Y để nói, như trong game.
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key.toLowerCase() !== "y" || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement;
      if (t.closest("input, textarea, select, [contenteditable]") || document.querySelector("dialog[open]")) return;
      e.preventDefault();
      if (!loggedIn) return onLogin();
      box.current?.focus({ preventScroll: true });
      box.current?.scrollIntoView({ block: "center" });
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [loggedIn, onLogin]);

  if (!loggedIn)
    return (
      <button type="button" className={`${s.say} ${s.sayRow} ${s.sayGuest}`} onClick={onLogin}>
        <span className={s.sayLabel}>Nói với tất cả:</span>
        <span className={s.hint}>{mouse ? "nhấn Y để nói" : "chạm để nói"}</span>
      </button>
    );

  const options = tag === null ? [] : PLAYERS.filter((p) => squash(p).startsWith(squash(tag)));
  const track = () => {
    const t = box.current!;
    const m = t.value.slice(0, t.selectionStart).match(/@([^@\n]{0,12})$/);
    setTag(m ? m[1] : null);
    setCur(0);
  };
  const replaceTag = (name: string) => {
    const t = box.current!;
    const at = t.selectionStart;
    const head = t.value.slice(0, at).replace(/@[^@\n]*$/, `@${name} `);
    setText((head + t.value.slice(at)).slice(0, LIMITS.postChars));
    setTag(null);
    requestAnimationFrame(() => t.setSelectionRange(head.length, head.length));
  };
  const startTag = () => {
    const t = box.current!;
    t.focus();
    t.setRangeText("@", t.selectionStart, t.selectionEnd, "end");
    setText(t.value);
    track();
  };

  const add = async (files: File[]) => {
    const room = LIMITS.imagesPerPost - pics.length;
    if (files.length > room) toast(`Tối đa ${LIMITS.imagesPerPost} hình mỗi bài`);
    for (const f of files.slice(0, room)) {
      try {
        const blob = await shrink(f);
        setPics((p) => (p.length < LIMITS.imagesPerPost ? [...p, { blob, url: URL.createObjectURL(blob) }] : p));
      } catch (e) {
        onError(e);
      }
    }
  };
  const drop = (i: number) => {
    URL.revokeObjectURL(pics[i].url);
    setPics(pics.filter((_, k) => k !== i));
  };

  const empty = !text.trim() && !pics.length;
  const send = async () => {
    if (empty || busy) return;
    setBusy(true);
    try {
      const f = new FormData();
      f.set("text", text);
      pics.forEach((p, i) => f.append("image", p.blob, `${i}.jpg`));
      const post = await api<Post>("posts", "POST", f);
      pics.forEach((p) => URL.revokeObjectURL(p.url));
      setText("");
      setPics([]);
      setTag(null);
      onPosted(post);
    } catch (e) {
      onError(e); // giữ nguyên chữ và hình để gửi lại
    } finally {
      setBusy(false);
    }
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.nativeEvent.isComposing) return;
    if (options.length) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        setCur((c) => (c + (e.key === "ArrowDown" ? 1 : options.length - 1)) % options.length);
        return;
      }
      if (e.key === "Enter" || e.key === "Tab") {
        e.preventDefault();
        replaceTag(options[cur]);
        return;
      }
    }
    if (e.key === "Escape") options.length ? setTag(null) : box.current?.blur();
    if (e.key === "Enter" && !e.shiftKey && canHover()) {
      e.preventDefault();
      send();
    }
  };

  const left = LIMITS.postChars - text.length;
  return (
    <form
      className={s.say}
      onSubmit={(e) => {
        e.preventDefault();
        send();
      }}
    >
      {pics.length > 0 && (
        <div className={s.previews}>
          {pics.map((p, i) => (
            <div key={p.url}>
              <img src={p.url} alt={`Hình ${i + 1} sắp đăng`} />
              <button type="button" onClick={() => drop(i)} aria-label={`Bỏ hình ${i + 1}`}>
                Bỏ
              </button>
            </div>
          ))}
        </div>
      )}
      <div className={s.sayRow}>
        <label className={s.sayLabel} htmlFor="community-say">
          Nói với tất cả:
        </label>
        <textarea
          id="community-say"
          ref={box}
          rows={1}
          maxLength={LIMITS.postChars}
          value={text}
          placeholder="gõ gì đó, @ để gắn thẻ"
          aria-autocomplete="list"
          aria-controls="community-tags"
          onChange={(e) => {
            setText(e.target.value);
            track();
          }}
          onKeyDown={onKeyDown}
          onClick={track}
          onBlur={() => setTag(null)}
          onPaste={(e) => {
            const files = [...e.clipboardData.files].filter((f) => f.type.startsWith("image/"));
            if (files.length) {
              e.preventDefault();
              add(files);
            }
          }}
        />
      </div>
      <div className={s.tools}>
        <button type="button" className={s.link} onClick={() => picker.current?.click()}>
          Thêm hình
        </button>
        <input
          ref={picker}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={(e) => {
            add([...(e.target.files ?? [])]);
            e.target.value = "";
          }}
        />
        <button type="button" className={s.link} onClick={startTag}>
          Gắn thẻ
        </button>
        <span className={s.count}>{left < 200 ? left : ""}</span>
        <button className={s.send} disabled={empty || busy}>
          {busy ? "Đang đăng" : "Đăng"}
        </button>
      </div>
      <div className={s.pick} id="community-tags" hidden={!options.length}>
        {options.map((p, i) => (
          <button
            key={p}
            type="button"
            tabIndex={-1}
            className={i === cur ? s.cur : undefined}
            style={{ "--c": colorOf(p) } as CSSProperties}
            onMouseDown={(e) => {
              e.preventDefault(); // giữ con trỏ trong ô chữ
              replaceTag(p);
            }}
          >
            {p}
          </button>
        ))}
      </div>
    </form>
  );
}
