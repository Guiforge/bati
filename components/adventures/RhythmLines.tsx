import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { XStack, YStack } from "tamagui";
import { AppButton } from "@/components/common/AppButton";
import { Button } from "@/components/common/Button";
import { FormSheet } from "@/components/common/FormSheet";
import { Text } from "@/components/common/Text";
import { Award, Bell, Clock, Flame } from "@/components/icons";
import { shortDate } from "@/components/journal/journalFormat";
import { oathText } from "@/components/oath/useOathText";
import { useFlameRecount, useSwear } from "@/components/oath/useSwear";
import { DaysRow, NoteLine } from "@/components/settings/ReminderDays";
import {
  capitalized,
  hourLabel,
  hourOf,
  orderedWeekdays,
  type ReminderNote,
  type ReminderView,
  readReminderView,
} from "@/components/settings/reminderView";
import { SettingRow } from "@/components/settings/SettingRow";
import { getDateTimeFormat } from "@/constants/dateFormatters";
import { WEEKLY_TARGETS } from "@/constants/weeklyTargets";
import { adventureWeeks } from "@/db/estimate";
import { DEFAULT_WEEKLY_TARGET, getOathProgress, type OathProgress } from "@/db/oaths";
import { dayOf, type ReminderDays, suggestDays, WEEKDAYS, type Weekday } from "@/db/reminders";
import { useHaptics } from "@/hooks/useHaptics";
import * as Reminders from "@/modules/bati-reminders";
import { formatList } from "@/src/i18n/list";
import { enableReminders } from "@/src/reminders";
import { reportError } from "@/src/reportError";
import { useSettingsStore } from "@/stores/settings";

type Read = { reminder: ReminderView | null; oath: OathProgress | null };

/** The oath offered to a hero who trains on this many days: as near as the oath allows. */
function weeklyFor(days: number): number {
  const allowed = [...WEEKLY_TARGETS];
  return days === 0
    ? DEFAULT_WEEKLY_TARGET
    : Math.min(Math.max(days, Math.min(...allowed)), Math.max(...allowed));
}

/**
 * Two ways out of a programme's page, towards what keeps a hero on it: the reminder (which days)
 * and the oath (how many a week, which is what the flame asks for). Neither belongs to the
 * programme: each is read from its one place, asked for here once, and changed on its own screen.
 */
export function RhythmLines({ left }: { left: number }) {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const language = useSettingsStore((s) => s.language);
  const [read, setRead] = useState<Read | null>(null);
  const [open, setOpen] = useState<"days" | "oath" | null>(null);

  const refresh = useCallback(() => {
    Promise.all([
      Reminders.isAvailable() ? readReminderView().then(({ view }) => view) : null,
      getOathProgress(),
    ])
      .then(([reminder, oath]) => setRead({ reminder, oath }))
      .catch((error: unknown) => reportError("adventures.rhythm", error));
  }, []);
  useFocusEffect(refresh);

  const done = () => {
    setOpen(null);
    refresh();
  };
  // Out here, not in the sheet: a toast's context does not reach inside one.
  const swear = useSwear(done);

  if (read === null) return null;
  const { reminder } = read;
  const oath = read.oath && !read.oath.isFulfilled ? read.oath : null;
  const days = reminder ? orderedWeekdays(language).filter((d) => reminder.days[d]) : [];
  const offered = weeklyFor(days.length);
  const short = getDateTimeFormat(language, { weekday: "short" });
  // 4 January 2026 is a Sunday. French and Spanish end some of these with a full stop.
  const long = getDateTimeFormat(language, { weekday: "long" });
  const fullName = (d: Weekday) => long.format(new Date(2026, 0, 4 + WEEKDAYS.indexOf(d)));
  const dayName = (d: Weekday) =>
    short.format(new Date(2026, 0, 4 + WEEKDAYS.indexOf(d))).replace(/\.$/, "");

  /** What the reminder will do, never what was asked of it: paused and off do not ring. */
  const reminderState = (view: ReminderView): string => {
    if (!view.enabled) return t("reminders.off");
    // The later of the two pauses, as the plan counts (`planReminders`).
    const until = [view.pausedUntil ?? "", view.resumeDate ?? ""].sort().at(-1);
    if (until && dayOf(until) > new Date()) {
      return t("reminders.paused", { date: shortDate(language, dayOf(until)) });
    }
    return t("reminders.line_at", { time: hourLabel(hourOf(view.days, view.sessions), language) });
  };

  return (
    <YStack gap="2" testID="adventure-rhythm">
      {reminder ? (
        <SettingRow
          testID="adventure-rhythm-days"
          // "Mon" is read as it is written: the full names, for whoever listens.
          {...(reminder && days.length > 0
            ? {
                "aria-label": `${formatList(days.map(fullName), language)}. ${reminderState(reminder)}`,
              }
            : {})}
          icon={<Bell size={22} color="primaryText" />}
          label={
            days.length > 0
              ? capitalized(formatList(days.map(dayName), language))
              : t("reminders.line")
          }
          hint={days.length > 0 ? reminderState(reminder) : t("reminders.line_hint")}
          opens
          onPress={() =>
            days.length > 0 ? router.push("/settings?section=reminder" as never) : setOpen("days")
          }
        />
      ) : null}
      <SettingRow
        testID="adventure-rhythm-oath"
        icon={<Award size={22} color="primaryText" />}
        label={oath ? oathText(oath, i18n) : t("oath.screen_title")}
        hint={oath ? t("oath.yours") : t("oath.line_hint", { weekly: offered })}
        opens
        onPress={() => (oath ? router.push("/oath" as never) : setOpen("oath"))}
      />

      {reminder ? (
        <DaysSheet
          // The days it suggests come from the oath: sworn first, they are suggested again.
          key={reminder.weeklyOath}
          open={open === "days"}
          view={reminder}
          onClose={() => setOpen(null)}
          onSet={done}
        />
      ) : null}
      <OathSheet
        open={open === "oath"}
        offered={offered}
        left={left}
        onClose={() => setOpen(null)}
        onSwear={(weekly) =>
          swear({
            metric: "weekly_sessions",
            target: adventureWeeks(left, weekly),
            weeklyTarget: weekly,
          })
        }
      />
    </YStack>
  );
}

function DaysSheet({
  open,
  view,
  onClose,
  onSet,
}: {
  open: boolean;
  view: ReminderView;
  onClose: () => void;
  onSet: () => void;
}) {
  const { t } = useTranslation();
  const haptics = useHaptics();
  const language = useSettingsStore((s) => s.language);
  const [time, setTime] = useState(() => hourOf(view.days, view.sessions));
  const [chosen, setChosen] = useState(() =>
    suggestDays(view.sessions, new Date(), view.weeklyOath),
  );
  const [note, setNote] = useState<ReminderNote>(null);
  const [busy, setBusy] = useState(false);
  const days: ReminderDays = Object.fromEntries(chosen.map((d) => [d, time]));

  const toggle = (day: Weekday) => {
    const next = chosen.includes(day) ? chosen.filter((d) => d !== day) : [...chosen, day];
    if (next.length === 0) {
      haptics.warning();
      setNote("keep_one_day");
      return;
    }
    haptics.selection();
    setNote(null);
    setChosen(next);
  };
  const pickHour = () => {
    haptics.selection();
    Reminders.pickTime(time)
      .then((picked) => {
        if (picked !== null) setTime(picked);
      })
      .catch((error: unknown) => reportError("reminders.hour", error));
  };
  const turnOn = () => {
    setBusy(true);
    enableReminders(days, view.sessions, view.weeklyOath)
      .then((granted) => {
        if (granted) {
          haptics.success();
          onSet();
          return;
        }
        haptics.warning();
        setNote("denied");
      })
      .catch((error: unknown) => reportError("reminders.switch", error))
      .finally(() => setBusy(false));
  };

  return (
    <FormSheet
      open={open}
      title={t("reminders.days")}
      onClose={() => {
        setNote(null);
        onClose();
      }}
      footer={
        <AppButton testID="rhythm-days-set" onPress={turnOn} disabled={busy}>
          {t("reminders.win_yes")}
        </AppButton>
      }
    >
      <Text fontSize={14} color="textSecondary">
        {t("reminders.sheet_rule")}
      </Text>
      <DaysRow days={days} language={language} onToggle={toggle} titled={false} />
      <NoteLine note={note} />
      <SettingRow
        testID="rhythm-days-hour"
        icon={<Clock size={22} color="text" />}
        label={t("reminders.hour")}
        value={hourLabel(time, language)}
        onPress={pickHour}
      />
    </FormSheet>
  );
}

function OathSheet({
  open,
  offered,
  left,
  onClose,
  onSwear,
}: {
  open: boolean;
  offered: number;
  left: number;
  onClose: () => void;
  onSwear: (weekly: number) => void;
}) {
  const { t } = useTranslation();
  const haptics = useHaptics();
  const recountAt = useFlameRecount();
  // Null until the hero touches one: the offer follows the days they choose meanwhile.
  const [picked, setPicked] = useState<number | null>(null);
  const weekly = picked ?? offered;

  return (
    <FormSheet
      open={open}
      title={t("oath.yours")}
      onClose={() => {
        // Not sworn, so forgotten: the sheet opens again on the number the line gives.
        setPicked(null);
        onClose();
      }}
      footer={
        <AppButton testID="rhythm-oath-swear" onPress={() => onSwear(weekly)}>
          {t("oath.swear")}
        </AppButton>
      }
    >
      <Text fontSize={14} color="textSecondary">
        {t("oath.ask_weekly")}
      </Text>
      <XStack gap="2" accessibilityRole="radiogroup">
        {WEEKLY_TARGETS.map((n) => {
          const on = n === weekly;
          return (
            <Button
              key={n}
              testID={`rhythm-oath-${n}`}
              flex={1}
              height={56}
              rounded="4"
              bg={`${on ? "primary" : "surface2"}`}
              borderColor="borderStrong"
              borderWidth={1}
              // `role`: it wins over `accessibilityRole` in React Native (see DaysRow).
              role="radio"
              aria-checked={on}
              accessibilityLabel={t("oath.weekly_chip", { count: n })}
              onPress={() => {
                haptics.selection();
                setPicked(n);
              }}
            >
              <Text
                fontFamily="heading"
                fontWeight="700"
                fontSize={24}
                color={`${on ? "onPrimary" : "text"}`}
              >
                {n}
              </Text>
            </Button>
          );
        })}
      </XStack>
      <Text testID="rhythm-oath-weeks" fontSize={16} color="text">
        {t("oath.for_weeks", { count: adventureWeeks(left, weekly) })}
      </Text>
      <XStack items="center" gap="3" p="3" rounded="4" bg="background">
        <Flame size={26} color="primaryText" />
        <YStack flex={1} gap="1">
          <Text testID="rhythm-oath-flame" fontSize={15} color="text">
            {t("oath.flame_ask", { weekly })}
          </Text>
          {recountAt(weekly) !== null ? (
            <Text testID="oath-flame-recount" fontSize={13} color="textSecondary">
              {t("oath.flame_recount", { count: weekly })}
            </Text>
          ) : null}
        </YStack>
      </XStack>
    </FormSheet>
  );
}
