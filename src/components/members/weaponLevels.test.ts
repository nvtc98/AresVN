import { describe, expect, it } from "vitest";
import { players, WEAPONS } from "@/data/players";
import { LEVELS, weaponLevels } from "./weaponLevels";

describe("weaponLevels", () => {
  it("puts an even split in the middle of the scale", () => {
    const even = weaponLevels(WEAPONS.map(() => 100 / WEAPONS.length));
    expect(new Set(even).size).toBe(1);
    expect(even[0]).toBeGreaterThan(1);
    expect(even[0]).toBeLessThan(LEVELS);
  });

  it("keeps the smallest share visible and caps the largest", () => {
    expect(weaponLevels([0, 0, 0, 0, 0, 0, 100])).toEqual([1, 1, 1, 1, 1, 1, LEVELS]);
  });

  it("never ranks a smaller share above a larger one", () => {
    for (const p of players) {
      const shares = p.game.cs.weapons ?? [];
      const levels = weaponLevels(shares);
      shares.forEach((a, i) =>
        shares.forEach((b, j) => {
          if (a > b) expect(levels[i]).toBeGreaterThanOrEqual(levels[j]);
        }),
      );
    }
  });

  it("every player splits exactly 100 points over all weapons", () => {
    for (const p of players) {
      expect(p.game.cs.weapons, p.name).toHaveLength(WEAPONS.length);
      expect(p.game.cs.weapons?.reduce((a, b) => a + b, 0), p.name).toBe(100);
    }
  });
});
