jest.mock("@/db/client", () => ({ db: {}, schema: {}, runMigrations: jest.fn() }));

import { massesForet, voileVillage } from "@/components/village/iso/alentours";
import { etatCarte } from "@/components/village/iso/carteDemo";

const grille = (x: number, y: number) => {
  const u = (x - 480) / 24;
  const v = y / 12;
  return [(u + v) / 2, (v - u) / 2] as const;
};
const PALIERS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] as const;
const cle = (m: { nom: string; x: number; y: number; echelle: number; flip: boolean }) =>
  `${m.nom}@${Math.round(m.x)},${Math.round(m.y)}x${m.echelle}${m.flip ? "f" : ""}`;

describe("loupe BC round 2: the forest", () => {
  test("north-west crop (tiles -30,-30,-24,8) at tier 6: three classes 0.65 to 1.2, small toward the village, half mirrored", () => {
    const ms = massesForet(etatCarte(6, false).visible).filter((m) => {
      const [gx, gy] = grille(m.x, m.y);
      // Crop moved to the new forest edge (6 Nov 2026, Guillaume's go): the forest withdrew from the old box.
      return gx >= -30 && gx < -23 && gy >= -30 && gy < 9; // whole cells, this grille is not floored
    });
    expect(ms.length).toBeGreaterThanOrEqual(6); // r6: at most four lone clumps per screen, four assets, so the lone ones that cannot take an asset are merged into the edge (was 8)
    const ws = ms.map((m) => m.echelle).toSorted((a, b) => a - b);
    expect(ws.at(-1) ?? 0).toBeGreaterThanOrEqual(1.8 * (ws[0] ?? 1));
    expect(1 + ws.slice(1).filter((b, i) => b / (ws[i] ?? 1) > 1.25).length).toBeGreaterThanOrEqual(
      3,
    );
    // The forest is all 1.2 away from the village now, only the lone clumps are smaller: the smaller
    // masses stand nearer the village than the 1.2 ones (mean distance), the same intent as the old
    // quartile medians, which tie at 1.2 here.
    const dist = (m: (typeof ms)[number]) => {
      const [gx, gy] = grille(m.x, m.y);
      return Math.max(Math.abs(gx - 10), Math.abs(gy - 10));
    };
    const moy = (l: typeof ms) => l.reduce((t, m) => t + dist(m), 0) / l.length;
    const petites = ms.filter((m) => m.echelle < 1.2);
    expect(petites.length).toBeGreaterThan(0);
    expect(moy(petites)).toBeLessThan(moy(ms.filter((m) => m.echelle >= 1.2)));
    expect(ms.some((m) => m.flip)).toBe(true);
    expect(ms.some((m) => !m.flip)).toBe(true);
  });

  test("a mass keeps its species, size and mirror at every tier (only the clearing's edge backs off)", () => {
    const pos = (m: { x: number; y: number }) => `${Math.round(m.x)},${Math.round(m.y)}`;
    const un = new Map(massesForet(etatCarte(1, false).visible).map((m) => [pos(m), cle(m)]));
    for (const p of PALIERS.slice(1))
      for (const m of massesForet(etatCarte(p, false).visible))
        expect(cle(m)).toBe(un.get(pos(m)) ?? cle(m));
  });

  test("no neighbouring pair of one asset overlaps (3 cells apart at least), no bord_* inside the forest", () => {
    const ms = massesForet(etatCarte(6, false).visible);
    for (const [i, a] of ms.entries())
      for (const b of ms.slice(i + 1)) {
        if (a.nom !== b.nom || a.nom.startsWith("bord_")) continue;
        const [ax, ay] = grille(a.x, a.y);
        const [bx, by] = grille(b.x, b.y);
        expect(Math.max(Math.abs(ax - bx), Math.abs(ay - by))).toBeGreaterThan(2);
      }
    const [t] = [{ x: -348, y: -836, w: 1656, h: 2152 }];
    for (const m of ms.filter((n) => n.nom.startsWith("bord_")))
      expect(Math.min(m.x - t.x, t.x + t.w - m.x, m.y - t.y, t.y + t.h - m.y)).toBeLessThan(140);
  });

  test("undergrowth: one strip at most a mass, south and north edges and lone clumps only, no identical pair within 3 cells", () => {
    const ms = massesForet(etatCarte(6, false).visible).filter((m) => m.sb !== undefined);
    expect(ms.length).toBeGreaterThan(10);
    for (const m of ms) {
      const [gx, gy] = grille(m.x, m.y);
      expect(gx > 35.2 || gy > 35.2 || gx + gy < 6 || m.isole === true).toBe(true); // r6: a lone clump shows its base
    }
    for (const [i, a] of ms.entries())
      for (const b of ms.slice(i + 1)) {
        const [ax, ay] = grille(a.x, a.y);
        const [bx, by] = grille(b.x, b.y);
        const proches = Math.max(Math.abs(ax - bx), Math.abs(ay - by)) < 3;
        expect(proches && a.sb === b.sb && a.flip === b.flip).toBe(false);
      }
  });
});

describe("loupe BC round 2: the corner and the veil", () => {
  test("the surroundings' veil is centred on the island and grows with the tier", () => {
    const [v1, v6, v12] = [1, 6, 12].map((p) => voileVillage(etatCarte(p as 1, false).visible));
    expect(v1 && v6 && v12).toBeTruthy();
    expect(v12?.rx ?? 0).toBeGreaterThan(v1?.rx ?? 0);
    for (const v of [v1, v6, v12]) {
      expect(v?.dedans ?? 0).toBeGreaterThan(0.2);
      expect(v?.dedans ?? 1).toBeLessThan(0.9);
    }
  });
});
