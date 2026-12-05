import type { RateKind } from "@/constants/outingDisplay";
import type { DistanceUnit } from "@/db/preferences";
import { RULES } from "@/src/gps/track";

/**
 * Stored metres, turned into what a hero reads. The only place that converts.
 *
 * **Metres are the storage unit and the only storage unit.** `distanceM` on a track, the
 * `<desc>` in a GPX, anything that ever reaches a column or a file: metres. A value that could
 * be one of two units is the bug `db/workUnits.ts` exists to correct one storey down, where
 * reps and seconds shared a column and nothing in the column said which — so this file converts
 * at render time and hands back a *string*, which is the one shape nobody can accidentally
 * persist as a number.
 *
 * The unit words are the same in every language Bati speaks (m, km, ft, mi, and a pace written
 * `/km`) except Russian, which writes its metric symbols in Cyrillic (`METRIC`). The decimal
 * separator differs more: French, German and Spanish write "13,20 km", and a walker
 * reading "13.20" on her own distance read the whole screen as translated. `language` is required
 * so no screen can forget it.
 */
const M_PER_MILE = 1609.344;
const M_PER_FOOT = 0.3048;
const FEET_PER_MILE = 5280;

/** Metric symbols by language: Russian reads "км", and a Latin "km" there looked untranslated. */
const METRIC = { m: "m", km: "km", kmh: "km/h" };
const METRIC_RU = { m: "м", km: "км", kmh: "км/ч" };
const metric = (language: string) => (language.startsWith("ru") ? METRIC_RU : METRIC);

/** The metres in one unit a hero types a distance in: km, or miles. */
export const METRES_PER_TYPED_UNIT: Record<DistanceUnit, number> = {
  metric: 1000,
  imperial: M_PER_MILE,
};

/**
 * Rounding happens before the threshold, not after: 999.6 m is "1.00 km", never "1000 m".
 * The imperial cut-over is `5280 ft`, which is exactly one mile — the same comparison, done in
 * the unit that is about to be printed.
 */
export function formatDistance(metres: number, unit: DistanceUnit, language: string): string {
  if (!Number.isFinite(metres) || metres < 0) return "...";
  // Whole metres first, as the row stores them (`credited` rounds): the victory card read the live
  // float and the Journal the stored metre, so one outing wore 1284 ft on one and 1283 on the other.
  const whole = Math.round(metres);

  const twoPlaces = (value: number) =>
    new Intl.NumberFormat(language, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(value);

  if (unit === "imperial") {
    const feet = Math.round(whole / M_PER_FOOT);
    return feet < FEET_PER_MILE ? `${feet} ft` : `${twoPlaces(whole / M_PER_MILE)} mi`;
  }

  const { m, km } = metric(language);
  return whole < 1000 ? `${whole} ${m}` : `${twoPlaces(whole / 1000)} ${km}`;
}

/**
 * A height climbed, in whole metres or feet and never in the road's larger unit: a 1200 m day in
 * the hills printed "1.20 km" reads as how far it was.
 */
export function formatElevation(metres: number, unit: DistanceUnit, language: string): string {
  if (!Number.isFinite(metres) || metres < 0) return "...";
  return unit === "imperial"
    ? `${Math.round(metres / M_PER_FOOT)} ft`
    : `${Math.round(metres)} ${metric(language).m}`;
}

/**
 * Pace, from the same two numbers a session already keeps: metres covered and moving time.
 *
 * Minutes are not clamped to 59 — an hour per kilometre is a real thing a stopped phone can
 * produce, and "1:03" would be a lie where "63:00" is merely surprising.
 *
 * Under the reducer's own moving threshold it says nothing at all. A few centimetres of receiver
 * noise arrive before the anchor ever moves, and dividing a minute by them printed "20049:10 /km"
 * on a panel that read "0 m" one line above. The two lines now agree on what going somewhere is,
 * because they read the same rule.
 */
export function formatPace(
  metres: number,
  movingMs: number,
  unit: DistanceUnit,
  language: string,
): string {
  if (
    !Number.isFinite(metres) ||
    !Number.isFinite(movingMs) ||
    metres < RULES.movingThresholdM ||
    movingMs <= 0
  ) {
    return "...";
  }

  const perUnitM = unit === "imperial" ? M_PER_MILE : 1000;
  const total = Math.round((movingMs / 1000) * (perUnitM / metres));
  const suffix = unit === "imperial" ? "/mi" : `/${metric(language).km}`;
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")} ${suffix}`;
}

/** Speed, one decimal, under the same moving threshold as `formatPace` and for the same reason. */
function formatSpeed(metres: number, movingMs: number, unit: DistanceUnit, language: string) {
  if (
    !Number.isFinite(metres) ||
    !Number.isFinite(movingMs) ||
    metres < RULES.movingThresholdM ||
    movingMs <= 0
  ) {
    return "...";
  }
  const perUnitM = unit === "imperial" ? M_PER_MILE : 1000;
  const perHour = (metres / perUnitM) * (3_600_000 / movingMs);
  const value = new Intl.NumberFormat(language, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(perHour);
  return `${value} ${unit === "imperial" ? "mph" : metric(language).kmh}`;
}

/**
 * How fast an outing went, in the shape the hero reads it in: a pace ("5:12 /km") or a speed
 * ("18.4 km/h"). Which one is their choice per activity, a pace for feet and a speed for wheels
 * until they say otherwise (`rateKind`, `constants/outingDisplay.ts`). Mandatory, so a caller
 * that forgets to ask does not compile.
 *
 * Both shapes divide the same two numbers, so they never disagree about what a kilometre is.
 */
export function formatRate(
  metres: number,
  movingMs: number,
  unit: DistanceUnit,
  language: string,
  kind: RateKind,
): string {
  return kind === "speed"
    ? formatSpeed(metres, movingMs, unit, language)
    : formatPace(metres, movingMs, unit, language);
}

/**
 * The rate of one instant, from a speed the receiver reported.
 *
 * `formatRate` answers "how fast has this outing been", which is a number a hard four hundred
 * metres moves by six seconds per kilometre after an hour. This one answers "how fast am I
 * going", which is the question a hero asks mid-run, and it is a different figure entirely.
 *
 * An hour of that speed, in metres, over an hour: the same division, so both readings round the
 * same way and neither can disagree with the other about what a kilometre is.
 */
export function formatRateAt(
  metresPerSecond: number,
  unit: DistanceUnit,
  language: string,
  kind: RateKind,
): string {
  return formatRate(metresPerSecond * 3600, 3_600_000, unit, language, kind);
}

/**
 * Moving time, in the shape a stopwatch has: `m:ss`.
 *
 * The recap wrote it as "31 min 33s" through `formatDuration`, which is the estimate's shape and
 * is built to be read in a sentence. At 22 px on a third of the screen it wrapped, and the panel
 * the hero had been staring at for half an hour said "31:33" for the same run. Minutes are not
 * wrapped into hours below the hour, for the same reason `formatPace` does not clamp them: "0:14"
 * for fourteen minutes would be wrong. Past the hour they are, as "2:07:34": that was written when
 * this only ever showed moving time in a small readout, and it is now the 56 px figure of the
 * session screen and the opening of the ongoing notification, where "127:34" is nobody's clock.
 *
 * Milliseconds in, because that is what the reducer's `movingMs` already is at every call site.
 */
export function formatClock(movingMs: number): string {
  if (!Number.isFinite(movingMs) || movingMs < 0) return "...";
  const total = Math.floor(movingMs / 1000);
  const seconds = String(total % 60).padStart(2, "0");
  const minutes = Math.floor(total / 60);
  if (minutes < 60) return `${minutes}:${seconds}`;

  // Past the hour, hours: this is the 56 px figure on the session screen and the first thing the
  // ongoing notification says, and a two-hour ride read "127:34" there. The rule the comment above
  // sets out is kept, nothing is dropped — an hour is written, not swallowed.
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}:${seconds}`;
}
