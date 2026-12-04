// G8L-64: the map's painted marks (docs/architecture/engine/g8-look/tracks/g8l-64/marks.py), the files png's index decodes;
// G8L-74: the ready pin is vector now (overlay.ts pinShape); G8L-81: the coins and medal discs too (coinShape).
import type { COIN_ARTS } from "@/src/engine/scene/overlay";

// G8L-70 (docs/architecture/engine/g8-look/tracks/g8l-70/marks.py): the laurel (G8L-81: the medal blanks gave way to
// G8L-81's painted iron and gold discs, COIN_ART; G8L-87: the muscles' glyphs left the map). Files, not useGameIcon:
// png's index decodes these same files, so the tool draws what the app draws.

/** G8L-81: the coins' and medals' painted discs (overlay.ts coinLook): dark iron, and the gold piece (tracks/g8l-81/coin.py). */
export const COIN_ART: Record<(typeof COIN_ARTS)[number], number> = {
  "medal-solid": require("@/assets/images/village/marks/medal-solid.webp"),
  "coin-gold": require("@/assets/images/village/marks/coin-gold.webp"),
};
/** The gold laurel round a coin at its building's last rank. */
export const LAUREL_ART: number = require("@/assets/images/village/marks/laurel.webp");
