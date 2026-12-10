import { addDays } from "date-fns";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { ScrollView as RNScrollView } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text, XStack, YStack } from "tamagui";
import { AppButton } from "@/components/common/AppButton";
import { Card } from "@/components/common/Card";
import { Chip } from "@/components/common/Chip";
import { Paragraph } from "@/components/common/Paragraph";
import { ScreenBackButton } from "@/components/common/ScreenBackButton";
import { Stepper } from "@/components/common/Stepper";
import { Pause } from "@/components/icons";
import { shortDate } from "@/components/journal/journalFormat";
import { FLAME_DORMANT_DAYS, FREEZE_MAX_DAYS, type FreezePeriod } from "@/constants/flame";
import {
  PAUSE_MAX_DAYS,
  type PausePeriod,
  ZONE_MAX_GROUPS,
  ZONE_MAX_WEEKS,
} from "@/constants/pause";
import { dayKey } from "@/db/dates";
import { MUSCLE_LABELS } from "@/db/labels";
import {
  endPause,
  endZone,
  getActivePause,
  getZone,
  startPause,
  startZone,
  type Zone,
} from "@/db/pause";
import { dayOf } from "@/db/reminders";
import { type MuscleCode, muscleCodes } from "@/db/schema";
import { applyStreakFreeze, type FreezeRejection, getStreakFreezes } from "@/db/streaks";
import { replanRemindersNow } from "@/src/reminders";
import { reportError } from "@/src/reportError";
import { requestWidgetsUpdate } from "@/src/widget";
import { useSettingsStore } from "@/stores/settings";

const ZONE_WEEKS = Array.from({ length: ZONE_MAX_WEEKS }, (_, i) => i + 1);

/** The rejection, in the words the screen shows for it. A switch, not a table: a reason added
    to the rule without its line here fails the build instead of reading `undefined`. */
function freezeErrorKey(reason: FreezeRejection): string {
  switch (reason) {
    case "too-long":
      return "pause.freeze_error_too_long";
    case "not-past":
      return "pause.freeze_error_not_past";
    case "overlap":
      return "pause.freeze_error_overlap";
    case "too-soon":
      return "pause.freeze_error_too_soon";
    case "nothing-to-repair":
      return "pause.freeze_error_nothing";
  }
}

/**
 * M-04: "Je fais une pause" and "Je ménage une zone", one screen and two cards.
 *
 * The break is picked in days from today (up to eight weeks): the hero says how long, and the
 * screen says the day it lands on. It was whole weeks, and a ten-day holiday cost fourteen
 * (audit 2026-11-20, F6). The zone stays in weeks: soreness is not booked to the day.
 *
 * On return there is no card of its own: the NoticeSlot (P-05) does not exist yet, so the pause
 * ends silently on its date and Home speaks as it always does. Give it a line there when it lands.
 */
export default function PauseScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const language = useSettingsStore((s) => s.language);
  const [pause, setPause] = useState<PausePeriod | null>(null);
  const [zone, setZone] = useState<Zone | null>(null);
  const [pauseDays, setPauseDays] = useState(14);
  const [zoneWeeks, setZoneWeeks] = useState(2);
  const [groups, setGroups] = useState<MuscleCode[]>([]);
  const [busy, setBusy] = useState(false);
  // The repair: how many days, ending how many days ago. Ending today means the stretch
  // covers through yesterday; the length is the freeze's own seven-day ceiling.
  const [freezes, setFreezes] = useState<FreezePeriod[]>([]);
  const [freezeLength, setFreezeLength] = useState(3);
  const [freezeEndAgo, setFreezeEndAgo] = useState(0);
  const [freezeError, setFreezeError] = useState<FreezeRejection | null>(null);

  const load = useCallback(
    () =>
      Promise.all([getActivePause(), getZone(), getStreakFreezes()])
        .then(([p, z, f]) => {
          setPause(p);
          setZone(z);
          setFreezes(f);
        })
        .catch((error) => reportError("pause.load", error)),
    [],
  );

  useFocusEffect(
    useCallback(() => {
      load().catch(() => undefined);
    }, [load]),
  );

  // One door for every write: the buttons are off while it runs, then the screen reads back what
  // the database says and the reminders replan with it.
  const run = (action: () => Promise<unknown>, context: string) => {
    if (busy) return;
    setBusy(true);
    action()
      // The flame widget skips paused days: redraw it now, not at the OS's next tick.
      .then(() => requestWidgetsUpdate().catch((e) => reportError("widget.update", e)))
      .then(() => replanRemindersNow())
      .then(() => load())
      .catch((error) => reportError(context, error))
      .finally(() => setBusy(false));
  };

  const date = (key: string) => shortDate(language, dayOf(key));
  // The stretch the steppers describe, as day keys: `until` is exclusive, so the last day
  // covered is the day before it.
  const freezeUntil = dayKey(addDays(new Date(), -freezeEndAgo));
  const freezeFrom = dayKey(addDays(dayOf(freezeUntil), -freezeLength));
  const freezeTo = dayKey(addDays(dayOf(freezeUntil), -1));
  const zoneNames = (z: readonly MuscleCode[]) =>
    z.map((m) => MUSCLE_LABELS[m][language]).join(", ");
  const toggle = (m: MuscleCode) =>
    setGroups((g) =>
      g.includes(m) ? g.filter((x) => x !== m) : g.length < ZONE_MAX_GROUPS ? [...g, m] : g,
    );

  return (
    <YStack flex={1} bg="background" pt={insets.top} pb={insets.bottom}>
      <XStack px="4" py="3" items="center" gap="3">
        <ScreenBackButton />
        <XStack flex={1} items="center" gap="2">
          <Pause size={20} color="primaryText" />
          <Text fontFamily="heading" fontSize={22} fontWeight="700" color="text">
            {t("pause.title")}
          </Text>
        </XStack>
      </XStack>

      <RNScrollView contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 24 }}>
        <Card gap="3">
          <Text fontSize="4" fontWeight="700" color="text">
            {t("pause.pause_title")}
          </Text>
          {pause ? (
            <>
              <Paragraph testID="pause-active" color="textSecondary">
                {t("pause.pause_active", { date: date(pause.until) })}
              </Paragraph>
              <AppButton
                testID="pause-end"
                fullWidth={false}
                variant="outline"
                disabled={busy}
                onPress={() => run(() => endPause(), "pause.end")}
              >
                {t("pause.pause_end")}
              </AppButton>
            </>
          ) : (
            <>
              <Paragraph color="textSecondary">{t("pause.pause_body")}</Paragraph>
              <Stepper
                label={t("pause.pause_days")}
                value={pauseDays}
                min={1}
                max={PAUSE_MAX_DAYS}
                onChange={setPauseDays}
              />
              <Text fontSize="3" color="textSecondary">
                {t("pause.pause_back_on", {
                  date: shortDate(language, addDays(new Date(), pauseDays)),
                })}
              </Text>
              <AppButton
                testID="pause-start"
                fullWidth={false}
                disabled={busy}
                onPress={() =>
                  run(() => startPause(dayKey(addDays(new Date(), pauseDays))), "pause.start")
                }
              >
                {t("pause.pause_start")}
              </AppButton>
            </>
          )}
        </Card>

        <Card gap="3">
          <Text fontSize="4" fontWeight="700" color="text">
            {t("pause.zone_title")}
          </Text>
          {zone ? (
            <>
              <Paragraph testID="zone-active" color="textSecondary">
                {t("pause.zone_active", { zones: zoneNames(zone.groups), date: date(zone.until) })}
              </Paragraph>
              <AppButton
                testID="zone-end"
                fullWidth={false}
                variant="outline"
                disabled={busy}
                onPress={() => run(() => endZone(), "pause.zoneEnd")}
              >
                {t("pause.zone_end")}
              </AppButton>
            </>
          ) : (
            <>
              <Paragraph color="textSecondary">{t("pause.zone_body")}</Paragraph>
              <Text fontSize="3" color="text">
                {t("pause.zone_pick")}
              </Text>
              <XStack gap="2" flexWrap="wrap">
                {muscleCodes.map((m) => (
                  <Chip
                    key={m}
                    testID={`zone-group-${m}`}
                    label={MUSCLE_LABELS[m][language]}
                    tone={groups.includes(m) ? "primary" : "default"}
                    onPress={() => toggle(m)}
                  />
                ))}
              </XStack>
              <Text fontSize="3" color="text">
                {t("pause.zone_weeks")}
              </Text>
              <XStack gap="2" flexWrap="wrap">
                {ZONE_WEEKS.map((w) => (
                  <Chip
                    key={w}
                    testID={`zone-weeks-${w}`}
                    label={String(w)}
                    tone={w === zoneWeeks ? "primary" : "default"}
                    onPress={() => setZoneWeeks(w)}
                  />
                ))}
              </XStack>
              <AppButton
                testID="zone-start"
                fullWidth={false}
                disabled={busy || groups.length === 0}
                onPress={() => run(() => startZone(groups, zoneWeeks), "pause.zoneStart")}
              >
                {t("pause.zone_start")}
              </AppButton>
            </>
          )}
        </Card>

        <Card gap="3">
          <Text fontSize="4" fontWeight="700" color="text">
            {t("pause.freeze_title")}
          </Text>
          <Paragraph color="textSecondary">{t("pause.freeze_body")}</Paragraph>
          {freezes.map((f) => (
            <Paragraph key={`${f.from}-${f.until}`} testID="freeze-used" color="textSecondary">
              {t("pause.freeze_used", {
                from: date(f.from),
                to: date(dayKey(addDays(dayOf(f.until), -1))),
              })}
            </Paragraph>
          ))}
          <Stepper
            label={t("pause.freeze_days")}
            value={freezeLength}
            min={1}
            max={FREEZE_MAX_DAYS}
            onChange={setFreezeLength}
          />
          <Stepper
            label={t("pause.freeze_end_ago")}
            value={freezeEndAgo}
            min={0}
            // The repair looks back one dormancy: a stretch older than that is past the
            // count it could have saved.
            max={FLAME_DORMANT_DAYS}
            onChange={setFreezeEndAgo}
          />
          <Text fontSize="3" color="textSecondary">
            {t("pause.freeze_covers", { from: date(freezeFrom), to: date(freezeTo) })}
          </Text>
          {freezeError ? (
            <Paragraph testID="freeze-error" color="textSecondary">
              {t(freezeErrorKey(freezeError))}
            </Paragraph>
          ) : null}
          <AppButton
            testID="freeze-start"
            fullWidth={false}
            disabled={busy}
            onPress={() =>
              run(async () => {
                const result = await applyStreakFreeze(freezeFrom, freezeUntil);
                // A refusal is the screen's to explain, not a crash to report: the button
                // stays, the reason stays beside it.
                if (!result.ok) setFreezeError(result.reason);
                else setFreezeError(null);
              }, "pause.freeze")
            }
          >
            {t("pause.freeze_start")}
          </AppButton>
        </Card>

        <Paragraph color="textSecondary" size="2" px="1">
          {t("pause.safety")}
        </Paragraph>
        <AppButton
          testID="pause-safety"
          fullWidth={false}
          variant="outline"
          onPress={() => router.push("/safety" as never)}
        >
          {t("pause.safety_link")}
        </AppButton>
      </RNScrollView>
    </YStack>
  );
}
