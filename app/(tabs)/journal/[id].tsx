import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { BackHandler, KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { YStack } from "tamagui";
import { AppButton } from "@/components/common/AppButton";
import { Skeleton } from "@/components/common/Skeleton";
import { CooperLine } from "@/components/journal/CooperLine";
import { HealthExportLine } from "@/components/journal/HealthExportLine";
import { KillReport } from "@/components/journal/KillReport";
import {
  NBackButton,
  NButton,
  NMuted,
  NPageHeader,
  NStatusScrim,
} from "@/components/journal/nocturne";
import { PastSessionSheet, type PastSessionTarget } from "@/components/journal/PastSessionSheet";
import { QuestLog } from "@/components/journal/QuestLog";
import { type LoadedSession, readSession } from "@/components/journal/sessionLog";
import { useConfirmForget } from "@/components/journal/useConfirmForget";
import { rawColors } from "@/constants/rawColors";
import type { CompletedSession } from "@/db/completed";
import { takesHandDistance, withinHandWindow } from "@/db/handEntryRules";
import { reportError } from "@/src/reportError";
import { useSettingsStore } from "@/stores/settings";

const parseId = (raw?: string | string[]): number | null => {
  const val = Array.isArray(raw) ? raw[0] : raw;
  const num = Number(val);
  return Number.isFinite(num) && num > 0 ? num : null;
};

/**
 * One session: the quest log, or the kill report when this is the session that felled a boss.
 * Same route for both, so the history row and the boss list open the same page for the same kill.
 */
/** Past this the hero (and the back button it carries) has left the screen. */
const HERO_SCROLL_OFF = 160;

/** The session as the sheet edits it: what it was, and when it ended. */
function targetOf(session: CompletedSession): PastSessionTarget {
  const seconds = session.durationSeconds ?? 0;
  return {
    id: session.id,
    kind: session.outing ?? "workout",
    endedAt: new Date(session.performedAt.getTime() + seconds * 1000),
    durationSeconds: seconds,
    label: session.label,
    distanceM: session.leaguesM,
  };
}

export default function SessionDetailScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ id?: string | string[]; view?: string; from?: string }>();
  const { t } = useTranslation();
  const { confirmForget, confirmDropDistance, dialog } = useConfirmForget();
  const [sheet, setSheet] = useState<"entry" | "distance" | null>(null);
  const language = useSettingsStore((s) => s.language);
  const sessionId = parseId(params.id);
  // The village card opens a session with `from=village`: this stack has nothing under it then,
  // so back (the arrow and the system one) is sent to the village by hand, like the adventure page
  // does for its origin. Without the param, back is the stack's own.
  const fromVillage = params.from === "village";
  const goBack = useCallback(() => {
    if (!fromVillage) return router.back();
    router.dismissTo("/journal");
    router.navigate("/(tabs)" as never);
  }, [router, fromVillage]);
  useFocusEffect(
    useCallback(() => {
      if (!fromVillage) return;
      const sub = BackHandler.addEventListener("hardwareBackPress", () => {
        goBack();
        return true;
      });
      return () => sub.remove();
    }, [fromVillage, goBack]),
  );
  // The hero's own back button scrolls away with the page; once it has, a fixed one takes over.
  const [pastHero, setPastHero] = useState(false);
  const [loaded, setLoaded] = useState<LoadedSession>({ status: "loading" });
  // Set once the row is gone: the page drops the notebook first, so its unsaved-note guard is
  // unmounted before back runs instead of asking about a note on a deleted session.
  const [forgotten, setForgotten] = useState(false);

  const load = useCallback(
    async (id: number) => {
      setLoaded(
        await readSession(id, language, t).catch((error: unknown) => {
          reportError("journal.detail", error);
          return {
            status: "error" as const,
            message: t("common.error"),
          };
        }),
      );
    },
    [t, language],
  );

  useEffect(() => {
    if (sessionId) load(sessionId).catch((e) => reportError("journal.detail", e));
  }, [sessionId, load]);

  useEffect(() => {
    if (forgotten) goBack();
  }, [forgotten, goBack]);

  if (!sessionId || loaded.status === "error") {
    return (
      <YStack flex={1} bg="bgDark" pt={insets.top} px={11}>
        <NPageHeader
          title={t("journal.session_not_found")}
          onBack={goBack}
          backLabel={t("common.go_back")}
        />
        {loaded.status === "error" && (
          <YStack gap={11} mt={11}>
            <NMuted>{loaded.message}</NMuted>
            {sessionId ? (
              <NButton onPress={() => load(sessionId)}>{t("common.retry")}</NButton>
            ) : null}
          </YStack>
        )}
      </YStack>
    );
  }

  if (loaded.status === "loading" || forgotten) {
    return (
      <YStack flex={1} bg="bgDark" pt={insets.top} px={11} gap={6}>
        <Skeleton height={150} bg="surface2" />
        <Skeleton height={90} bg="surface2" />
        <Skeleton height={120} bg="surface2" />
      </YStack>
    );
  }

  return (
    <YStack flex={1} bg="bgDark">
      {/* The window does not resize under the keyboard here, so without this the note editor and
          its Save and Cancel sat under it and the hero typed blind. Same pairing as the name step of the tour (VillageTour). */}
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={{ flex: 1 }}
      >
        <ScrollView
          testID="journal-detail-scroll"
          contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          scrollEventThrottle={100}
          onScroll={(e) => setPastHero(e.nativeEvent.contentOffset.y > HERO_SCROLL_OFF)}
        >
          {loaded.kill && params.view !== "log" ? (
            <KillReport
              report={loaded.kill}
              session={loaded.log.session}
              onOpenLog={() => router.push(`/journal/${sessionId}?view=log` as never)}
            />
          ) : (
            <QuestLog data={loaded.log} onChanged={() => load(sessionId)} />
          )}
          <YStack px={11} mt={24} gap={8}>
            {loaded.log.session.outing === "run" ? (
              <CooperLine sessionId={sessionId} reload={loaded} />
            ) : null}
            <HealthExportLine sessionUuid={loaded.log.session.uuid} reload={loaded} />
            <HandActions
              session={loaded.log.session}
              onCorrect={() => setSheet("entry")}
              onDistance={() => setSheet("distance")}
              onDropDistance={() => confirmDropDistance(sessionId, () => load(sessionId))}
            />
            {/* An outline AppButton like every other secondary action. The red stays on the edge as
              the raw colour (the Journal theme folds `error` into its inks); the label stays
              bone, in the family's face. */}
            <AppButton
              testID="journal-forget-session"
              variant="outline"
              borderColor={rawColors.error as never}
              onPress={() =>
                confirmForget(sessionId, () => setForgotten(true), {
                  byHand: loaded.log.session.byHand === "session",
                })
              }
            >
              {t("journal.forget")}
            </AppButton>
          </YStack>
        </ScrollView>
      </KeyboardAvoidingView>
      {pastHero ? (
        <View style={{ position: "absolute", top: insets.top + 11, left: 11 }}>
          <NBackButton
            testID="journal-fixed-back"
            onPress={goBack}
            label={t("common.go_back")}
            veiled
          />
        </View>
      ) : null}
      <NStatusScrim />
      {dialog}
      <PastSessionSheet
        open={sheet !== null}
        mode={sheet === "distance" ? "distance" : "entry"}
        target={sheet === null ? null : targetOf(loaded.log.session)}
        onClose={() => setSheet(null)}
        onSaved={() => load(sessionId).catch((e) => reportError("journal.detail", e))}
      />
    </YStack>
  );
}

/**
 * What a typed row can do besides go: a session written down is corrected; an outing nothing
 * witnessed gets a distance, and a typed one is corrected or taken back. A measured one offers none.
 */
function HandActions({
  session,
  onCorrect,
  onDistance,
  onDropDistance,
}: {
  session: CompletedSession;
  onCorrect: () => void;
  onDistance: () => void;
  onDropDistance: () => void;
}) {
  const { t } = useTranslation();
  if (session.byHand === "session") {
    // Past the window the writer refuses any correction, so none is offered; forgetting still is.
    if (!withinHandWindow(session.performedAt, new Date())) return null;
    return (
      <AppButton testID="journal-correct" variant="outline" onPress={onCorrect}>
        {t("journal.correct")}
      </AppButton>
    );
  }
  // Only an outing with no trace: a measured distance is not the hero's to type over.
  if (!takesHandDistance(session)) return null;
  if (session.byHand !== "distance") {
    return (
      <AppButton testID="journal-add-distance" variant="outline" onPress={onDistance}>
        {t("session.add_distance")}
      </AppButton>
    );
  }
  return (
    <>
      <AppButton testID="journal-correct-distance" variant="outline" onPress={onDistance}>
        {t("journal.correct_distance")}
      </AppButton>
      <AppButton
        testID="journal-drop-distance"
        variant="outline"
        borderColor={rawColors.error as never}
        onPress={onDropDistance}
      >
        {t("past_session.drop_distance")}
      </AppButton>
    </>
  );
}
