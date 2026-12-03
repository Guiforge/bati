// The ground a building can darken, in grid coordinates, from blender's exports
// (scripts/iso/exports/heights.json, L0-T05): the hull of every stage's shadow, the windmill's
// swept sail shadow, and the sails' own box seen from above (they overhang the footprint).
// `zoneOmbre` is the layout test's (spacing rule).
//
// shortcut: the zones read heights.json (L0-T05), whose stages without a blockout are estimates;
// heights.py replaces each estimate as blender delivers the stage, nothing to change here.

import { DONNEES_BLD } from "@/components/village/buildingDataTable";
import { emplacements } from "@/components/village/isoLayout";
import type { BuildingCode } from "@/db/schema";
import heightsRaw from "@/scripts/iso/exports/heights.json";

export type Point = readonly [number, number];

type Mobile = { nom: string; boite: number[][]; ombrePortee: boolean; ombre?: number[][] };
type StadeHauteurs = { ombre: { polygone: number[][] }; mobile?: Mobile[] };
type Hauteurs = { emprise: number[]; stades: Record<string, StadeHauteurs> };

export const hauteurs: Record<string, Hauteurs> = heightsRaw.batiments;

function point(p: readonly number[] | undefined, ou: string): Point {
  const [x, y] = p ?? [];
  if (x === undefined || y === undefined) throw new Error(`heights.json ${ou}: bad point`);
  return [x, y];
}

/** Convex hull, counter-clockwise in grid coordinates (monotone chain). */
export function enveloppe(points: readonly Point[]): Point[] {
  const pts = [...new Map(points.map((p) => [`${p[0]},${p[1]}`, p])).values()].sort(
    (a, b) => a[0] - b[0] || a[1] - b[1],
  );
  const cross = (o: Point, a: Point, b: Point) =>
    (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const chaine = (liste: Point[]) => {
    const h: Point[] = [];
    for (const p of liste) {
      for (
        let a = h.at(-2), b = h.at(-1);
        a && b && cross(a, b, p) <= 0;
        a = h.at(-2), b = h.at(-1)
      )
        h.pop();
      h.push(p);
    }
    return h.slice(0, -1);
  };
  return [...chaine(pts), ...chaine([...pts].reverse())];
}

export function zoneOmbre(code: BuildingCode, data = DONNEES_BLD[code]): Point[] {
  // New art: the contact measured on the painting wins; old art falls through to heights.json.
  if (data?.mesure) {
    const [gx, gy] = emplacements[code].coin;
    return enveloppe(data.mesure.contact.map(([x, y]): Point => [gx + x, gy + y]));
  }
  const h = hauteurs[code];
  if (!h) throw new Error(`heights.json: no ${code}`);
  const pts: Point[] = [];
  for (const [nom, stade] of Object.entries(h.stades)) {
    const ou = `${code}.${nom}`;
    pts.push(...stade.ombre.polygone.map((p) => point(p, ou)));
    for (const m of stade.mobile ?? []) {
      // A shadow-casting part without its polygon is caught by __tests__/iso-layout.test.ts.
      pts.push(...(m.ombrePortee ? (m.ombre ?? []) : []).map((p) => point(p, ou)));
      if (m.nom !== "ailes") continue;
      const [x0, y0] = point(m.boite[0], ou);
      const [x1, y1] = point(m.boite[1], ou);
      pts.push([x0, y0], [x1, y0], [x1, y1], [x0, y1]);
    }
  }
  const [gx, gy] = emplacements[code].coin;
  return enveloppe(pts.map(([x, y]): Point => [gx + x, gy + y]));
}
