import { LegendList } from "@legendapp/list/react-native";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import type { TFunction } from "i18next";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, RefreshControl, ScrollView } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { getTokenValue, XStack, YStack } from "tamagui";
import { Skeleton } from "@/components/common/Skeleton";
import { Plus, Scroll } from "@/components/icons";
import { KindFilter } from "@/components/journal/KindFilter";
import { NMuted, NSeg, NText, NTitle } from "@/components/journal/nocturne";
import { PastSessionSheet } from "@/components/journal/PastSessionSheet";
import { dayFromLink } from "@/components/journal/pastSessionForm";
import { type JournalEntry, SessionCard } from "@/components/journal/SessionCard";
import { Charts } from "@/components/journal/stats/Charts";
import { SummaryView } from "@/components/journal/stats/SummaryView";
import {
  type JournalStats,
  type Kind,
  useJournalStats,
} from "@/components/journal/stats/useJournalStats";
import { getQuestThumb } from "@/constants/assetMap";
import { MAP_ATTRIBUTION } from "@/constants/mapStyle";
import { rawColors } from "@/constants/rawColors";
import {
  type HistoryKind,
  historyKinds,
  listCompletedSessions,
  type StoredRecord,
} from "@/db/completed";
import { dayKey } from "@/db/dates";
import { listExercises } from "@/db/exercises";
import { previewPathsFor } from "@/db/gps";
import { loadHandContext } from "@/db/handEntries";
import { getJournalVersion } from "@/db/journal";
import { listQuestTemplates } from "@/db/quests";
import { photoSummaries } from "@/db/sessionPhotos";
import { localizedName, localizedTitle } from "@/src/i18n/localized";
import { consumePastSessionLink } from "@/src/pastSessionLink";
import { reportError } from "@/src/reportError";
import { useSessionStore } from "@/stores/session";
import { useSettingsStore } from "@/stores/settings";

type TabType = "summary" | "stats" | "history";

const KINDS: readonly HistoryKind[] = ["all", "session", "run", "walk", "ride"];

// Hoisted so the list doesn't get a fresh function identity on every parent render.
const journalKey = (entry: JournalEntry) => String(entry.id);
/** Sessions read per page of history. */
const HISTORY_PAGE = 100;
const ListGap = () => <YStack height={8} />;

/** Reserves the flame line and the first cards, so the swap to real content does not shuffle. */
const StatsSkeleton = () => (
  <YStack px="5" gap={6}>
    <Skeleton height={44} bg="surface2" />
    <Skeleton height={76} bg="surface2" />
    {[0, 1, 2, 3].map((i) => (
      <Skeleton key={i} height={60} bg="surface2" />
    ))}
    <Skeleton height={70} bg="surface2" />
  </YStack>
);

/**
 * What the badge says it broke, or nothing.
 *
 * A movement's record is named by the movement, because "Wall Push-Up" is what the hero wants to
 * beat next time; a session record is named by its own word. Only the first is shown: the chip
 * shares a row with the quest's title, and a session that set three records is a session whose
 * title would disappear to say so.
 *
 * Null when the row predates `0051` and kept no detail, which is what the plain "PR" is for.
 */
function recordLabel(
  records: readonly StoredRecord[],
  names: ReadonlyMap<number, string>,
  t: TFunction,
): string | null {
  // A movement first: a first session also sets "longest", and the badge said so instead of naming
  // the push-ups it had just beaten.
  const first = records.find((record) => record.e != null) ?? records[0];
  if (!first) return null;
  if (first.e != null) return names.get(first.e) ?? null;
  return t(`journal.record_${first.t}`, { defaultValue: "" }) || null;
}

/**
 * The first row of History: writes a session down. A quiet row, 44 dp, in the voice of the empty
 * state, so the Journal's header and its Stats keep the shape they had.
 */
function AddPastRow({ onPress }: { onPress: () => void }) {
  const { t } = useTranslation();
  return (
    <Pressable
      testID="journal-add-past"
      accessibilityRole="button"
      onPress={onPress}
      style={{ minHeight: 44, flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 8 }}
    >
      <Plus size={18} color="textSecondary" />
      <NMuted fontSize={14} lineHeight="20px">
        {t("past_session.add_row")}
      </NMuted>
    </Pressable>
  );
}

/** The summary or the charts, once read. */
function Page({
  tab,
  stats,
  onSeeAll,
}: {
  tab: "summary" | "stats";
  stats: JournalStats | null;
  onSeeAll: (kind: Kind) => void;
}) {
  if (!stats) return <StatsSkeleton />;
  return tab === "summary" ? (
    <SummaryView stats={stats} />
  ) : (
    <Charts stats={stats} onSeeAll={onSeeAll} />
  );
}

/**
 * The Journal: a three-segment switch and the page under it.
 *
 * Redrawn on 2026-09-15 (design project "Journal Bati", option 3c: Nocturne's structure, Bati's
 * colours). The header is a word
 * and a pill, where it used to be a 32 px title, a subtitle and two framed buttons before the first
 * number. The summary is `SummaryView`, the stats are `Charts`; History keeps its list.
 */
export default function JournalScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const language = useSettingsStore((s) => s.language);

  const [history, setHistory] = useState<JournalEntry[]>([]);
  const [historyLoaded, setHistoryLoaded] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [kind, setKind] = useState<HistoryKind>("all");
  const [held, setHeld] = useState<readonly HistoryKind[]>([]);
  /** The kind on screen now: a page read for another one is dropped when it lands. */
  const wantedKind = useRef<HistoryKind>("all");
  const loadingMore = useRef(false);
  /** The Journal version and language the list was last read under. */
  const shownVersion = useRef<string | null>(null);
  const [activeTab, setActiveTab] = useState<TabType>("summary");
  const [sheet, setSheet] = useState<{ open: boolean; day?: string }>({ open: false });
  const { add, day: dayParam } = useLocalSearchParams<{ add?: string; day?: string }>();
  const { stats, reload: reloadStats } = useJournalStats();

  const pickKind = useCallback((next: HistoryKind) => {
    if (wantedKind.current === next) return;
    wantedKind.current = next;
    setKind(next);
    // Another list: what was scrolled through belongs to the last one.
    setHistory([]);
    setHistoryLoaded(false);
  }, []);

  /** One page of history, ready to draw. */
  const readPage = useCallback(
    async (offset: number, limit = HISTORY_PAGE): Promise<JournalEntry[]> => {
      // `listExercises` is promise-cached, so the catalogue is free after the first read anywhere
      // in the app. It is here to name the movement a record belongs to, which is the difference
      // between a badge that says "PR" and one that says "Wall Push-Up".
      const [sessions, quests, exercises] = await Promise.all([
        listCompletedSessions(limit, offset, kind),
        listQuestTemplates(),
        listExercises(),
      ]);
      const exerciseNames = new Map(exercises.map((e) => [e.id, localizedName(e, language)]));

      // One read for the page's runs, not one per row. Only the outings are asked for: every
      // workout in the journal has no points, and `previewPathsFor` would scan for them.
      const traces = await previewPathsFor(
        sessions.flatMap((s) => (s.outing !== null && s.uuid ? [s.uuid] : [])),
      );

      // One count per page for the photos too; each card reads its own first image on mount.
      const photos = await photoSummaries(sessions.flatMap((s) => (s.uuid ? [s.uuid] : [])));
      const questMap = new Map(quests.map((q) => [q.id, q]));

      return sessions.map((s) => {
        const quest = s.questId ? questMap.get(s.questId) : null;
        return {
          id: s.id,
          // A deleted quest is not the hero's mistake, so it is never "not found" here.
          questTitle: quest ? localizedTitle(quest, language) : t("journal.own_quest"),
          cover: getQuestThumb(quest?.imagePath),
          performedAt: s.performedAt,
          durationSeconds: s.durationSeconds,
          xpEarned: s.xpEarned,
          leaguesM: s.leaguesM,
          movingSeconds: s.movingSeconds,
          outing: s.outing,
          uuid: s.uuid,
          byHand: s.byHand,
          label: s.label,
          tracePoints: (s.uuid && traces.get(s.uuid)) || [],
          userLevel: s.userLevel,
          feedback: s.feedback,
          notes: s.notes,
          photoCount: (s.uuid && photos.get(s.uuid)?.count) || 0,
          firstPhotoUuid: (s.uuid && photos.get(s.uuid)?.first) || null,
          hasNewRecords: s.hasNewRecords,
          recordLabel: recordLabel(s.records, exerciseNames, t),
        };
      });
    },
    [kind, language, t],
  );

  /**
   * The list, re-read only when the Journal changed or `force` says so. Everything already scrolled
   * through is read back in one go, so a return from a session keeps the hero's place.
   */
  const loadHistory = useCallback(
    async (force = false) => {
      // No `try ... finally`, which the React Compiler cannot lower: it skipped the whole Journal
      // over it. The catch never rethrows, so the flag comes down on both paths.
      const read = async () => {
        const version = `${await getJournalVersion()}|${language}|${kind}`;
        if (!force && version === shownVersion.current) return;
        const limit = Math.max(history.length, HISTORY_PAGE);
        const [page, kinds] = await Promise.all([readPage(0, limit), historyKinds()]);
        if (wantedKind.current !== kind) return;
        setHeld(kinds);
        // The last run was removed: its filter goes with it.
        if (page.length === 0 && kind !== "all") return pickKind("all");
        shownVersion.current = version;
        setHistory(page);
        setHasMore(page.length === limit);
      };
      await read().catch((error: unknown) => reportError("journal.loadHistory", error));
      setHistoryLoaded(true);
    },
    [history.length, kind, language, pickKind, readPage],
  );

  /**
   * The next page, when the list reaches its end. The history used to stop at the hundredth session,
   * and a veteran could not reach the session a two-year-old record fell in.
   */
  const loadMore = useCallback(async () => {
    if (!hasMore || loadingMore.current) return;
    loadingMore.current = true;
    await readPage(history.length)
      .then((page) => {
        if (wantedKind.current !== kind) return;
        setHistory((previous) => [...previous, ...page]);
        setHasMore(page.length === HISTORY_PAGE);
      })
      .catch((error: unknown) => reportError("journal.loadMoreHistory", error));
    loadingMore.current = false;
  }, [hasMore, history.length, kind, readPage]);

  // Only once History is shown: the tab opens on the summary, and reading a page of sessions it does not
  // draw doubled the JS work of the Journal's first paint (perf audit, 2026-09-15).
  useFocusEffect(
    useCallback(() => {
      if (activeTab !== "history") return;
      loadHistory().catch((e) => reportError("journal.history", e));
    }, [activeTab, loadHistory]),
  );

  const [refreshing, setRefreshing] = useState(false);
  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await Promise.all([loadHistory(true), reloadStats()]);
    setRefreshing(false);
  }, [loadHistory, reloadStats]);

  // "Fait ailleurs ?" on the reminder: History, and the sheet open on the day it names.
  // Ignored while a session is running (it is not in the journal yet, so the overlap refusal could
  // not see it), and the link is cleared either way so a remount does not open it twice. A day
  // already written down opens nothing: the activity keeps the link as its intent, so a remount
  // can hand back the one just saved, and it looks exactly like a second tap.
  useEffect(() => {
    const link = consumePastSessionLink({ add, day: dayParam });
    if (link === null) return;
    router.setParams({ add: undefined, day: undefined });
    const { status } = useSessionStore.getState();
    if (status !== "idle" && status !== "finished") return;
    setActiveTab("history");
    const now = new Date();
    loadHandContext(null, now)
      .then((context) => {
        if (!context.handDays.has(dayKey(dayFromLink(link.day, now)))) {
          setSheet({ open: true, day: link.day });
        }
      })
      .catch((error: unknown) => reportError("journal.pastSessionLink", error));
  }, [add, dayParam, router]);

  const refreshControl = (
    <RefreshControl
      refreshing={refreshing}
      onRefresh={onRefresh}
      tintColor={rawColors.textSecondary}
      colors={[rawColors.resourceGold]}
      progressBackgroundColor={rawColors.surface2}
    />
  );

  const tiles = useSettingsStore((s) => s.mapTilesEnabled);

  const openSession = useCallback((id: number) => router.push(`/journal/${id}` as never), [router]);

  const renderHistoryItem = useCallback(
    ({ item }: { item: JournalEntry }) => <SessionCard entry={item} onPressEntry={openSession} />,
    [openSession],
  );

  return (
    <YStack testID="journal-screen" flex={1} bg="bgDark">
      {/* Quests and Adventures set their title 20 dp in, 20 px, a glyph before it: the tab bar
          moves between the three and a title that shrinks reads as a different app. */}
      <XStack
        pt={insets.top + 12}
        px="5"
        pb="3"
        gap="2"
        items="center"
        justify="space-between"
        // At a large font the switch drops under the title instead of leaving the screen.
        flexWrap="wrap"
      >
        <XStack items="center" gap="2">
          <Scroll testID="journal-title-glyph" size={18} color="text" strokeWidth={2.5} />
          <NTitle fontSize={20} lineHeight="26px">
            {t("journal.title")}
          </NTitle>
        </XStack>
        <NSeg
          value={activeTab}
          onChange={setActiveTab}
          options={[
            { value: "summary", label: t("journal.tab_summary"), testID: "journal-tab-summary" },
            { value: "stats", label: t("journal.tab_stats"), testID: "journal-tab-stats" },
            { value: "history", label: t("journal.tab_history"), testID: "journal-tab-history" },
          ]}
        />
      </XStack>

      {activeTab === "history" ? (
        history.length > 0 ? (
          <LegendList
            data={history}
            renderItem={renderHistoryItem}
            keyExtractor={journalKey}
            ItemSeparatorComponent={ListGap}
            recycleItems
            estimatedItemSize={100}
            refreshControl={refreshControl}
            ListHeaderComponent={
              <>
                <AddPastRow onPress={() => setSheet({ open: true })} />
                {/* Offered once the history holds two kinds. */}
                {held.length > 1 ? (
                  <YStack pb={8}>
                    <KindFilter
                      kinds={KINDS.filter((k) => k === "all" || held.includes(k))}
                      kind={kind}
                      onPick={pickKind}
                      testID="journal-kind"
                    />
                  </YStack>
                ) : null}
              </>
            }
            onEndReached={() => {
              loadMore().catch((e) => reportError("journal.loadMoreHistory", e));
            }}
            onEndReachedThreshold={0.5}
            // ODbL wants the credit wherever the map is shown, and the rows' pictures are a map.
            ListFooterComponent={
              tiles && history.some((entry) => entry.tracePoints.length > 1) ? (
                <NMuted
                  testID="journal-map-attribution"
                  fontSize={10}
                  mt={11}
                  style={{ textAlign: "center" }}
                >
                  {MAP_ATTRIBUTION}
                </NMuted>
              ) : null
            }
            style={{ flex: 1 }}
            contentContainerStyle={{
              paddingHorizontal: getTokenValue("5", "space"),
              paddingBottom: insets.bottom + 20,
            }}
            showsVerticalScrollIndicator={false}
          />
        ) : historyLoaded ? (
          <>
            <YStack px="5">
              <AddPastRow onPress={() => setSheet({ open: true })} />
            </YStack>
            <YStack
              testID="journal-history-empty"
              mx="5"
              mt={17}
              p={17}
              rounded={8}
              borderWidth={1}
              borderStyle="dashed"
              borderColor="glassBorder"
              items="center"
              gap={8}
            >
              <NText fontWeight="500" fontSize={16}>
                {t("journal.history_empty_title")}
              </NText>
              <NMuted fontSize={13} lineHeight="20px" style={{ textAlign: "center" }}>
                {t("journal.history_empty_body")}
              </NMuted>
            </YStack>
          </>
        ) : null
      ) : (
        <ScrollView
          // Each page opens at its top.
          key={activeTab}
          contentContainerStyle={{ paddingBottom: insets.bottom + 20 }}
          showsVerticalScrollIndicator={false}
          refreshControl={refreshControl}
        >
          <Page
            tab={activeTab}
            stats={stats}
            onSeeAll={(practice) => {
              pickKind(practice);
              setActiveTab("history");
            }}
          />
        </ScrollView>
      )}
      <PastSessionSheet
        open={sheet.open}
        day={sheet.day}
        onClose={() => setSheet((prev) => ({ ...prev, open: false }))}
        onSaved={() => {
          loadHistory(true).catch((e) => reportError("journal.history", e));
          reloadStats().catch((e) => reportError("journal.stats", e));
        }}
      />
    </YStack>
  );
}
