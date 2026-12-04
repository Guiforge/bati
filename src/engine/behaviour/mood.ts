// The day's mood (fix5): one seeded draw per day that tilts the village's small random life, so two days differ and one
// day stays the same however often the map is opened.
import { rngFromKey } from "../core/rng";

export type DayMood = "misty" | "birds" | "plain";

/** A third of the days each: misty (pale mist over the stream and the fields by day), birds (flocks three times as
 * often), plain. */
export function dayMood(day: number): DayMood {
  const u = rngFromKey(`${day}:mood`)();
  if (u < 1 / 3) return "misty";
  return u < 2 / 3 ? "birds" : "plain";
}

/** Whether a flier with `flights` (the share of waves it crosses in) crosses in this wave; a bird day triples the
 * share. Absent, it crosses every wave, as the birds always did. */
export function crossesThisWave(
  day: number,
  wave: number,
  configId: string,
  flights: number | undefined,
): boolean {
  if (flights === undefined) return true;
  const share = Math.min(1, flights * (dayMood(day) === "birds" ? 3 : 1));
  return rngFromKey(`${day}:${wave}:${configId}:flight`)() < share;
}
