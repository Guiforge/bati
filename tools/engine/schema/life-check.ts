import fs from "node:fs";
import path from "node:path";
import type { z } from "zod";
import type { ContentError } from "../validate";
import type { life } from "./life";

const BUILDINGS = "content/village/buildings";
const PLACES = "content/village/map/places.json";

const err = (p: string, expected: string, found: unknown): ContentError => ({
  path: `life.${p}`,
  expected,
  found: JSON.stringify(found),
});
const readJson = (file: string) =>
  JSON.parse(fs.readFileSync(file, "utf8")) as Partial<{
    stages: object;
    perch: boolean;
    cells: object;
  }>;
const buildingFile = (b: string) => path.join(BUILDINGS, b, "building.json");

const hasPerch = () =>
  fs
    .readdirSync(BUILDINGS)
    .some((b) => fs.existsSync(buildingFile(b)) && readJson(buildingFile(b)).perch === true);

/** The home and its stage: a building that has the stage, a place with none, or perches with none. */
function homeErrors(l: z.infer<typeof life>): ContentError[] {
  const [kind, target = ""] = l.home.split(":");
  if (kind === "building") {
    if (!fs.existsSync(buildingFile(target)))
      return [err("home", "a building of content/village/buildings", l.home)];
    const stages = readJson(buildingFile(target)).stages ?? {};
    return l.stage !== null && !Object.hasOwn(stages, l.stage)
      ? [err("stage", "a stage of the home building", l.stage)]
      : [];
  }
  if (kind === "place") {
    const errors = Object.hasOwn(readJson(PLACES).cells ?? {}, target)
      ? []
      : [err("home", "a place of places.json", l.home)];
    if (l.stage !== null) errors.push(err("stage", "null, a place has no stages", l.stage));
    return errors;
  }
  if (l.stage !== null) return [err("stage", "null, perches are on many buildings", l.stage)];
  return hasPerch() ? [] : [err("home", "a building with perch: true", l.home)];
}

/** Cross-file rules of a life file: id is the file name, home and stage exist in the village. */
export function checkLife(file: string, l: z.infer<typeof life>): ContentError[] {
  const name = path.basename(file).split(".")[0];
  return [
    ...(l.id === name ? [] : [err("id", "the file name up to its first dot", l.id)]),
    ...homeErrors(l),
  ];
}
