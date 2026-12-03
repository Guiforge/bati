// Pure bounds of the iso map's camera (pan, pinch, double-tap). Worklets: the gestures call them
// on the UI thread, so they close over nothing but their arguments.

/** The camera: zoom and the map point at the view's centre, in dp. */
export type Vue = { zoom: number; x: number; y: number };

/** The island's box in dp at zoom 1, relative to the map's centre. */
export type Ile = { x0: number; x1: number; y0: number; y1: number };

export type Limites = {
  /** Relative to the map's centre, the camera's pivot. */
  ile: Ile;
  /** The area the camera looks through, in dp. */
  w: number;
  h: number;
  zmin: number;
  zmax: number;
};

/**
 * The share of the area the island always keeps in view (L6-T17): its edge may be dragged until a
 * half of the area, or all of the island when it is narrower, is left, so the forest beyond its rim
 * can be looked at. The rim goes `1 - PART_ILE` of the way across: 50 % (was 75 %: a frame of bare
 * world, audit of 31/10).
 */
export const PART_ILE = 0.5;

/** Shifts for which the island, scaled by `zoom`, keeps `PART_ILE` of the area (or all of itself) in view. */
function axe(lo: number, hi: number, zoom: number, taille: number): [number, number] {
  "worklet";
  const q = Math.min(PART_ILE * taille, zoom * (hi - lo));
  return [q - taille / 2 - zoom * hi, taille / 2 - q - zoom * lo];
}

/** The pan range at `zoom`: a piece of the island, a quarter of the area at least, always stays in view. */
export function bornesPan(zoom: number, l: Limites) {
  "worklet";
  const [xMin, xMax] = axe(l.ile.x0, l.ile.x1, zoom, l.w);
  const [yMin, yMax] = axe(l.ile.y0, l.ile.y1, zoom, l.h);
  return { xMin, xMax, yMin, yMax };
}

/** `v` with its zoom held in [zmin, zmax] and its pan brought back into the range at that zoom. */
export function ramener(v: Vue, l: Limites): Vue {
  "worklet";
  const zoom = Math.min(l.zmax, Math.max(l.zmin, v.zoom));
  const b = bornesPan(zoom, l);
  return {
    zoom,
    x: Math.min(b.xMax, Math.max(b.xMin, v.x)),
    y: Math.min(b.yMax, Math.max(b.yMin, v.y)),
  };
}

/**
 * A point of the area (dp from its top left, as a tap reports it) to the map's own dp: undoes the
 * camera, a scale about the map's centre then a shift, the map being centred in the area.
 */
export function carteDepuisEcran(
  p: readonly [x: number, y: number],
  v: Vue,
  aire: { w: number; h: number },
  carte: { largeur: number; hauteur: number },
): [number, number] {
  "worklet";
  return [
    (p[0] - aire.w / 2 - v.x) / v.zoom + carte.largeur / 2,
    (p[1] - aire.h / 2 - v.y) / v.zoom + carte.hauteur / 2,
  ];
}

/** The inverse of `carteDepuisEcran`: a map point (dp) to the area, where the camera shows it. */
export function ecranDepuisCarte(
  p: readonly [x: number, y: number],
  v: Vue,
  aire: { w: number; h: number },
  carte: { largeur: number; hauteur: number },
): [number, number] {
  return [
    (p[0] - carte.largeur / 2) * v.zoom + aire.w / 2 + v.x,
    (p[1] - carte.hauteur / 2) * v.zoom + aire.h / 2 + v.y,
  ];
}

/**
 * The view to keep when the area changes size (a rotation, a title that grows). The camera pivots
 * on the area's centre, so the same `v` still looks at the same point of the map: it is only held
 * inside the new limits. A view never touched (still the old framing) takes the new framing, so an
 * untouched island still fits once turned.
 */
export function vueApresRedimension(v: Vue, ancienCadre: Vue, nouveauCadre: Vue, l: Limites): Vue {
  const intacte =
    Math.abs(v.zoom - ancienCadre.zoom) < 1e-3 &&
    Math.abs(v.x - ancienCadre.x) < 0.5 &&
    Math.abs(v.y - ancienCadre.y) < 0.5;
  return intacte ? nouveauCadre : ramener(v, l);
}
