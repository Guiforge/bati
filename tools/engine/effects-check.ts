import fs from "node:fs";
import path from "node:path";
import type { EffectKind } from "../../src/engine/effects/registry";
import { type ContentError, validateContent } from "./validate";

const DIR = "content/village/effects";
const FAMILIES = "families.json";

type Preset = { kind: EffectKind; family: string };
type Light = { kind: string; flame?: { low: string; high?: string } };
type Building = {
  effects: { use: string; post?: string }[];
  lights: Light[];
  crowns?: { effects: { use: string }[]; lights: Light[] }[];
};

/** A file that is missing, not JSON or off its schema is nothing here: its own validation reports it. */
function readValid(file: string, kind: string): Record<string, unknown> | null {
  try {
    const data: unknown = JSON.parse(fs.readFileSync(file, "utf8"));
    return validateContent(kind, data).length === 0 ? (data as Record<string, unknown>) : null;
  } catch {
    return null; // reported when that file is validated
  }
}
// No effects folder holds no preset: the checks that need one report it.
const presetFiles = (dir: string) =>
  fs.existsSync(dir)
    ? fs
        .readdirSync(dir)
        .filter((f) => f.endsWith(".json") && f !== FAMILIES)
        .map((f) => path.join(dir, f))
    : [];
const err = (p: string, expected: string, found: unknown = null): ContentError => ({
  path: p,
  expected,
  found: found === null ? null : JSON.stringify(found),
});

/** The family of each preset of one file, and an id another effects file of its folder also declares. */
export function checkPresets(file: string, presets: Record<string, Preset>): ContentError[] {
  const dir = path.dirname(file);
  const beside = readValid(path.join(dir, FAMILIES), "families");
  const families = (beside ?? readValid(path.join(DIR, FAMILIES), "families"))?.families;
  const others = presetFiles(dir)
    .filter((f) => path.resolve(f) !== path.resolve(file))
    .flatMap((f) => Object.keys(readValid(f, "effects") ?? {}));
  return Object.entries(presets).flatMap(([id, p]) => [
    ...(Array.isArray(families) && !families.includes(p.family)
      ? [err(`effects.${id}.family`, "a family of families.json", p.family)]
      : []),
    ...(others.includes(id) ? [err(`effects.${id}`, "an id declared once", id)] : []),
  ]);
}

/** The repo presets, or null when one preset file is unreadable (that file reports itself). */
const repoPresets = (): Record<string, { kind: string; post?: string }> | null => {
  const files = presetFiles(DIR).map((f) => readValid(f, "effects"));
  return files.includes(null) ? null : Object.assign({}, ...files);
};

/** Every effects[].use names a preset and its post an effect sheet, every lights[].kind has a glow preset light.<kind>. */
export function checkBuildingEffects(
  building: Building,
  presets: Record<string, { kind: string; post?: string }> | null = repoPresets(),
): ContentError[] {
  if (presets === null) return [];
  const crowns = (building.crowns ?? []).flatMap((c, i) =>
    checkBuildingEffects({ effects: c.effects, lights: c.lights }, presets).map((e) => ({
      ...e,
      path: e.path.replace("building.", `building.crowns.${i}.`),
    })),
  );
  return [
    ...crowns,
    ...building.effects.flatMap((e, i) =>
      Object.hasOwn(presets, e.use)
        ? []
        : [err(`building.effects.${i}.use`, "a preset of effects", e.use)],
    ),
    ...building.effects.flatMap((e, i) => {
      const post = e.post ?? presets[e.use]?.post;
      return post === undefined || presets[post]?.kind === "sheet"
        ? []
        : [err(`building.effects.${i}.post`, "a sheet preset of effects", post)];
    }),
    ...building.lights.flatMap((l, i) =>
      // the light's own kind, and the two a flame rule swaps in (LM)
      (
        [
          [`building.lights.${i}.kind`, l.kind],
          [`building.lights.${i}.flame.low`, l.flame?.low],
          [`building.lights.${i}.flame.high`, l.flame?.high],
        ] as [string, string | undefined][]
      ).flatMap(([path, kind]) =>
        kind === undefined ||
        (Object.hasOwn(presets, `light.${kind}`) && presets[`light.${kind}`]?.kind === "glow")
          ? []
          : [err(path, `a glow preset light.${kind}`, kind)],
      ),
    ),
  ];
}
