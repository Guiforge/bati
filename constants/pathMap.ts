/**
 * The presentation of the path trees: where each movement sits on its painting, and which painting.
 *
 * Edges and states come from the database (`getPathTrees`); this file only says where to draw a
 * node. Keyed by the movement's `enName`, like `PATH_NAMES` (`db/paths.ts`): ids are seeding order.
 * Adding a movement to the ladder means adding one point here and its two pictures in
 * `constants/pathAssets.ts`; `__tests__/path-trees.test.ts` fails until both exist, and a movement
 * missing here is still drawn by the screen, stacked on its tree's centre line.
 *
 * Coordinates are in the 360 x 803 box the paintings were composed on (832 x 1856 px, same ratio).
 */
export const PATH_BOX = { width: 360, height: 803 } as const;

export const PATH_POINTS: Record<string, readonly [number, number]> = {
  "Wall Push-Up": [180, 712],
  "Knee Push-Up": [176, 632],
  "Push-ups": [180, 552],
  Dip: [62, 468],
  "Diamond Push-Up": [142, 440],
  "Archer Push-Up": [70, 330],
  "Pike Push-Up": [284, 474],
  "Wall Handstand": [286, 398],
  "Elevated Pike Push-Up": [196, 322],
  "Negative Handstand Push-Up": [180, 232],
  "Handstand Push-Up": [166, 142],
  "Free Handstand": [316, 312],
  "Weight-Shift Handstand": [290, 216],
  "Fingertip Handstand": [316, 122],
  "One-Arm Handstand": [248, 46],
  "Table Row": [138, 705],
  "Inverted Row": [232, 632],
  "Dead Hang": [134, 558],
  "Scapular Pull-Up": [232, 484],
  "Negative Pull-Up": [134, 410],
  "Chin-Up": [230, 336],
  "Pull-ups": [138, 262],
  "Muscle-Up": [190, 172],
  "Wall Sit": [180, 695],
  Squat: [180, 585],
  "Jump Squat": [78, 465],
  Lunge: [272, 490],
  "Bulgarian Split Squat": [206, 388],
  "Curtsy Squat": [286, 290],
  "Pistol Squat": [206, 180],
  "Glute Bridge": [112, 680],
  "Single-Leg Glute Bridge": [200, 485],
  "Single-Leg Deadlift": [268, 290],
  "Dead Bug": [180, 700],
  "Flutter Kicks": [54, 610],
  Plank: [146, 575],
  "Side Plank": [72, 455],
  "Hollow Body Hold": [262, 580],
  "Dragon Flag": [188, 440],
  "Heels-Down L-Sit": [304, 455],
  "Tuck L-Sit": [308, 335],
  "L-Sit": [268, 215],
  Crunch: [180, 695],
  "Russian Twist": [82, 560],
  "Windshield Wipers": [96, 380],
  "Reverse Crunch": [272, 565],
  "Hanging Leg Raise": [290, 410],
  "Toes to Bar": [292, 280],
  "Frog Stand": [190, 455],
  "Planche Lean": [190, 330],
  "Tuck Planche": [194, 205],
};

export type PathTrailKind = "stone" | "grey" | "sand" | "mauve";

/** A painting per tree, keyed by the `enName` of the tree's root. `trail` is null where the painting carries the way itself. */
export type PathPlaceKey = "push" | "pull" | "legs" | "hips" | "core" | "abs";

export const PATH_PLACES: Record<
  string,
  {
    key: PathPlaceKey;
    trail: PathTrailKind | null;
  }
> = {
  "Wall Push-Up": { key: "push", trail: "stone" },
  "Table Row": { key: "pull", trail: "grey" },
  "Wall Sit": { key: "legs", trail: "sand" },
  "Glute Bridge": { key: "hips", trail: null },
  "Dead Bug": { key: "core", trail: null },
  Crunch: { key: "abs", trail: "mauve" },
};
