export const LEVELS = 5;

// v1's grade thresholds, as a multiple of an even split. Steps are narrow
// around 1 so small leanings still show.
const THRESHOLDS = [0, 0.6, 0.8, 0.95, 1.05, 1.2, 1.4, 2.55];

/** Turns weapon shares (summing to 100) into 1..LEVELS lit rings each. */
export function weaponLevels(shares: number[]): number[] {
  const steps = THRESHOLDS.length - 1;
  return shares.map((share) => {
    const ratio = (share * shares.length) / 100;
    let i = 0;
    while (i < steps - 1 && ratio > THRESHOLDS[i + 1]) i++;
    const within = (ratio - THRESHOLDS[i]) / (THRESHOLDS[i + 1] - THRESHOLDS[i]);
    const position = Math.min(steps, i + within) / steps;
    return Math.max(1, Math.round(position * LEVELS));
  });
}
