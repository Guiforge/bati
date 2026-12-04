import assert from "node:assert/strict";
import spec from "@/constants/isoSpec.json";
import ambiancesJson from "@/content/village/map/ambiances.json";
import layout from "@/content/village/map/layout.json";
import { buildingCodes } from "@/db/schema";
import heightsRaw from "@/scripts/iso/exports/heights.json";

// What is left of L0-T04 once the legacy grid reader went (components/village/isoLayout.ts and shadowZone.ts,
// read by no shipped file, deleted 2026-12-03 with their island, path and shadow tests: the engine's own suites,
// engine-scene-island, engine-scene-shadows and engine-grid, hold those rules on the map the app draws).
// These read blender's exports (scripts/iso/exports/heights.json) and the layout's placements directly.

type Mobile = { nom: string; ombrePortee: boolean; ombre?: number[][] };
const hauteurs: Record<string, { stades: Record<string, { mobile?: Mobile[] }> }> =
  heightsRaw.batiments;

// heights.py computed every exported shadow under this light (constraint written in tools/engine/schema/ambiances.ts).
type Lumiere = { azimuthDeg: number; elevationDeg: number };
const LUMIERE_DES_EXPORTS: Lumiere = { azimuthDeg: 225, elevationDeg: 55 };

/**
 * Every allowed ambiance of ambiances.json that has a light, a block name at the top of
 * isoSpec.json. `day` has no light yet: it joins this list on its own when it gets one.
 */
const ID_AMBIANCE = { night: "nuit", day: "jour" } as const;
const lumieres: [string, Lumiere][] = ambiancesJson.allowed.flatMap((cle) => {
  const ref = (ambiancesJson[cle as keyof typeof ID_AMBIANCE] as { light?: unknown }).light;
  if (typeof ref !== "string") return [];
  const l = spec[ref as keyof typeof spec] as unknown as Partial<Lumiere>;
  assert(typeof l?.azimuthDeg === "number" && typeof l.elevationDeg === "number", cle);
  return [
    [
      ID_AMBIANCE[cle as keyof typeof ID_AMBIANCE],
      { azimuthDeg: l.azimuthDeg, elevationDeg: l.elevationDeg },
    ],
  ];
});

// G7-11: layout.json holds the cells as `placements`; the raw file has no `plots` any more.
const placements = (layout as unknown as { placements: { building: string; at: number[] }[] })
  .placements;

describe("layout.json, the master grid (L0-T03)", () => {
  test("all 21 buildings are placed, once, with the keep and the monument (G8L-35)", () => {
    expect(placements.map((p) => p.building).toSorted()).toEqual(
      [...buildingCodes, "keep", "monument"].toSorted(),
    );
  });

  test("every moving part that casts a shadow comes with its polygon", () => {
    const sans = Object.entries(hauteurs).flatMap(([code, h]) =>
      Object.values(h.stades).flatMap((s) =>
        (s.mobile ?? []).filter((m) => m.ombrePortee && !m.ombre).map((m) => `${code} ${m.nom}`),
      ),
    );
    expect(sans).toEqual([]);
  });

  test("isoSpec.json has at least one ambiance light, and nuit's is the one the exports used", () => {
    expect(lumieres.map(([nom]) => nom)).toContain("nuit");
    expect(lumieres.find(([nom]) => nom === "nuit")?.[1]).toEqual(LUMIERE_DES_EXPORTS);
  });

  // The buildings-track specs (scripts/iso/blockouts/bld/) are read apart from `batiments`:
  // iso-spec.test.ts keeps its 200 px of free height for the stages in `batiments`, and the pilot
  // maquettes go higher (3.8 and 4.02 against 2.96 in 2x2). Here the only limit is the canvas, with
  // the real top of the parts. The 200 px threshold stays Guillaume's call.
  const dansLeCanevas = (m: { sommetPx: number }) => m.sommetPx >= 0;
  test("the canvas check fails on a spec whose top really leaves the canvas", () => {
    expect(dansLeCanevas({ sommetPx: -0.1 })).toBe(false);
    expect(dansLeCanevas({ sommetPx: -48.6 })).toBe(false);
    expect(dansLeCanevas({ sommetPx: 0 })).toBe(true);
    // The old corner-based bound (3.81 units) would have failed this one; the true top is inside.
    expect(heightsRaw.batimentsBld.observatory.mythic.hauteurMax).toBeGreaterThan(3.81);
    expect(dansLeCanevas(heightsRaw.batimentsBld.observatory.mythic)).toBe(true);
  });
});
