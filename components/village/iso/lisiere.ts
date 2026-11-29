// The lisiere (L4-T08a): trees, groves and rocks on the cells just off the island, so it does not
// float on the sky. Which cells carry one is fixed for a build (a hash of the cell, no randomness);
// which of them show depends only on the island: the ones within RAYON cells of it, fading with the
// distance. They stand without ground tile and cast no drawn shadow, are never tapped and never
// move. The shadow rule is still kept on the layout's terms (no decor shadow on a building, a path
// or another decor), so a ground tile under them later breaks nothing.

import decor from "@/content/village/map/decor.json";
import type { BuildingCode } from "@/db/schema";
import { type Case, emplacements, type Sol, TAILLE } from "./isoLayout";
import { clePiece } from "./pieces";

/** How many cells off the island the lisiere reaches. */
export const RAYON = 4;
/**
 * Opacity by distance to the island: always 1 (audit DA lot 3). It faded to 0.3 at RAYON, which read
 * as grey ghost trees now the land has no sky to fade into; a far tree is as solid as a near one.
 */
export const opacite = (_r: number) => 1;
export type PieceLisiere = {
  /** The image family and name, without ambiance: `clePiece(famille, nom, ambiance)` is the key. */
  famille: string;
  nom: string;
  /** The key for the default ambiance (nuit); the map resolves its own with `clePiece`. */
  cle: string;
  miroir: boolean;
  case: Case;
  decor: true;
  kind: Sol;
  /** The building whose plot it stands on: it goes as soon as one cell of the plot shows. */
  batiment?: BuildingCode;
};

/**
 * The lisiere: fixed, in scan order, read from content/village/map/decor.json `edge`, the source
 * since G3 (lisiereChoix.ts's rules are only checked against it, by iso-lisiere).
 * shortcut: raw decor.json in the app bundle, move to index.app.ts once it carries decor.edge.
 */
export const LISIERE: readonly PieceLisiere[] = decor.edge.map(
  ({ family, name, kind, cell, building, mirror }) => ({
    famille: family,
    nom: name,
    cle: clePiece(family, name),
    miroir: mirror,
    case: [cell[0] ?? 0, cell[1] ?? 0],
    decor: true,
    kind: kind as Sol,
    batiment: (building ?? undefined) as BuildingCode | undefined,
  }),
);

/**
 * How far a cell is from the island, in cells (king moves): 1 to RAYON for the ones the lisiere shows
 * on, null for an island cell itself and for anything beyond RAYON.
 */
export function anneau(visible: readonly (readonly boolean[])[], [gx, gy]: Case): number | null {
  if (visible[gy]?.[gx]) return null;
  for (let r = 1; r <= RAYON; r++)
    for (let x = gx - r; x <= gx + r; x++)
      for (let y = gy - r; y <= gy + r; y++)
        if (Math.max(Math.abs(x - gx), Math.abs(y - gy)) === r && visible[y]?.[x]) return r;
  return null;
}

/** The pieces on show for an island, each with its opacity. Nothing for a cell that is not shown. */
export function lisiereMontree(
  visible: readonly (readonly boolean[])[],
): { piece: PieceLisiere; opacite: number }[] {
  return LISIERE.flatMap((piece) => {
    const r = anneau(visible, piece.case);
    const plot = piece.batiment ? emplacements[piece.batiment].cases : [];
    const montre = plot.some(([gx, gy]) => visible[gy]?.[gx]);
    // The back of the island stands against the world's forest and mountains, which replace the
    // lisiere there (L6-T10): a faded tree would hang in the sky. Only the side and front ones stay,
    // on the ground at the island's edge.
    const devant = piece.case[0] + piece.case[1] >= TAILLE - 2;
    return r === null || montre || !devant ? [] : [{ piece, opacite: opacite(r) }];
  });
}
