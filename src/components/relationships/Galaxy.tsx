"use client";

import { useEffect, useRef } from "react";
import Image from "next/image";
import classNames from "classnames";
import styles from "./Galaxy.module.scss";

export interface GalaxyTeam {
  name: string;
  img: string;
  kind: "ally" | "rival";
}

interface GalaxyProps {
  teams: GalaxyTeam[];
  selected: string | null;
  onSelect: (name: string) => void;
}

const CORE = "/images/logo/Fantastic_Four_Logo_Remastered.webp";
const TAU = Math.PI * 2;
const TILT = 0.42;
/** Bán kính hai vành quỹ đạo, theo tỉ lệ R. Team chẵn ở vành trong, lẻ ở vành ngoài. */
const RINGS = [0.56, 0.95];
/** Góc mà team đang chọn được xoay tới: phía trước, hơi lệch trái. */
const FRONT = Math.PI * 0.62;
const COLORS = { ally: "34,211,238", rival: "255,77,94", violet: "150,110,255", white: "255,255,255" };

const random = (min: number, max: number) => min + Math.random() * (max - min);

/** Đốm sáng vẽ sẵn một lần rồi dán lại nhiều lần cho nhẹ máy. */
function glow(rgb: string) {
  const sprite = document.createElement("canvas");
  sprite.width = sprite.height = 64;
  const c = sprite.getContext("2d")!;
  const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.18, `rgba(${rgb},0.9)`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  c.fillStyle = g;
  c.fillRect(0, 0, 64, 64);
  return sprite;
}

export function Galaxy({ teams, selected, onSelect }: GalaxyProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const coreRef = useRef<HTMLDivElement>(null);
  const planetRefs = useRef<(HTMLButtonElement | null)[]>([]);
  // vòng vẽ chạy ngoài React nên đọc trạng thái qua ref
  const live = useRef({ teams, selected, hover: -1, dragged: false });
  live.current.teams = teams;
  live.current.selected = selected;

  useEffect(() => {
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!stage || !canvas || !context) return;

    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const sprites = {
      ally: glow(COLORS.ally),
      rival: glow(COLORS.rival),
      violet: glow(COLORS.violet),
      white: glow(COLORS.white),
    };
    const stars = Array.from({ length: 420 }, () => ({
      a: random(0, TAU),
      r: Math.random() ** 0.6 * 1.7,
      y: random(-0.55, 0.55),
      s: random(1, 4),
      phase: random(0, TAU),
    }));
    // quỹ đạo là vành bụi sao chứ không phải nét vẽ
    const dust = RINGS.flatMap((ring, i) =>
      Array.from({ length: 260 + i * 160 }, () => ({
        a: random(0, TAU),
        r: ring + random(-0.035, 0.035) * Math.random() * 2,
        y: random(-0.025, 0.025),
        s: Math.random() < 0.04 ? random(5, 9) : random(1.2, 3.2),
        speed: random(0.6, 1.4),
      })),
    );

    let frame = 0;
    let visible = true;
    let spin = 0.35;
    let zoom = 1;
    let shift = 0;
    let dragX: number | null = null;
    let travelled = 0;

    const render = (now: number) => {
      const t = calm ? 0 : now / 1000;
      const w = stage.clientWidth;
      const h = stage.clientHeight;
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) {
        canvas.width = Math.round(w * ratio);
        canvas.height = Math.round(h * ratio);
      }
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      context.clearRect(0, 0, w, h);

      const { teams, selected, hover } = live.current;
      const picked = teams.findIndex((team) => team.name === selected);
      const ease = calm ? 1 : 0.06;
      const step = TAU / teams.length;
      if (picked >= 0 && dragX === null) {
        // xoay theo đường ngắn nhất để đưa team đã chọn ra trước
        const gap = FRONT - picked * step - spin;
        spin += Math.atan2(Math.sin(gap), Math.cos(gap)) * ease;
      } else if (!calm && hover < 0 && dragX === null) {
        spin += 0.0022;
      }
      const narrow = w < 900;
      zoom += ((picked >= 0 && !narrow ? 1.12 : 1) - zoom) * ease;
      // chừa chỗ cho khung hồ sơ bên phải
      shift += ((picked >= 0 && !narrow ? -200 : 0) - shift) * ease;

      // màn hẹp: dựng quỹ đạo đứng hơn cho các hành tinh đỡ chen nhau
      const tilt = w < 600 ? 0.85 : TILT;
      const R = Math.min(w * 0.4, h * 0.66) * zoom;
      const cx = w / 2 + shift;
      const cy = h * 0.46;
      const project = (a: number, r: number, y = 0) => {
        const depth = Math.sin(a) * r;
        const s = 1 + depth / 4;
        return { x: cx + Math.cos(a) * r * R * s, y: cy + (depth * tilt + y * 0.35) * R * s, s, depth };
      };
      const dot = (sprite: HTMLCanvasElement, x: number, y: number, size: number, alpha = 1) => {
        context.globalAlpha = alpha;
        context.drawImage(sprite, x - size / 2, y - size / 2, size, size);
      };

      context.globalCompositeOperation = "lighter";

      // tinh vân
      for (const [sprite, x, y, size, alpha] of [
        [sprites.violet, -0.55, -0.2, 2.4, 0.16],
        [sprites.ally, 0.6, 0.18, 2, 0.1],
        [sprites.violet, 0.1, 0, 3, 0.14],
      ] as const) {
        dot(sprite, cx + (x + Math.sin(t * 0.07 + x * 9) * 0.08) * R, cy + y * R, size * R, alpha);
      }

      for (const star of stars) {
        const p = project(star.a + spin * 0.4, star.r, star.y);
        dot(sprites.white, p.x, p.y, star.s * p.s * 2, 0.2 + 0.4 * (0.5 + 0.5 * Math.sin(t * 2 + star.phase)));
      }

      for (const grain of dust) {
        const p = project(grain.a + spin + t * 0.025 * grain.speed, grain.r, grain.y);
        const sprite = grain.s > 4 ? sprites.ally : sprites.violet;
        dot(sprite, p.x, p.y, grain.s * p.s * 2.2, 0.3 + 0.35 * (p.depth + 1) * 0.5);
      }

      teams.forEach((team, i) => {
        const p = project(spin + i * step, RINGS[i % 2]);
        const on = i === picked || i === hover;
        const rgb = COLORS[team.kind];
        const mx = (cx + p.x) / 2;
        const my = (cy + p.y) / 2 - R * 0.16;

        // tia năng lượng: một lớp nhoè rộng và một lõi mảnh
        const beam = context.createLinearGradient(cx, cy, p.x, p.y);
        beam.addColorStop(0, "rgba(190,215,255,0.9)");
        beam.addColorStop(1, `rgba(${rgb},${on ? 0.9 : 0.25})`);
        context.strokeStyle = beam;
        for (const [width, alpha] of [[on ? 14 : 7, on ? 0.2 : 0.08], [on ? 2 : 1, on ? 0.95 : 0.45]]) {
          context.globalAlpha = alpha;
          context.lineWidth = width;
          context.beginPath();
          context.moveTo(cx, cy);
          context.quadraticCurveTo(mx, my, p.x, p.y);
          context.stroke();
        }
        const sparks = on ? 5 : 2;
        for (let j = 0; j < sparks; j++) {
          const u = (t * 0.35 + j / sparks + i * 0.13) % 1;
          const v = 1 - u;
          dot(
            sprites[team.kind],
            v * v * cx + 2 * v * u * mx + u * u * p.x,
            v * v * cy + 2 * v * u * my + u * u * p.y,
            on ? 22 : 13,
            Math.sin(u * Math.PI),
          );
        }

        const planet = planetRefs.current[i];
        if (!planet) return;
        dot(sprites[team.kind], p.x, p.y, R * 0.5 * p.s, on ? 0.7 : 0.3);
        const scale = p.s * (i === picked ? 1.3 : on ? 1.1 : 1) * Math.max(0.55, Math.min(1, R / 420));
        planet.style.transform = `translate(${p.x}px, ${p.y}px) translate(-50%, -50%) scale(${scale})`;
        planet.style.zIndex = p.depth > 0 ? "3" : "1";
        planet.style.opacity = picked >= 0 && !on ? "0.45" : "1";
      });

      context.globalAlpha = 1;
      context.globalCompositeOperation = "source-over";

      const core = coreRef.current;
      if (core) {
        const float = calm ? 0 : Math.sin(t) * 6;
        core.style.transform = `translate(${cx}px, ${cy + float}px) translate(-50%, -50%) scale(${(R * 1.1) / 480})`;
      }
    };

    const loop = (now: number) => {
      render(now);
      frame = requestAnimationFrame(loop);
    };
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      cancelAnimationFrame(frame);
      if (visible) frame = requestAnimationFrame(loop);
    });
    observer.observe(stage);

    // kéo ngang để tự xoay thiên hà
    const down = (e: PointerEvent) => {
      dragX = e.clientX;
      travelled = 0;
      live.current.dragged = false;
    };
    const move = (e: PointerEvent) => {
      if (dragX === null) return;
      spin -= (e.clientX - dragX) * 0.006;
      travelled += Math.abs(e.clientX - dragX);
      dragX = e.clientX;
      if (travelled > 6) live.current.dragged = true;
    };
    const up = () => {
      dragX = null;
    };
    stage.addEventListener("pointerdown", down);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      stage.removeEventListener("pointerdown", down);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    };
  }, []);

  return (
    <div className={styles.stage} ref={stageRef}>
      <canvas ref={canvasRef} aria-hidden />
      <div className={styles.core} ref={coreRef}>
        <Image src={CORE} alt="AresVN" width={480} height={480} priority />
      </div>
      {teams.map((team, i) => (
        <button
          key={team.name}
          type="button"
          ref={(el) => {
            planetRefs.current[i] = el;
          }}
          className={classNames(
            styles.planet,
            team.kind === "rival" && styles.rival,
            selected === team.name && styles.active,
          )}
          aria-pressed={selected === team.name}
          onPointerEnter={(e) => {
            if (e.pointerType !== "touch") live.current.hover = i;
          }}
          onPointerLeave={() => {
            live.current.hover = -1;
          }}
          onFocus={(e) => {
            if (e.currentTarget.matches(":focus-visible")) live.current.hover = i;
          }}
          onBlur={() => {
            live.current.hover = -1;
          }}
          onClick={() => !live.current.dragged && onSelect(team.name)}
        >
          <span className={styles.globe}>
            <Image src={team.img} alt="" fill sizes="140px" draggable={false} />
          </span>
          <span className={styles.label}>{team.name}</span>
        </button>
      ))}
    </div>
  );
}
