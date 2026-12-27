"use client";

import { useEffect, useMemo, useRef } from "react";
import classNames from "classnames";
import { PHASE_COLORS, type TimelineItem } from "@/components/about/Timeline";
import { CLOCKED, FOUNDERS, type CastMember, clamp, epilogue, prologue, sceneFor, seg } from "./scenes";
import styles from "./Film.module.scss";

interface FilmProps {
  title: string;
  items: TimelineItem[];
  cast: CastMember[];
}

/** Phần đầu của mỗi cảnh mà bộ đếm ngày chạy từ mốc trước tới mốc này. */
const TRAVEL = 0.45;

const showDay = (ms: number) => {
  const d = new Date(ms);
  const two = (n: number) => String(n).padStart(2, "0");
  return `${two(d.getUTCDate())}.${two(d.getUTCMonth() + 1)}.${d.getUTCFullYear()}`;
};

/** Phần đầu của mỗi cảnh dùng để hiện chồng lên cảnh trước. */
const FADE = 0.14;

/**
 * Biên niên sử dạng phim: khung hình đứng yên, thanh cuộn là tua phim. Mọi thay
 * đổi theo cuộn được ghi thẳng vào DOM nên React không phải render lại.
 */
export function Film({ title, items, cast }: FilmProps) {
  const filmRef = useRef<HTMLDivElement>(null);
  const screenRef = useRef<HTMLDivElement>(null);

  const scenes = useMemo(() => {
    let start = 0;
    let phase = -1;
    const add = (id: string, name: string, date: string, length: number, rest: number, color: string) => {
      const scene = { id, name, date, length, rest, color, start };
      start += length;
      return scene;
    };
    const list = [
      add("intro", "Mở đầu", items[0]?.date ?? "", prologue.length, prologue.rest, PHASE_COLORS[0]),
    ];
    for (const item of items) {
      if (item.kind === "phase") phase++;
      const def = sceneFor(item.id);
      const color = PHASE_COLORS[Math.max(0, phase) % PHASE_COLORS.length];
      list.push(add(item.id, item.title, item.date, def.length, def.rest, color));
    }
    const last = list[list.length - 1];
    list.push(add("ongoing", "Vẫn đang tiếp diễn", "Hôm nay", epilogue.length, epilogue.rest, last.color));
    return list;
  }, [items]);

  const total = scenes.reduce((sum, s) => sum + s.length, 0);

  useEffect(() => {
    const film = filmRef.current;
    const screen = screenRef.current;
    if (!film || !screen) return;

    const els = Array.from(screen.querySelectorAll<HTMLElement>("[data-scene]"));
    const ticks = Array.from(screen.querySelectorAll<HTMLElement>("[data-tick]"));
    const members = Array.from(screen.querySelectorAll<HTMLElement>("[data-member]"));
    const when = screen.querySelector<HTMLElement>("[data-when]");
    // Mốc của từng cảnh; cảnh không rõ ngày giữ mốc của cảnh trước nên bộ đếm đứng yên.
    let day = Date.parse(sceneFor(items[0]?.id ?? "").day ?? "2019-02-21");
    const days = scenes.map((s, i) => {
      day = i === scenes.length - 1 ? Date.now() : Date.parse(sceneFor(s.id).day ?? "") || day;
      return day;
    });
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const at = (id: string) => scenes.findIndex((s) => s.id === id);
    const [kaleidoscope, nnn, eee, eat] = [
      "kaleidoscope",
      "nnn",
      "eee",
      "eat",
    ].map(at);

    const memberState = (name: string, k: number, p: number) => {
      const entered = FOUNDERS.includes(name) ? k > 1 || (k === 1 && p > 0.2) : k >= kaleidoscope;
      if (!entered) return "off";
      if (name === "Nomad" && nnn > 0 && k >= nnn && k < eat) return "left";
      if (name === "env1" && eee > 0 && k >= eee && k < eat && (k > eee || p > 0.5)) return "void";
      if (name === "env1" && k === eat) return "back";
      return "on";
    };

    const position = () => -film.getBoundingClientRect().top / screen.clientHeight;

    const draw = () => {
      const y = position();
      const progress = scenes.map((s) => (y - s.start) / s.length);
      let k = 0;
      progress.forEach((p, i) => {
        if (p >= 0) k = i;
      });

      scenes.forEach((s, i) => {
        const el = els[i];
        const p = progress[i];
        const next = progress[i + 1];
        const visible = (i === 0 || p >= 0) && (next === undefined || next < FADE);
        el.style.visibility = visible ? "visible" : "hidden";
        ticks[i].style.setProperty("--p", String(clamp(p)));
        if (i === k) ticks[i].setAttribute("aria-current", "true");
        else ticks[i].removeAttribute("aria-current");
        if (!visible) return;

        const def = i === 0 ? prologue : i === scenes.length - 1 ? epilogue : sceneFor(s.id);
        el.style.opacity = i === 0 ? "1" : String(seg(p, 0, def.cut ? 0.02 : FADE));
        def.update?.(el, reduced.matches ? def.rest : clamp(p));
      });

      // Ẩn ngày tháng và thanh tua cho tới khi đồng hồ mở màn dừng lại.
      screen.dataset.reel = String(k === 0 && progress[0] < CLOCKED && !reduced.matches);
      if (when) {
        const t = clamp(progress[k] / TRAVEL);
        const from = days[Math.max(0, k - 1)];
        // Ngày bí ẩn: mốc trước bị thay dần bằng dấu hỏi thay vì chạy tới mốc mới.
        const secret = scenes[k].date.startsWith("?");
        const running = t < 1 && (secret || from !== days[k]) && !reduced.matches;
        const hidden = Math.floor(t * scenes[k].date.length);
        when.textContent = !running
          ? scenes[k].date
          : secret
            ? scenes[k].date.slice(0, hidden) + showDay(from).slice(hidden)
            : showDay(from + (days[k] - from) * (1 - (1 - t) ** 3));
        when.dataset.running = String(running);
        when.style.setProperty("--c", scenes[k].color);
      }
      for (const el of members) {
        el.dataset.state = memberState(el.dataset.member ?? "", k, progress[k]);
      }
    };

    const jump = (i: number) => {
      const s = scenes[i];
      const top = film.getBoundingClientRect().top + window.scrollY;
      window.scrollTo({
        top: top + (s.start + s.length * s.rest) * screen.clientHeight,
        behavior: "instant",
      });
    };

    let raf = 0;
    const schedule = () => {
      if (!raf) {
        raf = requestAnimationFrame(() => {
          raf = 0;
          draw();
        });
      }
    };
    const onHash = () => {
      const i = at(decodeURIComponent(window.location.hash.slice(1)));
      if (i >= 0) jump(i);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (document.querySelector("dialog[open]")) return; // mũi tên đang dùng cho vòng chọn
      const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (!step) return;
      e.preventDefault();
      const y = position();
      const k = scenes.reduce((found, s, i) => (y >= s.start ? i : found), 0);
      jump(Math.min(scenes.length - 1, Math.max(0, k + step)));
    };
    const onRail = (e: MouseEvent) => {
      const link = (e.target as HTMLElement).closest<HTMLElement>("[data-tick]");
      if (!link || e.metaKey || e.ctrlKey || e.shiftKey) return;
      e.preventDefault();
      const i = ticks.indexOf(link);
      window.history.replaceState(null, "", `#${scenes[i].id}`);
      jump(i);
    };

    // Vào trang từ link thì Next giữ vị trí cuộn của trang trước: không có #cảnh
    // thì luôn chiếu từ đầu.
    if (!window.location.hash) window.scrollTo({ top: 0, behavior: "instant" });
    onHash();
    draw();
    const clock = setInterval(schedule, 5000); // đồng hồ cảnh kết vẫn chạy khi không cuộn
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    window.addEventListener("hashchange", onHash);
    window.addEventListener("keydown", onKey);
    screen.addEventListener("click", onRail);
    return () => {
      clearInterval(clock);
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      window.removeEventListener("hashchange", onHash);
      window.removeEventListener("keydown", onKey);
      screen.removeEventListener("click", onRail);
    };
  }, [scenes, items]);

  return (
    <div
      ref={filmRef}
      className={styles.film}
      style={{ "--total": total + 1 } as React.CSSProperties}
    >
      <div ref={screenRef} className={styles.screen} data-reel="true">
        <h1 className={styles.srOnly}>{title}</h1>

        <div className={classNames(styles.bar, styles.barTop)}>
          <span className={styles.when} data-when />
        </div>

        <section className={styles.scene} data-scene="intro">
          {prologue.render({
            item: items[0],
            cast,
            frames: items.flatMap((item) => (item.img ? [item.img] : [])),
          })}
        </section>

        {items.map((item, i) => {
          const def = sceneFor(item.id);
          return (
            <section
              key={item.id}
              className={styles.scene}
              data-scene={item.id}
              style={{ "--c": scenes[i + 1].color } as React.CSSProperties}
            >
              {def.render({ item, cast })}
              {!def.ownCaption && (
                <div
                  className={classNames(styles.caption, item.id === "eat" && styles.captionDark)}
                  data-part="caption"
                >
                  {!def.ownTitle && (
                    <h2 className={item.kind === "phase" ? styles.phase : styles.event}>
                      {item.title.replace(/^AresVN: /, "")}
                    </h2>
                  )}
                  {item.text && <p>{item.text}</p>}
                </div>
              )}
            </section>
          );
        })}

        <section className={styles.scene} data-scene="ongoing">
          {epilogue.render({ item: items[0], cast })}
        </section>

        <nav className={styles.rail} aria-label="Chọn cảnh">
          {scenes.map((s) => (
            <a
              key={s.id}
              href={`#${s.id}`}
              data-tick
              aria-label={s.name}
              style={{ "--n": s.length, "--c": s.color } as React.CSSProperties}
            >
              <span>{s.name}</span>
            </a>
          ))}
        </nav>

        <div className={classNames(styles.bar, styles.barBottom)}>
          <ul className={styles.cast} aria-label="Thành viên">
            {cast.map((m) => (
              <li key={m.name} data-member={m.name} data-state="off">
                {m.name}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
