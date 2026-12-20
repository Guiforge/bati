import { useTranslation } from "react-i18next";
import { Text } from "@/components/common/Text";

/** Above the button that opens the next session, the day one of them was done. Advice, never a gate. */
export function DoneToday() {
  const { t } = useTranslation();
  return (
    <Text testID="adventure-done-today" fontSize={14} color="text" style={{ textAlign: "center" }}>
      {t("adventures.done_today")}
    </Text>
  );
}
