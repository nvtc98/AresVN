import classNames from "classnames";
import { WEAPONS } from "@/data/players";
import { LEVELS, weaponLevels } from "./weaponLevels";
import styles from "./Roster.module.scss";

const INNER = 90;
const RING = 22;
const THICKNESS = 18;
const GAP = 3.2;
const LABEL_RADIUS = 213;
// Must match the sweep duration in Roster.module.scss.
const SWEEP_MS = 900;
const SECTOR = (2 * Math.PI) / WEAPONS.length;

// Rounded so the server and the browser render identical markup.
const point = (r: number, angle: number) =>
  `${(r * Math.sin(angle)).toFixed(1)} ${(-r * Math.cos(angle)).toFixed(1)}`;

function cellPath(sector: number, ring: number) {
  const r0 = INNER + ring * RING;
  const r1 = r0 + THICKNESS;
  const from = (sector - 0.5) * SECTOR;
  const to = (sector + 0.5) * SECTOR;
  return [
    `M${point(r0, from + GAP / r0)}`,
    `L${point(r1, from + GAP / r1)}`,
    `A${r1} ${r1} 0 0 1 ${point(r1, to - GAP / r1)}`,
    `L${point(r0, to - GAP / r0)}`,
    `A${r0} ${r0} 0 0 0 ${point(r0, from + GAP / r0)}Z`,
  ].join("");
}

function labelProps(sector: number) {
  const angle = sector * SECTOR;
  const sin = Math.sin(angle);
  const cos = Math.cos(angle);
  const dy = cos > 0.9 ? -4 : cos < -0.85 ? 18 : 6;
  return {
    x: (LABEL_RADIUS * sin).toFixed(1),
    y: (-LABEL_RADIUS * cos + dy).toFixed(1),
    textAnchor: Math.abs(sin) < 0.2 ? "middle" : sin > 0 ? "start" : "end",
  } as const;
}

/** Trailing wedge of the radar sweep, with its leading edge at 12 o'clock. */
function wedgePath(degrees: number) {
  const r = INNER + LEVELS * RING;
  return `M0 0L${point(r, (-degrees * Math.PI) / 180)}A${r} ${r} 0 0 1 ${point(r, 0)}Z`;
}

/** Buy-menu style wheel: the further out a sector is lit, the more used the weapon. */
export function WeaponWheel({ shares, img }: { shares: number[]; img: string }) {
  const levels = weaponLevels(shares);
  const top = Math.max(...levels);
  const favourites = WEAPONS.filter((_, i) => levels[i] === top);

  return (
    <svg
      className={styles.wheel}
      viewBox="-345 -240 690 480"
      role="img"
      aria-label={`Súng tủ: ${favourites.join(", ")}`}
    >
      <clipPath id="weapon-wheel-face">
        <circle r="78" />
      </clipPath>
      <image
        key={img}
        className={styles.face}
        href={img}
        x="-78"
        y="-78"
        width="156"
        height="156"
        clipPath="url(#weapon-wheel-face)"
      />
      {WEAPONS.map((weapon, sector) => {
        const isTop = levels[sector] === top;
        return (
          <g
            key={weapon}
            style={
              { "--at": `${(sector / WEAPONS.length) * SWEEP_MS}ms` } as React.CSSProperties
            }
          >
            {Array.from({ length: LEVELS }, (_, ring) => {
              const d = cellPath(sector, ring);
              return (
                <g key={ring} style={{ "--ring": ring } as React.CSSProperties}>
                  <path d={d} className={styles.cell} />
                  <path
                    d={d}
                    className={classNames(
                      styles.light,
                      ring < levels[sector] && (isTop ? styles.lightTop : styles.lightOn),
                    )}
                  />
                </g>
              );
            })}
            <text {...labelProps(sector)} className={isTop ? styles.labelTop : undefined}>
              {weapon}
            </text>
          </g>
        );
      })}
      {/* new key = the sweep runs again for every member */}
      <g key={`sweep-${img}`} className={styles.sweep} aria-hidden="true">
        <path d={wedgePath(60)} />
        <path d={wedgePath(36)} />
        <path d={wedgePath(14)} />
        <line y1={-INNER} y2={-(INNER + LEVELS * RING)} />
      </g>
    </svg>
  );
}
