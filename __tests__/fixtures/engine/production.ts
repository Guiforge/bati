import type { Content } from "@/src/engine/scene/types";

type Table = Record<string, object>;
const flagged = <T>(t: T): T =>
  Object.fromEntries(
    Object.entries(t as Table).map(([k, v]) => [k, { ...v, production: true }]),
  ) as T;

/** The content once provenance flips every decor, camp and forest art to production: true. */
export const allProduction = (c: Content): Content =>
  ({
    ...c,
    decorConfig: () => flagged(c.decorConfig()),
    campConfig: () => flagged(c.campConfig()),
    forestConfig: () => flagged(c.forestConfig()),
  }) as Content;
