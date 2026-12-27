import Image from "next/image";
import Link from "next/link";
import { Saira_Extra_Condensed } from "next/font/google";
import { chronicle } from "@/resources";
import styles from "./Timeline.module.scss";

const display = Saira_Extra_Condensed({
  weight: ["900"],
  subsets: ["latin", "vietnamese"],
  variable: "--font-crack",
});

export interface TimelineItem {
  id: string;
  kind: string;
  date: string;
  era?: string;
  title: string;
  text: string;
  img?: string;
  /** Các dấu ấn của sự kiện, cảnh riêng của sự kiện tự trình bày. */
  marks?: { name: string; text: string }[];
}

// Mỗi giai đoạn một màu, đi vòng theo palette sẵn có của site.
export const PHASE_COLORS = ["#38bdf8", "#a78bfa", "#f43f5e", "#f59e0b"];

/**
 * Hành trình dạng "vết nứt": 4 giai đoạn chính là 4 lát ảnh xiên. Rê chuột
 * (hoặc chạm/focus) vào lát nào thì lát đó giãn ra, lên màu và hiện mô tả.
 */
export function Timeline({ items }: { items: TimelineItem[] }) {
  const phases = items.filter((it) => it.kind === "phase");

  return (
    <div className={`${styles.crack} ${display.variable}`}>
      <ol className={styles.track}>
        {phases.map((phase, i) => (
          <li
            key={phase.id}
            className={styles.slice}
            tabIndex={0}
            style={{ "--c": PHASE_COLORS[i % PHASE_COLORS.length] } as React.CSSProperties}
          >
            {phase.img && (
              <div className={styles.img}>
                <Image src={phase.img} alt="" fill sizes="(max-width: 720px) 100vw, 1200px" quality={90} />
              </div>
            )}
            <div className={styles.body}>
              {phase.era && <span className={styles.era}>{phase.era}</span>}
              <h3 className={styles.title}>{phase.title.replace(/^AresVN:\s*/, "")}</h3>
              <p className={styles.text}>{phase.text}</p>
              <Link
                href={chronicle.path}
                className={styles.more}
                aria-label={`Xem chi tiết ${phase.title}`}
              >
                Xem chi tiết
              </Link>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
