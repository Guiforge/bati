import fs from "node:fs";
import path from "node:path";
import { type ContentError, validateContent } from "./validate";

const BUILDINGS = "content/village/buildings";
const PLACES = "content/village/map/places.json";

type Actor = {
  id: string;
  home: string;
  places: string[];
  styles: string[];
  lines: string | null;
  practice: string | null;
  sheets: Record<string, { day: string | null; night: string | null }>;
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
const err = (p: string, expected: string, found: unknown = null): ContentError => ({
  path: p,
  expected,
  found: found === null ? null : JSON.stringify(found),
});
// shortcut: a copy of building-check.ts LOCALES, outside this task's writes; share it when a task may write both.
const LOCALES = ["de", "en", "es", "fr", "ru", "zh"];
const has = (o: unknown, k: string) => typeof o === "object" && o !== null && Object.hasOwn(o, k);
const hasBuilding = (id: string) => fs.existsSync(path.join(BUILDINGS, id, "building.json"));

/** Checks of one actor against files that never look at their neighbours: ids, refs, styles and lines. */
function ownErrors(file: string, a: Actor): ContentError[] {
  const dir = path.dirname(file);
  const cells = (
    readValid(PLACES, "places") as { cells?: Record<string, { walkTarget: boolean }> } | null
  )?.cells;
  const styles = readValid(path.join(dir, "styles.json"), "styles")?.styles;
  const errors: ContentError[] = [];
  if (a.id !== path.basename(file).split(".")[0])
    errors.push(err("actor.id", "the file name up to its first dot", a.id));
  if (!hasBuilding(a.home.split(":")[1] ?? ""))
    errors.push(err("actor.home", "a building of content/village/buildings", a.home));
  a.places.forEach((ref, i) => {
    const [kind = "", id = ""] = ref.split(":");
    if (kind === "building" && !hasBuilding(id))
      errors.push(err(`actor.places.${i}`, "a building of content/village/buildings", ref));
    else if (cells !== undefined && !(has(cells, id) && cells[id]?.walkTarget))
      errors.push(err(`actor.places.${i}`, "a walkTarget place of places.json", ref));
  });
  if (styles !== undefined)
    a.styles.forEach((st, i) => {
      if (!has(styles, st)) errors.push(err(`actor.styles.${i}`, "a style of styles.json", st));
    });
  const inLocales = LOCALES.every((l) => {
    try {
      return has(
        (JSON.parse(fs.readFileSync(`locales/${l}.json`, "utf8")) as { villagers?: unknown })
          .villagers,
        a.id,
      );
    } catch {
      return false; // an unreadable locale lacks the line
    }
  });
  if (a.lines === null)
    // an extra (G8L-27): no line and no copy, but drawn, so a painted sprite day and night (the night grade)
    for (const [k, s] of Object.entries(a.sheets)) {
      if (s.day === null || s.night === null)
        errors.push(err(`actor.sheets.${k}`, "a painted day and night sprite for an extra"));
    }
  else if (a.lines !== `villagers.${a.id}` || !inLocales)
    errors.push(err("actor.lines", `villagers.${a.id}, present in every locale`, a.lines));
  return errors;
}

/** Cross-file checks of one actor file: ids, refs, styles, lines and practice; a neighbour counts only when it is on its schema. */
export function checkActor(file: string, actor: unknown): ContentError[] {
  const a = actor as Actor;
  const dir = path.dirname(file);
  const neighbours = fs
    .readdirSync(dir)
    .filter(
      (f) =>
        f.endsWith(".json") &&
        f.split(".")[0] !== "styles" &&
        path.resolve(dir, f) !== path.resolve(file),
    )
    .map((f) => path.join(dir, f))
    .flatMap((f) => {
      const n = readValid(f, "actor") as Actor | null;
      return n === null ? [] : [n];
    });
  const errors = ownErrors(file, a);
  if (a.practice !== null && neighbours.some((n) => n.practice === a.practice))
    errors.push(err("actor.practice", "a practice no other actor uses", a.practice));
  return errors;
}
