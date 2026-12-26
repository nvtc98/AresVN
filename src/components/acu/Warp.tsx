"use client";

import { useEffect, useRef } from "react";

/** Thời gian bay trước khi tới nơi, mili giây. */
const DURATION = 3400;
const COLORS = ["255,255,255", "255,110,225", "120,230,255", "170,130,255", "255,160,90"];

/** Lao về phía trước giữa các vì sao: nhanh dần, rồi báo đã tới. */
export function Warp({ onDone }: { onDone: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const done = useRef(onDone);
  done.current = onDone;

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;

    const place = (z: number) => ({
      x: (Math.random() - 0.5) * 2,
      y: (Math.random() - 0.5) * 2,
      z,
      color: COLORS[Math.floor(Math.random() * COLORS.length)],
    });
    const stars = Array.from({ length: 700 }, () => place(Math.random()));
    let frame = 0;
    let start = 0;
    let previous = 0;

    const loop = (now: number) => {
      start ||= now;
      const p = Math.min(1, (now - start) / DURATION);
      const dt = Math.min(50, now - (previous || now)) / 1000;
      previous = now;

      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) {
        canvas.width = Math.round(w * ratio);
        canvas.height = Math.round(h * ratio);
      }
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      // không xoá sạch: khung cũ mờ dần để lại vệt
      context.fillStyle = "rgba(5,3,10,0.35)";
      context.fillRect(0, 0, w, h);

      const speed = 0.08 + p ** 3 * 1.7;
      const focal = Math.max(w, h) * 0.45;
      for (const star of stars) {
        const before = star.z;
        star.z -= speed * dt;
        if (star.z <= 0.03) {
          Object.assign(star, place(1));
          continue;
        }
        const near = 1 - star.z;
        context.strokeStyle = `rgba(${star.color},${0.25 + near * 0.75})`;
        context.lineWidth = 0.5 + near * 2.4;
        context.lineCap = "round";
        context.beginPath();
        context.moveTo(w / 2 + (star.x / before) * focal * 0.5, h / 2 + (star.y / before) * focal * 0.5);
        context.lineTo(w / 2 + (star.x / star.z) * focal * 0.5 + 0.5, h / 2 + (star.y / star.z) * focal * 0.5);
        context.stroke();
      }

      // ánh sáng nơi đích đến lớn dần
      const radius = Math.max(w, h) * (0.04 + p ** 4 * 0.9);
      const light = context.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, radius);
      light.addColorStop(0, `rgba(255,235,255,${p ** 3})`);
      light.addColorStop(0.35, `rgba(210,80,255,${p ** 3 * 0.5})`);
      light.addColorStop(1, "rgba(120,60,255,0)");
      context.fillStyle = light;
      context.fillRect(0, 0, w, h);

      if (p < 1) frame = requestAnimationFrame(loop);
      else done.current();
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, []);

  return <canvas ref={canvasRef} aria-hidden />;
}
