"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { GlitchFx, LetterFx } from "@once-ui-system/core";
import type { PlayerProfile } from "@/data/players";
import { WeaponWheel } from "./WeaponWheel";
import styles from "./Roster.module.scss";

const pad = (n: number) => String(n + 1).padStart(2, "0");

export function Roster({ players }: { players: PlayerProfile[] }) {
  const [isOpen, setIsOpen] = useState(false);
  // Kept after closing so the dialog still has content while it animates out.
  const [view, setView] = useState<{
    index: number;
    prev: number | null;
    dir: 1 | -1;
    /** Counts openings and switches, so the name scrambles again each time. */
    turn: number;
  } | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);

  // Sync the native <dialog> with state (gives Esc, focus trap, top layer).
  useEffect(() => {
    const d = dialogRef.current;
    if (!d) return;
    if (isOpen && !d.open) d.showModal();
    if (!isOpen && d.open) d.close();
  }, [isOpen]);

  const open = (index: number) => {
    setView({ index, prev: null, dir: 1, turn: (view?.turn ?? 0) + 1 });
    setIsOpen(true);
  };

  const go = (index: number, dir?: 1 | -1) => {
    if (!view || index === view.index) return;
    setView({
      index,
      prev: view.index,
      dir: dir ?? (index > view.index ? 1 : -1),
      turn: view.turn + 1,
    });
  };

  const step = (dir: 1 | -1) => {
    if (!view) return;
    go((view.index + dir + players.length) % players.length, dir);
  };

  const current = view ? players[view.index] : null;
  const previous = view && view.prev !== null ? players[view.prev] : null;

  return (
    <div className={styles.wrap}>
      <div className={styles.grid}>
        {players.map((player, index) => (
          <button
            key={player.name}
            type="button"
            className={styles.card}
            style={
              {
                "--tint": player.game.cs.color ?? undefined,
                "--delay": `${index * 60}ms`,
              } as React.CSSProperties
            }
            onClick={() => open(index)}
            aria-label={`${player.name} – ${player.game.cs.role}`}
          >
            <div className={styles.portrait}>
              <Image
                src={`/${player.img}`}
                alt=""
                fill
                sizes="(max-width: 560px) 90vw, 280px"
              />
            </div>
            <div className={styles.shade} />
            <div className={styles.scan} />
            <span className={styles.number}>{pad(index)}</span>
            <div className={styles.info}>
              <span className={styles.role}>{player.game.cs.role}</span>
              <span className={styles.name}>{player.name}</span>
            </div>
          </button>
        ))}
      </div>

      <dialog
        ref={dialogRef}
        className={styles.dialog}
        style={
          current?.game.cs.accent
            ? ({
                "--accent": current.game.cs.accent.base,
                "--accent-light": current.game.cs.accent.light,
              } as React.CSSProperties)
            : undefined
        }
        aria-label={current?.name}
        onClose={() => setIsOpen(false)}
        onClick={(e) => {
          // click on the backdrop closes
          if (e.target === e.currentTarget) setIsOpen(false);
        }}
        // Straight to CSS variables: moving the mouse never re-renders React.
        onPointerMove={(e) => {
          const el = e.currentTarget;
          const box = el.getBoundingClientRect();
          el.style.setProperty("--mx", `${e.clientX - box.left}px`);
          el.style.setProperty("--my", `${e.clientY - box.top}px`);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") step(1);
          if (e.key === "ArrowLeft") step(-1);
        }}
      >
        {current && view && (
          <div
            className={styles.dialogBody}
            style={{ "--dir": view.dir } as React.CSSProperties}
          >
            <button
              type="button"
              className={styles.close}
              onClick={() => setIsOpen(false)}
              aria-label="Đóng"
            >
              ✕
            </button>
            <div className={styles.dialogContent}>
              <h2 className={styles.dialogName} aria-label={current.name}>
                <GlitchFx
                  key={view.turn}
                  speed="medium"
                  className={styles.nameIn}
                  aria-hidden="true"
                >
                  <LetterFx speed="medium" trigger="instant">
                    {current.name}
                  </LetterFx>
                </GlitchFx>
                {previous && (
                  <span
                    key={`out-${view.turn}`}
                    className={styles.nameOut}
                    aria-hidden="true"
                  >
                    {previous.name}
                  </span>
                )}
              </h2>
              <p key={`role-${current.name}`} className={styles.dialogRole}>
                {current.game.cs.role}
              </p>
              <p key={`text-${current.name}`} className={styles.dialogText}>
                {current.game.cs.description}
              </p>
            </div>
            {current.game.cs.weapons && (
              <WeaponWheel shares={current.game.cs.weapons} img={`/${current.img}`} />
            )}
            {players.length > 1 && (
              <div
                className={styles.strip}
                style={{ "--count": players.length } as React.CSSProperties}
              >
                {players.map((player, index) => (
                  <button
                    key={player.name}
                    type="button"
                    className={styles.thumb}
                    aria-label={player.name}
                    title={player.name}
                    aria-current={index === view.index}
                    style={{ "--i": index } as React.CSSProperties}
                    onClick={() => go(index)}
                  >
                    <Image src={`/${player.img}`} alt="" fill sizes="56px" />
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </dialog>
    </div>
  );
}
