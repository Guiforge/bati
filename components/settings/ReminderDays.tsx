import * as Linking from "expo-linking";
import { useTranslation } from "react-i18next";
import { XStack, YStack } from "tamagui";
import { Button } from "@/components/common/Button";
import { Text } from "@/components/common/Text";
import {
  capitalized,
  orderedWeekdays,
  type ReminderNote,
} from "@/components/settings/reminderView";
import { getDateTimeFormat } from "@/constants/dateFormatters";
import { type ReminderDays, WEEKDAYS, type Weekday } from "@/db/reminders";
import type { AppLanguage } from "@/src/i18n/deviceLanguage";
import { reportError } from "@/src/reportError";

export function NoteLine({ note }: { note: ReminderNote }) {
  const { t } = useTranslation();
  if (note === null) return null;
  return (
    <YStack px="3" gap="1" testID={`settings-reminder-note-${note}`}>
      <Text fontSize="2" color="warning">
        {t(`reminders.${note}`)}
      </Text>
      {note === "keep_one_day" ? null : (
        <Text
          fontSize="2"
          color="primaryText"
          accessibilityRole="link"
          onPress={() => {
            Linking.openSettings().catch((e: unknown) => reportError("reminders.openSettings", e));
          }}
        >
          {t("reminders.open_settings")}
        </Text>
      )}
    </YStack>
  );
}

export function DaysRow({
  days,
  language,
  onToggle,
  disabled = false,
  titled = true,
}: {
  days: ReminderDays;
  language: AppLanguage;
  onToggle: (day: Weekday) => void;
  disabled?: boolean;
  /** Off in a sheet whose own title says it. */
  titled?: boolean;
}) {
  const { t } = useTranslation();
  const narrow = getDateTimeFormat(language, { weekday: "narrow" });
  const long = getDateTimeFormat(language, { weekday: "long" });
  return (
    <YStack gap="2" px="1" opacity={disabled ? 0.5 : 1}>
      {titled ? (
        <Text fontSize="3" color="text" px="2">
          {t("reminders.days")}
        </Text>
      ) : null}
      <XStack gap="1" justify="space-between">
        {orderedWeekdays(language).map((day) => {
          // 4 January 2026 is a Sunday: the weekday's own name, in the hero's language.
          const date = new Date(2026, 0, 4 + WEEKDAYS.indexOf(day));
          const on = days[day] !== undefined;
          const name = capitalized(long.format(date));
          return (
            <Button
              key={day}
              testID={`settings-reminder-day-${day}`}
              size="4"
              circular
              disabled={disabled}
              aria-disabled={disabled}
              bg={`${on ? "primary" : "surface"}`}
              borderColor="borderStrong"
              borderWidth={1}
              onPress={() => onToggle(day)}
              // `role`, not only `accessibilityRole`: Tamagui's Button sets role="button", and in
              // React Native `role` wins, so TalkBack read a button with no state.
              role="checkbox"
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on, disabled }}
              // The name alone: TalkBack adds "checked" from the state, "Tuesday, checked".
              accessibilityLabel={name}
            >
              <Text fontWeight="700" color={`${on ? "onPrimary" : "text"}`}>
                {narrow.format(date)}
              </Text>
            </Button>
          );
        })}
      </XStack>
    </YStack>
  );
}
