import { z } from "zod";

const count = z.int().min(0);
const level = z.strictObject({
  activeAnimatedHosts: count,
  animalsAndBirds: z.boolean(),
  animatedSvgChildren: count,
  animatedSvgMaxDp: count,
  cloudShadows: z.boolean(),
  commitAnimatedProps: count,
  decodeCapPxPerDp: z.number().positive().nullable(),
  decodedMb: z.array(z.number().positive()).min(1),
  dimmedImageHosts: count,
  distinctDecodePairs: count,
  familiesAtOnce: count,
  growthCommitMs: count,
  growthCommitProps: count,
  largestSvgScreens: z.number().min(0).max(1),
  lifeAfterTouchMs: count,
  mountedAnimatedHosts: count,
  pathViews: count,
  reactionsPerFrame: count,
  sheetFps: z.int().min(0).max(8),
  svgCount: count,
  svgDrawnScreens: z.number().positive(),
  totalSvgBitmapScreens: z.number().min(0).max(2),
  walkersPerWave: count,
});

export const quality = z.strictObject({ lite: level, rich: level, standard: level });
