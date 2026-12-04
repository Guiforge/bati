// `move id=x,y ... [--json]`: moves buildings in layout.json, validated, with the follow-ups it cannot decide (SPEC.md, "The engine moves a building").

import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { buildingCodes } from "../../db/schema";
import type { Cell } from "../../src/engine/core/grid";
import { formatWithBiome, ROOT } from "./format";
import { type Decor, layoutErrors, movedTo } from "./placement-check";
import type { LayoutData } from "./places-check";
import { bad, line, type Result } from "./scene-cmd";
import { type ContentError, validateContent } from "./validate";

const MAP = join(ROOT, "content/village/map");
const NEXT = "npm run content && npm run engine -- validate";
const readJson = <T>(file: string): T => JSON.parse(readFileSync(file, "utf8"));

/** The follow-ups no rule can decide for a moved building: its access cells, stand spots and tied decor. */
function followUps(ids: string[], layout: LayoutData) {
  const places = readJson<{ cells: Record<string, unknown> }>(join(MAP, "places.json")).cells;
  const decor = readJson<Decor>(join(MAP, "decor.json"));
  const tied = [...decor.props, ...(decor.edge ?? [])].filter(
    (d) => d.building !== null && ids.includes(d.building),
  );
  return {
    access: ids.filter((id) => id in layout.island.access),
    places: ids.filter((id) => id in places),
    decor: tied.map((d) => d.id),
  };
}

/** The `id=x,y` tokens, or the exit 2 result for the first bad one. */
function parseMoves(argv: readonly string[], json: boolean): [string, Cell][] | Result {
  const moves: [string, Cell][] = [];
  const first = argv.findIndex((a) => !a.startsWith("-"));
  for (const [i, a] of argv.entries()) {
    if (a === "--json" || i === first) continue;
    if (a.startsWith("-")) return bad("flag", "--json", a, true);
    const m = /^([a-z_]+)=(-?\d+),(-?\d+)$/.exec(a);
    if (!m) return bad("argument", "<building>=<x>,<y>", a, json);
    const id = m[1] ?? "";
    if (!(buildingCodes as readonly string[]).includes(id))
      return bad("building", `a building id: ${buildingCodes.join(" | ")}`, id, json);
    if (moves.some(([other]) => other === id))
      return bad("building", "each building once", id, json);
    moves.push([id, [Number(m[2]), Number(m[3])]]);
  }
  return moves.length === 0 ? bad("argument", "<building>=<x>,<y>", null, json) : moves;
}

/** `layoutFile` is a parameter so the tests move a temp copy. */
export function runMove(argv: readonly string[], layoutFile = join(MAP, "layout.json")): Result {
  const json = argv.includes("--json");
  const moves = parseMoves(argv, json);
  if (!Array.isArray(moves)) return moves;

  const original = readFileSync(layoutFile);
  const layout = JSON.parse(original.toString("utf8")) as LayoutData;
  for (const [id] of moves)
    if (!layout.placements.some((p) => p.building === id))
      return bad("building", "a building placed in layout.json", id, json);
  const moved = moves.reduce((l, [id, at]) => movedTo(l, id, at), layout);
  const ids = moves.map(([id]) => id);
  const steps = moves.map(([id, to]) => ({
    building: id,
    from: layout.placements.find((p) => p.building === id)?.at ?? to,
    to,
  }));
  const done = (extra: object, text: string): Result => ({
    code: 0,
    stdout: json ? line({ ok: true, ...extra }) : text,
    stderr: "",
  });
  const same = JSON.stringify(moved.placements) === JSON.stringify(layout.placements);
  if (same) return done({ written: false, moves: steps }, "already there, nothing written\n");

  const fail = (errors: ContentError[]): Result => {
    writeFileSync(layoutFile, original);
    return json
      ? { code: 1, stdout: line({ ok: false, errors }), stderr: "" }
      : { code: 1, stdout: "", stderr: errors.map(line).join("") };
  };
  try {
    writeFileSync(
      layoutFile,
      formatWithBiome(join(MAP, "layout.json"), `${JSON.stringify(moved)}\n`),
    );
    const py = spawnSync("python3", [join(ROOT, "scripts/layout/paliers.py"), layoutFile], {
      cwd: ROOT,
      encoding: "utf8",
    });
    if (py.status !== 0)
      return fail([
        { path: "paliers", expected: "levels and steps derived", found: py.stderr || py.stdout },
      ]);
    const next = readJson<LayoutData>(layoutFile);
    const errors = [
      ...validateContent("layout", next),
      ...layoutErrors(next, readJson<Decor>(join(MAP, "decor.json"))),
    ];
    if (errors.length > 0) return fail(errors);
  } catch (e) {
    return fail([
      { path: "move", expected: "a written layout", found: e instanceof Error ? e.message : null },
    ]);
  }
  const todo = followUps(ids, layout);
  const text = [
    ...steps.map((s) => `${s.building}: ${s.from.join(",")} -> ${s.to.join(",")}`),
    ...todo.access.map((id) => `to check by hand: layout.json island.access.${id}`),
    ...todo.places.map((id) => `to check by hand: places.json cells.${id} (stand spots)`),
    ...(todo.decor.length > 0 ? [`to check by hand: decor.json ${todo.decor.join(", ")}`] : []),
    `to see it and check it all: ${NEXT}`,
  ];
  return done({ written: true, moves: steps, followUps: todo, next: NEXT }, `${text.join("\n")}\n`);
}
