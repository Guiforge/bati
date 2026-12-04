import { rawColors } from "@/constants/rawColors";
import { mapAt } from "./content";

/** A rawColors value by name; an unknown or missing name is a content bug, thrown instead of drawn black or as nothing. */
export function colourOf(name: string | undefined): string {
  const c =
    name === undefined ? undefined : (rawColors as Record<string, string | undefined>)[name];
  if (c === undefined) throw new Error(`unknown colour: ${name}`);
  return c;
}

/** The forest ground colour: the world floor, and the map root past the ground. */
// shortcut: reads the default biome, as the baked tile floor does (src/engine/scene/ground.ts buildGround); read input.biome in both once a second biome ships.
export const floorColour = (level: number) =>
  colourOf(mapAt(level).ambiances.biomes.default.world.colours.forestGround);
