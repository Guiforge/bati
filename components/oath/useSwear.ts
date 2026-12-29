import { useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useToast } from "@/components/common/Toast";
import { swearOath } from "@/db/oaths";
import { getStreakInfo } from "@/db/streaks";
import { useHaptics } from "@/hooks/useHaptics";
import { reportError } from "@/src/reportError";
import { requestWidgetsUpdate } from "@/src/widget";

/**
 * The one door to an oath, for its own screen and a programme's page. It replaces the oath in
 * force without a word: the caller asks first, or does not offer it.
 *
 * Call it outside any Sheet: the toast's context does not reach inside one.
 */
export function useSwear(onSworn: () => void): (input: Parameters<typeof swearOath>[0]) => void {
  const { t } = useTranslation();
  const { showError, showSuccess } = useToast();
  const { success } = useHaptics();
  // Two taps would each settle the oath they replace, and pay its bonus twice.
  const busy = useRef(false);
  return (input) => {
    if (busy.current) return;
    busy.current = true;
    swearOath(input).then(
      () => {
        busy.current = false;
        // The oath is the bar the flame and the weekly count are measured against: both
        // widgets can jump the moment it changes. Best-effort, never blocks the ceremony.
        requestWidgetsUpdate().catch((e) => reportError("widget.update", e));
        success();
        showSuccess(t("oath.sworn_toast"));
        onSworn();
      },
      (e: unknown) => {
        busy.current = false;
        // swearOath throws on invalid input: without this the tap looked like it worked.
        reportError("oath.swear", e);
        showError(t("oath.save_error"));
      },
    );
  };
}

/**
 * The quota the flame would be recounted at if this many sessions a week were sworn, or null when
 * the oath changes nothing: a higher one recounts the whole journal, and the hero is told first.
 */
export function useFlameRecount(): (weekly: number | undefined) => number | null {
  const [flame, setFlame] = useState<{ quota: number; held: boolean } | null>(null);
  // On focus: an oath given up on its own screen lowers the bar while this page waits under it.
  const read = useCallback(() => {
    getStreakInfo()
      .then((info) => setFlame({ quota: info.quota, held: info.current > 0 || info.dormant > 0 }))
      .catch((e) => reportError("oath.flame", e));
  }, []);
  useFocusEffect(read);
  return (weekly) => (flame?.held && weekly !== undefined && weekly > flame.quota ? weekly : null);
}
