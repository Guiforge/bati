import { getExerciseAsset } from "@/constants/assetMap";
import type { ChronicleExercise } from "@/db/chroniclePanels";
import { formatTarget, formatTargetValue, perSideLabel } from "@/db/targets";
import type { AppLanguage } from "@/src/i18n/deviceLanguage";

/** "2 → 8 reps": both ends written out, never a percentage. */
export const reached = ({ from, to, unit, perSide }: ChronicleExercise, language: AppLanguage) =>
  perSideLabel(
    `${formatTargetValue({ type: unit, value: from }, language)} → ${formatTarget({ type: unit, value: to }, language)}`,
    perSide,
    language,
  );

/** An exercise's painting, or null for a hero's own without a photo: its figures stand alone. */
export function pictureOf({ exercise }: ChronicleExercise) {
  const picture = getExerciseAsset(exercise.imagePath ?? "");
  return picture === getExerciseAsset("") ? null : picture;
}
