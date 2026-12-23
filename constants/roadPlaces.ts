import { METRES_PER_LEAGUE } from "@/src/gps/track";

/**
 * The ten places along the High Road (docs/product/lore.md § 2), nearest first. Where the hero
 * stands is read off the leagues total and stored nowhere: names and lines are `road.places.<slug>`
 * in the locales. Metro needs a literal `require` per file, hence a table.
 */
export const ROAD_PLACES = [
  {
    slug: "blackbird_hedge",
    leagues: 1,
    image: require("@/assets/images/road/blackbird_hedge.webp"),
  },
  {
    slug: "forgotten_orchard",
    leagues: 5,
    image: require("@/assets/images/road/forgotten_orchard.webp"),
  },
  { slug: "bare_hills", leagues: 15, image: require("@/assets/images/road/bare_hills.webp") },
  {
    slug: "drowned_quarries",
    leagues: 30,
    image: require("@/assets/images/road/drowned_quarries.webp"),
  },
  { slug: "cold_foundry", leagues: 55, image: require("@/assets/images/road/cold_foundry.webp") },
  {
    slug: "old_forest_edge",
    leagues: 90,
    image: require("@/assets/images/road/old_forest_edge.webp"),
  },
  {
    slug: "fern_clearing",
    leagues: 140,
    image: require("@/assets/images/road/fern_clearing.webp"),
  },
  { slug: "wind_pass", leagues: 200, image: require("@/assets/images/road/wind_pass.webp") },
  { slug: "grey_cliffs", leagues: 300, image: require("@/assets/images/road/grey_cliffs.webp") },
  { slug: "boat_beach", leagues: 500, image: require("@/assets/images/road/boat_beach.webp") },
] as const;

export type RoadPlace = (typeof ROAD_PLACES)[number];

/** The furthest place this session's metres reached, or null when they crossed no threshold. */
export function placeArrived(totalM: number, sessionM: number): RoadPlace | null {
  const before = totalM - sessionM;
  return (
    ROAD_PLACES.findLast(({ leagues }) => {
      const at = leagues * METRES_PER_LEAGUE;
      return before < at && at <= totalM;
    }) ?? null
  );
}

/** The next place and the metres left to it, or null past the last one. */
export function nextPlace(totalM: number): { place: RoadPlace; remainingM: number } | null {
  const place = ROAD_PLACES.find(({ leagues }) => leagues * METRES_PER_LEAGUE > totalM);
  return place ? { place, remainingM: place.leagues * METRES_PER_LEAGUE - totalM } : null;
}
