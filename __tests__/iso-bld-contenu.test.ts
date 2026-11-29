/** @jest-environment node */
// The 21 painted buildings, built from content: PEINTURES[code] (sprites, masks) and
// PEINTURES[code].donnees (building.json + hand.json). One suite for all, the assertions the
// retired per-building suites made, plus the exact link to the generated index and masks.json.
import { etatBatiment } from "@/components/village/iso/batiment";
import { gagIsOneAtATime } from "@/components/village/iso/buildingData";
import { spriteDe } from "@/components/village/iso/carteDemo";
import { DONNEES_BLD } from "@/components/village/iso/donneesBld";
import { MAQUETTES } from "@/components/village/iso/maquettes";
import { opaque } from "@/components/village/iso/masque";
import { PEINTS, PEINTURES } from "@/components/village/iso/peints";
import { buildingCeiling } from "@/constants/buildingLevels";
import { BLD_PEINTS } from "@/constants/isoPoc";
import { art } from "@/content/village/generated/index.dev";
import { buildingCodes, buildingDefinitions } from "@/db/schema";

type Vue = { anchor: readonly number[]; w: number; h: number };
const INDEX = art.buildings as unknown as Record<string, Record<string, { day: Vue; night: Vue }>>;
const masksDe = (code: string): { masks: Record<string, unknown> } =>
  require(`@/content/village/buildings/${code}/masks.json`);
const vide = { pas: 8, w: 0, h: 0, bits: "" };

describe.each(buildingCodes)("%s", (code) => {
  const peint = PEINTURES[code];
  const data = peint.donnees;
  const plafond = buildingCeiling({ tier: buildingDefinitions[code].tier, code });
  const rangs = Array.from({ length: plafond }, (_, i) => i + 1);
  const etat = (r: number, nuit = false) =>
    etatBatiment(data, r, { nuit, rule: "B", baseRank: r === plafond ? 10 : 0 });

  test("flag off by default: no painted entry, no engine data", () => {
    expect(BLD_PEINTS[code]).toBe(false);
    expect(PEINTS[code]).toBeUndefined();
    expect(DONNEES_BLD[code]).toBeUndefined();
  });

  test("every stage the ranks reach is painted, on one canvas, day and night", () => {
    for (const r of rangs) expect(peint.stades[etat(r).stage]).toBeDefined();
    const tailles = Object.values(peint.stades).flatMap((s) => [s.jour.size, s.nuit.size]);
    expect(new Set(tailles.map((t) => t.join("x"))).size).toBe(1);
  });

  test("every sprite the data names is in the elements; nobody is painted", () => {
    const noms = [
      ...(data.teasers ?? []).map((t) => t.sprite),
      ...data.gag.beats.map((b) => b.sprite),
    ];
    for (const n of noms) expect(peint.elements[n ?? ""]).toBeDefined();
    expect(data.guardian).toBeUndefined();
  });

  test("the measure fits the canvas and the contact is a polygon", () => {
    const [, hauteur] = Object.values(peint.stades)[0]?.jour.size ?? [0, 0];
    expect(data.mesure?.sommet).toBeGreaterThanOrEqual(0);
    expect(data.mesure?.sommet).toBeLessThan(hauteur);
    expect((data.mesure?.contact ?? []).length).toBeGreaterThanOrEqual(3);
  });

  test("the tap reads the painting's mask: above the anchor is opaque, the canvas corner is not", () => {
    const s = Object.values(peint.stades)[0]?.jour;
    expect(s && opaque(s.masque ?? vide, s.anchor[0], s.anchor[1] - 40)).toBe(true);
    expect(s && opaque(s.masque ?? vide, 2, 2)).toBe(false);
  });

  // G8L-19: a light marked byDay (the campfire's fire) burns by day too; every other light stays out of the day
  test("the night's lights stay out of the day, and nothing else draws them", () => {
    expect(etat(1).lights).toEqual(data.lights.filter((l) => l.parJour && l.fromRank <= 1));
    expect(etat(plafond, true).lights.length).toBe(data.lights.length);
  });

  test("each stage's sprites carry the generated index's anchor and size, and the folder's mask", () => {
    const index = INDEX[code] ?? {};
    expect(Object.keys(peint.stades).sort()).toEqual(Object.keys(index).sort());
    for (const [stade, vues] of Object.entries(index)) {
      const attendu = (v: Vue) => ({ anchor: [...v.anchor], size: [v.w, v.h] });
      for (const [lumiere, cle] of [
        ["jour", "day"],
        ["nuit", "night"],
      ] as const) {
        const s = (
          peint.stades as Record<
            string,
            Record<string, { anchor: readonly number[]; size: readonly number[] }>
          >
        )[stade]?.[lumiere];
        expect({ anchor: [...(s?.anchor ?? [])], size: [...(s?.size ?? [])] }).toEqual(
          attendu(vues[cle]),
        );
        expect((s as { masque?: unknown } | undefined)?.masque).toEqual(masksDe(code).masks[stade]);
      }
    }
  });
});

describe("campfire", () => {
  const { donnees: campfire, stades, elements } = PEINTURES.campfire;
  const RANGS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  const etat = (r: number, nuit = false) => etatBatiment(campfire, r, { nuit, rule: "B" });

  test("flag off: the map's own sprite", () => {
    expect(spriteDe("campfire", "rough", "jour")).toBe(MAQUETTES["campfire/rough.jour.webp"]);
  });

  test("stages follow the ten-rank ladder, five painted stages", () => {
    expect(RANGS.map((r) => etat(r).stage)).toEqual([
      "rough",
      "rough",
      "solid",
      "solid",
      "grand",
      "grand",
      "legendary",
      "legendary",
      "mythic", // G8L-77b: the mythic stage starts at rank 9 (rough 1, solid 3, grand 5, legendary 7, mythic 9)
      "mythic",
    ]);
    expect(Object.keys(stades)).toHaveLength(5);
  });

  test("a teaser from rank 2, one at a time, gone at the next stage's rank; the gag holds one beat", () => {
    expect(RANGS.map((r) => etat(r).teaser?.sprite ?? null)).toEqual([
      null,
      "elements/teaser_r2",
      null,
      "elements/teaser_r4",
      null,
      "elements/teaser_r6",
      null,
      "elements/teaser_r8",
      null, // the r9 teaser is gone: the mythic stage it announced starts at 9
      null,
    ]);
    expect(gagIsOneAtATime(campfire)).toBe(true);
    expect(etat(10).gag?.sprite).toBe("elements/gag_10");
    expect(etat(10).gardien).toBeNull();
    expect(Object.keys(elements)).toContain("elements/gag_10");
  });

  test("the fire is a night light, the smoke and the magic are posed anchors", () => {
    // G8L-19: its fires re-placed per stage (one hearth before), one of them burning by day
    expect(etat(5).lights.map((l) => [l.kind, l.parJour])).toEqual([["fire", true]]);
    expect(new Set(etat(5, true).lights.map((l) => l.kind))).toEqual(new Set(["fire"]));
    expect((campfire.ancres ?? []).map((a) => a.kind)).toEqual(["smoke", "magic"]);
  });

  test("the contact stays inside the cell", () => {
    for (const [x = 9, y = 9] of campfire.mesure?.contact ?? [])
      expect([x, y].every((v) => v >= 0 && v <= 1)).toBe(true);
  });

  test("the hearth is opaque on the rough mask", () => {
    const m = stades.rough?.jour.masque;
    expect(m && opaque(m, 448, 1000)).toBe(true);
  });
});
