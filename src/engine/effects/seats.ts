// Seats per wave: which effect families play under the quality level's budget (SPEC.md, Effects).
import { rngFromKey } from "../core/rng";
import type { EffectCandidate, EntityId } from "../scene/types";
import type { EffectKind } from "./registry";

export type Families = {
  always: readonly string[];
  rotation: readonly string[];
  growth: string;
  seats: number;
  families: readonly string[];
};
export type SeatQuality = { familiesAtOnce: number; animalsAndBirds: boolean };

// shortcut: the families a level without animalsAndBirds never seats are named here, since quality.json's schema belongs to G8-23; move them to content when that schema can carry them.
export const ANIMAL_AND_BIRD_FAMILIES: readonly string[] = ["animals", "birds"];
export type SeatWave = { day: number; wave: number };
export type Seated = { id: EntityId; owner: EntityId; kind: EffectKind; family: string };

export const TRADE_EFFECTS_MAX = 2;

export function seatEffects(
  candidates: readonly EffectCandidate[],
  families: Families,
  quality: SeatQuality,
  wave: SeatWave,
): Seated[] {
  const typo = ANIMAL_AND_BIRD_FAMILIES.find((f) => !families.families.includes(f));
  if (typo !== undefined) throw new Error(`animalsAndBirds: unknown family ${typo}`);
  const without = quality.animalsAndBirds ? [] : ANIMAL_AND_BIRD_FAMILIES;
  const ownerOf = (id: string) => id.split("/")[0] as EntityId;
  const isTrade = (c: EffectCandidate) =>
    c.kind === "particles" && families.rotation.includes(c.family);
  const known = candidates.filter(
    (c) =>
      (families.always.includes(c.family) ||
        c.family === families.growth ||
        families.rotation.includes(c.family)) &&
      !without.includes(c.family),
  );
  const rank = [...new Set(known.filter(isTrade).map((c) => ownerOf(c.id)))]
    .map((o) => ({ o, r: rngFromKey(`${wave.day}:${wave.wave}:effect:${o}`)() }))
    .sort((a, b) => a.r - b.r || (a.o < b.o ? -1 : 1))
    .slice(0, TRADE_EFFECTS_MAX)
    .map((x) => x.o);
  const left = known.filter((c) => !isTrade(c) || rank.includes(ownerOf(c.id)));
  const has = (f: string) => left.some((c) => c.family === f);
  const n = families.rotation.length;
  const start = n === 0 ? 0 : wave.wave % n;
  const order = [
    ...families.always.filter(has),
    ...(has(families.growth) ? [families.growth] : []),
    ...families.rotation.map((_, i) => families.rotation[(start + i) % n] as string).filter(has),
  ].slice(0, quality.familiesAtOnce);
  return left
    .filter((c) => order.includes(c.family))
    .map((c) => ({ id: c.id, owner: ownerOf(c.id), kind: c.kind, family: c.family }));
}
