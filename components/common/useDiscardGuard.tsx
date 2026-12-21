import { usePreventRemove } from "expo-router";
import { useRef } from "react";
import { useTranslation } from "react-i18next";
import { Keyboard } from "react-native";
import { useConfirmDialog } from "@/components/common/useConfirmDialog";
import { leavesWithoutAsking, useTabLeaveGuard } from "@/components/common/useTabLeaveGuard";

type Options = {
  /** The editor's own navigation: a removal while its tab is not focused is let through silently. */
  focused?: { isFocused: () => boolean };
  /** Also guard a press on another tab, while `dirty` here is true. */
  tabs?: { dirty: boolean };
  /** Close the keyboard just before the screen is left (not for a tab press). */
  dismissKeyboard?: true;
};

/**
 * "Discard your changes?" before a screen with unsaved input is left by any road (back button,
 * gesture, header). The caller renders `dialog` once and calls `allowLeave()` just before its own
 * save navigates away, or the guard would stop the hero's own exit. The copy is the quest
 * editor's, which is where this question started.
 *
 * The editors pass `options` and drive the same ref through `skipGuardRef` (true while a save or
 * delete is under way, put back to false when it fails); they also `ask` their own messages through
 * the one dialog.
 */
export function useDiscardGuard(dirty: boolean, options?: Options) {
  const { t } = useTranslation();
  const { ask, dialog } = useConfirmDialog();
  const skipGuardRef = useRef(false);

  const question = (onConfirm: () => void) =>
    ask({
      title: t("quests.editor_discard_title"),
      body: t("quests.editor_discard_body"),
      confirmLabel: t("quests.editor_discard"),
      cancelLabel: t("common.cancel"),
      destructive: true,
      onConfirm,
    });

  // expo-router 58 has no `beforeRemove` event: a dirty screen is held back, and the hero's own
  // exit (`skipGuardRef`) is let through by repeating the very action that was stopped.
  usePreventRemove(dirty, ({ repeat }) => {
    const leaves = options?.focused
      ? leavesWithoutAsking(options.focused, dirty, skipGuardRef)
      : skipGuardRef.current;
    if (leaves) {
      repeat();
      return;
    }
    question(() => {
      if (options?.dismissKeyboard) Keyboard.dismiss();
      repeat();
    });
  });

  useTabLeaveGuard(options?.tabs?.dirty ?? false, skipGuardRef, question);

  return {
    ask,
    dialog,
    skipGuardRef,
    allowLeave: () => {
      skipGuardRef.current = true;
    },
  };
}
