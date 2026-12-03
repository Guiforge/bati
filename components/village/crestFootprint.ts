import { getTokenValue } from "tamagui";
import { type CrestSize, VIEW_H, VIEW_W } from "@/src/village/crestGeometry";

// Not in crestGeometry: the token lookup loads tamagui, which the engine's node tools (png/app-ui.ts) cannot import.

/** The plate a crest sits on over a painting (`Crest`): its padding token, plus a 1 border. */
export const CREST_PLATE_PAD = "1-5";

/** The room a crest takes, plate included, so a skeleton can hold exactly its place. */
export function crestFootprint(size: CrestSize, onPainting = false) {
  const pad = onPainting ? Number(getTokenValue(CREST_PLATE_PAD, "space")) + 1 : 0;
  return { width: size + 2 * pad, height: (VIEW_H * size) / VIEW_W + 2 * pad };
}
