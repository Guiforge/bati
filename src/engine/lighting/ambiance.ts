// The ambiance of a light in a biome: token names only, read from the content (G4-09).
import type { Ambiances } from "../../../content/village/generated/index.node";
import type { AmbianceId, BiomeId, DayBand } from "../scene/types";

// shortcut: the twilight colours are a TS literal, not content; move them to the dawn and dusk blocks of ambiances.json when the schema next moves (a block per light, see the throw below).
/** The day's wash at the two hours the light turns: another colour and opacity, nothing else changes (rawColors). */
const TWILIGHT = {
  dawn: { colour: "isoAubeLavis", opacity: 0.12 },
  dusk: { colour: "isoSoirLavis", opacity: 0.2 },
} as const;

export type AmbianceView = {
  light: "day" | "night";
  ground: Readonly<Record<string, string>>;
  veil: string;
  vignette: { edge: string; none: string };
  wash: { colour: string; opacity: number } | null;
  lightsBurn: boolean;
  cloudShadows: boolean;
};

/** Walks `biome:a.b.c` inside the biome, a plain token passes through. */
function resolve(biome: unknown, ref: string): string {
  if (!ref.startsWith("biome:")) return ref;
  const found = ref
    .slice("biome:".length)
    .split(".")
    .reduce<unknown>((o, k) => (o as Record<string, unknown> | undefined)?.[k], biome);
  if (typeof found !== "string") throw new Error(`unresolved ambiance path: ${ref}`);
  return found;
}

const twilight = (band: DayBand) => (band === "dawn" || band === "dusk" ? TWILIGHT[band] : null);

export function ambiance(
  ambiances: Ambiances,
  light: AmbianceId,
  biome: BiomeId,
  band: DayBand,
): AmbianceView {
  // Until the schema has a block per light, only day and night have tokens.
  if (
    !(ambiances.allowed as readonly string[]).includes(light) ||
    (light !== "day" && light !== "night")
  )
    throw new Error(`unknown light: ${light}`);
  if (!Object.hasOwn(ambiances.biomes, biome)) throw new Error(`unknown biome: ${biome}`);
  const b = ambiances.biomes[biome as keyof typeof ambiances.biomes];
  const day = light === "day";
  const world = b.world.colours;
  const { ground } = b;
  return {
    light: day ? "day" : "night",
    ground,
    veil: day ? ambiances.day.veil : resolve(b, ambiances.night.veil),
    vignette: day
      ? { edge: ambiances.day.vignette, none: ambiances.day.vignetteNone }
      : { edge: world.veil, none: world.veilNone },
    wash: day
      ? (twilight(band) ?? { colour: ambiances.day.wash, opacity: ambiances.day.washOpacity })
      : null,
    lightsBurn: ambiances.life[day ? "day" : "night"].fireGlow,
    cloudShadows: day,
  };
}
