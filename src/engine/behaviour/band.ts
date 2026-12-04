import type { DayBand } from "../scene/types";

/** A config's optional `byBand` block (SPEC.md, Seams: Life follows the day); the generated content types do not carry it.
 * Its shapes in life.ts, trade.ts and placements.ts mirror tools/engine/schema/{actor,trade,life,placements}.ts: rename a key in both. */
export type ByBand<T> = Partial<Record<DayBand, T>>;
export type Weights = Readonly<Record<string, number>>;

/** The band's entry of a `byBand` block, undefined when the block, the band or the entry is absent. */
export const inBand = <T>(b: ByBand<T> | undefined, band: DayBand | undefined): T | undefined =>
  band ? b?.[band] : undefined;
/** The weight of `key` in a weights table: 1 when the table or the key is absent. */
export const weightOf = (w: Weights | undefined, key: string): number => w?.[key] ?? 1;
/** Whether some of `keys` weigh differently from the others: equal weights, whatever their value, behave as none (no float rounding, no extra draw). */
export const unequal = (keys: readonly string[], w: Weights): boolean =>
  new Set(keys.map((k) => weightOf(w, k))).size > 1;
