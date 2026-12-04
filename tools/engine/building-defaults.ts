import type { Ladder } from "../../content/village/generated/types";

/**
 * A building that states no `effects` gets smoke at its `chimney` point, and one that states no
 * `lights` gets a window light per `window*` point. "States" is the key present in `raw`, the
 * building.json before zod defaults it to []. `data` is the parsed building, `points` the merged
 * masks and hand points (`pointsOf`), `ladder` gives the first stage the lights start from.
 */
export function withBuildingDefaults<
  T extends { effects: readonly unknown[]; lights: readonly unknown[] },
>(raw: unknown, data: T, points: Record<string, [number, number]>, ladder: Ladder): T {
  const stated = (k: string) => typeof raw === "object" && raw !== null && k in raw;
  const effects =
    !stated("effects") && "chimney" in points
      ? [{ use: "smoke.chimney", at: "hand:chimney" }]
      : data.effects;
  const windows = stated("lights") ? [] : Object.keys(points).filter((k) => k.startsWith("window"));
  const from = ladder[0]?.from;
  if (windows.length > 0 && from === undefined)
    throw new Error(`${(raw as { id?: string }).id}: window points on an empty ladder`);
  const lights = stated("lights")
    ? data.lights
    : windows.map((k) => ({ kind: "window", at: `hand:${k}`, from }));
  return { ...data, effects, lights };
}
