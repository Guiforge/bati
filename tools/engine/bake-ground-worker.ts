// G8L-73: one level of the ground raster, both lights, baked into the bake cache (bake-cache.ts); bake-ground-main.ts
// runs BATI_BAKE_JOBS of these at once and reads the outputs back from the cache in its own order.
import { bakeGroundCached } from "./generate-ground-raster";

const level = Number(process.argv[2]);
if (!Number.isInteger(level) || level < 1)
  throw new Error(`bake-ground-worker: no level in ${process.argv[2]}`);
bakeGroundCached(level, "day");
bakeGroundCached(level, "night");
