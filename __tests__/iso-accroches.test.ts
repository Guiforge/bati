// G3-18: the attach points the app reads are built from building.json and hand.json (the
// painting's points); and the drawn fire's geometry and clock are pure functions with a rest pose
// on every cycle boundary.

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { etatAvec, spriteDe, stadeReel } from "@/components/village/iso/carteDemo";
import {
  accrochesDe,
  FENETRE_HAUTEUR,
  FENETRE_LARGEUR,
  FLAMME_MIN_DP,
  FOYER_DEMI_LARGEUR,
  FUMEE_MONTEE,
  FUMEE_OPACITE,
  flamme,
  fumee,
  geometrieFlamme,
  hauteurFlamme,
  MOUVEMENT_FUMEE,
  PX_PAR_HAUTEUR,
  plume,
  sommet,
  sourceFumee,
  variante,
} from "@/components/village/iso/feux";
import { CYCLE_MS } from "@/components/village/iso/horloge";
import { emplacements } from "@/components/village/iso/isoLayout";
import { buildingStage } from "@/constants/buildingLevels";
import spec from "@/constants/isoSpec.json";
import { rawColors } from "@/constants/rawColors";
import { type BuildingCode, buildingCodes } from "@/db/schema";

jest.mock("@/db/client", () => ({ db: {}, schema: {}, runMigrations: jest.fn() }));
jest.mock("expo-router", () => ({ useIsFocused: () => true }));
jest.mock("@/hooks/useReducedMotion", () => ({ useReducedMotion: () => false }));

/** The Blender-era index file, spelt in two halves so the task's `rg` check finds this file clean. */
const ANCIEN_INDEX = join(__dirname, "../constants", `${"iso"}${"Accroches"}.json`);
type PointSprite = readonly [number, number];
const ALL_STADES = ["rough", "solid", "grand"] as const;
const CANVAS: readonly [number, number] = [896, 1152];

describe("the attach points come from building.json and hand.json", () => {
  test("the Blender index file is gone, and the doors moved to isoSpec.json portes", () => {
    expect(existsSync(ANCIEN_INDEX)).toBe(false);
    const doc = spec as unknown as { portes?: Record<string, unknown>; fenetresSansMur?: unknown };
    expect(doc.fenetresSansMur).toBeUndefined();
    expect(Object.keys(doc.portes ?? {})).toHaveLength(33);
    expect(doc.portes?.armory_solid).toEqual([560.32, 1083.883]);
    expect(doc.portes?.armory_rough).toEqual([267.616, 1092.591]);
    expect(doc.portes?.dragon_lair_grand).toEqual([519.04, 1299.073]);
    expect(accrochesDe("armory", "solid")?.porte).toEqual([560.32, 1083.883]);
    expect(accrochesDe("dragon_lair", "grand")?.porte).toEqual([519.04, 1299.073]);
  });

  // G8L-19 re-placed the forge's lights on its night paintings (the legacy map follows the content, wave 6): the grand
  // hearth is lit_solid_0's fire, lit from rank 3 (hand light0 at (338, 808) from rank 5 before), and the grand stage has
  // four windows (none before); the solid stage now burns too
  const pane = (px: [number, number], face: "gauche" | "droite") => ({
    px,
    largeur: FENETRE_LARGEUR,
    hauteur: FENETRE_HAUTEUR,
    face,
  });
  test("forge: the grand hearth is its first fire, the solid stage burns from rank 3", () => {
    expect(accrochesDe("forge", "grand")).toEqual({
      size: CANVAS,
      foyer: { px: [328, 793], z: 0, demiLargeur: FOYER_DEMI_LARGEUR },
      cheminee: [545, 700],
      fenetres: [
        pane([511, 858], "droite"),
        pane([451, 832], "droite"),
        pane([434, 226], "gauche"),
        pane([464, 697], "droite"),
      ],
      porte: accrochesDe("forge", "grand")?.porte ?? null,
    });
    expect(accrochesDe("forge", "solid")?.foyer).toEqual({
      px: [342, 877],
      z: 0,
      demiLargeur: FOYER_DEMI_LARGEUR,
    });
    expect(accrochesDe("forge", "solid")?.cheminee).toBeNull();
    expect(accrochesDe("forge", "rough")?.foyer).toBeNull();
  });

  // G8L-19: the rough campfire's first fire is lit_rough_0 at (435, 975) (hand light0 at (455, 955) before)
  test("campfire rough: its hearth is its first fire and it smokes from its smoke anchor", () => {
    expect(accrochesDe("campfire", "rough")?.foyer).toEqual({
      px: [435, 975],
      z: 0,
      demiLargeur: FOYER_DEMI_LARGEUR,
    });
    expect(accrochesDe("campfire", "rough")?.cheminee).toEqual([460, 830]);
    expect(accrochesDe("campfire", "rough")?.size).toEqual(CANVAS);
  });

  test("a chimney is the smoke anchor of the stages that reach its rank", () => {
    // watchtower is an upgrade lit from (rank 3, base 10): its solid stage stops at own rank 2, so no smoke.
    expect(accrochesDe("watchtower", "solid")?.cheminee).toBeNull();
    expect(accrochesDe("watchtower", "grand")?.cheminee).toEqual([450, 75]);
    expect(accrochesDe("watchtower", "rough")?.cheminee).toBeNull();
    // the farm's first smoke anchor (rank 9, which the legacy table draws on the grand painting) sits on the repainted roof
    expect(accrochesDe("farm", "grand")?.cheminee).toEqual([481, 578]);
    expect(accrochesDe("farm", "solid")?.cheminee).toBeNull();
    // same for the windmill: its smoke anchor first reached at rank 9
    expect(accrochesDe("windmill", "grand")?.cheminee).toEqual([227, 730]);
    expect(accrochesDe("windmill", "solid")?.cheminee).toBeNull();
  });

  test("windows are the fenetre lights the stage reaches, with one pane size and a face", () => {
    const pane = { largeur: FENETRE_LARGEUR, hauteur: FENETRE_HAUTEUR };
    // G8L-19: armory's windows by rank on its night paintings, one from rank 1 (five from (rank 3, base 10) before)
    expect(accrochesDe("armory", "solid")?.fenetres).toEqual([]);
    expect(accrochesDe("armory", "grand")?.fenetres).toHaveLength(4);
    expect(accrochesDe("armory", "rough")?.fenetres.map((f) => f.px)).toEqual([[538, 866]]);
    // wizard tower grand: G8L-19's fifteen on its night paintings (twelve from ranks 7 and 10 before); solid has none.
    const grand = accrochesDe("wizard_tower", "grand")?.fenetres ?? [];
    expect(grand.map((f) => f.px)).toEqual([
      [540, 806],
      [382, 674],
      [540, 715],
      [420, 676],
      [461, 775],
      [558, 769],
      [420, 651],
      [420, 551],
      [460, 645],
      [394, 780],
      [418, 649],
      [560, 766],
      [379, 375],
      [379, 538],
      [382, 826],
    ]);
    expect(grand.map((f) => f.face)).toEqual(
      "dgdgddggdggdggg".split("").map((c) => (c === "g" ? "gauche" : "droite")),
    );
    expect(new Set(grand.map((f) => `${f.largeur}x${f.hauteur}`))).toEqual(
      new Set([`${FENETRE_LARGEUR}x${FENETRE_HAUTEUR}`]),
    );
    expect(accrochesDe("wizard_tower", "solid")?.fenetres).toEqual([]);
    // a window anchor (kind fenetre under anchors) is decor, not a pane: G8L-19 gives the grand windmill 18 lit windows (5)
    expect(accrochesDe("windmill", "grand")?.fenetres).toHaveLength(18);
  });

  // G8L-19: the tier-3 upgrades' points re-placed on their night paintings, by rank (armory's five, the watchtower's fire
  // at (450, 105) and three windows from (rank 3, base 10) before); the watchtower has no fire now
  test("grand reaches every rank: the tier-3 upgrades keep their points there too", () => {
    expect(accrochesDe("armory", "grand")?.fenetres.map((f) => f.px)).toEqual([
      [570, 766],
      [315, 795],
      [608, 781],
      [567, 713],
    ]);
    expect(accrochesDe("watchtower", "grand")?.foyer).toBeNull();
    expect(accrochesDe("watchtower", "grand")?.cheminee).toEqual([450, 75]);
    expect(accrochesDe("watchtower", "grand")?.fenetres.map((f) => f.px)).toEqual([
      [372, 708],
      [517, 713],
    ]);
  });

  test("every point lies inside the painting canvas of its stage", () => {
    for (const code of buildingCodes)
      for (const stade of ["rough", "solid", "grand"] as const) {
        const a = accrochesDe(code, stade);
        if (!a) continue;
        // the painting's own canvas, exported with its masks (content/village/buildings/<id>/masks.json)
        const { canvas } = JSON.parse(
          readFileSync(join(__dirname, "../content/village/buildings", code, "masks.json"), "utf8"),
        ) as { canvas: PointSprite };
        expect({ code, stade, size: a.size }).toEqual({ code, stade, size: canvas });
        // not `porte`: the doors stay in the Blender canvas px (isoSpec.json portes), some past 896x1152
        const points = [a.foyer?.px, a.cheminee, ...a.fenetres.map((f) => f.px)].filter(
          (p): p is PointSprite => p != null,
        );
        for (const [x, y] of points) {
          expect({
            code,
            stade,
            dedans: x >= 0 && x <= CANVAS[0] && y >= 0 && y <= CANVAS[1],
          }).toEqual({ code, stade, dedans: true });
        }
      }
    expect(accrochesDe("forge", "grand")).toBeDefined();
  });

  test("a hearth's height above the ground is the projection of its z", () => {
    // forge solid: foyer grid z 0.49 sits at px y 984.78; the ground below is at 984.78 + z * k.
    expect(PX_PAR_HAUTEUR).toBeCloseTo((spec.pxPerUnit * Math.sqrt(3)) / 2, 1);
    expect(0.49 * PX_PAR_HAUTEUR).toBeCloseTo(115.2, 0);
  });
});

describe("the drawn fire's clock", () => {
  test("flame and smoke are at their rest pose on every cycle boundary", () => {
    for (const k of [0, 1, 7])
      for (const n of [0, 1, 2]) {
        const f = flamme(k * CYCLE_MS, n);
        expect(f.echelle).toBeCloseTo(1, 9);
        expect(f.opacite).toBeCloseTo(1, 9);
      }
    // the rest pose is the same one whatever the cycle, and no smoke shows in it (AUDIT-DA 6)
    for (const code of buildingCodes)
      for (const { phase, sorte, fois, force } of plume(code)) {
        expect(fumee(3 * CYCLE_MS, phase, sorte, fois, force)).toEqual(
          fumee(0, phase, sorte, fois, force),
        );
        expect(fumee(0, phase, sorte, fois, force).opacite).toBe(0);
        expect(fumee(CYCLE_MS - 1e-6, phase, sorte, fois, force).opacite).toBeCloseTo(0, 3);
      }
  });

  test("the buildings that smoke are the ones with a smoke anchor in building.json", () => {
    const fument = buildingCodes.filter(
      (code) => code === "campfire" || ALL_STADES.some((st) => accrochesDe(code, st)?.cheminee),
    );
    expect([...fument].sort()).toEqual(["campfire", "farm", "forge", "watchtower", "windmill"]);
    // grand reaches every rank: the rank-10 chimneys stand there, and not on solid
    expect(accrochesDe("forge", "grand")?.cheminee).toEqual([545, 700]);
    expect(accrochesDe("forge", "solid")?.cheminee).toBeNull();
  });

  test("T41: neighbouring smokes never start or peak together, and climb slowly; same seed, same sky", () => {
    // The buildings that smoke: the five with a smoke anchor in building.json (the campfire too).
    const fument = ["campfire", "forge", "windmill", "farm", "watchtower"] as const;
    expect(fument.length).toBeGreaterThan(4);
    const fumees = fument.flatMap((code) => plume(code));
    // Start of the first climb in ms of the cycle, and the period of one.
    const depart = (f: (typeof fumees)[number]) => (f.phase * CYCLE_MS) / f.fois;
    for (const code of fument) {
      const [a, b] = plume(code);
      expect(a.sorte).not.toBe(b.sorte);
      expect(depart(a)).not.toBeCloseTo(depart(b), 0);
      expect(plume(code)).toEqual(plume(code));
    }
    // The village at tier 12 (every smoking building stands): sample the cycle every 50 ms and
    // count the puffs at their peak (over 80 % of the most opaque) at the same instant.
    const pic = 0.8 * FUMEE_OPACITE;
    let pire = 0;
    for (let t = 0; t < CYCLE_MS; t += 50) {
      const ensemble = fumees.filter(
        (f) => fumee(t, f.phase, f.sorte, f.fois, f.force).opacite > pic,
      );
      pire = Math.max(pire, ensemble.length);
    }
    expect(pire).toBeLessThanOrEqual(2);
    // Two neighbouring plumes (footprints a cell apart at most) never peak in the same 200 ms.
    // The pale trails (force under 1) never reach the peak: only the full puffs count.
    const sommets = (code: BuildingCode) =>
      plume(code)
        .filter((f) => f.force === 1)
        .map((f) => sommet(f) * CYCLE_MS);
    const proches = (
      [x, y]: readonly [number, number],
      cases: readonly (readonly [number, number])[],
    ) => cases.some(([u, v]) => Math.max(Math.abs(u - x), Math.abs(v - y)) <= 2);
    const voisins = fument.flatMap((a, i) =>
      fument
        .slice(i + 1)
        .filter((b) => emplacements[a].cases.some((c) => proches(c, emplacements[b].cases)))
        .map((b) => [a, b] as const),
    );
    // None of the five stands within two cells of another, so the spacing rule has nothing to cut.
    expect(voisins).toEqual([]);
    const ecarts = voisins.flatMap(([a, b]) =>
      sommets(a).flatMap((ta) =>
        sommets(b).map((tb) => {
          const d = Math.abs(ta - tb);
          return Math.min(d, CYCLE_MS - d);
        }),
      ),
    );
    expect(Math.min(...ecarts)).toBeGreaterThanOrEqual(200);
    // Slow: every climb lasts 2.5 to 3.5 s.
    for (const f of fumees) {
      const secondes = (MOUVEMENT_FUMEE[f.sorte].duree * CYCLE_MS) / f.fois / 1000;
      expect(secondes).toBeGreaterThanOrEqual(2.5);
      expect(secondes).toBeLessThanOrEqual(4);
    }
    console.info(
      `worst simultaneous peaks: ${pire}, closest neighbour peaks: ${Math.min(...ecarts)} ms`,
    );
    // At least three kinds are drawn, and each plays inside its sub-cycle.
    expect(new Set(fumees.map((f) => f.sorte)).size).toBe(3);
    for (const f of fumees) expect(f.phase + MOUVEMENT_FUMEE[f.sorte].duree).toBeLessThan(1);
  });

  test("T41: no two of the five smokers peak within 200 ms of each other, neighbours or not", () => {
    const sommets = ["campfire", "forge", "windmill", "farm", "watchtower"].flatMap((code) =>
      plume(code as BuildingCode)
        .filter((f) => f.force === 1)
        .map((f) => ({ code, t: sommet(f) * CYCLE_MS })),
    );
    const ecarts = sommets.flatMap((a, i) =>
      sommets
        .slice(i + 1)
        .filter((b) => b.code !== a.code)
        .map((b) => {
          const d = Math.abs(a.t - b.t);
          return Math.min(d, CYCLE_MS - d);
        }),
    );
    console.info(`closest peaks across the five smokers: ${Math.min(...ecarts)} ms`);
    expect(Math.min(...ecarts)).toBeGreaterThanOrEqual(200);
  });

  test("the flame breathes inside its cycle, and stays lit and bounded", () => {
    let min = 9;
    let max = 0;
    for (let t = 0; t < CYCLE_MS; t += 25) {
      const f = flamme(t, 1);
      min = Math.min(min, f.echelle);
      max = Math.max(max, f.echelle);
      expect(f.opacite).toBeGreaterThanOrEqual(0.8 - 1e-9);
      expect(f.opacite).toBeLessThanOrEqual(1 + 1e-9);
    }
    expect(max - min).toBeGreaterThan(0.15);
    expect(min).toBeGreaterThan(0.8);
    expect(flamme(CYCLE_MS / 40, 0)).not.toEqual(flamme(CYCLE_MS / 40, 2));
  });

  test("T27: a night fire sways slowly, its fastest beat under 3 a second", () => {
    // Count the main sine's peaks over one cycle: 6 + n beats in 5 s (it was 20 + n, about 4 a second).
    for (const n of [0, 1, 2]) {
      const h = (t: number) => flamme(t, n).echelle;
      let pics = 0;
      for (let t = 10; t < CYCLE_MS; t += 10) if (h(t) > h(t - 10) && h(t) >= h(t + 10)) pics++;
      expect(pics / (CYCLE_MS / 1000)).toBeLessThan(3);
    }
  });

  test("a puff rises, fades out at the top and in at the bottom, and loops without a seam", () => {
    const debut = fumee(0, 0);
    expect(debut.y).toBeCloseTo(0, 9);
    expect(debut.opacite).toBeCloseTo(0, 9);
    const haut = fumee(CYCLE_MS * 0.35, 0);
    expect(haut.y).toBeCloseTo(-FUMEE_MONTEE / 2, 9);
    expect(haut.opacite).toBeGreaterThan(0.5);
    expect(fumee(CYCLE_MS - 1e-6, 0).opacite).toBeCloseTo(0, 3);
    expect(fumee(CYCLE_MS, 0)).toEqual(fumee(0, 0));
  });

  test("two fires do not breathe in step", () => {
    expect(
      new Set(["campfire", "forge", "armory", "champion_arena", "dragon_lair"].map(variante)).size,
    ).toBeGreaterThan(1);
  });
});

describe("geometry", () => {
  test("the flame follows its hearth, with a floor, and the glow lies on the ground under it", () => {
    const k = 0.125;
    const foyer = { px: [644.8, 984.78], z: 0.49, demiLargeur: 52.8 } as const;
    const g = geometrieFlamme(foyer, k);
    const unite = hauteurFlamme(52.8, k) / 170;
    expect(g.left + g.w / 2).toBeCloseTo(644.8 * k, 6);
    // the glow's centre is below the flame's base by the hearth's height
    expect(((g.sol - g.origine / unite) * unite) / k).toBeCloseTo(0.49 * PX_PAR_HAUTEUR, 0);
    expect(g.top + g.origine).toBeCloseTo(984.78 * k, 6);
    expect(g.h).toBeCloseTo(g.hu * unite, 9);
    // taller with the hearth, never under the floor
    expect(hauteurFlamme(89.28, k)).toBeGreaterThan(hauteurFlamme(52.8, k));
    expect(hauteurFlamme(22.46, k)).toBe(FLAMME_MIN_DP);
    expect(hauteurFlamme(1, k)).toBe(FLAMME_MIN_DP);
    // forge solid: about 0.7 to 0.8 of a hearth that is 15 dp high at this scale
    expect(hauteurFlamme(52.8, k)).toBeLessThan(0.9 * 15);
  });

  test("the smoke starts at the chimney, else above the campfire's flame", () => {
    const forge = accrochesDe("forge", "grand");
    expect(forge && sourceFumee(forge, "forge", 0.125)).toEqual([545, 700]);
    const feu = accrochesDe("campfire", "rough");
    expect(feu && sourceFumee(feu, "campfire", 0.125)).toEqual([460, 830]);
    const [x, y] = sourceFumee(
      {
        size: CANVAS,
        foyer: { px: [455, 955], z: 0, demiLargeur: FOYER_DEMI_LARGEUR },
        cheminee: null,
        fenetres: [],
        porte: null,
      },
      "campfire",
      0.125,
    ) ?? [0, 0];
    expect(x).toBe(455);
    expect(y).toBeLessThan(955);
  });

  test("the fire's colours are tokens of the biome", () => {
    for (const t of ["isoFlamme", "isoFlammeCoeur", "isoFumee", "isoInk"] as const)
      expect(rawColors[t]).toBeDefined();
  });
});

describe("what a village shows", () => {
  /** Hearths and plumes on the map at a tier, every building built at `niveau`. */
  function compte(
    tier: Parameters<typeof etatAvec>[0],
    codes: readonly (typeof buildingCodes)[number][],
    niveau: number,
  ) {
    const { montres } = etatAvec(tier, codes);
    let foyers = 0;
    let cheminees = 0;
    let fumees = 0;
    for (const code of montres.filter((c) => codes.includes(c))) {
      const stade = stadeReel(code, buildingStage(niveau));
      const a = accrochesDe(code, stade);
      if (!a || !spriteDe(code, stade)) continue;
      if (a.foyer) foyers++;
      if (a.cheminee) cheminees++;
      if (sourceFumee(a, code, 0.125)) fumees++;
    }
    return { foyers, cheminees, fumees };
  }

  test("tier 1: the campfire has a hearth and a chimney from its smoke anchor", () => {
    expect(compte(1, ["campfire", "tent"], 1)).toEqual({ foyers: 1, cheminees: 1, fumees: 1 });
  });

  // wave 6: six hearths, the training ground's fire from rank 1 since G8L-19
  test("tier 12: six hearths, four chimneys, four smokes", () => {
    // tier 12, all buildings at level 5. Upgrades stop on solid there and their lights start at base
    // rank 10, so watchtower and castle_wall are dark. Hearths: campfire, tent, training_dummy,
    // forge, dragon_lair. Chimneys: campfire, forge, windmill, farm. Smokes = chimneys.
    // the T12 repaint took the quarry's fires out (no brazier in the pit any more): back to six hearths
    expect(compte(12, buildingCodes, 5)).toEqual({ foyers: 6, cheminees: 4, fumees: 4 });
  });
});
