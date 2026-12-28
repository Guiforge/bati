// Building effects: a building's `effects` entries and the presets, resolved to candidates (SPEC.md, Effects);
// by night its reached `lights` too, one candidate per light kind holding every point of that kind (G8L-19).
import type { EffectsContent } from "@/content/village/generated/types";
import { ART_CELL_PX, artToMap, CELL_DP, type Point } from "../core/projection";
import { entityId } from "../scene/ids";
import { round3 } from "../scene/round";
import type { BuildingContent, Content, EffectCandidate, Entity } from "../scene/types";
import { layersOf, PARTICLE_LOOKS, type ParticleKind, rigHosts } from "./motion";

/** Fireflies and stars are a night thing. */
const dayHides = (preset: EffectsContent, light: "day" | "night") =>
  preset.kind === "particles" &&
  light !== "night" &&
  PARTICLE_LOOKS[preset.particle as ParticleKind]?.night === true;

/** The painting of a torch's post: the entry's own, else its preset's. */
const postOf = (e: { post?: string }, preset: EffectsContent) =>
  e.post ?? ("post" in preset ? preset.post : undefined);

/** The flame tier from which a flame-following light adds its `high` kind (the plan's "3 and more"). */
export const HIGH_FLAME = 3;

export function resolveEffects(
  entity: Entity,
  def: BuildingContent,
  drawn: { rank: number; base: number; flame?: number },
  presets: ReturnType<Content["effectsConfig"]>,
  light: "day" | "night" = "day",
): EffectCandidate[] {
  const reached = (g: { rank: number; base?: number }) =>
    drawn.rank >= g.rank && drawn.base >= (g.base ?? 0);
  const { pose } = entity;
  const scale = (def.scale * CELL_DP) / ART_CELL_PX;
  const presetOf = (use: string) =>
    Object.hasOwn(presets, use)
      ? (presets as Record<string, EffectsContent | undefined>)[use]
      : undefined;
  const mapAt = (point: Point): Point => {
    const at = artToMap(point, { origin: [pose.x, pose.y], scale });
    return [round3(at[0]), round3(at[1])];
  };
  const seen = new Map<string, number>();
  // An effect is closed before its `from`, at its `until`, and below the flame tier it shows from (`fromFlame`).
  const closed = (e: BuildingContent["effects"][number]) =>
    (e.from && !reached(e.from)) ||
    (e.until && reached(e.until)) ||
    (e.fromFlame !== undefined && (drawn.flame ?? e.fromFlame) < e.fromFlame);
  // a turning part (a windmill's sails) is a slot part of the building (slots.ts turningOf), not a seated effect
  const effects = def.effects
    .filter((e) => presetOf(e.use)?.kind !== "rotate")
    .flatMap((e): EffectCandidate[] => {
      const preset = presetOf(e.use);
      const name = e.at.replace("hand:", "");
      const point = def.hand.points[name];
      // A missing point or preset gives nothing: validate reports both.
      if (closed(e) || !preset || !point) return [];
      if (dayHides(preset, light)) return [];
      const at = mapAt(point);
      const count = e.count ?? ("count" in preset ? preset.count : undefined) ?? 1;
      const key = `fx_${name}_${e.use.replaceAll(".", "_")}`;
      // Numbered per point and preset across entries, so two open entries never share an id.
      const first = seen.get(key) ?? 0;
      // a particle entry is a field of layer hosts (two for a rising one, one in place) holding `count` discs each; any other kind is `count` hosts
      const field = preset.kind === "particles";
      if (preset.kind === "rig") {
        const { hosts, views } = rigHosts(preset);
        const id = entityId("building", entity.configId, undefined, `${key}_${first}`);
        seen.set(key, first + 1);
        return [
          {
            id,
            use: e.use,
            kind: preset.kind,
            family: preset.family,
            at,
            count: views,
            hosts,
            images: preset.parts.length,
          },
        ];
      }
      const post = postOf(e, preset);
      const hosts = field ? layersOf(preset.particle) : count;
      seen.set(key, first + hosts);
      return Array.from({ length: hosts }, (_, n) => ({
        id: entityId("building", entity.configId, undefined, `${key}_${first + n}`),
        use: e.use,
        kind: preset.kind,
        family: preset.family,
        at,
        ...(field ? { count } : {}),
        ...(post ? { post } : {}),
      }));
    });
  // The lights a building has reached, by night (or byDay), grouped by kind: one host breathes them all.
  // A light with `flame` follows the hero's flame tier: tier 0 draws its `low` kind (a still warm glow, embers, never dark),
  // tiers 1 and 2 its own kind, tier 3 and more its own kind and `high` (the hearth's wide breathing light) over the same points.
  const tier = drawn.flame;
  // `warm` marks a kind that came from `low`: firelight too, so it lies under the painted flames like the fire's own.
  const lit = def.lights
    .filter(
      (l) => reached(l.from) && !(l.until && reached(l.until)) && (light === "night" || l.byDay),
    )
    .flatMap((l) => {
      if (!l.flame || tier === undefined) return [l];
      if (tier < 1) return [{ ...l, kind: l.flame.low, warm: true }];
      const { high } = l.flame;
      return tier >= HIGH_FLAME && high ? [l, { ...l, kind: high }] : [l];
    });
  const warmKinds = new Set<string>(lit.flatMap((l) => ("warm" in l ? [l.kind] : [])));
  const lights = [...new Set(lit.map((l) => l.kind))].flatMap((kind): EffectCandidate[] => {
    const use = `light.${kind}`;
    const preset = presetOf(use);
    const points = lit
      .filter((l) => l.kind === kind)
      .flatMap((l) => {
        const p = def.hand.points[l.at.replace("hand:", "")];
        return p ? [mapAt(p)] : [];
      });
    const at = points[0];
    if (!preset || !at) return [];
    return [
      {
        id: entityId("building", entity.configId, undefined, `fx_lights_${kind}`),
        use,
        kind: preset.kind,
        family: preset.family,
        at,
        points,
      },
    ];
  });
  // firelight (a fire's glow, its pool, a great fire's blaze) lies under the painted flames that cast it (A1: the level 1
  // campfire's glow drew over its flame, an orange disc by night)
  const warm = (c: EffectCandidate) =>
    /^light\.(fire|pool|blaze|hearth)$/.test(c.use) || warmKinds.has(c.use.replace("light.", ""));
  return [...lights.filter(warm), ...effects, ...lights.filter((c) => !warm(c))];
}
