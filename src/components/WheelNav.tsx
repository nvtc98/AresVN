"use client";

import { type MouseEvent, type PointerEvent, useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import classNames from "classnames";
import {
  about,
  blog,
  chronicle,
  community,
  gallery,
  home,
  members,
  relationshipsPage,
  routes,
  testimonialsPage,
  work,
} from "@/resources";
import styles from "./WheelNav.module.scss";

const LOGO = "/images/logo/AresVN-logo.png";
/** Logo phát sáng nền trong suốt; vòng tròn của nó ở đúng tâm, bán kính 0,187 cạnh ảnh. */
const GLOW = "/images/logo/Fantastic_Four_Logo_Glow.webp";
/** Cạnh ảnh để vòng sáng trùng viền trong (bán kính 92) của vòng chọn. */
const GLOW_SIZE = 92 / 0.187;

/** Mỗi trang một múi, theo chiều kim đồng hồ từ đỉnh. Nền giữ nguyên, chỉ đổi màu theo mục. */
const PAGES = [
  { href: "/", label: home.label, tint: "#23307d" },
  { href: "/about", label: about.label, tint: "#4a2f96" },
  { href: "/work", label: work.label, tint: "#3b4a60" },
  { href: "/blog", label: blog.label, tint: "#3b4a60" },
  { href: "/members", label: members.label, tint: "#8f2032" },
  { href: "/gallery", label: gallery.label, tint: "#0b645c" },
  { href: "/relationships", label: relationshipsPage.label, tint: "#80480c" },
  { href: "/testimonials", label: testimonialsPage.label, tint: "#7a2468" },
  { href: community.path, label: community.label, tint: "#0d5a86" },
].filter((p) => routes[p.href as keyof typeof routes]);

const N = PAGES.length;
const STEP = (Math.PI * 2) / N;
const HOLD_MS = 220;
const DRAG_PX = 6;
/** Khe hở giữa logo và mép màn hình; khớp với --gap trong SCSS. */
const GAP = 8;
const KNOB_ID = "menu-knob";
const START_LABEL = "Bắt đầu →";
const PLACE_KEY = "aresvn-menu-place";

const point = (r: number, a: number) =>
  `${(r * Math.sin(a)).toFixed(1)} ${(-r * Math.cos(a)).toFixed(1)}`;

const slicePath = (i: number) => {
  const a = (i - 0.5) * STEP + 0.02;
  const b = (i + 0.5) * STEP - 0.02;
  return `M${point(92, a)}L${point(240, a)}A240 240 0 0 1 ${point(240, b)}L${point(92, b)}A92 92 0 0 0 ${point(92, a)}Z`;
};

const tickPath = (i: number) =>
  `M${point(45, (i - 0.5) * STEP + 0.09)}A45 45 0 0 1 ${point(45, (i + 0.5) * STEP - 0.09)}`;

/** Đặt logo ở tỉ lệ (x, y) của màn hình, 0..1 mỗi chiều. */
function place(knob: HTMLElement, x: number, y: number) {
  knob.style.setProperty("--x", String(Math.min(1, Math.max(0, x))));
  knob.style.setProperty("--y", String(Math.min(1, Math.max(0, y))));
  knob.dataset.placed = "true";
}

/** Khoảng còn trống để đặt logo, tính bằng px. */
function room(knob: HTMLElement) {
  const { clientWidth, clientHeight } = document.documentElement;
  return {
    w: clientWidth - knob.offsetWidth - 2 * GAP,
    h: clientHeight - knob.offsetHeight - 2 * GAP,
  };
}

/** Dính vào mép gần nhất trong bốn mép, trả về vị trí cuối. */
function snap(knob: HTMLElement, x: number, y: number) {
  const { w, h } = room(knob);
  const toEdges = [x * w, (1 - x) * w, y * h, (1 - y) * h];
  const edge = toEdges.indexOf(Math.min(...toEdges));
  const spot = { x: edge === 0 ? 0 : edge === 1 ? 1 : x, y: edge === 2 ? 0 : edge === 3 ? 1 : y };
  place(knob, spot.x, spot.y);
  return spot;
}

/** Cho kéo logo tới mép khác và nhớ vị trí. Trả về props cho nút và hàm hỏi "vừa kéo xong?". */
function useDraggable() {
  const ref = useRef<HTMLButtonElement>(null);
  const drag = useRef({ id: -1, dx: 0, dy: 0, startX: 0, startY: 0, moved: false });

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(PLACE_KEY) ?? "null");
      if (ref.current && Number.isFinite(saved?.x) && Number.isFinite(saved?.y)) {
        snap(ref.current, saved.x, saved.y);
      }
    } catch {
      // Trình duyệt chặn lưu trữ: logo nằm ở góc mặc định.
    }
  }, []);

  const follow = (e: PointerEvent<HTMLButtonElement>) => {
    const d = drag.current;
    if (d.id !== e.pointerId) return;
    if (!d.moved && Math.hypot(e.clientX - d.startX, e.clientY - d.startY) < DRAG_PX) return;
    const knob = e.currentTarget;
    d.moved = true;
    knob.dataset.dragging = "true";
    delete knob.dataset.snapping;
    const { w, h } = room(knob);
    place(knob, (e.clientX - d.dx - GAP) / w, (e.clientY - d.dy - GAP) / h);
  };

  const end = () => {
    const knob = ref.current;
    const d = drag.current;
    if (d.id < 0 || !knob) return;
    d.id = -1;
    delete knob.dataset.dragging;
    if (!d.moved) return;
    // Cú click do lần kéo này sinh ra (nếu có) đến ngay sau đây, trước timeout.
    setTimeout(() => {
      d.moved = false;
    });
    const { style } = knob;
    const [x, y] = ["--x", "--y"].map((v) => Number(style.getPropertyValue(v)));
    knob.dataset.snapping = "true"; // chỉ trượt mượt khi vừa thả tay
    const spot = snap(knob, x, y);
    try {
      localStorage.setItem(PLACE_KEY, JSON.stringify(spot));
    } catch {
      // Không lưu được thì vị trí chỉ giữ tới khi tải lại trang.
    }
  };

  const handlers = {
    onPointerDown: (e: PointerEvent<HTMLButtonElement>) => {
      if (e.button !== 0 || drag.current.id >= 0) return;
      const box = e.currentTarget.getBoundingClientRect();
      drag.current = {
        id: e.pointerId,
        dx: e.clientX - box.left,
        dy: e.clientY - box.top,
        startX: e.clientX,
        startY: e.clientY,
        moved: false,
      };
      e.currentTarget.setPointerCapture(e.pointerId);
    },
    onPointerMove: follow,
    onPointerUp: (e: PointerEvent<HTMLButtonElement>) => {
      follow(e); // thả nhanh thì sự kiện di chuyển cuối có thể chưa tới
      end();
    },
    onPointerCancel: end,
  };

  /** Cú click ngay sau khi kéo không được mở vòng. */
  const justDragged = () => drag.current.moved;

  return { ref, handlers, justDragged };
}

/**
 * Nút ở trang chủ, dẫn vào trang Thông tin. Bấm thì nút co lại thành logo, bay về chỗ của
 * menu nổi và ở lại đó, để người xem hiểu logo chính là nơi mở menu.
 */
export function HomeStart() {
  const ref = useRef<HTMLAnchorElement>(null);
  const [launched, setLaunched] = useState(false);

  const launch = (e: MouseEvent) => {
    const knob = document.getElementById(KNOB_ID);
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || !knob || !ref.current) return;
    const from = ref.current.getBoundingClientRect();
    const to = knob.getBoundingClientRect();
    knob.style.setProperty("--from-x", `${from.left + from.width / 2 - to.left - to.width / 2}px`);
    knob.style.setProperty("--from-y", `${from.top + from.height / 2 - to.top - to.height / 2}px`);
    knob.style.setProperty("--from-w", `${from.width}px`);
    knob.style.setProperty("--from-h", `${from.height}px`);
    knob.dataset.launched = "true";
    setLaunched(true);
  };

  return (
    <Link ref={ref} href="/about" className={styles.start} data-launched={launched} onClick={launch}>
      {START_LABEL}
    </Link>
  );
}

/**
 * Điều hướng chính: logo mờ ở góc trên trái, bấm (hoặc phím Q) thì bung vòng chọn
 * giữa màn hình. Logo kéo được và tự dính mép. Giữ Q, rê chuột rồi thả là tới thẳng trang.
 */
export function WheelNav({ floating = false }: { floating?: boolean }) {
  const pathname = usePathname() ?? "";
  const router = useRouter();
  // Biên niên sử là phần mở rộng của trang Thông tin nên tính là đang ở đó.
  const section = pathname === chronicle.path ? "/about" : pathname;
  const current = PAGES.findIndex((p) =>
    p.href === "/" ? section === "/" : section === p.href || section.startsWith(`${p.href}/`),
  );

  const knob = useDraggable();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState(-1);

  // Trình xử lý phím và chuyển trang chạy ngoài render nên đọc trạng thái qua ref.
  const live = useRef({ open, selected, pathname, current, held: 0, aimed: false });
  live.current = { ...live.current, open, selected, pathname, current };

  const show = useCallback(() => {
    const dialog = dialogRef.current;
    if (!dialog || dialog.open) return;
    for (const p of PAGES) router.prefetch(p.href);
    dialog.showModal();
    const links = dialog.querySelectorAll("a");
    links[Math.max(0, live.current.current)]?.focus({ preventScroll: true });
    setSelected(live.current.current);
    // Đợi một khung hình để trình duyệt có trạng thái đầu cho hiệu ứng bung ra.
    requestAnimationFrame(() => requestAnimationFrame(() => setOpen(true)));
  }, [router]);

  const hide = useCallback(() => {
    live.current.held = 0;
    setOpen(false);
    setSelected(-1);
    dialogRef.current?.close();
  }, []);

  /** Vòng vẫn mở với múi đã chọn sáng lên, trang mới tới là đóng ngay (effect bên dưới). */
  const go = useCallback(
    (i: number) => {
      const page = PAGES[i];
      if (!page) return;
      if (page.href === live.current.pathname) {
        hide();
        return;
      }
      live.current.held = 0;
      setSelected(i);
      router.push(page.href);
    },
    [hide, router],
  );

  // Tới trang mới (kể cả bằng nút Back) thì đóng vòng lại.
  // biome-ignore lint/correctness/useExhaustiveDependencies: chỉ chạy khi đổi trang
  useEffect(() => {
    hide();
    if (pathname === "/") delete knob.ref.current?.dataset.launched;
  }, [pathname]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if ((e.target as HTMLElement).closest?.("input, textarea, select, [contenteditable]")) return;
      if (e.code === "KeyQ" && !e.repeat) {
        if (live.current.open) {
          hide();
        } else if (!document.querySelector("dialog[open]")) {
          show();
          live.current.held = performance.now();
          live.current.aimed = false;
        }
        return;
      }
      const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
      if (live.current.open && step) {
        e.preventDefault();
        const next = (Math.max(0, live.current.selected) + step + N) % N;
        dialogRef.current?.querySelectorAll("a")[next]?.focus();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const { held, aimed, selected } = live.current;
      if (e.code !== "KeyQ" || !held) return;
      live.current.held = 0;
      if (aimed && performance.now() - held > HOLD_MS) go(selected);
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [go, hide, show]);

  // Trang phía sau không cuộn theo khi vòng đang mở.
  useEffect(() => {
    const dialog = dialogRef.current;
    const stop = (e: Event) => e.preventDefault();
    dialog?.addEventListener("wheel", stop, { passive: false });
    return () => dialog?.removeEventListener("wheel", stop);
  }, []);

  // Đang giữ Q thì chỉ cần hất chuột về hướng nào là chọn múi đó.
  const aim = (e: PointerEvent) => {
    if (!live.current.held) return;
    const dx = e.clientX - window.innerWidth / 2;
    const dy = e.clientY - window.innerHeight / 2;
    if (Math.hypot(dx, dy) < 60) return;
    live.current.aimed = true;
    const angle = (Math.atan2(dx, -dy) + Math.PI * 2) % (Math.PI * 2);
    setSelected(Math.round(angle / STEP) % N);
  };

  const onLink = (e: MouseEvent, i: number) => {
    e.stopPropagation();
    if (e.metaKey || e.ctrlKey || e.shiftKey) return; // để trình duyệt mở tab mới
    e.preventDefault();
    go(i);
  };

  return (
    <nav className={classNames(styles.nav, floating && styles.floating)} aria-label="Điều hướng chính">
      <button
        type="button"
        ref={knob.ref}
        className={styles.knob}
        id={KNOB_ID}
        data-snap
        data-start-label={START_LABEL}
        data-home={pathname === "/" || undefined}
        {...knob.handlers}
        onClick={() => !knob.justDragged() && show()}
        aria-label="Mở menu"
        aria-haspopup="dialog"
        title="Mở menu (phím Q)"
      >
        <svg viewBox="-50 -50 100 100" aria-hidden>
          {PAGES.map((p, i) => (
            <path key={p.href} d={tickPath(i)} data-current={i === current} />
          ))}
        </svg>
        <Image src={LOGO} alt="" width={38} height={40} priority draggable={false} />
      </button>

      {/* biome-ignore lint/a11y/useKeyWithClickEvents: Esc do dialog tự xử lý */}
      <dialog
        ref={dialogRef}
        className={classNames(styles.overlay, open && styles.open)}
        aria-label="Chọn trang"
        onClick={hide}
        onPointerMove={aim}
        onCancel={(e) => {
          e.preventDefault();
          hide();
        }}
      >
        <div
          className={styles.backdrop}
          style={{ backgroundColor: `${PAGES[selected]?.tint ?? "#14161c"}4d` }} // 4d = 30% đậm
          aria-hidden
        />

        <svg className={styles.wheel} viewBox="-250 -250 500 500">
          <title>Chọn trang</title>
          {PAGES.map((p, i) => (
            <a
              key={p.href}
              href={p.href}
              aria-label={p.label}
              aria-current={i === current ? "page" : undefined}
              data-selected={i === selected}
              onClick={(e) => onLink(e, i)}
              onPointerEnter={(e) => e.pointerType !== "touch" && setSelected(i)}
              onFocus={() => setSelected(i)}
            >
              <path d={slicePath(i)} />
            </a>
          ))}
          {/* Tia sáng của logo phủ lên các múi, chữ nằm trên cùng để luôn đọc rõ. */}
          <circle r="92" />
          <image
            href={GLOW}
            x={-GLOW_SIZE / 2}
            y={-GLOW_SIZE / 2}
            width={GLOW_SIZE}
            height={GLOW_SIZE}
          />
          <g aria-hidden>
            {PAGES.map((p, i) => (
              <text
                key={p.href}
                data-selected={i === selected}
                x={(171 * Math.sin(i * STEP)).toFixed(1)}
                y={(-171 * Math.cos(i * STEP)).toFixed(1)}
              >
                {p.label}
              </text>
            ))}
          </g>
        </svg>
      </dialog>
    </nav>
  );
}
