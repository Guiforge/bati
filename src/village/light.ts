import type { DayBand } from "@/src/engine/scene/types";

/** Village light: day from 7:00 to 19:59 local time, night otherwise; always day when `dayOnly`. */
// dayOnly comes from src/distribution.ts through the caller: src/village imports no app module.
export function lightAt(date: Date, { dayOnly }: { dayOnly: boolean }): "day" | "night" {
  return lightOf(bandAt(date, { dayOnly }));
}

/** The light of a band: night is night, every other band is day. */
export const lightOf = (band: DayBand): "day" | "night" => (band === "night" ? "night" : "day");

/** Where each band begins, local hour: dawn 7:00-8:59, day 9:00-17:59, dusk 18:00-19:59, night 20:00-6:59. */
const BANDS = [
  [7, "dawn"],
  [9, "day"],
  [18, "dusk"],
  [20, "night"],
] as const;

/** Day band at `date`, local time; always day when `dayOnly`. */
export function bandAt(date: Date, { dayOnly }: { dayOnly: boolean }): DayBand {
  if (dayOnly) return "day";
  const h = date.getHours();
  // before the first edge it is still the night that began the evening before
  let band: DayBand = "night";
  for (const [from, name] of BANDS) if (h >= from) band = name;
  return band;
}

/**
 * The next moment the band changes after `date`, null when it never does (`dayOnly`). Built from local calendar fields,
 * never a fixed number of milliseconds: a day is not always 24 h (daylight saving) and after the last edge the next
 * one is tomorrow's first.
 */
export function nextBandEdge(date: Date, { dayOnly }: { dayOnly: boolean }): Date | null {
  if (dayOnly) return null;
  const [y, m, d] = [date.getFullYear(), date.getMonth(), date.getDate()];
  const today = BANDS.map(([hour]) => new Date(y, m, d, hour));
  return today.find((edge) => edge > date) ?? new Date(y, m, d + 1, BANDS[0][0]);
}
