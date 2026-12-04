import fs from "node:fs";
import path from "node:path";
import type { z } from "zod";
import type { ContentError } from "../validate";
import type { placements } from "./placements";

const BUILDINGS = "content/village/buildings";
const ACTORS = "content/village/actors";
const PLACES = "content/village/map/places.json";

const err = (p: string, expected: string, found: unknown): ContentError => ({
  path: `placements.${p}`,
  expected,
  found: JSON.stringify(found),
});
const readJson = (file: string): unknown => JSON.parse(fs.readFileSync(file, "utf8"));
const has = (o: unknown, k: string) => typeof o === "object" && o !== null && Object.hasOwn(o, k);

const isBuilding = (b: string) => fs.existsSync(path.join(BUILDINGS, b, "building.json"));

/** Every place: and building: ref of a placements file names a place of places.json or a building folder. */
function refErrors(p: z.infer<typeof placements>): ContentError[] {
  const { cells } = readJson(PLACES) as { cells: unknown };
  const errors: ContentError[] = [];
  const refs: [string, string][] = [
    ...p.groups.map((r, i): [string, string] => [`groups.${i}`, r]),
    ...p.groundPlaces.map((r, i): [string, string] => [`groundPlaces.${i}`, r]),
    ["vocation.near", p.vocation.near],
    ...Object.keys(p.tradeOfBuilding).map((b): [string, string] => [`tradeOfBuilding.${b}`, b]),
    ...p.poses.flatMap((x, i) => x.at.map((r, j): [string, string] => [`poses.${i}.at.${j}`, r])),
    ...p.stories.flatMap((s, i): [string, string][] => [
      ...(s.when === null ? [] : [[`stories.${i}.when`, s.when] as [string, string]]),
      [`stories.${i}.at`, s.at],
    ]),
  ];
  for (const [at, r] of refs) {
    const [kind, id = ""] = r.split(":");
    if (kind === "building" && !isBuilding(id))
      errors.push(err(at, "a building of content/village/buildings", r));
    if (kind === "place" && !has(cells, id)) errors.push(err(at, "a place of places.json", r));
  }
  return errors;
}

/** Cross-file rules of a placements file: its refs exist, every trade is an actor and speaks its moment in every locale. */
export function checkPlacements(p: z.infer<typeof placements>): ContentError[] {
  // Each actor's own line pool (`actor.lines`); styles.json is no actor.
  const lines = new Map(
    fs
      .readdirSync(ACTORS)
      .filter((f) => f.endsWith(".json") && f !== "styles.json")
      .map((f) => {
        const { id, lines: pool } = readJson(path.join(ACTORS, f)) as {
          id: string;
          lines: string | null;
        };
        return [id, pool] as const;
      }),
  );
  const errors = refErrors(p);
  for (const [a, pool] of lines)
    if (pool !== null && !has(p.lineMoments, a))
      errors.push(err("lineMoments", `a moment for every actor, ${a} included`, a));
  const locales = fs
    .readdirSync("locales")
    .filter((f) => f.endsWith(".json"))
    .map((f) => readJson(path.join("locales", f)));
  for (const [t, m] of Object.entries(p.lineMoments)) {
    const pool = lines.get(t);
    if (pool === undefined) {
      errors.push(err(`lineMoments.${t}`, "an actor of content/village/actors", t));
      continue;
    }
    // an extra (`lines: null`, G8L-27) never speaks
    if (pool === null) {
      errors.push(err(`lineMoments.${t}`, "an actor with lines, not an extra", t));
      continue;
    }
    const spoken = (l: unknown) =>
      has(
        pool
          .split(".")
          .reduce<unknown>(
            (o, k) => (has(o, k) ? (o as Record<string, unknown>)[k] : undefined),
            l,
          ),
        m,
      );
    if (!locales.every(spoken))
      errors.push(err(`lineMoments.${t}`, `${pool}.${m} in every locale`, m));
  }
  return errors;
}
