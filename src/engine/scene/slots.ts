// The slot parts of a building, in SLOT_PARTS order (docs/architecture/engine/questions/G4-05.md).

import { round3 } from "./round";
import type { BuildingContent, Entity, Gate, Gated, SlotPart } from "./types";

type Ctx = {
  rank: number;
  base: number;
  night: boolean;
  season: string | null;
  site: boolean;
  /** `SceneInput.gagFloor` of this building: the gag reads rank and base at least this, from one step below it. */
  gagFloor?: number;
};

// Form follows the stage; rough has none.
const FORM: Record<string, string> = {
  solid: "pennant",
  grand: "banner",
  legendary: "carvedCrest",
  mythic: "glowingCrest",
};

/** The turning parts of a building (a windmill's sails, G8L-19): its `rotate` effect entries, each the preset's `art` (a
 * key of the building's images) turned about the entry's hand point. Not building.json `sails`: the legacy converter
 * (donneesContenu.ts) refuses those at import, and the Village tab with them (G8L-27). */
export function turningOf(
  def: Pick<BuildingContent, "effects"> & { hand: { points: Record<string, readonly number[]> } },
  presets: Readonly<
    Record<string, { kind: string; art?: string; squash?: number; skewDeg?: number } | undefined>
  >,
): (Gated & Pick<SlotPart, "squash" | "skewDeg"> & { pivot: readonly [number, number] })[] {
  return def.effects.flatMap((e) => {
    const preset = presets[e.use];
    const art = preset?.kind === "rotate" ? preset.art : undefined;
    const p = def.hand.points[e.at.slice("hand:".length)];
    // an unknown preset or point is validate's to report (checkBuildingEffects, maskRule)
    if (!art || p?.[0] === undefined || p[1] === undefined) return [];
    const from: Gate = e.from ?? { rank: 0 };
    return [
      {
        from,
        ...(e.until && { until: e.until }),
        visual: art,
        pivot: [p[0], p[1]] as const,
        ...(preset?.squash !== undefined && { squash: preset.squash }),
        ...(preset?.skewDeg !== undefined && { skewDeg: preset.skewDeg }),
      },
    ];
  });
}

export function slotParts(
  def: BuildingContent,
  stage: string,
  body: string,
  ctx: Ctx,
  presets: Parameters<typeof turningOf>[1],
): SlotPart[] {
  const reachedAt = (rank: number, base: number, g: Gate) =>
    rank >= g.rank && base >= (g.base ?? 0);
  const reached = (g: Gate) => reachedAt(ctx.rank, ctx.base, g);
  const live = (e: Gated) => reached(e.from) && !(e.until && reached(e.until));
  // the gag alone reads the rank and the base at least `gagFloor`, each only from one step below it (a gag kept at
  // rank 9 never lifts a rank 1 forge; an upgrade's rank, at most 3, is never lifted)
  const lift = (n: number) => {
    const floor = ctx.gagFloor ?? 0;
    return n >= floor - 1 ? Math.max(n, floor) : n;
  };
  const gagLive = (e: Gated) => {
    const [rank, base] = [lift(ctx.rank), lift(ctx.base)];
    return reachedAt(rank, base, e.from) && !(e.until && reachedAt(rank, base, e.until));
  };
  // A teaser leaves on either half of its until (legacy untilRank / untilBase): upgrades stop at rank 3.
  const teaserLive = (e: Gated) =>
    reached(e.from) &&
    !(
      e.until &&
      (ctx.rank >= e.until.rank || ctx.base >= (e.until.base ?? Number.POSITIVE_INFINITY))
    );
  const lastOf = <T extends Gated>(l: T[] = []) => l.filter(live).pop();
  const addOns = (layer: string, part: SlotPart["part"]): SlotPart[] =>
    (def.addOns ?? [])
      .filter((a) => a.layer === layer && live(a))
      .map((a) => ({ part, visual: a.visual }));
  const one = (part: SlotPart["part"], visual: string | false | null | undefined): SlotPart[] =>
    visual ? [{ part, visual }] : [];
  const key = stage as keyof BuildingContent["site"];
  const sail = lastOf(turningOf(def, presets));
  const last = def.ladder[def.ladder.length - 1];
  const guard = def.guardian && live(def.guardian) ? def.guardian : undefined;
  const onLast = def.banner === true && last && stage === last.stage;
  return [
    ...addOns("behind", "behind"),
    { part: "body", visual: body },
    ...one("seasonDecor", ctx.season && def.seasonDecor?.roofMask),
    ...addOns("underSails", "underParts"),
    ...(sail
      ? [
          {
            part: "parts" as const,
            visual: sail.visual,
            pivot: [round3(sail.pivot[0]), round3(sail.pivot[1])] as const,
            ...(sail.squash !== undefined && { squash: sail.squash }),
            ...(sail.skewDeg !== undefined && { skewDeg: sail.skewDeg }),
          },
        ]
      : []),
    ...one("site", ctx.site && def.site?.[key]?.scaffold),
    ...one("effects", def.magic && reached(def.magic.from) && "magic"),
    ...addOns("front", "front"),
    ...one("front", (def.teasers ?? []).find(teaserLive)?.visual),
    ...one("front", def.gag?.beats.filter(gagLive).pop()?.visual),
    ...one("front", ctx.night && lastOf(def.nightSprites)?.visual),
    ...one("front", guard && (guard.visuals?.[key] ?? guard.visual)),
    ...one("front", def.clanMark?.forms[FORM[stage] ?? ""]),
    ...one("front", onLast && "banner"),
  ];
}

/** The slot of a building entity with `box` set on each non-body part that has an image and a point (hand points, offsets from the stage anchor, or a sail pivot). */
export function withBoxes(
  entity: Entity,
  def: BuildingContent,
  light: "day" | "night",
): readonly SlotPart[] {
  const bodyVisual = entity.slot.find((s) => s.part === "body")?.visual ?? "";
  const bodyImg = def.images[bodyVisual]?.[light];
  if (!bodyImg) return entity.slot;
  const { pose } = entity;
  const k = pose.w / bodyImg.w;
  const anchor = Object.values(def.stages).find((s) => s.visual === bodyVisual)?.anchor;
  const named = (at: string) => at.slice("hand:".length);
  const shifted = (visual: string): readonly [number, number] | null | undefined => {
    const a = [...def.addOns, ...def.teasers].find((x) => x.visual === visual);
    if (!a) return undefined;
    const d = def.hand.offsets[named(a.offset)];
    return anchor && d ? [anchor[0] + d[0], anchor[1] + d[1]] : null;
  };
  const pointOf = (s: SlotPart) => {
    if (s.pivot) return s.pivot;
    const off = shifted(s.visual);
    if (off !== undefined) return off;
    if (def.gag.beats.some((b) => b.visual === s.visual))
      return def.gag.slot ? def.hand.points[named(def.gag.slot)] : undefined;
    const clan = def.clanMark;
    return clan && Object.values(clan.forms).includes(s.visual)
      ? def.hand.points[named(clan.at)]
      : undefined;
  };
  return entity.slot.map((s) => {
    const img = def.images[s.visual]?.[light];
    const at = s.part === "body" || !img ? undefined : pointOf(s);
    if (!img || !at) return s;
    const [w, h] = [img.w * k, img.h * k];
    // a sail is centred on its pivot, everything else stands on its point
    const box = {
      x: round3(pose.x + at[0] * k - w / 2),
      y: round3(pose.y + at[1] * k - (s.pivot ? h / 2 : h)),
      w: round3(w),
      h: round3(h),
    };
    return { ...s, box };
  });
}
