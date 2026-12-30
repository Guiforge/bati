import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { BreakOfferCard } from "@/components/home/BreakOfferCard";
import { LightWeekCard } from "@/components/home/LightWeekCard";
import { type NoticeKind, pickNotice } from "@/components/home/noticeOrder";
import { PasswordCheckCard } from "@/components/home/PasswordCheckCard";
import { ProgrammeCard } from "@/components/home/ProgrammeCard";
import { ProtectCard } from "@/components/home/ProtectCard";
import { ReminderCard } from "@/components/home/ReminderCard";
import { RhythmLine } from "@/components/home/RhythmLine";
import { SparedZoneLine } from "@/components/home/SparedZoneLine";
import { SyncCard } from "@/components/home/SyncCard";
import { syncNoticeKind } from "@/components/home/syncNoticeKind";
import { UpdateCard } from "@/components/home/UpdateCard";
import { WhatsNewCard } from "@/components/home/WhatsNewCard";
import { WidgetCard } from "@/components/home/WidgetCard";
import { XpRepairCard } from "@/components/home/XpRepairCard";
import { SessionRecoveryCard } from "@/components/session/SessionRecoveryCard";
import { lightWeekReason, lightWeekUntil } from "@/db/lightWeek";
import { getActivePause, getZone, type Zone } from "@/db/pause";
import { getXpRepairGift } from "@/db/xpRepair";
import { useSessionRecovery } from "@/hooks/useSessionRecovery";
import { breakOfferDue } from "@/src/breakOffer";
import { lastMerge, lostSync, p2pApart, syncHealth } from "@/src/deviceSync";
import { passwordCheckDue } from "@/src/passwordReminders";
import { programmeOfferDue } from "@/src/programmeOffer";
import { protectCardVisible } from "@/src/protectHero";
import { reminderCardKind } from "@/src/reminders";
import { reportError } from "@/src/reportError";
import { checkForUpdate } from "@/src/updateCheck";
import { hasUnseenNotes, releaseNotes } from "@/src/whatsNew";
import { widgetOfferDue } from "@/src/widgetOffer";
import { useSettingsStore } from "@/stores/settings";
import { useSyncStore } from "@/stores/sync";

/**
 * The one notice above Home's scene: the first of `NOTICE_ORDER` that has something to say. Each
 * card keeps its own read and its own dismiss; this only decides who gets the slot, so the
 * silences that three cards used to hand-roll live in one list.
 *
 * `useSessionRecovery` is called here, always mounted, because it also sweeps GPS points that
 * belong to no session: mounting it only while recovery wins would stop that sweep.
 *
 * shortcut: the next notice waits for the next focus after the winner is closed, re-decide on
 * dismiss if testers find the empty slot odd.
 */
type SlotProps = {
  onLightWeekAnswered?: () => void;
  /** Only the interrupted session: a phone on its side has no room for the rest, which can wait. */
  recoveryOnly?: boolean;
};

export function NoticeSlot(props: SlotProps) {
  // Keyed on the last sync, as Home keys this slot on the week: the React Compiler drops a
  // dependency the focus callback does not read, so a finished sync never re-read the cards.
  const lastSyncAt = useSyncStore((s) => s.lastSyncAt);
  return <Slot key={String(lastSyncAt)} {...props} />;
}

function Slot({ onLightWeekAnswered, recoveryOnly = false }: SlotProps) {
  const { recoverableSession, isChecking, recoverSession, finishSession, discardSession } =
    useSessionRecovery();
  const language = useSettingsStore((s) => s.language);
  const updateEnabled = useSettingsStore((s) => s.updateCheckEnabled);
  const waitingPassword = useSyncStore(
    (s) => s.result?.peers.some((p) => p.state === "locked") ?? false,
  );
  const failure = useSyncStore((s) => s.failure);
  // Null until the first read lands: a loading slot asserts nothing.
  const [present, setPresent] = useState<ReadonlySet<NoticeKind> | null>(null);
  const [zone, setZone] = useState<Zone | null>(null);
  const [gift, setGift] = useState(0);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      Promise.all([
        lostSync(),
        syncHealth(),
        lastMerge(),
        getXpRepairGift(),
        hasUnseenNotes(),
        updateEnabled ? checkForUpdate() : null,
        protectCardVisible(),
        reminderCardKind(),
        passwordCheckDue(),
        lightWeekReason(new Date()),
        getActivePause(),
        lightWeekUntil(new Date()),
        p2pApart(),
        breakOfferDue(),
        getZone(),
        widgetOfferDue(),
        programmeOfferDue(),
      ])
        .then(
          ([
            lost,
            health,
            merge,
            xpGift,
            notes,
            update,
            protect,
            reminder,
            password,
            lightWeek,
            pause,
            weekUntil,
            apart,
            breakOffer,
            sparedZone,
            widget,
            programme,
          ]) => {
            if (cancelled) return;
            const sync = syncNoticeKind({
              lost,
              waitingPassword,
              failure,
              failingSince: health.failingSince,
              merge,
              apart,
              now: Date.now(),
            });
            const due: [NoticeKind, boolean][] = [
              ["sync", sync !== null],
              ["lightWeek", lightWeek !== null],
              ["rhythm", pause !== null || weekUntil !== null],
              ["breakOffer", breakOffer],
              ["xpRepair", xpGift > 0],
              ["whatsNew", notes && releaseNotes(language).length > 0],
              ["update", update !== null],
              ["protect", protect],
              ["reminder", reminder !== null],
              ["programme", programme],
              ["widget", widget],
              ["zone", sparedZone !== null],
              ["passwordCheck", password],
            ];
            setZone(sparedZone);
            setGift(xpGift);
            setPresent(new Set(due.filter(([, on]) => on).map(([kind]) => kind)));
          },
        )
        .catch((error: unknown) => reportError("notice.slot", error));
      return () => {
        cancelled = true;
      };
    }, [language, updateEnabled, waitingPassword, failure]),
  );

  if (present === null) return null;
  const all = new Set(present);
  if (!isChecking && recoverableSession) all.add("recovery");

  const picked = pickNotice(all);
  if (recoveryOnly && picked !== "recovery") return null;
  switch (picked) {
    case "recovery":
      return recoverableSession ? (
        <SessionRecoveryCard
          session={recoverableSession}
          onRecover={recoverSession}
          onFinish={finishSession}
          onDiscard={discardSession}
        />
      ) : null;
    case "sync":
      return <SyncCard />;
    case "lightWeek":
      return (
        <LightWeekCard {...(onLightWeekAnswered ? { onAnswered: onLightWeekAnswered } : {})} />
      );
    case "rhythm":
      return (
        <RhythmLine {...(onLightWeekAnswered ? { onLightWeekEnded: onLightWeekAnswered } : {})} />
      );
    case "xpRepair":
      return <XpRepairCard xp={gift} />;
    case "whatsNew":
      return <WhatsNewCard />;
    case "update":
      return <UpdateCard />;
    case "programme":
      return <ProgrammeCard />;
    case "protect":
      return <ProtectCard />;
    case "reminder":
      return <ReminderCard />;
    case "widget":
      return <WidgetCard />;
    case "breakOffer":
      return <BreakOfferCard />;
    case "zone":
      return zone ? <SparedZoneLine zone={zone} /> : null;
    case "passwordCheck":
      return <PasswordCheckCard />;
    case null:
      return null;
  }
}
