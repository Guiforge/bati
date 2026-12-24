import type { TrainingLevel } from "@/db/preferences";
import type { EquipmentCode, ExerciseStyle, MuscleCode, QuestType } from "@/db/schema";

/**
 * How much time the hero has right now. Single-select on purpose: you only ever have one
 * amount of time, and "30 min or less" is expected to include the 10-minute quests.
 */
export type DurationBucket = "short" | "medium" | "long";

export const DURATION_BUCKETS: DurationBucket[] = ["short", "medium", "long"];

/**
 * The styles a quest can be asked for: the two that raise a building. A style describes an exercise
 * and a type the whole session, and Strength and Cardio name both: here they would match any quest
 * with one such exercise (strength: 26 of the 37), two chips with one name and two answers.
 */
export const QUEST_STYLES = ["calisthenics", "yoga"] as const satisfies readonly ExerciseStyle[];

/** The words the cards wear (`quests.written_for_*`), easiest first. */
export const QUEST_LEVELS: readonly TrainingLevel[] = ["beginner", "regular", "advanced"];

export type QuestFilters = {
  levels: Set<TrainingLevel>;
  muscles: Set<MuscleCode>;
  equipment: Set<EquipmentCode>;
  archetypes: Set<QuestType>;
  styles: Set<ExerciseStyle>;
  /**
   * "Show me the ones that happen outdoors." A boolean rather than a set: there is one word to
   * say here, so there is one chip, and an off chip has to mean "not asked" and never "indoors
   * only" — a hero who has not chosen still wants the walks in the list.
   */
  outside: boolean;
  duration: DurationBucket | null;
};

export const NO_FILTERS: QuestFilters = {
  levels: new Set(),
  muscles: new Set(),
  equipment: new Set(),
  archetypes: new Set(),
  styles: new Set(),
  outside: false,
  duration: null,
};

/** Only what filtering reads — QuestMeta satisfies it structurally. */
type Filterable = {
  /** Who the quest is written for, as its card says. */
  level: TrainingLevel;
  muscles: MuscleCode[];
  equipment: EquipmentCode[];
  /** Null on user-authored quests, which declare no archetype. */
  archetype: QuestType | null;
  /** One entry per exercise: one is enough to match, and the count ranks the quest. */
  styles: ExerciseStyle[];
  /** True when any of the quest's movements is an expedition — `NON_REP_STYLE`. */
  outside: boolean;
  durationSeconds: number;
};

function matchesDuration(seconds: number, bucket: DurationBucket | null): boolean {
  if (!bucket) return true;
  if (bucket === "short") return seconds <= 15 * 60;
  if (bucket === "medium") return seconds <= 30 * 60;
  return seconds > 30 * 60;
}

/**
 * Union (OR) inside a dimension, intersection (AND) across them:
 * "(chest OR back) AND (dumbbells) AND (≤ 30 min)". An empty dimension matches everything.
 *
 * Equipment is the one dimension read as "what I have": every exercise must be doable with the
 * selection, bodyweight always is. "Any exercise uses it" matched 33 of 34 seed quests for
 * "no equipment", which is a filter that does nothing.
 */
export function matchesFilters(quest: Filterable, filters: QuestFilters): boolean {
  if (filters.muscles.size > 0 && !quest.muscles.some((c) => filters.muscles.has(c))) return false;
  if (
    filters.equipment.size > 0 &&
    quest.equipment.some((c) => c !== "none" && !filters.equipment.has(c))
  ) {
    return false;
  }
  if (filters.levels.size > 0 && !filters.levels.has(quest.level)) return false;
  // Types and styles share one pill, so they are one dimension: "Strength" and "Yoga" together ask
  // for either. A quest with no archetype still drops out of a type: "Strength" must mean strength.
  if (filters.archetypes.size > 0 || filters.styles.size > 0) {
    const ofType = quest.archetype !== null && filters.archetypes.has(quest.archetype);
    if (!ofType && !quest.styles.some((s) => filters.styles.has(s))) return false;
  }
  // The only chip that says "leave the house". An expedition declares `metabolic` like every
  // other continuous-effort session and carries no muscles at all, so every other dimension
  // either files it under Cardio or drops it — three quests out of 41 with no way to ask for them.
  if (filters.outside && !quest.outside) return false;
  return matchesDuration(quest.durationSeconds, filters.duration);
}

/**
 * With a type or a style asked for, the quests that suit this hero come first. Pins stay on top, and
 * a quest the app would not suggest (too hard, gear they lack) comes after the others: in seed order
 * a beginner's Strength list opens on pull-ups. Then the most exercises of the style asked for: in
 * seed order the calisthenics list opened on quests with one such exercise out of four.
 */
export function rankQuests<T extends { styles: ExerciseStyle[]; favourite: boolean }>(
  quests: T[],
  { archetypes, styles }: Pick<QuestFilters, "archetypes" | "styles">,
  isEligible: (quest: T) => boolean,
): T[] {
  if (archetypes.size === 0 && styles.size === 0) return quests;
  const count = (q: T) => q.styles.filter((s) => styles.has(s)).length;
  return [...quests].sort(
    (a, b) =>
      Number(b.favourite) - Number(a.favourite) ||
      Number(isEligible(b)) - Number(isEligible(a)) ||
      count(b) - count(a),
  );
}

export function toggleInSet<T>(set: Set<T>, value: T): Set<T> {
  const next = new Set(set);
  if (!next.delete(value)) next.add(value);
  return next;
}

/**
 * The gallery's own order: pinned first, then the hero's own quests, then seed order.
 *
 * Pure and here rather than inline in the screen, because the interesting part is what it does
 * *not* do. Seed order is authored - the gallery opens on a curated first card - so both passes
 * are stable sorts over a copy, and everything the hero has not touched keeps the order content
 * gave it. One comparator with two terms would read as a single ranking; these are two separate
 * claims, and "pinned beats authored" is about the hero rather than about the content.
 */
export function galleryOrder<T extends { id: number }>(
  quests: readonly T[],
  isMine: (quest: T) => boolean,
  pinned: ReadonlySet<number>,
): T[] {
  return [...quests]
    .sort((a, b) => Number(isMine(b)) - Number(isMine(a)))
    .sort((a, b) => Number(pinned.has(b.id)) - Number(pinned.has(a.id)));
}

/** Narrower than this per unit of font scale, a tile's title and duration break apart. */
const MIN_TILE_PER_SCALE = 112;

/**
 * Two tiles a row, or one when the screen or the hero's font size leaves no room for two. The 55 is
 * the list's two 24 dp margins and the gap between the tiles.
 */
export function galleryColumns(width: number, fontScale: number): 1 | 2 {
  return (Math.min(width, 520) - 55) / 2 / Math.max(fontScale, 1) >= MIN_TILE_PER_SCALE ? 2 : 1;
}
