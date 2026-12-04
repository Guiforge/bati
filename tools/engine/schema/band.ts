import { z } from "zod";

export const BANDS = ["dawn", "day", "dusk", "night"] as const;
/** `byBand`: per day band (SPEC.md, Seams: Life follows the day), each band optional, an unknown band an error. */
export const byBand = <T extends z.ZodType>(inner: T) =>
  z.strictObject(
    Object.fromEntries(BANDS.map((b) => [b, inner.optional()])) as Record<
      (typeof BANDS)[number],
      z.ZodOptional<T>
    >,
  );
export type Band = (typeof BANDS)[number];
export const weights = z.record(z.string(), z.number().positive());
/** The bands present in a parsed `byBand`, with their entry. */
export const bandsOf = <T>(b: Partial<Record<(typeof BANDS)[number], T>> | undefined) =>
  BANDS.flatMap((k) => (b?.[k] ? [[k, b[k] as T] as const] : []));
