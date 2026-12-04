import type { TFunction } from "i18next";
import type { BarEnd } from "@/components/common/ProgressBar";
import { buildingCeiling } from "@/constants/buildingLevels";
import type { VisualStage } from "@/constants/buildingStages";
import { buildingDefinitions, buildingLevelThresholds } from "@/db/schema";
import { formatCount } from "@/db/targets";
import type { VillageBuilding } from "@/db/village";
import { inSentence } from "@/src/i18n/localized";
import type { AppLanguage } from "@/stores/settings";

/**
 * G8L-78: what a building's panel says at its head, and which of its rows show. The one source for the
 * app's panel (Bulle.tsx ContenuBatiment, BuildingFacts `surCarte`) and the engine still tool's mock
 * (tools/engine/png/app-ui.ts), so the two cannot drift. Pure: no database, no React, `t` handed in.
 */
export type BubbleFacts = Pick<
  VillageBuilding,
  "code" | "tier" | "driver" | "level" | "metricValue" | "nextTarget" | "relatedMuscle"
>;

export type BubbleModel = {
  /** "Rang 9 sur 10", or "Pas encore bâti". Replaces "rang 9" and its pips. */
  rank: string;
  /** The line the painting already has (`village.iso.legende`), for the stage on screen. */
  caption: string | null;
  /** Whether the plain "Rises with..." line still shows under the rank: only where no other row names the driver, and never at the top. */
  feeds: boolean;
  /** A rep building under its top rank: the muscle (or style) once and the hero's total, "Monte avec tes pectoraux : 13 500 reps faites". Replaces the driver line. */
  progress: string | null;
  /**
   * G8L-81: the same building's bar ends: the bar runs from its rank's floor to the next rank's, and its ends name those
   * two floors, "10 000" on the left, "rang 9 · 20 000 reps" on the right (db/village.ts repsRungStart: that module
   * opens the database). The percentage sentence ("déjà 60 % du chemin") said what the bar draws.
   */
  ends: { left: BarEnd; right: BarEnd } | null;
  /** At the top rank: the proud line. The bar is then drawn full in gold, with no next line and no teaser. */
  summit: string | null;
};

/** The legend lines stop at the third painting: the two last stages read the grand one's. */
const CAPTIONED: Record<VisualStage, "rough" | "solid" | "grand"> = {
  rough: "rough",
  solid: "solid",
  grand: "grand",
  legendary: "grand",
  mythic: "grand",
};

/** What raises a rep building, with no number: "Monte avec tes pectoraux". Also rows.ts `feedsLine`'s rep case. */
export function repFeeds(b: BubbleFacts, t: TFunction, language: AppLanguage): string {
  if (b.relatedMuscle) return t(`village.feeds_muscle_${b.relatedMuscle}`);
  const label = t(`village.style_${buildingDefinitions[b.code].relatedStyle ?? "strength"}`);
  return t("village.feeds_style", {
    what: inSentence(label.charAt(0).toUpperCase() + label.slice(1), language),
  });
}

/** G8L-81 pass 2: a climbing rep building's bar ends, this rank's floor and the next rank's ("rang 9 · 20 000 reps"). */
function repEnds(b: BubbleFacts, to: number, t: TFunction, language: AppLanguage) {
  const from = b.level <= 1 ? 0 : (buildingLevelThresholds[b.level] ?? 0);
  return {
    left: { value: formatCount(language, from) },
    right: {
      lead: t("village.building_rank", { level: b.level + 1 }),
      value: t("village.bar_end_reps", { n: formatCount(language, to), count: to }),
    },
  };
}

export function bubbleModel(
  b: BubbleFacts,
  stage: VisualStage | null,
  t: TFunction,
  language: AppLanguage,
): BubbleModel {
  const built = b.level > 0;
  const reps = b.driver === "muscle" || b.driver === "style";
  const top = built && b.nextTarget === null;
  const caption = built && stage ? t(`village.iso.legende.${b.code}.${CAPTIONED[stage]}`, "") : "";
  return {
    rank: built
      ? t("village.rank_of", { level: b.level, max: buildingCeiling(b) })
      : t("village.not_built"),
    caption: caption || null,
    // at the top a "Rises with..." line would contradict the summit
    feeds: !top && !(built && (reps || b.driver === "prereq")) && b.driver !== "tier",
    progress:
      built && reps && !top
        ? t("village.feeds_done", {
            feeds: repFeeds(b, t, language),
            done: t("village.bar_reps_done", {
              n: formatCount(language, b.metricValue),
              count: b.metricValue,
            }),
          })
        : null,
    ends: built && reps && b.nextTarget !== null ? repEnds(b, b.nextTarget, t, language) : null,
    summit: top ? t("village.summit") : null,
  };
}
