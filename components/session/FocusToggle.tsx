import { useTranslation } from "react-i18next";
import { Button } from "@/components/common/Button";
import { Eye, EyeOff } from "@/components/icons";
import { useSessionStore } from "@/stores/session";

/**
 * The one door into focus mode, and the one door out of it: the running and rest views and the
 * focus view all render this same button, so the flag has a single writer (`toggleFocusMode`)
 * and no screen keeps its own copy of it. The eye is open while the whole screen shows, shut
 * while it is stripped.
 */
export function FocusToggle() {
  const { t } = useTranslation();
  const focusMode = useSessionStore((s) => s.focusMode);
  const toggleFocusMode = useSessionStore((s) => s.toggleFocusMode);

  return (
    <Button
      testID="focus-toggle"
      size="3"
      opacity="press:0.7"
      hitSlop={8}
      circular
      icon={focusMode ? <EyeOff size={20} color="text" /> : <Eye size={20} color="text" />}
      onPress={toggleFocusMode}
      chromeless
      accessibilityLabel={t(focusMode ? "session.focus_mode_off" : "session.focus_mode")}
      accessibilityRole="button"
    />
  );
}
