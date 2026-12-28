// The night lights the app mounts from a wave plan and png draws: door glows and fireflies.

import { groundAt } from "@/content/village/generated/ground";
import * as content from "@/content/village/generated/index.node";
import {
  doorStops,
  planWave,
  pointAt,
  type WavePlan,
  waveInputFor,
} from "@/src/engine/behaviour/plan";
import { waveTarget } from "@/src/engine/core/time";
import { discsAt } from "@/src/engine/effects/motion";
import { DOOR_GLOW, FIREFLY_DOT, isFirefly } from "@/src/engine/lighting/lights";
import type { GroundTile } from "@/src/engine/scene/ground";
import { maxLevel } from "@/src/engine/scene/square";
import type { DayBand, Scene } from "@/src/engine/scene/types";
import { maxBases, sceneOf, villageInput } from "../scene-cmd";

/** x, y the centre in map dp; id is `${building entity id}/door`, the actor id, or a building effect's disc id (G8L-19). */
export type NightLight = {
  id: string;
  kind: "door" | "firefly" | "effect";
  host: string | null;
  x: number;
  y: number;
  size: number;
  blur: number;
  spread: number;
  /** An effect's rawColors key, opacity and capsule length; a door or a firefly is LIGHT_TOKEN at 1. */
  token?: string;
  alpha?: number;
  len?: number;
  /** A ground pool's height against its width. */
  flat?: number;
  /** A painted cell (G8L-19c): the effect sheet and its cell drawn in the `size` square instead of a disc. */
  art?: string;
  cell?: number;
  /** A standing torch's post, dp tall under the flame's point, and its painting. */
  pole?: number;
  post?: string;
  /** A rig's part (G8L-25): the whole painting turned this many degrees about its square's centre, mirrored if `flip`. */
  deg?: number;
  flip?: true;
};

const waves = new Map<string, WavePlan>();

/** The wave `wave` of day `day` the app plans at `level`: wave 0 is its mount's, each next one chained as useWave plans a boundary (startMs waveTarget(prev.startMs), start prev.ends, last prev.wave). */
export function appWave(
  level: number,
  light: "day" | "night",
  day = 1,
  wave = 0,
  band: DayBand = light === "night" ? "night" : "day",
): WavePlan {
  const key = `${level}/${light}/${day}/${wave}/${band}`;
  const held = waves.get(key);
  if (held) return held;
  const prev = wave > 0 ? appWave(level, light, day, wave - 1, band) : null;
  const plan = planWave(
    waveInputFor({
      content,
      input: villageInput(level, light, null, "standard", day, band),
      scene: sceneOf({ n: level, light, quality: "standard", day, band, bases: maxBases(level) }),
      startMs: prev ? waveTarget(prev.startMs) : 0,
      waveSinceMount: wave,
      start: prev?.ends ?? {},
      party: false,
      favoured: null,
      last: prev?.wave,
    }),
  );
  waves.set(key, plan);
  return plan;
}

// shortcut: PngInput carries no level, so the CLI's ground array names it; upgrade when PngInput gets a level
export function levelOfGround(ground: readonly GroundTile[]): number | null {
  for (let n = 1; n <= maxLevel(content); n++) if (groundAt(n).tiles === ground) return n;
  return null;
}

/** Whether an animal sheet has a painting in this light, in index.node: png's side of the firefly rule. */
export function nodeHasArt(configId: string, light: "day" | "night"): boolean {
  const sheets = content.animalSheetsConfig() as Record<string, Record<string, unknown>>;
  return Boolean(sheets[configId]?.[light]);
}

export function lightsAt(
  scene: Scene,
  plan: WavePlan,
  light: "day" | "night",
  t: number,
): NightLight[] {
  const local = t - plan.startMs;
  const out: NightLight[] = [];
  const stops = doorStops(plan);
  // A light host is a building: a skirt carries its building's configId too.
  for (const host of Object.values(scene.layers)
    .flat()
    .filter((e) => e.kind === "building" || e.kind === "decor")) {
    const s = stops[host.configId]?.find((x) => x.t0 <= local && local < x.t0 + x.durationMs);
    if (s)
      out.push({
        id: `${host.id}/door`,
        kind: "door",
        host: host.id,
        x: s.from[0] + DOOR_GLOW.at[0],
        y: s.from[1] + DOOR_GLOW.at[1],
        size: DOOR_GLOW.size,
        blur: DOOR_GLOW.blur,
        spread: DOOR_GLOW.spread,
      });
  }
  // the seated building effects at the clock `t` itself: they loop on it, never on the wave
  const seated = new Set(plan.effectsOn.flatMap((f) => (f.id ? [f.id] : [])));
  const presets = content.effectsConfig() as Parameters<typeof discsAt>[2];
  // a district house's chimney smoke too: the app's Decor seats it as a building's (G8L-19b)
  for (const host of Object.values(scene.layers)
    .flat()
    .filter((e) => e.kind === "building" || (e.kind === "decor" && e.traits.effects)))
    for (const d of discsAt(host.traits.effects ?? [], seated, presets, t, light))
      out.push({ ...d, kind: "effect", host: host.id });
  for (const a of plan.actors)
    if (isFirefly(a, light, nodeHasArt)) {
      const [x, y] = pointAt(a, local);
      out.push({ id: a.id, kind: "firefly", host: null, x, y, ...FIREFLY_DOT });
    }
  return out;
}
