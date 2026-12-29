import { useFocusEffect, useRouter } from "expo-router";
import type { TFunction } from "i18next";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import type { NextSession } from "@/components/adventures/nextSession";
import { useToast } from "@/components/common/Toast";
import type { useConfirmDialog } from "@/components/common/useConfirmDialog";
import { type ActiveAdventureRun, type Adventure, startAdventureRun } from "@/db";
import { formatDurationEstimate } from "@/db/estimate";
import type { EquipmentCode } from "@/db/schema";
import { type AdventureOrigin, questOriginQuery } from "@/src/adventureOrigin";
import { formatList } from "@/src/i18n/list";
import { reportError } from "@/src/reportError";
import { type AppLanguage, useSettingsStore } from "@/stores/settings";

type StartRequest = {
  adventureId: number;
  run: ActiveAdventureRun | null;
  level: "easy" | "medium" | "hard";
  origin?: AdventureOrigin | null;
  /** What the steps ask for and the hero said they do not own. */
  missingKit: EquipmentCode[];
  /** A chapter whose turn has not come: its button already asks "start anyway?". */
  waiting?: boolean;
};

/** The words on the button that opens the next session, on the gallery and on the page. */
export function startLabel(
  t: TFunction,
  s: {
    bossNext: boolean;
    running: boolean;
    finished: boolean;
    waiting: boolean;
    start: string;
    /** "≈ 16 min", empty when unpriced. */
    length?: string;
  },
): string {
  const verb = () => {
    if (s.bossNext) return t("adventures.fight_boss");
    if (s.running) return t("adventures.continue");
    if (s.finished) return t("adventures.cta_replay");
    return s.waiting ? t("adventures.kit_confirm") : s.start;
  };
  return [verb(), s.length].filter(Boolean).join(" · ");
}

/** "Continue · ≈ 16 min": the words on the button that opens a programme's next session. */
export function sessionLabel(
  t: TFunction,
  a: Adventure,
  next: NextSession,
  language: AppLanguage,
): string {
  const length = next.seconds > 0 ? `≈ ${formatDurationEstimate(next.seconds, language)}` : "";
  // Today's is done: the button names the one after, and stays quiet about starting.
  return next.doneToday
    ? [t("adventures.step_label", { count: next.index + 1 }), length].filter(Boolean).join(" · ")
    : startLabel(t, {
        bossNext: a.kind === "boss" && next.index === next.total - 1,
        // An accepted programme has a run before its first session: nothing to continue yet.
        running: next.run !== null && next.done > 0,
        finished: false,
        waiting: false,
        start: t("adventures.start_short"),
        length,
      });
}

/**
 * The one door that starts or continues an adventure: the run is created if there is none, and the
 * session opens with the run step's id, without which it never advances the campaign.
 */
export function useStartAdventure(ask: ReturnType<typeof useConfirmDialog>["ask"]) {
  const router = useRouter();
  const { t } = useTranslation();
  const language = useSettingsStore((s) => s.language);
  const { showError } = useToast();
  const [isStarting, setIsStarting] = useState(false);

  // Coming back is what un-sticks the button after a successful start.
  useFocusEffect(useCallback(() => setIsStarting(false), []));

  const go = async (adventureId: number, then: (run: ActiveAdventureRun) => void) => {
    setIsStarting(true);
    // Read again at the tap: it returns the run under way or creates one. The one the screen holds
    // may be from before the last session, and would open a step already walked.
    // A promise chain rather than `try`, which the React Compiler cannot lower around a `??`.
    await startAdventureRun({ adventureId })
      .then(then)
      .catch((e: unknown) => {
        setIsStarting(false);
        reportError("adventure.start", e);
        showError(t("adventures.start_error"));
      });
  };

  const openSession = (
    { adventureId, level, origin }: StartRequest,
    nextRun: ActiveAdventureRun,
  ) => {
    const step =
      nextRun.activeStep ??
      nextRun.steps.find((s) => s.status === "active") ??
      nextRun.steps[0] ??
      null;

    if (!step) {
      setIsStarting(false);
      return;
    }

    const at = nextRun.run.difficultyOverride ?? level;
    router.push(
      `/quests/${step.questId}?level=${encodeURIComponent(at)}&runStepId=${step.id}&adventureId=${adventureId}${questOriginQuery(origin ?? null)}` as never,
      { withAnchor: true },
    );
  };

  const begin = (request: StartRequest, then: (run: ActiveAdventureRun) => void) => {
    if (isStarting) return;
    const run = () => {
      go(request.adventureId, then).catch(() => {
        // Error already handled via showError above
      });
    };
    // A hint, never a gate, and only before the adventure begins.
    // A waiting chapter already asked "start anyway?" on its button, and says the kit on the page:
    // one question, not two in a row.
    if (request.run || request.missingKit.length === 0 || request.waiting) return run();
    ask({
      title: t("adventures.kit_title"),
      body: t("adventures.kit_body", {
        kit: formatList(
          request.missingKit.map((code) => t(`equipment.${code}`)),
          language,
        ),
      }),
      cancelLabel: t("common.cancel"),
      confirmLabel: t("adventures.kit_confirm"),
      onConfirm: run,
    });
  };

  const start = (request: StartRequest) => begin(request, (run) => openSession(request, run));
  /** Takes the programme without opening its session: the run is what says it was accepted. */
  const accept = (request: StartRequest, onAccepted: () => void) =>
    begin(request, () => {
      setIsStarting(false);
      onAccepted();
    });

  return { start, accept, isStarting };
}
