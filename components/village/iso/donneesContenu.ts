// A building's data from content: the generated entry (building.json parsed, defaults applied) +
// masks.json (contact, top, the export's points) + hand.json overriding them -> BuildingData (the
// inverse of the retired constants/buildings converter).

import type {
  AddOn,
  Ancre,
  BuildingData,
  LightAnchor,
  Point,
} from "@/components/village/iso/buildingData";
import type { BuildingCode } from "@/db/schema";

type Gate = { rank: number; base?: number };

/** The structural shape of a generated building entry the conversion reads. */
type BuildingJson = {
  id: string;
  addOns: readonly {
    animation: string | null;
    from: Gate;
    layer: string;
    offset: string;
    until?: Gate;
    visual: string | null;
  }[];
  anchors: readonly { at: string; from: Gate; kind: string }[];
  gag: {
    beats: readonly { from: Gate; visual: string | null }[];
    slot: string | null;
  };
  lights: readonly {
    at: string;
    from: Gate;
    kind: string;
    cycles?: number;
    byDay?: boolean;
  }[];
  teasers: readonly { from: Gate; offset: string; until?: Gate; visual: string | null }[];
  clanMark: unknown;
  guardian: unknown;
  magic: unknown;
  nightSprites: readonly unknown[];
  sails: readonly unknown[];
  site: object;
};

/** The folder's masks.json fields the conversion reads: the measuring pass and the export's points. */
type MasksJson = {
  contact?: readonly (readonly number[])[];
  top?: number;
  points?: Record<string, readonly number[]>;
};

/**
 * The gag beats' painter prompts, tool-only (generate.ts `shipped` drops them): the app passes none and
 * gets empty texts, which nothing reads; a tool that holds them passes one per beat.
 */
type Beats = readonly { beat: string }[];

type HandJson = {
  offsets: Record<string, readonly number[]>;
  points: Record<string, readonly number[]>;
};

/** The light kinds the legacy map draws (buildingData.ts LightAnchor). */
const LEGACY_LIGHT_KINDS: ReadonlySet<string> = new Set([
  "fire",
  "crystal",
  "beam",
  "fenetre",
  "glyphe",
]);

export function donneesDepuisContenu(
  building: BuildingJson,
  hand: HandJson,
  masks: MasksJson,
  beats?: Beats,
): BuildingData {
  const id = building.id;
  const nonNull = (field: string, v: unknown) => {
    if (v !== null && v !== undefined) throw new Error(`${id}: ${field} is not supported`);
  };
  nonNull("guardian", building.guardian);
  nonNull("magic", building.magic);
  // G8L-71: the engine's clan mark (the hero's crest on the heroes hall) is the engine map's alone; the legacy map
  // leaves it out (clanMark: null below) instead of refusing the building, and every reader of PEINTS with it
  for (const field of ["nightSprites", "sails"] as const) {
    if (building[field].length > 0) throw new Error(`${id}: ${field} is not supported`);
  }
  if (Object.keys(building.site).length > 0) throw new Error(`${id}: site is not supported`);

  const noBeat = (i: number): never => {
    throw new Error(`${id}: gag.beats[${i}] has no beat text`);
  };
  const noUntil = (i: number): never => {
    throw new Error(`${id}: teasers[${i}] has no until, not supported`);
  };
  const gates: [string, Gate][] = [
    ...building.addOns.flatMap((a, i): [string, Gate][] => [
      [`addOns[${i}].from`, a.from],
      ...(a.until ? ([[`addOns[${i}].until`, a.until]] as [string, Gate][]) : []),
    ]),
    ...building.anchors.map((a, i): [string, Gate] => [`anchors[${i}].from`, a.from]),
    ...building.gag.beats.map((b, i): [string, Gate] => [`gag.beats[${i}].from`, b.from]),
    ...building.lights.map((l, i): [string, Gate] => [`lights[${i}].from`, l.from]),
    ...building.teasers.flatMap((t, i): [string, Gate][] => [
      [`teasers[${i}].from`, t.from],
      [`teasers[${i}].until`, t.until ?? noUntil(i)],
    ]),
  ];
  for (const [where, g] of gates) {
    if ("stage" in g) throw new Error(`${id}: ${where} has a stage key, not supported`);
    if (typeof g.rank !== "number") throw new Error(`${id}: ${where} has no numeric rank`);
  }
  building.addOns.forEach((a, i) => {
    if (a.until?.base !== undefined)
      throw new Error(`${id}: addOns[${i}].until.base is not supported`);
  });
  building.gag.beats.forEach((b, i) => {
    if ("at" in b) throw new Error(`${id}: gag.beats[${i}].at is not supported`);
  });

  // The one place the engine's English names meet the legacy BuildingData ones.
  const legacy: Record<string, string> = {
    window: "fenetre",
    banner: "drapeau",
    sail: "aile",
    water: "eau",
    glyph: "glyphe",
    underSails: "sousAiles",
  };
  const old = (v: string) => legacy[v] ?? v;

  const ref = (r: string, table: HandJson["points"]): Point => {
    const v = table[r.replace(/^hand:/, "")];
    if (!r.startsWith("hand:") || v === undefined || v.length !== 2) {
      throw new Error(`${id}: ${r} is not in masks.json nor hand.json`);
    }
    return [v[0] ?? 0, v[1] ?? 0];
  };
  const points = { ...masks.points, ...hand.points };
  const fromBase = (g: Gate) => (g.base === undefined ? {} : { fromBase: g.base });
  const from = (g: Gate) => ({ fromRank: g.rank, ...fromBase(g) });

  return {
    code: id as BuildingCode,
    ...(masks.contact && masks.top !== undefined
      ? {
          mesure: {
            sommet: masks.top,
            contact: masks.contact.map((p) => [p[0] ?? 0, p[1] ?? 0] as const),
          },
        }
      : {}),
    placeholder: false,
    addOns: building.addOns.map((a) => ({
      rank: a.from.rank,
      ...fromBase(a.from),
      ...(a.until === undefined ? {} : { untilRank: a.until.rank }),
      sprite: a.visual,
      anchorOffset: ref(a.offset, hand.offsets),
      layer: old(a.layer) as AddOn["layer"],
      animation: a.animation,
    })),
    gag: {
      slot: building.gag.slot === null ? null : ref(building.gag.slot, points),
      beats: building.gag.beats.map((b, i) => ({
        rank: b.from.rank,
        ...fromBase(b.from),
        beat: beats ? (beats[i]?.beat ?? noBeat(i)) : "",
        sprite: b.visual,
      })),
    },
    // the engine's own kinds (G8L-19 round 3: a ground pool, the forge's blaze) the legacy map cannot draw are left
    // out, never thrown on: a throw here once took the Village tab down at import (G8L-27)
    lights: building.lights
      .filter((l) => LEGACY_LIGHT_KINDS.has(old(l.kind)))
      .map((l) => ({
        kind: old(l.kind) as LightAnchor["kind"],
        at: ref(l.at, points),
        ...from(l.from),
        ...(l.cycles === undefined ? {} : { cycles: l.cycles as LightAnchor["cycles"] }),
        ...(l.byDay === undefined ? {} : { parJour: l.byDay }),
      })),
    clanMark: null,
    teasers: building.teasers.map((t, i) => ({
      ...from(t.from),
      untilRank: t.until?.rank ?? noUntil(i),
      ...(t.until?.base === undefined ? {} : { untilBase: t.until.base }),
      sprite: t.visual,
      anchorOffset: ref(t.offset, hand.offsets),
    })),
    ancres: building.anchors.map((a) => ({
      kind: old(a.kind) as Ancre["kind"],
      at: ref(a.at, points),
      ...from(a.from),
    })),
  };
}
