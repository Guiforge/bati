/** @jest-environment node */
// The 21 painted buildings, built from content: PEINTURES[code] (sprites, masks) and
// PEINTURES[code].donnees (building.json + hand.json). One suite for all, the assertions the
// retired per-building suites made, plus the exact link to the generated index and masks.json.

import { DONNEES_BLD } from "@/components/village/buildingDataTable";
import { etatBatiment } from "@/components/village/buildingState";
import { PEINTS, PEINTURES } from "@/components/village/paintedBuildings";
import { opaque } from "@/components/village/spriteMask";
import { buildingCeiling } from "@/constants/buildingLevels";
import { BLD_PEINTS } from "@/constants/isoPoc";
import { art } from "@/content/village/generated/index.dev";
import { buildingOf } from "@/content/village/generated/index.node";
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

  test("nobody is painted", () => {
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
    // e7d2cbf89: a crown (building.json `crowns`, the great fire's from level 10) is art in the index, no ladder stage.
    const crowns = new Set(buildingOf(code).crowns.map((c) => c.visual));
    const index = Object.fromEntries(
      Object.entries(INDEX[code] ?? {}).filter(([stade]) => !crowns.has(stade)),
    );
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
