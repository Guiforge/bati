import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { AppButton } from "@/components/common/AppButton";
import { FormSheet } from "@/components/common/FormSheet";
import { Text } from "@/components/common/Text";
import { type Exercise, listExercises, officialByName } from "@/db/exercises";
import { preferences } from "@/db/preferences";
import { localizedName } from "@/src/i18n/localized";
import { reportError } from "@/src/reportError";
import { useSessionStore } from "@/stores/session";
import { useSettingsStore } from "@/stores/settings";

/** The movements that put the head under the heart. */
const UPSIDE_DOWN: ReadonlySet<string> = new Set([
  "Wall Handstand",
  "Free Handstand",
  "Handstand Push-Up",
  "Elevated Pike Push-Up",
  "Negative Handstand Push-Up",
  "Weight-Shift Handstand",
  "Fingertip Handstand",
  "One-Arm Handstand",
]);
/** A push with the head level: a pike push-up still puts it under the heart. */
const FEET_DOWN = "Push-ups";

/**
 * Said once, the first time a session puts the hero upside down: who should ask a doctor first,
 * and the same work the right way up. "Seen" is all that is kept, never an answer about health.
 *
 * The clock is paused while it is read. A paused session refuses a swap, so both answers resume
 * first (same order as the rest screen's swap).
 */
export function UpsideDownNotice({ exercise }: { exercise: Exercise }) {
  const { t } = useTranslation();
  const language = useSettingsStore((s) => s.language);
  const running = useSessionStore((s) => s.status === "running");
  const pauseSession = useSessionStore((s) => s.pauseSession);
  const resumeSession = useSessionStore((s) => s.resumeSession);
  const swapCurrentExercise = useSessionStore((s) => s.swapCurrentExercise);
  // Null until it has something to say: a sheet mounted closed on every set is a cost for nothing.
  const [open, setOpen] = useState<boolean | null>(null);
  const [instead, setInstead] = useState<Exercise>();
  // The preference is still being written when the session resumes.
  const answered = useRef(false);

  const upsideDown = UPSIDE_DOWN.has(exercise.enName);
  useEffect(() => {
    if (!upsideDown || !running || answered.current) return;
    let alive = true;
    Promise.all([
      preferences.getUpsideDownNoticeSeen(),
      listExercises(),
      preferences.getSetAsideExercises(),
    ])
      .then(([seen, catalogue, aside]) => {
        if (!alive || seen) return;
        const feetDown = officialByName(catalogue, FEET_DOWN);
        setInstead(aside.some((e) => e.id === feetDown?.id) ? undefined : feetDown);
        pauseSession();
        setOpen(true);
      })
      .catch((e) => reportError("session.upsideDownNotice", e));
    return () => {
      alive = false;
    };
  }, [upsideDown, running, pauseSession]);

  const answer = (swapTo?: Exercise) => {
    answered.current = true;
    setOpen(false);
    preferences
      .setUpsideDownNoticeSeen()
      .catch((e) => reportError("session.upsideDownNotice.save", e));
    resumeSession();
    if (swapTo) swapCurrentExercise(swapTo);
  };

  if (open === null) return null;
  return (
    <FormSheet open={open} title={t("session.upside_down_title")} onClose={() => answer()}>
      <Text color="text" fontSize={16} lineHeight="24px">
        {t("session.upside_down_body")}
      </Text>
      <Text color="textSecondary" fontSize={14} lineHeight="20px">
        {t("session.upside_down_later", {
          swap: t("session.swap_short"),
          setAside: t("setAside.set_aside"),
        })}
      </Text>
      <AppButton onPress={() => answer()}>{t("session.upside_down_continue")}</AppButton>
      {instead ? (
        <AppButton variant="outline" onPress={() => answer(instead)}>
          {t("session.upside_down_instead", { name: localizedName(instead, language) })}
        </AppButton>
      ) : null}
    </FormSheet>
  );
}
