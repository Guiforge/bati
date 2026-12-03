import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, posix } from "node:path";
import { skirtsConfig } from "@/content/village/generated/skirts";
import { slotParts } from "@/src/engine/scene/slots";
import { formatWithBiome, ROOT } from "./format";
import {
  buildings,
  GENERATED_HEADER,
  groundArt,
  isSized,
  KINDS_EXPORT,
  type SizedSheet,
  sheetArt,
  squareArt,
} from "./generate";

export const APP_PATH = "content/village/generated/index.app.ts";
export const DEV_PATH = "content/village/generated/index.dev.ts";
export type StageImage = { key: string; w: number; h: number; anchor: readonly [number, number] };
export type StageArt = { day: StageImage; night: StageImage };

type Img = { key: string; w: number; h: number };
type Anchor = readonly [number, number];
type Stages = Record<
  string,
  { visual: string; anchor: Anchor; status: string; production: boolean }
>;
type Blockouts = Record<string, Img & { anchor: Anchor }>;

export function stageArt(
  stages: Stages,
  images: Record<string, Record<string, Img>>,
  mode: "app" | "dev",
  reached: readonly string[],
  blockouts: Blockouts,
): Record<string, StageArt> {
  const out: Record<string, StageArt> = {};
  for (const [stage, s] of Object.entries(stages)) {
    const im = images[s.visual];
    if (im?.day && im.night && (mode === "dev" || (s.status === "judged" && s.production)))
      out[stage] = {
        day: { ...im.day, anchor: s.anchor },
        night: { ...im.night, anchor: s.anchor },
      };
  }
  if (mode === "dev")
    for (const stage of reached) {
      const b = blockouts[stage];
      if (!out[stage] && b) out[stage] = { day: b, night: b };
    }
  return out;
}

// Every visual slotParts can return for this building at some rank, base, light, season and site state.
const CTX = Array.from({ length: 12 }, (_, i) => i + 1).flatMap((rank) =>
  Array.from({ length: 13 }, (_, base) => base).flatMap((base) =>
    [false, true].flatMap((night) =>
      [null, "x"].flatMap((season) =>
        [false, true].map((site) => ({ rank, base, night, season, site })),
      ),
    ),
  ),
);
// The effect presets, read as the generated index has them: a `rotate` one names the image a building turns (its sails).
const PRESETS = JSON.parse(
  readFileSync(join(ROOT, "content/village/effects/presets.json"), "utf8"),
);
function reachableParts(b: ReturnType<typeof buildings>[string]): Img2 {
  const stageVisuals = new Set<string>(Object.values(b.stages).map((s) => s.visual));
  const out: Img2 = {};
  for (const [stage, st] of Object.entries(b.stages))
    for (const ctx of CTX)
      for (const p of slotParts(b, stage, st.visual, ctx, PRESETS)) {
        const { day, night } = b.images[p.visual] ?? {};
        if (!stageVisuals.has(p.visual) && day && night) out[p.visual] = { day, night };
      }
  return out;
}
type Img2 = Record<string, Record<"day" | "night", Img>>;

const BLOCKOUT = "assets/images/village/iso/blockout";

// Night mock-ups of the given stages that exist on disk, size and anchor from their sidecar.
export function blockoutsOf(id: string, reached: readonly string[]): Blockouts {
  return Object.fromEntries(
    reached
      .filter((stage) => existsSync(join(ROOT, BLOCKOUT, id, `${stage}.nuit.json`)))
      .map((stage) => {
        const key = `${BLOCKOUT}/${id}/${stage}.nuit`;
        const meta = JSON.parse(readFileSync(join(ROOT, `${key}.json`), "utf8")) as {
          size: [number, number];
          anchor: Anchor;
        };
        return [
          stage,
          { key: `${key}.webp`, w: meta.size[0], h: meta.size[1], anchor: meta.anchor },
        ];
      }),
  );
}

function generate(path: string, mode: "app" | "dev", skirts: SkirtsConfig): string {
  const srcs: string[] = [];
  const req = (layer: Img) => layerRequire(layer, srcs, path);
  const data: Record<string, Record<string, StageArt>> = {};
  const partsData: Record<string, Img2> = {};
  for (const [id, b] of Object.entries(buildings())) {
    const reached = b.ladder.map((l) => l.stage);
    // Only stages with no entry need a mock-up; validate makes every reached stage have one today.
    const missing = reached.filter((s) => !(s in b.stages));
    const blockouts = mode === "dev" ? blockoutsOf(id, missing) : {};
    const art = stageArt(b.stages as Stages, b.images, mode, reached, blockouts);
    // G8L-35: a crown is drawn as a stage is, wherever its building's stages are
    const crowns = Object.fromEntries(
      b.crowns.map((c) => [
        c.visual,
        { anchor: c.anchor, visual: c.visual, status: "judged", production: true },
      ]),
    );
    Object.assign(art, stageArt(crowns, b.images, mode, [], {})); // G8L-48: the monument has crowns only
    if (Object.keys(art).length) {
      data[id] = art;
      partsData[id] = reachableParts(b);
    }
  }
  const sorted = (o: object) =>
    Object.fromEntries(Object.entries(o).sort(([a], [b]) => (a < b ? -1 : 1)));
  const toJson = (v: unknown) =>
    JSON.stringify(v).replace(
      /"@(\d+)@"/g,
      (_, n: string) => `require(${JSON.stringify(srcs[Number(n)])})`,
    );
  const built = sorted(
    Object.fromEntries(
      Object.entries(data).map(([id, st]) => [
        id,
        sorted(
          Object.fromEntries(
            Object.entries(st).map(([stage, a]) => [
              stage,
              Object.fromEntries(
                (["day", "night"] as const).map((l) => [l, { anchor: a[l].anchor, ...req(a[l]) }]),
              ),
            ]),
          ),
        ),
      ]),
    ),
  );
  const parts = sorted(
    Object.fromEntries(
      Object.entries(partsData)
        .filter(([, v]) => Object.keys(v).length)
        .map(([id, v]) => [
          id,
          sorted(
            Object.fromEntries(
              Object.entries(v).map(([visual, im]) => [
                visual,
                Object.fromEntries((["day", "night"] as const).map((l) => [l, req(im[l])])),
              ]),
            ),
          ),
        ]),
    ),
  );
  const ground = Object.entries(groundArt()).map(
    ([group, entries]) =>
      `const ${group} = ${toJson(
        Object.fromEntries(
          Object.entries(entries)
            .filter(([, e]) => mode === "dev" || e.production)
            .map(([n, e]) => [
              n,
              Object.fromEntries((["day", "night"] as const).map((l) => [l, req(e[l])])),
            ]),
        ),
      )} as const;`,
  );
  const square = Object.entries(squareArt()).map(
    ([name, v]) => `const ${name} = ${toJson(squareRequires(v, mode, srcs, path))} as const;`,
  );
  const shipSheet = ({ production: _p, ...sh }: SizedSheet) =>
    sorted({
      ...sh,
      ...Object.fromEntries(
        (["day", "night"] as const).map((l) => {
          const im = sh[l];
          if (!im) return [l, null];
          return [l, req(im)];
        }),
      ),
    });
  const keep = (m: Record<string, SizedSheet>) =>
    Object.entries(m)
      .filter(([, sh]) => mode === "dev" || sh.production)
      .map(([k, sh]) => [k, shipSheet(sh)]);
  const sheets = sheetArt();
  const sheetExports = [
    [
      "actorSheets",
      Object.entries(sheets.actorSheets).map(([id, a]) => [id, Object.fromEntries(keep(a))]),
    ],
    ["animalSheets", keep(sheets.animalSheets)],
    ["effectSheets", keep(sheets.effectSheets)],
  ].map(([name, e]) => `const ${name} = ${toJson(Object.fromEntries(e as []))} as const;`);
  const skirtTable = Object.fromEntries(
    Object.entries(sorted(skirts)).map(([id, row]) => [
      id,
      { day: req(row.day), night: req(row.night) },
    ]),
  );
  const tables = [
    `const skirts = ${toJson(skirtTable)} as const;`,
    `const buildings = ${toJson(built)} as const;`,
    `const buildingParts = ${toJson(parts)} as const;`,
    ...ground,
    ...square,
    ...sheetExports,
  ].sort();
  const names = tables.map((t) => {
    const name = /^const (\w+)/.exec(t)?.[1];
    if (!name) throw new Error(`generate-app: no table name in ${t.slice(0, 40)}`);
    return name;
  });
  return formatWithBiome(
    path,
    [
      GENERATED_HEADER,
      'export { buildingOf } from "./buildings";',
      'export * from "./config";',
      'export { fieldsAt } from "./fields";',
      'export { groundAt } from "./ground";',
      'export { groundRasterAt } from "./ground-raster";',
      KINDS_EXPORT,
      'export { mapAt } from "./map";',
      'export { maskOf } from "./masks";',
      'export { staticOrder } from "./order";',
      'export { roadsAt } from "./roads";',
      'export { shadowsOf } from "./shadows";',
      'export { skirtsConfig } from "./skirts";',
      `export const imageFingerprint = "${imageFingerprint([...srcs.map((s) => posix.join(posix.dirname(path), s)), ...legacyImages()])}";`,
      ...tables,
      `export const art = { ${names.join(", ")} } as const;`,
      "",
    ].join("\n"),
  );
}

// Byte-identical paintings under several names (a ground tile shared by two level bands) ship once: the
// first name read stands for every copy, so Metro bundles one file. Keyed by content, kept for the process.
const firstByBytes = new Map<string, string>();
const sameBytes = (key: string): string => {
  const h = createHash("sha256")
    .update(readFileSync(join(ROOT, key)))
    .digest("hex");
  if (!firstByBytes.has(h)) firstByBytes.set(h, key);
  return firstByBytes.get(h) ?? key;
};

// The one place a painting becomes a "@n@" require placeholder: its path relative to `path`'s folder goes on srcs.
function layerRequire({ key, w, h }: Img, srcs: string[], path: string) {
  const rel = posix.relative(posix.dirname(path), sameBytes(key));
  srcs.push(rel.startsWith(".") ? rel : `./${rel}`);
  return { h, src: `@${srcs.length - 1}@`, w };
}

// Square art tree to its shipped form: each sized entry becomes {anchor, day, night} with a "@n@" require
// placeholder whose relative path (from `path`'s folder) is pushed on srcs; production:false entries are dropped in app.
export function squareRequires(
  v: unknown,
  mode: "app" | "dev",
  srcs: string[],
  path: string,
): unknown {
  if (isSized(v)) {
    if (mode === "app" && !v.production) return undefined;
    return {
      anchor: v.anchor,
      day: layerRequire(v.day, srcs, path),
      night: layerRequire(v.night, srcs, path),
    };
  }
  if (typeof v !== "object" || v === null || Array.isArray(v)) return v;
  return Object.fromEntries(
    Object.entries(v)
      .map(([k, x]) => [k, squareRequires(x, mode, srcs, path)])
      .filter(([, x]) => x !== undefined),
  );
}

type SkirtsConfig = Record<string, Record<"day" | "night", Img>>;
// the committed skirts by default; content-main passes the fresh bake, which is written after the first pass
export const generateAppIndex = (skirts: SkirtsConfig = skirtsConfig()): string =>
  generate(APP_PATH, "app", skirts);
export const generateDevIndex = (skirts: SkirtsConfig = skirtsConfig()): string =>
  generate(DEV_PATH, "dev", skirts);

// Repo-relative paths in; no timestamp, so the same bytes always give the same key.
export function imageFingerprint(paths: readonly string[]): string {
  const h = createHash("sha256");
  for (const p of [...new Set(paths)].sort()) {
    const bytes = readFileSync(join(ROOT, p));
    h.update(p).update("\0").update(String(bytes.length)).update("\0").update(bytes);
  }
  return h.digest("hex").slice(0, 16);
}

const LEGACY_DIRS = [
  "assets/images/village/iso",
  "content/village/buildings",
  "components/village/iso/mondeTuiles",
  "components/village/iso/planches",
];

// shortcut: the legacy map (components/village/iso) requires these by hand, outside the index; remove with it in G8.
export function legacyImages(): string[] {
  const out: string[] = [];
  const walk = (rel: string) => {
    if (!existsSync(join(ROOT, rel))) return;
    for (const e of readdirSync(join(ROOT, rel), { withFileTypes: true })) {
      const p = posix.join(rel, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.(webp|png)$/.test(e.name)) out.push(p);
    }
  };
  for (const d of LEGACY_DIRS) walk(d);
  return out.sort();
}
