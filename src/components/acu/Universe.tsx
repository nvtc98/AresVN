"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import classNames from "classnames";
import { ART, createScene, parallax, zoom } from "./garestusShader";
import { Warp } from "./Warp";
import styles from "./Universe.module.scss";

export interface UniverseSection {
  id: string;
  label: string;
  intro: string;
  items: { name: string; text: string; img?: string }[];
}

interface UniverseProps {
  sections: UniverseSection[];
  wiki: string;
  chronicle: { href: string; label: string };
}

/**
 * Chỗ của từng mục trên tranh (toạ độ ảnh gốc): tâm, bán kính, độ gần, màu.
 * `above` = nhãn nằm trên hành tinh vì nó sát mép dưới.
 */
const PLANETS: Record<
  string,
  { x: number; y: number; r: number; z: number; color: string; above?: boolean }
> = {
  factions: { x: 522, y: 375, r: 108, z: 1, color: "#ff5ad6" },
  figures: { x: 1069, y: 248, r: 76, z: 0.75, color: "#ffb24a" },
  places: { x: 300, y: 662, r: 66, z: 0.8, color: "#5ee6ff", above: true },
  layers: { x: 294, y: 104, r: 38, z: 0.4, color: "#a98bff" },
  multiverse: { x: 983, y: 66, r: 30, z: 0.35, color: "#6dffb8" },
  chronicle: { x: 1150, y: 590, r: 74, z: 1, color: "#ff6a5a", above: true },
};

const at = (id: string) => {
  const p = PLANETS[id];
  return {
    left: `${((p.x - p.r) / ART.w) * 100}%`,
    top: `${((p.y - p.r) / ART.h) * 100}%`,
    width: `${((p.r * 2) / ART.w) * 100}%`,
    "--color": p.color,
  } as React.CSSProperties;
};

export function Universe({ sections, wiki, chronicle }: UniverseProps) {
  const [arrived, setArrived] = useState(false);
  const [warpGone, setWarpGone] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  // giữ lại mục vừa đóng để tranh lùi ra từ đúng chỗ đã tiến vào
  const [focusId, setFocusId] = useState("factions");
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const planetsRef = useRef<HTMLElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);

  const section = sections.find((s) => s.id === openId) ?? null;
  const focus = PLANETS[focusId];

  const arrive = useCallback(() => setArrived(true), []);

  const open = useCallback((id: string) => {
    setOpenId(id);
    setFocusId(id);
    window.history.replaceState(null, "", `#${id}`);
  }, []);

  const close = () => {
    setOpenId(null);
    window.history.replaceState(null, "", window.location.pathname);
  };

  // Vào bằng link #mục hoặc máy bật giảm chuyển động thì bỏ qua đoạn bay.
  useEffect(() => {
    const id = window.location.hash.slice(1);
    const linked = sections.some((s) => s.id === id);
    if (linked || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setArrived(true);
      setWarpGone(true);
    }
    if (linked) open(id);
  }, [open, sections]);

  useEffect(() => {
    if (!arrived) return;
    const timer = setTimeout(() => setWarpGone(true), 900);
    return () => clearTimeout(timer);
  }, [arrived]);

  useEffect(() => {
    if (arrived) return;
    const skip = (e: KeyboardEvent) => {
      if (e.key === "Escape" || e.key === "Enter" || e.key === " ") arrive();
    };
    window.addEventListener("keydown", skip);
    return () => window.removeEventListener("keydown", skip);
  }, [arrived, arrive]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (openId && dialog && !dialog.open) dialog.showModal();
    if (!openId && dialog?.open) dialog.close();
  }, [openId]);

  // tranh động, nghiêng theo con trỏ
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let scene: ReturnType<typeof createScene> = null;
    let frame = 0;
    let tx = 0;
    let ty = 0;
    let x = 0;
    let y = 0;
    let movedAt = -Infinity;

    const render = (now: number) => {
      const t = calm ? 0 : now / 1000;
      const idle = now - movedAt > 3000 && !calm;
      x += ((idle ? Math.sin(t * 0.35) * 0.7 : tx) - x) * 0.04;
      y += ((idle ? Math.cos(t * 0.27) * 0.5 : ty) - y) * 0.04;
      scene?.draw(t, x, y);

      const s = zoom(t);
      const { clientWidth: w, clientHeight: h } = canvas;
      planetsRef.current?.querySelectorAll<HTMLElement>("[data-planet]").forEach((el) => {
        const p = PLANETS[el.dataset.planet!];
        const k = parallax(p.z) * s;
        el.style.setProperty("--dx", `${x * k * w + (p.x / ART.w - 0.5) * w * (s - 1)}px`);
        el.style.setProperty("--dy", `${y * k * h + (p.y / ART.h - 0.5) * h * (s - 1)}px`);
      });
      if (!calm) frame = requestAnimationFrame(render);
    };

    const onPointer = (e: PointerEvent) => {
      if (calm) return;
      tx = (e.clientX / window.innerWidth) * 2 - 1;
      ty = (e.clientY / window.innerHeight) * 2 - 1;
      movedAt = performance.now();
    };
    window.addEventListener("pointermove", onPointer);

    const image = new window.Image();
    image.onload = () => {
      scene = createScene(canvas, image);
      if (scene) canvas.dataset.ready = "true";
      frame = requestAnimationFrame(render);
    };
    image.src = ART.src;

    return () => {
      image.onload = null;
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", onPointer);
      scene?.dispose();
    };
  }, []);

  return (
    <div className={classNames(styles.universe, arrived && styles.arrived, openId && styles.focused)}>
      <div
        className={styles.art}
        style={{ transformOrigin: `${(focus.x / ART.w) * 100}% ${(focus.y / ART.h) * 100}%` }}
      >
        {/* ảnh tĩnh: hiện trong lúc tải và trên máy không có WebGL */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={ART.src} alt="GARESTUS giữa vũ trụ" />
        <canvas ref={canvasRef} aria-hidden />
      </div>

      <header className={styles.title}>
        <h1>
          <span>AresVN</span> Cinematic Universe
        </h1>
        <p>Chọn một hành tinh</p>
      </header>

      <nav className={styles.planets} ref={planetsRef} aria-label="Menu ACU">
        {sections.map((s) => (
          <button
            key={s.id}
            type="button"
            data-planet={s.id}
            className={classNames(styles.planet, PLANETS[s.id].above && styles.above)}
            style={at(s.id)}
            onClick={() => open(s.id)}
          >
            <span className={styles.label}>{s.label}</span>
          </button>
        ))}
        <Link
          href={chronicle.href}
          data-planet="chronicle"
          className={classNames(styles.planet, styles.above)}
          style={at("chronicle")}
        >
          <span className={styles.label}>{chronicle.label}</span>
        </Link>
      </nav>

      <dialog
        ref={dialogRef}
        className={classNames(styles.sheet, focus.x > ART.w / 2 && styles.left)}
        style={{ "--color": focus.color } as React.CSSProperties}
        aria-label={section?.label}
        onClose={close}
        // bấm ra ngoài khung thì đóng
        onClick={(e) => e.target === e.currentTarget && close()}
      >
        {section && (
          <div className={styles.sheetBody} key={section.id}>
            <button type="button" className={styles.close} onClick={close} aria-label="Đóng">
              ✕
            </button>
            <h2>{section.label}</h2>
            <p className={styles.intro}>{section.intro}</p>
            <ul>
              {section.items.map((item) => (
                <li key={item.name}>
                  {item.img && <Image src={item.img} alt="" width={48} height={48} />}
                  <div>
                    <h3>{item.name}</h3>
                    <p>{item.text}</p>
                  </div>
                </li>
              ))}
            </ul>
            <a className={styles.wiki} href={wiki} target="_blank" rel="noreferrer">
              Đọc bản đầy đủ trên AresVN Wiki
            </a>
          </div>
        )}
      </dialog>

      <div className={styles.bars} aria-hidden />

      {!warpGone && (
        <div className={styles.warp}>
          <Warp onDone={arrive} />
          <button type="button" onClick={arrive}>
            Bỏ qua
          </button>
        </div>
      )}
    </div>
  );
}
