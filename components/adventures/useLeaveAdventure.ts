import { useTranslation } from "react-i18next";
import { useToast } from "@/components/common/Toast";
import type { useConfirmDialog } from "@/components/common/useConfirmDialog";
import { type Adventure, leaveAdventureRun } from "@/db";
import { reportError } from "@/src/reportError";

/** The one door out of a programme under way: it asks first, and `onLeft` reads the screen again. */
export function useLeaveAdventure(
  ask: ReturnType<typeof useConfirmDialog>["ask"],
  onLeft: (id: number) => Promise<unknown>,
) {
  const { t } = useTranslation();
  const { showError } = useToast();

  return ({ id, kind }: Pick<Adventure, "id" | "kind">) =>
    ask({
      title: t("adventures.leave_title"),
      body: t(kind === "boss" ? "adventures.leave_body_boss" : "adventures.leave_body"),
      cancelLabel: t("common.cancel"),
      confirmLabel: t("adventures.leave"),
      onConfirm: () => {
        leaveAdventureRun(id)
          .then(() => onLeft(id))
          .catch((e: unknown) => {
            reportError("adventure.leave", e);
            showError(t("adventures.leave_error"));
          });
      },
    });
}
