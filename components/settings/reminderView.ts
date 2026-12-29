import { getDateTimeFormat, getWeekStart } from "@/constants/dateFormatters";
import { DEFAULT_WEEKLY_TARGET, getOath } from "@/db/oaths";
import { getActivePause } from "@/db/pause";
import {
  getReminderDays,
  getReminderSessions,
  type ReminderDays,
  type ReminderLogEntry,
  type ReminderSession,
  reminderPrefs,
  suggestTime,
  WEEKDAYS,
  type Weekday,
} from "@/db/reminders";
import { getWeeklyQuota } from "@/db/streaks";
import * as Reminders from "@/modules/bati-reminders";
import { syncAccount } from "@/src/deviceSync";
import type { AppLanguage } from "@/src/i18n/deviceLanguage";
import { reportError } from "@/src/reportError";

/** What a reminder setting shows (Settings, a programme's page), read on every focus: the switch and journal are the phone's, the days the hero's. */
export type ReminderView = {
  enabled: boolean;
  days: ReminderDays;
  resumeDate: string | null;
  /** The return date of a pause declared in `/pause` (M-04), read by the plan like `resumeDate`. */
  pausedUntil: string | null;
  log: ReminderLogEntry[];
  sessions: ReminderSession[];
  streakFrom: string | null;
  /** The weekly oath's count, or null without a weekly oath still being kept. */
  weeklyOath: number | null;
  /** The flame's weekly count, the one `db/streaks.ts` counts with. */
  flameQuota: number;
  plannedOn: string | null;
  synced: boolean;
};

export type ReminderNote = "denied" | "withdrawn" | "keep_one_day" | null;

export async function readReminderView(): Promise<{ view: ReminderView; withdrawn: boolean }> {
  const state = Reminders.getState();
  // The switch is on here but Android says no: the permission was taken back, or the channel set
  // to none. The switch follows Android, and Settings says why.
  const withdrawn = state.enabled && !Reminders.areEnabled();
  if (withdrawn) Reminders.setEnabled(false);
  const [days, sessions, streakFrom, oath, flameQuota, pause, account] = await Promise.all([
    getReminderDays(),
    getReminderSessions(new Date()),
    reminderPrefs.streakFrom(),
    getOath(),
    getWeeklyQuota(),
    getActivePause(),
    syncAccount().catch((e: unknown) => {
      reportError("reminders.syncAccount", e);
      return null;
    }),
  ]);
  return {
    withdrawn,
    view: {
      enabled: state.enabled && !withdrawn,
      days,
      resumeDate: state.resumeDate,
      pausedUntil: pause?.until ?? null,
      log: state.log,
      sessions,
      streakFrom,
      weeklyOath:
        oath?.metric === "weekly_sessions" && oath.fulfilledAt === null
          ? (oath.weeklyTarget ?? DEFAULT_WEEKLY_TARGET)
          : null,
      flameQuota,
      plannedOn: state.plannedOn,
      synced: account !== null,
    },
  };
}

export function hourLabel(time: string, language: AppLanguage): string {
  const [h, m] = time.split(":").map(Number);
  return getDateTimeFormat(language, {
    hour: "numeric",
    minute: "2-digit",
    hour12: !Reminders.is24Hour(),
  }).format(new Date(2026, 0, 1, h ?? 0, m ?? 0));
}

/** French and Spanish write weekdays in lower case; a label starts with a capital. */
export function capitalized(text: string): string {
  return text.charAt(0).toLocaleUpperCase() + text.slice(1);
}

/** The seven weekdays in the order the hero's calendar starts them, Sunday first in English. */
export function orderedWeekdays(language: AppLanguage): Weekday[] {
  const start = getWeekStart(language);
  return [...WEEKDAYS.slice(start), ...WEEKDAYS.slice(0, start)];
}

/** One hour for every day: the hour of the first day chosen, or the one the history suggests. */
export function hourOf(days: ReminderDays, sessions: ReminderSession[]): string {
  return Object.values(days)[0] ?? suggestTime(sessions);
}
