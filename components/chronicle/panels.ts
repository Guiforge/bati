import type { Chronicle } from "@/db/chronicle";

/** The towers come up, then Tiggy lands on hers: the picture is not sent before both. */
export const RISE_MS = 900;
export const LEAP_MS = 450;

export type PanelKind = "village" | "months" | "exercise" | "bosses" | "feat" | "final";

/** Under this many panels before the last one, the last one says it all by itself. */
const WORTH_TURNING = 3;
/** Fewer months than this hold no shape. */
const MONTHS_WITH_SESSIONS = 3;

/** The panels this year has something to say in, the final picture always last. */
export function panelsOf(chronicle: Chronicle): PanelKind[] {
  const { months, exercise, kills, feat } = chronicle;
  const told: PanelKind[] = [];
  if (months.filter((m) => m.sessions > 0).length >= MONTHS_WITH_SESSIONS) told.push("months");
  if (exercise) told.push("exercise");
  if (kills.length > 0) told.push("bosses");
  if (feat) told.push("feat");
  // Second: it takes a few seconds to draw, while the first one is read.
  told.splice(1, 0, "village");
  return told.length >= WORTH_TURNING ? [...told, "final"] : ["final"];
}

/** The month's only panel: its finest fact, or its tower when it has none. */
export function monthPanelOf(chronicle: Chronicle): Exclude<PanelKind, "final"> {
  const { exercise, kills, feat, startTier, villageTier } = chronicle;
  if (kills.length > 0) return "bosses";
  if (feat?.kind === "path") return "feat";
  if (exercise) return "exercise";
  return startTier === villageTier ? "months" : "village";
}
