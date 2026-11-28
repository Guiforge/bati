import type { QualityLevel } from "@/src/engine/scene/types";

/** Phones sold as 4 GB report about 3.7 GiB, so 3.5 GiB keeps them rich (G8-28 question). */
export const LITE_BELOW_BYTES = 3.5 * 1024 ** 3;

/** SPEC "Choosing the quality level" 1; the 3.5 GiB cut is in docs/architecture/engine/questions/G8-28.md. */
export function initialLevel(memory: { lowRam: boolean; totalMemBytes: number }): QualityLevel {
  return memory.lowRam || memory.totalMemBytes < LITE_BELOW_BYTES ? "lite" : "rich";
}
