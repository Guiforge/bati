import { addDays } from "date-fns";
import * as Linking from "expo-linking";
import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import type { LayoutChangeEvent } from "react-native";
import { XStack, YStack } from "tamagui";
import { Chip } from "@/components/common/Chip";
import { SectionLabel } from "@/components/common/SectionLabel";
import { Text } from "@/components/common/Text";
import { Bell, Clock, Pause } from "@/components/icons";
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
import { dayKey } from "@/db/dates";
import {
  dayOf,
  describeDay,
  missedReminder,
  type PlanInput,
  planReminders,
  type ReminderDays,
  reminderPrefs,
  setReminderDays,
  type Weekday,
} from "@/db/reminders";
import { useHaptics } from "@/hooks/useHaptics";
import * as Reminders from "@/modules/bati-reminders";
import type { AppLanguage } from "@/src/i18n/deviceLanguage";
import { enableReminders, replanRemindersNow } from "@/src/reminders";
import { reportError } from "@/src/reportError";
import { useSettingsStore } from "@/stores/settings";

const DONT_KILL_MY_APP = "https://dontkillmyapp.com";

/** "Saturday", or "Saturday, Jan 17" once it is more than a week out, after a pause. The month is
 * not decoration: without it English writes "17 Saturday". */
function weekdayLabel(key: string, language: AppLanguage): string {
  const far = dayOf(key).getTime() - Date.now() > 6 * 24 * 60 * 60 * 1000;
  const options: Intl.DateTimeFormatOptions = far
    ? { weekday: "long", day: "numeric", month: "short" }
    : { weekday: "long" };
  return capitalized(getDateTimeFormat(language, options).format(dayOf(key)));
}

/**
 * Settings > Reminder (docs/designs/rappels.md, "Réglages"). The switch first, the one-sentence
 * rule under it, then the days, the hour, the pause and a preview that always says why.
 *
 * Absent on a build without the native module (jest, iOS): there would be nothing behind it.
 *
 * `onLayout` is Settings' anchor: Home's reminder line lands on this section, and only the
 * section knows when it is on screen, since it mounts after its own read.
 */
export function ReminderSection({ onLayout }: { onLayout?: (event: LayoutChangeEvent) => void }) {
  const { t } = useTranslation();
  const language = useSettingsStore((s) => s.language);
  const haptics = useHaptics();
  const [view, setView] = useState<ReminderView | null>(null);
  const [note, setNote] = useState<ReminderNote>(null);
  // One write at a time: a second tap before the first is saved would read the days it replaced.
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(() => {
    readReminderView()
      .then(({ view: next, withdrawn }) => {
        setView(next);
        if (withdrawn) {
          Reminders.setEnabled(false);
          setNote("withdrawn");
        }
      })
      .catch((error: unknown) => reportError("reminders.settingsRead", error));
  }, []);

  useFocusEffect(refresh);

  if (!Reminders.isAvailable() || view === null) return null;

  const today = dayKey(new Date());
  const time = hourOf(view.days, view.sessions);
  const chosen = orderedWeekdays(language).filter((d) => view.days[d] !== undefined);

  /**
   * Every change to the settings: shown at once, saved, counted from for ignored days, planned
   * again. Pausing and resuming count as a change too: days before them were never due.
   */
  const commit = async (days?: ReminderDays) => {
    if (days) {
      setView({ ...view, days });
      await setReminderDays(days);
    }
    await reminderPrefs.setStreakFrom(today);
    await replanRemindersNow();
    refresh();
  };
  const run = (context: string, work: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    work()
      .catch((error: unknown) => reportError(context, error))
      .finally(() => setBusy(false));
  };

  const turnOn = async () => {
    // Shown at once for the days it keeps or picks; the refresh reads back what was saved.
    if (!(await enableReminders(view.days, view.sessions, view.weeklyOath))) {
      haptics.warning();
      setNote("denied");
      return;
    }
    setNote(null);
    refresh();
  };

  const turnOff = async () => {
    Reminders.setEnabled(false);
    setNote(null);
    await commit();
  };

  const toggleDay = (day: Weekday) => {
    haptics.selection();
    const next = { ...view.days };
    if (next[day] !== undefined) {
      // The last day never unticks while the switch is on: an empty week is the switch's job.
      if (view.enabled && chosen.length === 1) {
        haptics.warning();
        setNote("keep_one_day");
        return;
      }
      delete next[day];
    } else {
      next[day] = time;
    }
    setNote(null);
    run("reminders.days", () => commit(next));
  };

  const pickHour = () => {
    haptics.selection();
    run("reminders.hour", async () => {
      const picked = await Reminders.pickTime(time);
      if (picked === null) return;
      await commit(Object.fromEntries(chosen.map((d) => [d, picked])));
    });
  };

  const pauseFor = (weeks: number) => {
    haptics.selection();
    run("reminders.pause", async () => {
      Reminders.pause(dayKey(addDays(new Date(), weeks * 7)));
      await commit();
    });
  };

  const resume = () => {
    haptics.selection();
    run("reminders.resume", async () => {
      Reminders.resume();
      await commit();
    });
  };

  return (
    <YStack gap="3" testID="settings-reminder" onLayout={onLayout}>
      <SectionLabel px="1" mt="2">
        {t("reminders.section")}
      </SectionLabel>

      <SettingRow
        testID="settings-reminder-switch"
        icon={<Bell size={22} color="text" />}
        label={t("reminders.switch")}
        checked={view.enabled}
        onPress={() => {
          haptics.selection();
          run("reminders.switch", view.enabled ? turnOff : turnOn);
        }}
      />

      <Text fontSize="2" color="textSecondary" px="3">
        {t("reminders.rule")}
      </Text>

      <NoteLine note={note} />

      <DaysRow days={view.days} language={language} onToggle={toggleDay} disabled={!view.enabled} />

      <GapLine view={view} chosen={chosen.length} />

      <SettingRow
        testID="settings-reminder-hour"
        icon={<Clock size={22} color="text" />}
        label={t("reminders.hour")}
        value={hourLabel(time, language)}
        disabled={!view.enabled}
        onPress={pickHour}
      />

      {view.enabled ? (
        <PauseRow
          resumeDate={view.resumeDate}
          today={today}
          language={language}
          onPause={pauseFor}
          onResume={resume}
        />
      ) : null}

      <Preview view={view} language={language} time={time} />

      {view.synced ? (
        <Text fontSize="2" color="textSecondary" px="3">
          {t("reminders.one_device")}
        </Text>
      ) : null}

      <Text
        testID="settings-reminder-sound"
        fontSize="2"
        color="primaryText"
        px="3"
        accessibilityRole="link"
        onPress={() => Reminders.openChannelSettings(t("reminders.channel"))}
      >
        {t("reminders.sound")}
      </Text>
    </YStack>
  );
}

/**
 * Grey, never a popup, gone the moment it stops being true: fewer days than the oath asks for, or,
 * without a weekly oath, fewer than the flame feeds on. With a weekly oath the flame takes its count
 * (`getWeeklyQuota`), so one line says it.
 */
function GapLine({ view, chosen }: { view: ReminderView; chosen: number }) {
  const { t } = useTranslation();
  if (!view.enabled) return null;
  let text: string | null = null;
  if (view.weeklyOath !== null && chosen < view.weeklyOath) {
    text = t("reminders.oath_gap", {
      count: view.weeklyOath,
      days: t("reminders.days_count", { count: chosen }),
    });
  } else if (view.weeklyOath === null && chosen < view.flameQuota) {
    text = t("reminders.flame_gap", { count: view.flameQuota });
  }
  if (text === null) return null;
  return (
    <Text testID="settings-reminder-gap" fontSize="2" color="textSecondary" px="3">
      {text}
    </Text>
  );
}

function PauseRow({
  resumeDate,
  today,
  language,
  onPause,
  onResume,
}: {
  resumeDate: string | null;
  today: string;
  language: AppLanguage;
  onPause: (weeks: number) => void;
  onResume: () => void;
}) {
  const { t } = useTranslation();
  if (resumeDate !== null && resumeDate > today) {
    const date = getDateTimeFormat(language, {
      weekday: "long",
      day: "numeric",
      month: "short",
    }).format(dayOf(resumeDate));
    return (
      <XStack px="3" items="center" gap="3">
        <Text flex={1} fontSize="3" color="text" testID="settings-reminder-paused">
          {t("reminders.paused", { date })}
        </Text>
        <Chip testID="settings-reminder-resume" label={t("reminders.resume")} onPress={onResume} />
      </XStack>
    );
  }
  return (
    <XStack px="3" items="center" gap="2">
      <Pause size={18} color="textSecondary" />
      <Text flex={1} fontSize="3" color="text">
        {t("reminders.pause_row")}
      </Text>
      {[1, 2].map((weeks) => (
        <Chip
          key={weeks}
          testID={`settings-reminder-pause-${weeks}`}
          label={t("reminders.pause_weeks", { count: weeks })}
          onPress={() => onPause(weeks)}
        />
      ))}
    </XStack>
  );
}

/**
 * The preview always says why: the next reminder, or why today or tomorrow stays quiet, and the
 * last one that rang, which is the proof it works. When one that should have rung is missing from
 * the journal, the phone probably killed it, and the only fix is in its settings.
 */
function Preview({
  view,
  language,
  time,
}: {
  view: ReminderView;
  language: AppLanguage;
  time: string;
}) {
  const { t } = useTranslation();
  if (!view.enabled) {
    return (
      <Text testID="settings-reminder-preview" fontSize="3" color="textSecondary" px="3">
        {t("reminders.off")}
      </Text>
    );
  }

  const now = new Date();
  const input: PlanInput = {
    days: view.days,
    now,
    sessions: view.sessions,
    // Settings is never open during a session.
    sessionActive: false,
    state: { resumeDate: view.resumeDate, log: view.log },
    pausedUntil: view.pausedUntil,
    // The words do not matter here, only the days.
    offer: { kind: "gallery" },
    oath: null,
    language,
    t: (key) => key,
  };
  const next = planReminders(input).entries[0];
  const day = describeDay(input);
  const last = [...view.log].reverse().find((e) => e.postedAt);
  // During a pause nothing was meant to ring: `missedReminder` only knows the two-week snooze.
  const missed =
    view.pausedUntil !== null
      ? null
      : missedReminder(
          view.days,
          view.log,
          view.sessions,
          now,
          view.streakFrom,
          view.resumeDate,
          view.plannedOn,
        );

  return (
    <YStack px="3" gap="1" testID="settings-reminder-preview">
      {day.today ? (
        <Text fontSize="3" color="textSecondary">
          {t(`reminders.today_${day.today}`)}
        </Text>
      ) : null}
      {day.restTomorrow ? (
        <Text fontSize="3" color="textSecondary">
          {t("reminders.tomorrow_rest")}
        </Text>
      ) : null}
      <Text fontSize="3" color="text">
        {next
          ? t("reminders.next", {
              day: weekdayLabel(next.date, language),
              time: hourLabel(next.time || time, language),
            })
          : t("reminders.none")}
      </Text>
      {last?.postedAt ? (
        <Text fontSize="3" color="textSecondary">
          {t("reminders.last", {
            day: weekdayLabel(last.date, language),
            time: hourLabel(last.postedAt, language),
          })}
        </Text>
      ) : null}
      {missed ? <MissedLine day={weekdayLabel(missed, language)} /> : null}
    </YStack>
  );
}

function MissedLine({ day }: { day: string }) {
  const { t } = useTranslation();
  return (
    <YStack gap="1" testID="settings-reminder-missed">
      <Text fontSize="3" color="warning">
        {t("reminders.blocked", { day })}
      </Text>
      <XStack gap="3">
        <Text
          fontSize="2"
          color="primaryText"
          accessibilityRole="link"
          onPress={() => {
            Linking.openSettings().catch((e: unknown) => reportError("reminders.openSettings", e));
          }}
        >
          {t("reminders.battery")}
        </Text>
        <Text
          fontSize="2"
          color="primaryText"
          accessibilityRole="link"
          onPress={() => {
            Linking.openURL(DONT_KILL_MY_APP).catch((e: unknown) =>
              reportError("reminders.dontKillMyApp", e),
            );
          }}
        >
          {t("reminders.battery_help")}
        </Text>
      </XStack>
    </YStack>
  );
}
