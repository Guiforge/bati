import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { AppButton } from "@/components/common/AppButton";
import { AppText } from "@/components/common/AppText";
import { FormSheet } from "@/components/common/FormSheet";
import { Stepper } from "@/components/common/Stepper";
import { formatHoursMinutes } from "@/components/journal/journalFormat";
import { useSessionTimer } from "@/hooks/useSessionTimer";
import { recordedDurationSeconds, useSessionStore } from "@/stores/session";

/**
 * How an outing without GPS ends: on the length the hero says, never longer than the clock.
 *
 * Asked before the end and not on the victory screen: a finished session has no snapshot left, so
 * a question there would lose the outing to a kill, and its XP would already be priced.
 */
export function OutingDurationSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const completeOuting = useSessionStore((s) => s.completeOuting);

  // Read in an effect, as `useLivePanelProps` does: called in the render, the React Compiler may
  // keep its first answer for good.
  const { elapsedSeconds } = useSessionTimer();
  const [recorded, setRecorded] = useState(recordedDurationSeconds);
  // biome-ignore lint/correctness/useExhaustiveDependencies: the timer is the pulse, not the value
  useEffect(() => {
    setRecorded(recordedDurationSeconds());
  }, [elapsedSeconds]);

  // What comes off, not what is left: the outing goes on under a sheet a pocket opened.
  const [removed, setRemoved] = useState(0);
  const clock = Math.max(1, Math.floor(recorded / 60));
  const minutes = Math.max(1, clock - removed);

  const close = () => {
    setRemoved(0);
    onClose();
  };

  return (
    <FormSheet
      open={open}
      title={t("session.expedition_finish_confirm_title")}
      onClose={close}
      footer={
        <AppButton
          testID="outing-duration-finish"
          onPress={() => completeOuting(removed > 0 ? minutes * 60 : undefined)}
        >
          {t("session.expedition_finish")}
        </AppButton>
      }
    >
      <Stepper
        label={t("quests.config_duration")}
        value={minutes}
        min={1}
        max={clock}
        display={(value) => formatHoursMinutes(t, value * 60)}
        onChange={(value) => setRemoved(clock - value)}
      />
      <AppText color="textSecondary" fontSize={14}>
        {t("session.outing_duration_hint")}
      </AppText>
    </FormSheet>
  );
}
