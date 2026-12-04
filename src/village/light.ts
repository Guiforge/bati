import type { DayBand } from "@/src/engine/scene/types";

/** Village light: day from 7:00 to 19:59 local time, night otherwise; always day when `dayOnly`. */
// dayOnly comes from src/distribution.ts through the caller: src/village imports no app module.
export function lightAt(date: Date, { dayOnly }: { dayOnly: boolean }): "day" | "night" {
  return lightOf(bandAt(date, { dayOnly }));
}

/** The light of a band: night is night, every other band is day. */
export const lightOf = (band: DayBand): "day" | "night" => (band === "night" ? "night" : "day");

/** Day band: dawn 7:00-8:59, day 9:00-17:59, dusk 18:00-19:59, night 20:00-6:59 local; always day when `dayOnly`. */
export function bandAt(date: Date, { dayOnly }: { dayOnly: boolean }): DayBand {
  const h = date.getHours();
  if (dayOnly || (h >= 9 && h < 18)) return "day";
  if (h >= 7 && h < 9) return "dawn";
  return h >= 18 && h < 20 ? "dusk" : "night";
}
