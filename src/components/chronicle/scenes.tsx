import classNames from "classnames";
import Image, { getImageProps } from "next/image";
import type { TimelineItem } from "@/components/about/Timeline";
import styles from "./Film.module.scss";

export interface CastMember {
  name: string;
  img: string;
}

/** Năm người có mặt lúc Genesis (theo mô tả trong timeline). */
export const FOUNDERS = ["h1enle", "Hyle", "Breezee", "env1", "D O R M"];

export const clamp = (x: number) => Math.min(1, Math.max(0, x));
/** Tiến độ của p trong khoảng [a, b], kẹp về 0..1. */
export const seg = (p: number, a: number, b: number) => clamp((p - a) / (b - a));
const ease = (t: number) => t * t * (3 - 2 * t);

type Update = (root: HTMLElement, p: number) => void;

interface SceneDef {
  /** Độ dài cảnh, tính bằng số màn hình phải cuộn. */
  length: number;
  /** Điểm dừng đẹp nhất của cảnh: dùng khi nhảy tới cảnh và khi giảm chuyển động. */
  rest: number;
  /** Ngày để bộ đếm chạy tới khi vào cảnh. Mốc không rõ ngày thì bỏ trống. */
  day?: string;
  /** Cảnh vào bằng cắt thẳng thay vì mờ dần. */
  cut?: boolean;
  /** Cảnh tự hiện tiêu đề, không dùng phụ đề chung. */
  ownTitle?: boolean;
  /** Cảnh tự hiện cả tiêu đề lẫn mô tả. */
  ownCaption?: boolean;
  render: (ctx: { item: TimelineItem; cast: CastMember[]; frames?: string[] }) => React.ReactNode;
  update?: Update;
}

const part = (root: HTMLElement, name: string) =>
  root.querySelector<HTMLElement>(`[data-part="${name}"]`);
const parts = (root: HTMLElement, name: string) =>
  Array.from(root.querySelectorAll<HTMLElement>(`[data-part="${name}"]`));

const Still = ({ item }: { item: TimelineItem }) =>
  item.img ? (
    <div className={styles.still} data-part="still">
      <Image src={item.img} alt="" fill sizes="100vw" quality={90} />
    </div>
  ) : null;

/* ---------- mở đầu: thước phim chạy hết, rồi năm cái tên tiến lại gần nhau ---------- */

const FAR = [
  [-34, -34],
  [34, -30],
  [-32, 32],
  [35, 26],
  [4, -40],
];

/* Các chặng của cảnh mở màn: phim chạy, phóng vào khung ngày, đồng hồ chạy, rồi tới năm cái tên. */
/** Phim dừng lại và bắt đầu phóng vào khung cuối. */
const WOUND = 0.32;
/** Khung cuối phủ kín cảnh. */
const REEL = 0.47;
/** Đồng hồ dừng ở giờ khai sinh; ngày giờ ở góc và thanh tua hiện ra. */
export const CLOCKED = 0.64;
/** 10:13, tính bằng phút. */
const BIRTH = 10 * 60 + 13;

export const prologue: SceneDef = {
  length: 6,
  rest: CLOCKED + 0.85 * (1 - CLOCKED),
  render: ({ item, frames = [] }) => (
    <>
      <div className={styles.reel} data-part="reel" aria-hidden="true">
        <div className={styles.strip} data-part="strip">
          {frames.map((src, i) => (
            <div key={src} className={styles.frame}>
              <Image src={src} alt="" fill sizes="(max-width: 720px) 90vw, 45vw" {...(i < 3 ? { priority: true } : { loading: "eager" as const })} />
            </div>
          ))}
          {[3, 2, 1].map((n) => (
            <div key={n} className={classNames(styles.frame, styles.leader)}>
              <span>{n}</span>
            </div>
          ))}
          <div className={styles.frame} data-part="target" />
          {/* đuôi phim, để bên phải khung cuối không bị trống */}
          <div className={styles.frame} />
          <div className={styles.frame} />
        </div>
      </div>
      <div className={classNames(styles.clock, styles.date)} data-part="date">
        {item.date.split(" · ")[0]}
      </div>
      <div className={styles.clock} data-part="clock">
        10:13
      </div>
      <p className={styles.hint} data-part="hint">
        Cuộn để bắt đầu
      </p>
      {FOUNDERS.map((name) => (
        <span key={name} className={styles.founder} data-part="founder">
          {name}
        </span>
      ))}
    </>
  ),
  update: (root, p) => {
    const { clientWidth: w, clientHeight: h } = root;

    const date = part(root, "date")!;
    const inReel = p < REEL;

    // Phim chạy ngang, dừng khi khung ngày ở giữa, rồi phóng tới khi khung đó
    // phủ kín cảnh. Dòng ngày thật đi theo khung nên lúc bỏ phim đi không bị giật.
    if (inReel) {
      const strip = part(root, "strip")!;
      const target = part(root, "target")!;
      const center = target.offsetLeft + target.offsetWidth / 2;
      const from = -0.06 * w;
      const x = from + (w / 2 - center - from) * ease(seg(p, 0, WOUND));
      const full = 1.04 * Math.max(w / target.offsetWidth, h / target.offsetHeight);
      const zoom = full ** ease(seg(p, WOUND, REEL));
      strip.style.transformOrigin = `${center}px 50%`;
      strip.style.transform = `translateX(${x}px) scale(${zoom})`;
      date.style.transform = `translateX(${x + center - w / 2}px) scale(${zoom / full})`;
    } else {
      date.style.transform = "none";
    }
    part(root, "reel")!.style.visibility = inReel ? "inherit" : "hidden";
    part(root, "hint")!.style.opacity = String(1 - seg(p, 0, 0.05));

    // Ngày nhường chỗ cho đồng hồ, chạy nhanh rồi chậm dần tới 10:13.
    const r = seg(p, REEL, CLOCKED);
    const q = seg(p, CLOCKED, 1);
    date.style.opacity = String(1 - seg(r, 0.12, 0.26));
    const minutes = Math.round(BIRTH * (1 - (1 - seg(r, 0.26, 1)) ** 3));
    const two = (n: number) => String(n).padStart(2, "0");
    const clock = part(root, "clock")!;
    clock.textContent = `${two(Math.floor(minutes / 60))}:${two(minutes % 60)}`;
    clock.style.opacity = String(seg(r, 0.22, 0.34) * (1 - seg(q, 0.12, 0.42)));

    const e = ease(seg(q, 0.12, 0.85));
    parts(root, "founder").forEach((el, i) => {
      const x = (FAR[i][0] * (1 - e) * w) / 100;
      const y = (FAR[i][1] * (1 - e) * h) / 100 + (i - 2) * e * h * 0.15;
      el.style.transform = `translate(-50%, -50%) translate(${x}px, ${y}px)`;
      el.style.opacity = String(seg(q, 0.04, 0.25));
    });
  },
};

/* ---------- kết: đồng hồ 10:13 chạy tới giờ thật của người xem ---------- */

const GENESIS_MINUTE = 10 * 60 + 13;
const DAY = 24 * 60;

export const epilogue: SceneDef = {
  length: 2.6,
  rest: 0.9,
  render: () => (
    <div className={styles.epilogue}>
      <div className={styles.now} data-part="now" aria-hidden>
        10:13
      </div>
      <h2 data-part="line">Câu chuyện của chúng&nbsp;tôi vẫn đang tiếp&nbsp;diễn...</h2>
    </div>
  ),
  update: (root, p) => {
    const d = new Date();
    const now = d.getHours() * 60 + d.getMinutes();
    // Quay thêm hai vòng ngày rồi dừng đúng ở hiện tại.
    const m = Math.round(
      GENESIS_MINUTE + (2 * DAY + now - GENESIS_MINUTE) * ease(seg(p, 0.16, 0.62)),
    ) % DAY;
    const two = (n: number) => String(n).padStart(2, "0");
    part(root, "now")!.textContent = `${two(Math.floor(m / 60))}:${two(m % 60)}`;
    const line = part(root, "line")!;
    const t = ease(seg(p, 0.62, 0.84));
    line.style.opacity = String(t);
    line.style.transform = `translateY(${(1 - t) * 24}px)`;
  },
};

/* ---------- kính vạn hoa ---------- */

/** Ảnh cho canvas cũng đi qua bộ nén của Next, khỏi tải file gốc vài MB. */
const optimized = (src: string) =>
  getImageProps({ src, alt: "", width: 1920, height: 1280, quality: 90 }).props.src;

let kaleidoscopeImg: HTMLImageElement | null = null;

function drawKaleidoscope(root: HTMLElement, p: number) {
  const canvas = root.querySelector("canvas");
  const ctx = canvas?.getContext("2d");
  if (!canvas || !ctx) return;
  if (!kaleidoscopeImg) {
    kaleidoscopeImg = new window.Image();
    kaleidoscopeImg.src = canvas.dataset.src ?? "";
  }
  const img = kaleidoscopeImg;
  if (!img.complete || !img.naturalWidth) {
    // Vẽ lại khi ảnh tải xong, theo tiến độ mới nhất.
    canvas.dataset.p = String(p);
    img.onload = () => drawKaleidoscope(root, Number(canvas.dataset.p));
    return;
  }

  const w = root.clientWidth;
  const h = root.clientHeight;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const pw = Math.round(w * dpr);
  const ph = Math.round(h * dpr);
  if (canvas.width !== pw) canvas.width = pw;
  if (canvas.height !== ph) canvas.height = ph;
  ctx.imageSmoothingQuality = "high";

  const wedges = 12;
  const angle = (Math.PI * 2) / wedges;
  const radius = Math.hypot(w, h) / 2;
  const scale = radius / 330;

  ctx.setTransform(dpr, 0, 0, dpr, pw / 2, ph / 2);
  ctx.rotate(p * 0.7);
  for (let i = 0; i < wedges; i++) {
    ctx.save();
    ctx.rotate(i * angle);
    if (i % 2) ctx.scale(1, -1);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, radius, -angle / 2 - 0.004, angle / 2 + 0.004);
    ctx.closePath();
    ctx.clip();
    ctx.rotate(p * 2.2);
    ctx.scale(scale, scale);
    ctx.drawImage(img, -560 - p * 80, -400 + p * 50, 1200, 800);
    ctx.restore();
  }
}

/* ---------- các cảnh theo id trong about.timeline ---------- */

const TEAR = "100% 40%, 78% 47%, 63% 41%, 47% 53%, 30% 46%, 14% 57%, 0 50%";
const TEAR_BACK = "0 50%, 14% 57%, 30% 46%, 47% 53%, 63% 41%, 78% 47%, 100% 40%";

const SCENES: Record<string, SceneDef> = {
  genesis: {
    day: "2019-02-21",
    length: 2.4,
    rest: 0.85,
    cut: true,
    render: ({ item }) => (
      <>
        <Still item={item} />
        <div className={styles.wordmark} data-part="wordmark" aria-hidden>
          AresVN
        </div>
        <div
          className={styles.tear}
          data-part="tear"
          style={{ clipPath: `polygon(0 0, 100% 0, ${TEAR})` }}
        />
        <div
          className={styles.tear}
          data-part="tear"
          style={{ clipPath: `polygon(${TEAR_BACK}, 100% 100%, 0 100%)` }}
        />
      </>
    ),
    update: (root, p) => {
      const open = Math.pow(seg(p, 0.1, 0.6), 2.2) * 105 + seg(p, 0.02, 0.1) * 0.5;
      const [top, bottom] = parts(root, "tear");
      top.style.transform = `translateY(${-open}%)`;
      bottom.style.transform = `translateY(${open}%)`;
      part(root, "still")!.style.transform = `scale(${1.3 - p * 0.3})`;
      part(root, "wordmark")!.style.opacity = String(1 - seg(p, 0.52, 0.66));
      part(root, "caption")!.style.opacity = String(seg(p, 0.66, 0.8));
    },
  },

  kaleidoscope: {
    day: "2020-12-01",
    length: 2.2,
    rest: 0.6,
    render: ({ item }) => (
      <canvas className={styles.canvas} data-src={item.img && optimized(item.img)} />
    ),
    update: drawKaleidoscope,
  },

  "civil-war": {
    day: "2021-06-01",
    length: 2,
    rest: 0.75,
    ownTitle: true,
    render: ({ item }) => (
      <>
        <div className={`${styles.half} ${styles.halfLeft}`} data-part="half">
          <Still item={item} />
          <h2>Civil War</h2>
        </div>
        <div className={`${styles.half} ${styles.halfRight}`} data-part="half">
          <Still item={item} />
          <h2 aria-hidden>Civil War</h2>
        </div>
      </>
    ),
    update: (root, p) => {
      const d = ease(seg(p, 0.2, 0.9)) * 17;
      const [left, right] = parts(root, "half");
      left.style.transform = `translateY(${-d}%)`;
      right.style.transform = `translateY(${d}%)`;
    },
  },

  // Poster chiến dịch (giữ nguyên khung để không cắt mất tên trên ảnh), rồi
  // avatar bị tráo sang người khác và trở lại như cũ.
  "emblem-lost": {
    day: "2025-07-01",
    length: 3.4,
    rest: 0.2,
    ownTitle: true,
    render: ({ item, cast }) => (
      <>
        <h2 className={styles.srOnly}>{item.title}</h2>
        <div className={styles.emblems}>
          {cast.map((m, i) => (
            <div key={m.name}>
              <Image src={m.img} alt="" fill sizes="(max-width: 720px) 50vw, 40vw" quality={90} />
              <div data-part="swap">
                <Image
                  src={cast[(i + 3) % cast.length].img}
                  alt=""
                  fill
                  sizes="(max-width: 720px) 50vw, 40vw"
                  quality={90}
                />
              </div>
            </div>
          ))}
        </div>
        <div className={styles.posterLayer} data-part="layer">
          <div className={styles.caseBackdrop}>
            <Image src={item.img ?? ""} alt="" fill sizes="50vw" />
          </div>
          <div className={styles.poster} data-part="poster">
            <Image src={item.img ?? ""} alt="" fill sizes="100vw" quality={90} />
          </div>
        </div>
      </>
    ),
    update: (root, p) => {
      part(root, "poster")!.style.transform = `scale(${0.94 + ease(seg(p, 0, 0.3)) * 0.06})`;
      part(root, "layer")!.style.opacity = String(1 - ease(seg(p, 0.34, 0.46)));
      parts(root, "swap").forEach((el, i) => {
        const t = seg(p, 0.52 + i * 0.02, 0.64 + i * 0.02) - seg(p, 0.86, 0.95);
        const hidden = (1 - t) * 100;
        el.style.clipPath = i % 2 ? `inset(${hidden}% 0 0 0)` : `inset(0 0 ${hidden}% 0)`;
      });
    },
  },

  nnn: {
    day: "2025-11-01",
    length: 1.6,
    rest: 0.6,
    render: () => (
      <p className={styles.notice} data-part="notice" aria-hidden>
        Nomad has left the team
      </p>
    ),
    update: (root, p) => {
      part(root, "notice")!.style.opacity = String(1 - seg(p, 0.5, 1) * 0.65);
    },
  },

  eee: {
    day: "2026-01-01",
    length: 2.8,
    rest: 0.5,
    render: () => (
      <div className={styles.rift} aria-hidden>
        <span className={styles.days} data-part="days">
          60
        </span>
        <span className={styles.env} data-part="env">
          env1
        </span>
      </div>
    ),
    update: (root, p) => {
      const t = seg(p, 0.12, 0.92);
      const env = part(root, "env")!;
      part(root, "days")!.textContent = String(Math.round(60 * (1 - t)));
      env.style.filter = `blur(${t * t * 38}px)`;
      env.style.opacity = String(1 - t * t);
      env.style.letterSpacing = `${t * 0.4}em`;
      env.style.marginRight = `${t * -0.4}em`;
    },
  },

  assemble: {
    day: "2026-02-27",
    length: 2,
    rest: 0.6,
    render: ({ item }) => <Still item={item} />,
    update: (root, p) => {
      part(root, "still")!.style.transform = `scale(${1 + p * 0.14})`;
    },
  },

  // Vết rách khép lại, rồi một ánh nhìn mở ra trong bóng tối.
  ee: {
    length: 2.2,
    rest: 0.8,
    render: () => (
      <>
        <div className={styles.closing} data-part="closing" />
        <div className={styles.eye} data-part="eye" />
      </>
    ),
    update: (root, p) => {
      const close = ease(seg(p, 0.05, 0.5));
      const look = ease(seg(p, 0.55, 0.8));
      const closing = part(root, "closing")!;
      closing.style.transform = `scaleX(${1 - close * 0.995})`;
      closing.style.opacity = String(1 - seg(p, 0.48, 0.56));
      const eye = part(root, "eye")!;
      eye.style.clipPath = `ellipse(50% ${look * 50}% at 50% 50%)`;
      eye.style.opacity = String(look);
    },
  },

  // Cả đội tắt dần, Hyle trước tiên, chỉ còn D O R M. Lúc này env1 đã biến mất
  // và Nomad đã rời team nên cả hai không có mặt.
  ttt: {
    length: 2.2,
    rest: 0.75,
    render: ({ cast }) => (
      <div className={styles.fasting} aria-hidden>
        {cast
          .filter((m) => m.name !== "env1" && m.name !== "Nomad")
          .map((m) => (
            <span key={m.name} data-part="faster" data-name={m.name}>
              {m.name}
            </span>
          ))}
      </div>
    ),
    update: (root, p) => {
      const all = parts(root, "faster");
      const order = [
        ...all.filter((el) => el.dataset.name === "Hyle"),
        ...all.filter((el) => el.dataset.name !== "Hyle" && el.dataset.name !== "D O R M"),
      ];
      order.forEach((el, i) => {
        const from = 0.15 + (i * 0.5) / order.length;
        el.style.opacity = String(1 - seg(p, from, from + 0.1) * 0.88);
      });
    },
  },

  eat: {
    day: "2026-02-27",
    length: 1.8,
    rest: 0.6,
    cut: true,
    render: () => (
      <div className={styles.eat} aria-hidden>
        <span data-part="eat">EAT!</span>
      </div>
    ),
    update: (root, p) => {
      part(root, "eat")!.style.transform = `scale(${0.7 + ease(seg(p, 0, 0.35)) * 0.3})`;
    },
  },

  cloak: {
    day: "2026-10-17",
    length: 1.8,
    rest: 0.8,
    render: () => (
      <div className={styles.emblem}>
        <Image src="/images/logo/AresVN-logo.png" alt="" fill sizes="60vh" />
        <div data-part="cloak">
          <Image src="/images/logo/AresVN-logo.png" alt="" fill sizes="60vh" />
        </div>
      </div>
    ),
    update: (root, p) => {
      const t = ease(seg(p, 0.12, 0.7));
      part(root, "cloak")!.style.clipPath = `inset(0 0 ${(1 - t) * 100}% 0)`;
    },
  },

  // Hồ sơ điều tra: lùi dần từ gương mặt dưới mũ trùm ra toàn banner, rồi mô tả
  // bị bôi đen lộ ra từng từ. Cuối cảnh chữ rút đi, trả lại banner nguyên vẹn.
  dormsday: {
    day: "2026-12-18",
    length: 3,
    rest: 0.8,
    cut: true,
    ownCaption: true,
    render: ({ item }) => (
      <>
        <h2 className={styles.srOnly}>{item.title}</h2>
        <div className={styles.caseBackdrop}>
          <Image src={item.img ?? ""} alt="" fill sizes="50vw" />
        </div>
        <div className={styles.caseFile}>
          <div className={styles.caseBanner} data-part="banner">
            <Image src={item.img ?? ""} alt="" fill sizes="(max-width: 720px) 250vw, 100vw" quality={90} />
          </div>
          <p className={styles.caseText} data-part="case">
            {(item.text.match(/D O R M\S*|\S+/g) ?? []).map((word, i) => (
              <span key={i} data-part="word">
                {word.replaceAll(" ", "\u00a0")}{" "}
              </span>
            ))}
          </p>
        </div>
      </>
    ),
    update: (root, p) => {
      part(root, "banner")!.style.transform = `scale(${1 + 1.5 * (1 - ease(seg(p, 0.04, 0.42)))})`;
      part(root, "case")!.style.opacity = String(seg(p, 0.36, 0.44) * (1 - seg(p, 0.88, 0.95)));
      const words = parts(root, "word");
      const shown = seg(p, 0.46, 0.76) * words.length;
      words.forEach((el, i) => {
        el.dataset.redacted = String(i >= shown);
      });
    },
  },

  // Ba dấu hỏi lật thành AAA (tầm vóc triple-A), rồi ba chữ A xếp dọc và đứng yên:
  // phần đuôi chữ trượt ra thành tên gốc, thu về sau chữ A, rồi trượt ra thành ba dấu ấn.
  aaa: {
    length: 5,
    rest: 0.95,
    ownCaption: true,
    render: ({ item }) => {
      const origin = item.title.split(" — ")[1] ?? "";
      const words = origin.split(" ");
      return (
        <>
          <h2 className={styles.srOnly}>{item.title}</h2>
          <div className={styles.mist} data-part="mist">
            <Still item={item} />
          </div>
          <div className={styles.triple}>
            <p className={styles.tripleHead} data-part="head">
              <strong>{origin}.</strong> {item.text}
            </p>
            <ul>
              {item.marks?.map((mark, i) => (
                <li key={mark.name}>
                  <h3 className={styles.srOnly}>{mark.name}</h3>
                  <div className={styles.tripleWord} aria-hidden>
                    <span className={styles.tripleLetter} data-part="letter">
                      <span data-part="ask">?</span>
                      <span data-part="a">{mark.name[0]}</span>
                    </span>
                    <span className={styles.tripleTails}>
                      <span data-part="origin">{words[i]?.slice(1)}</span>
                      <span data-part="name">{mark.name.slice(1)}</span>
                    </span>
                  </div>
                  <p data-part="note">{mark.text.replaceAll("D O R M", "D\u00a0O\u00a0R\u00a0M")}</p>
                </li>
              ))}
            </ul>
          </div>
          <p className={styles.tier} data-part="tier" aria-hidden>
            {item.text}
          </p>
        </>
      );
    },
    update: (root, p) => {
      const { clientWidth: w, clientHeight: h } = root;
      const down = ease(seg(p, 0.4, 0.52));
      const letters = parts(root, "letter");
      const big = Math.min(w * 0.34, h * 0.6);

      const mist = part(root, "mist")!;
      mist.style.opacity = String(seg(p, 0.1, 0.36));
      mist.style.transform = `scale(${1.12 - p * 0.12})`;

      letters.forEach((el, i) => {
        // Từ hàng ngang giữa màn hình về đầu mỗi dòng.
        const x = w / 2 + (i - 1) * big * 0.76 - (el.offsetLeft + el.offsetWidth / 2);
        const y = h * 0.46 - (el.offsetTop + el.offsetHeight / 2);
        const scale = 1 + (big / el.offsetHeight - 1) * (1 - down);
        el.style.transform = `translate(${x * (1 - down)}px, ${y * (1 - down)}px) scale(${scale})`;

        const turn = ease(seg(p, 0.13 + i * 0.05, 0.21 + i * 0.05));
        const [ask, a] = [part(el, "ask")!, part(el, "a")!];
        ask.style.transform = `rotateY(${Math.min(turn, 0.5) * 180}deg)`;
        a.style.transform = `rotateY(${Math.max(turn, 0.5) * 180 - 180}deg)`;
        ask.style.visibility = turn < 0.5 ? "inherit" : "hidden";
        a.style.visibility = turn < 0.5 ? "hidden" : "inherit";
      });

      part(root, "tier")!.style.opacity = String(seg(p, 0.3, 0.34) * (1 - seg(p, 0.39, 0.42)));
      part(root, "head")!.style.opacity = String(seg(p, 0.86, 0.92));

      // Đuôi chữ trượt ra từ sau chữ A: 0 là thu hết, 1 là hiện đủ.
      const slide = (el: HTMLElement, t: number) => {
        const hidden = (1 - t) * 100;
        el.style.transform = `translateX(${-hidden}%)`;
        el.style.clipPath = `inset(-20% -5% -20% ${hidden}%)`;
        el.style.visibility = t > 0 ? "inherit" : "hidden";
      };
      const names = parts(root, "name");
      const notes = parts(root, "note");
      parts(root, "origin").forEach((el, i) => {
        const back = 0.66 + i * 0.06;
        slide(el, ease(seg(p, 0.5 + i * 0.02, 0.57 + i * 0.02)) * (1 - ease(seg(p, back, back + 0.05))));
        slide(names[i], ease(seg(p, back + 0.05, back + 0.11)));
        notes[i].style.opacity = String(seg(p, back + 0.09, back + 0.13));
      });
    },
  },
};

/** Sự kiện chưa có cảnh riêng: chỉ hiện ảnh (nếu có) và phụ đề. */
const fallback: SceneDef = {
  length: 1.5,
  rest: 0.6,
  render: ({ item }) => <Still item={item} />,
};

export const sceneFor = (id: string): SceneDef => SCENES[id] ?? fallback;
