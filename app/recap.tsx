// `Map` is MapLibre's map component and shadows the global of the same name; aliased rather than
// ignored, because a file that redefines `Map` is a trap for whoever edits it next.
import {
  Camera,
  GeoJSONSource,
  Layer,
  Map as MapLibreMap,
  type MapProps,
} from "@maplibre/maplibre-react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { ScrollView, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { XStack, YStack } from "tamagui";
import { AppIconButton } from "@/components/common/AppButton";
import { Figure } from "@/components/common/Figure";
import { Skeleton } from "@/components/common/Skeleton";
import { Text } from "@/components/common/Text";
import { ChevronLeft } from "@/components/icons";
import { SessionNotebook } from "@/components/journal/SessionNotebook";
import { LeaguesTable } from "@/components/session/LeaguesTable";
import { MapFootnote } from "@/components/session/MapFootnote";
import { MapRecenterButton } from "@/components/session/MapRecenterButton";
import { roadLine } from "@/components/session/roadLine";
import { ShareButton } from "@/components/share/ShareButton";
import { getDateTimeFormat } from "@/constants/dateFormatters";
import {
  formatClock,
  formatDistance,
  formatElevation,
  formatRate,
  formatRateAt,
} from "@/constants/distanceFormat";
import {
  basemapOf,
  LEAGUE_PIP_PAINT,
  ROUTE_GHOST_PAINT,
  TRACE_GLOW_PAINT,
} from "@/constants/mapStyle";
import { viewOf } from "@/constants/outingDisplay";
import { rawColors } from "@/constants/rawColors";
import { displayLocomotion } from "@/db/expeditions";
import { outingSession, pointsOf } from "@/db/gps";
import type { DistanceUnit } from "@/db/preferences";
import { loadConfiguredQuest } from "@/db/questConfig";
import { listQuestTemplates } from "@/db/quests";
import type { Locomotion } from "@/db/schema";
import { getVillageBuildings, type VillageBuilding } from "@/db/village";
import { useRateKind } from "@/hooks/useRateKind";
import { useRouteCandidates } from "@/hooks/useRouteCandidates";
import type { LocationFix } from "@/modules/bati-location";
import {
  type RouteGhostLine,
  type RouteShape,
  routeGhostOf,
  strided,
  toGhostLine,
} from "@/src/gps/route";
import { toTrace } from "@/src/gps/trace";
import { gapsOf } from "@/src/gps/track";
import type { AppLanguage } from "@/src/i18n/deviceLanguage";
import { localizedTitle } from "@/src/i18n/localized";
import { reportError } from "@/src/reportError";
import { useSettingsStore } from "@/stores/settings";

/**
 * What an expedition looks like when it is over: the ground covered, and the three numbers that
 * ground is worth.
 *
 * The map is the screen rather than a panel on it — `bgDark` ground, no border, no card, fading
 * into the page at top and bottom, camera locked to this run's bounds with every gesture off. A
 * recap map you can pan is a map you can pan into the next town, which is where a road map lives.
 * Locked, it is a picture of this outing. See docs/designs/map-immersion.md.
 *
 * Nothing here recomputes anything. The ground is `completed_sessions.leaguesM`, the metres the
 * road was actually paid in; the fixes are folded through `accept` only to draw the line and to
 * time it. Every distance and pace goes through `constants/distanceFormat.ts` — the two rules
 * that keep one run from having two different lengths.
 */

/** Everything this screen knows about one run, read in one pass. */
type Recap = {
  /** The session row, which the share screen is opened with. Null when the uuid names none. */
  sessionId: number | null;
  fixes: LocationFix[];
  /** The quest's name in the hero's language, `null` when the row names no quest. */
  title: string | null;
  performedAt: Date | null;
  /** The reducer's metres, `null` on an outing that measured no ground. */
  leaguesM: number | null;
  /**
   * The reducer's moving seconds, `null` on an outing saved before 0046 — those rows never
   * wrote one, and this screen would rather say nothing than replay a trace to invent it.
   */
  movingSeconds: number | null;
  /** The reducer's metres of climb, `null` before 0052 or when the receiver gave no height. */
  ascentM: number | null;
  /** The tab of "Affichage des sorties" this outing reads; `null` reads as the Walk tab. */
  display: Locomotion | null;
};

const NOTHING: Recap = {
  sessionId: null,
  fixes: [],
  title: null,
  performedAt: null,
  leaguesM: null,
  movingSeconds: null,
  ascentM: null,
  display: null,
};

/** Where the outing began and where it ended, as the map's only two other lit points. */
function endpoints(
  start: [number, number] | null,
  end: [number, number] | null,
): GeoJSON.FeatureCollection<GeoJSON.Point> {
  const pip = (coordinates: [number, number], kind: string): GeoJSON.Feature<GeoJSON.Point> => ({
    type: "Feature",
    properties: { kind },
    geometry: { type: "Point", coordinates },
  });
  return {
    type: "FeatureCollection",
    features: [...(start ? [pip(start, "start")] : []), ...(end ? [pip(end, "end")] : [])],
  };
}

/** MapLibre's own paint type, reached through the prop that consumes it rather than through a
 * direct dependency on `@maplibre/maplibre-gl-style-spec`, which this project does not declare.
 * Same trick, and same reason, as `constants/mapStyle.ts`. */
type MapStyle = Exclude<MapProps["mapStyle"], string>;
type LineColor = NonNullable<
  NonNullable<Extract<MapStyle["layers"][number], { type: "line" }>["paint"]>["line-color"]
>;

/**
 * The colour of the line, which is where this screen stops being a shape and starts being a walk.
 *
 * Two sentences in one expression. A stretch the reducer refused to credit is `muted`, never the
 * bottom of the ramp: standing at a light and grinding up a hill are not the same thing, and the
 * whole of `track.ts` exists to tell them apart. Everything else lands between ember and gold on
 * this run's own scale.
 *
 * `null` is the third sentence, and it is the one that keeps every old outing working: a run with
 * no gradient worth drawing, and every run recorded before the receiver's speed reached the
 * table, gets the flat gold line this map had before any of this existed.
 */
function traceColor(range: [number, number] | null): LineColor {
  if (range === null) return rawColors.resourceGold;
  return [
    "case",
    ["get", "paused"],
    rawColors.muted,
    [
      "interpolate",
      ["linear"],
      ["get", "speed"],
      range[0],
      rawColors.resourceFire,
      range[1],
      rawColors.resourceGold,
    ],
  ];
}

/**
 * What the colours mean, in the two numbers that make them checkable.
 *
 * Without this the ramp is decoration: gold would mean "quicker than the ember end" with nothing
 * saying how much quicker. Both ends go through `formatPace`, so a pace read off the legend and a
 * pace read off the figures below are the same sentence in the same shape.
 *
 * The line's third colour, `muted` where the reducer credited nothing, has no entry here and that
 * is deliberate. A stop has a duration and no length, so it is a twelve pixel dot on a six
 * kilometre loop: a swatch explaining it sat beside the slow end of the ramp and was read as that
 * end's own label, which made the legend say the stop's pace was 8:17 /km. Explaining an
 * invisible thing is not worth mislabelling a visible one. Stops earn a mark on the map before
 * they earn a word under it.
 */
function SpeedLegend({
  range,
  best,
  unit,
  locomotion = null,
}: {
  range: [number, number] | null;
  best: { metres: number; ms: number } | null;
  unit: DistanceUnit;
  /** `undefined` while the row is still being read, which reads as a pace like a mixed quest. */
  locomotion?: Locomotion | null;
}) {
  const { t } = useTranslation();
  const language = useSettingsStore((s) => s.language);
  const rate = useRateKind(locomotion);
  if (range === null && best === null) return null;

  // A speed, as a pace or as itself depending on who travelled. One conversion, in constants/distanceFormat.
  const paceAt = (speed: number) => formatRateAt(speed, unit, language, rate);

  return (
    <YStack gap="2" testID="recap-speed-legend">
      {range === null ? null : (
        <XStack items="center" gap="3">
          <Text testID="recap-pace-slow" fontSize={11} color="textSecondary">
            {paceAt(range[0])}
          </Text>
          <LinearGradient
            colors={[rawColors.resourceFire, rawColors.resourceGold]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={{ flex: 1, height: 4, borderRadius: 2 }}
          />
          <Text testID="recap-pace-fast" fontSize={11} color="textSecondary">
            {paceAt(range[1])}
          </Text>
        </XStack>
      )}
      {/* Whose best, said out loud. "Best league, 4:35 /km" left the reader to guess between
          this outing, this route and a lifetime, and the three answers are different numbers.
          It is the quickest aligned league of the run just finished, on moving time, the row the table
          lights in gold and the map draws from pip to pip. Nothing on this
          screen compares it to the last time the same ground was covered: the route ghost is a
          line with a date, no time. */}
      {best === null ? null : (
        <Text testID="recap-best-league" fontSize={11} color="textSecondary">
          {t("recap.best_league", {
            pace: formatRate(best.metres, best.ms, unit, language, rate),
          })}
        </Text>
      )}
    </YStack>
  );
}

/**
 * The stretches nobody measured, by clock time. Silence when the trace has none; a hole is named
 * rather than left for the hero to wonder why the line stops. No distance is put on it.
 */
function GapLines({ fixes, language }: { fixes: readonly LocationFix[]; language: AppLanguage }) {
  const { t } = useTranslation();
  const clock = (ms: number, second?: "2-digit") =>
    new Date(ms).toLocaleTimeString(language, { hour: "2-digit", minute: "2-digit", second });
  return gapsOf(fixes).map((gap) => {
    // A hole of 40 s inside one minute read "from 21:58 to 21:58": the seconds then.
    const second = clock(gap.from) === clock(gap.to) ? "2-digit" : undefined;
    return (
      <Text key={gap.from} testID="recap-gap" fontSize={12} color="textSecondary">
        {t("recap.gap", { from: clock(gap.from, second), to: clock(gap.to, second) })}
      </Text>
    );
  });
}

/**
 * What the ground was worth, in the two columns the row carries.
 *
 * Nothing here is derived from the fixes. `leaguesM` is what the village was paid, `movingSeconds`
 * is what the XP ceiling was paid, and both were decided once by the reducer at save — summing
 * `distFromPrev` or folding the trace again on this screen is how one walk ends up with two
 * lengths and a pace that belongs to neither.
 */
function Figures({
  leaguesM,
  movingSeconds,
  ascentM,
  unit,
  locomotion,
}: {
  leaguesM: number;
  movingSeconds: number | null;
  ascentM: number | null;
  unit: DistanceUnit;
  locomotion: Locomotion | null;
}) {
  const language = useSettingsStore((s) => s.language);
  const rate = useRateKind(locomotion);
  const { t } = useTranslation();
  return (
    <YStack gap="3">
      <XStack>
        {/* The same three keys the victory screen reads. They were `recap.*` here and
          `session.expedition_*` there, so one value wore "Distance" on one screen and
          "Terrain parcouru" on the next, for the same walk, two taps apart. */}
        <Figure
          testID="recap-distance"
          label={t("session.expedition_ground")}
          value={formatDistance(leaguesM, unit, language)}
        />
        {/* An outing saved before 0046 has metres and no seconds. Two thirds of a row is the honest
          answer there: a clock replayed from the fixes, and a pace divided by it, would be
          printed with the same confidence as the ones that were measured. */}
        {movingSeconds === null ? null : (
          <>
            <Figure
              testID="recap-moving"
              label={t("session.expedition_moving")}
              value={formatClock(movingSeconds * 1000)}
            />
            <Figure
              testID="recap-pace"
              label={t(`session.expedition_${rate}`)}
              value={formatRate(leaguesM, movingSeconds * 1000, unit, language, rate)}
            />
          </>
        )}
      </XStack>
      {/* Its own row: a fourth figure in a third of a row each does not fit a 320dp screen once
          the clock passes the hour. Absent rather than "0 m" on a row that never measured one. */}
      {ascentM === null ? null : (
        <XStack>
          <Figure
            testID="recap-climb"
            label={t("session.expedition_climb")}
            value={formatElevation(ascentM, unit, language)}
          />
        </XStack>
      )}
    </YStack>
  );
}

/**
 * The High Road, as it stands now.
 *
 * The same read the victory screen makes, for the same sentence: leagues are the one currency
 * nothing else in this game earns, and the road is what they raise. A recap that printed
 * distance, moving time and pace and never named either was paying the hero in another app's
 * currency. Null is a quieter screen, never a failed one.
 */
/**
 * What the ground moved, above what the ground was.
 *
 * Gold, because it is a reward and this app has one colour for those. Its own component so the
 * screen keeps one branch fewer: a road that has not loaded draws nothing, and that is this
 * function's business rather than the screen's.
 */
function RoadLine({ road, language }: { road: VillageBuilding | null; language: AppLanguage }) {
  const { t } = useTranslation();
  if (!road) return null;

  return (
    <Text fontSize={14} fontWeight="700" color="resourceGold">
      {roadLine(road, language, t)}
    </Text>
  );
}

/**
 * The camera's stop: the whole trace while framed, nothing once a finger has moved the map, so a
 * re-render cannot snap it back.
 */
function frameStop(framed: boolean, bounds: [number, number, number, number] | null) {
  if (!framed || bounds === null) return {};
  return { bounds, padding: { top: 48, right: 24, bottom: 48, left: 24 }, duration: 500 };
}

function useHighRoad(): VillageBuilding | null {
  const [road, setRoad] = useState<VillageBuilding | null>(null);

  useEffect(() => {
    getVillageBuildings()
      .then((buildings) => setRoad(buildings.find((b) => b.code === "high_road") ?? null))
      .catch((error) => reportError("recap.road", error));
  }, []);

  return road;
}

/** Under today's line, drawn first: a past outing on this route, faint. Nothing when there is none. */
function RouteGhostLayer({ ghost }: { ghost: RouteGhostLine | null }) {
  if (ghost === null) return null;
  return (
    // biome-ignore lint/correctness/useUniqueElementIds: MapLibre source and layer ids are its own style namespace, not DOM ids.
    <GeoJSONSource id="trace-route-ghost" data={ghost.line}>
      {/* biome-ignore lint/correctness/useUniqueElementIds: same MapLibre namespace */}
      <Layer
        id="trace-route-ghost-line"
        type="line"
        layout={{ "line-cap": "round", "line-join": "round" }}
        paint={ROUTE_GHOST_PAINT}
      />
    </GeoJSONSource>
  );
}

/** One plain line naming the date. No time, no pace, no difference, no gold, no "record". */
function RouteGhostLegend({
  shape,
  language,
}: {
  shape: RouteShape | null;
  language: AppLanguage;
}) {
  const { t } = useTranslation();
  if (shape === null) return null;
  return (
    <Text testID="recap-route-ghost-legend" fontSize={11} color="textSecondary">
      {t("recap.route_ghost_legend", {
        date: getDateTimeFormat(language, { dateStyle: "medium" }).format(shape.performedAt),
      })}
    </Text>
  );
}

/**
 * The route ghost: the hero's last outing on the same route, if this tab has it switched on.
 * `before` is this outing's own date, so one opened from the journal shows the outing before it,
 * never a later one; `exclude` keeps it from matching itself.
 */
function useRecapRouteGhost(
  recap: Recap | null,
  drawn: readonly LocationFix[],
  sessionUuid: string | undefined,
) {
  const ghostOn = viewOf(
    useSettingsStore((s) => s.outingDisplay),
    recap?.display ?? "walk",
  ).routeGhost;
  const start = drawn[0] ?? null;
  const from = recap?.performedAt ?? null;
  const wanted = ghostOn && start !== null && from !== null && !!sessionUuid;
  const candidates = useRouteCandidates(
    wanted ? (recap?.display ?? "walk") : null,
    wanted ? start : null,
    wanted ? from.getTime() : null,
    wanted ? (sessionUuid ?? null) : null,
  );
  // ponytail: the recap cannot tell a walk-run (`walkRun` is not stored), so it draws the route
  // ghost on every outing whose tab has it on. Harmless: a line and a date, no time; the walk-run
  // recap already prints its pace. A-04 stores the fact for its intervals and can check it here.
  return candidates ? routeGhostOf(strided(drawn), candidates, "done") : null;
}

export default function ExpeditionRecapScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const { t } = useTranslation();
  const params = useLocalSearchParams<{ session?: string | string[] }>();
  const distanceUnit = useSettingsStore((s) => s.distanceUnit);
  const language = useSettingsStore((s) => s.language);
  // Off unless the hero has said yes. The whole map branch below reads this, and the style it
  // picks is what decides whether this screen touches a network at all.
  const mapTilesEnabled = useSettingsStore((s) => s.mapTilesEnabled);
  const styleId = useSettingsStore((s) => s.mapStyle);

  const sessionUuid = Array.isArray(params.session) ? params.session[0] : params.session;

  // `null` while the read is still on its way. A recap with no fixes is an answer — "this quest
  // never left the walls" — and the two must not render the same thing.
  const [recap, setRecap] = useState<Recap | null>(null);
  const road = useHighRoad();

  const load = useCallback(
    async (uuid: string) => {
      const [fixes, session] = await Promise.all([pointsOf(uuid), outingSession(uuid)]);
      // The same door the journal opens for the same fact, and `listQuestTemplates` is cached:
      // naming the outing costs one query on a cold app and nothing after it.
      const quest =
        session?.questId == null
          ? undefined
          : (await listQuestTemplates()).find((q) => q.id === session.questId);
      // The slots with their movements: the template does not carry the locomotion. A quest the
      // hero deleted since falls back to the stored activity, then to the Walk tab.
      const configured =
        session?.questId == null
          ? null
          : await loadConfiguredQuest(session.questId).catch((error) => {
              reportError("recap.quest", error);
              return null;
            });
      setRecap({
        sessionId: session?.id ?? null,
        fixes,
        title: quest ? localizedTitle(quest, language) : null,
        performedAt: session?.performedAt ?? null,
        leaguesM: session?.leaguesM ?? null,
        movingSeconds: session?.movingSeconds ?? null,
        ascentM: session?.ascentM ?? null,
        // The tab the panel and the goal sheet read: a mixed quest stores no activity, its quest does.
        display: configured ? displayLocomotion(configured.quest) : (session?.outing ?? null),
      });
    },
    [language],
  );

  useEffect(() => {
    if (!sessionUuid) {
      setRecap(NOTHING);
      return;
    }
    load(sessionUuid).catch((e) => {
      reportError("recap.points", e);
      setRecap(NOTHING);
    });
  }, [sessionUuid, load]);

  const fixes = recap?.fixes ?? null;
  // The fold is the line, and nothing else (the GPX folds its own, `exportTrack`). Both figures under the
  // map are columns now: `leaguesM` since 0044, `movingSeconds` since 0046. Replaying the fixes
  // for either was a second answer to a question the reducer had already answered once, and the
  // two part company whenever a flush fails — `stores/expedition.ts` drops a batch of up to
  // thirty fixes on a database error, so the distance still holds them and the replay does not.
  // The pace between a kept distance and a replayed clock is wrong with nothing able to notice.
  const drawn = fixes ?? [];
  const trace = toTrace(drawn);
  /** Whether the camera frames the whole trace. A finger on the map lets go, the button reframes. */
  const [framed, setFramed] = useState(true);

  const ghostShape = useRecapRouteGhost(recap, drawn, sessionUuid);
  const ghost = toGhostLine(ghostShape);

  // The refused style has no vector source and no `glyphs`, so MapLibre has nothing to fetch:
  // the trace is drawn on the app's own ground and that is the whole picture. See
  // constants/mapStyle.ts.
  const basemap = basemapOf(mapTilesEnabled, styleId);

  // Neither line belongs under a screen that never drew a map: there is no credit to give and
  // nothing to switch on.
  const footnote = trace.bounds === null ? null : <MapFootnote />;

  const header = (
    <XStack items="center" gap="3" px="5" pt={insets.top + 12} pb="3">
      <AppIconButton
        onPress={() => router.back()}
        accessibilityRole="button"
        accessibilityLabel={t("common.go_back")}
      >
        <ChevronLeft size={22} color="text" strokeWidth={2.5} />
      </AppIconButton>
      {/* Which outing, and when. Two runs reached from the journal opened two identical cards
          titled "The ground covered", which is the name of the screen rather than of the walk.
          The generic title stays as the fallback for a session whose row names no quest. */}
      <YStack flex={1} gap="1">
        {recap === null ? (
          <Skeleton height={18} width="60%" bg="surface" />
        ) : (
          <>
            <Text
              fontFamily="heading"
              fontWeight="700"
              fontSize={20}
              color="text"
              // Two lines: "La Parole Doit Passer" lost its last words to the share button at 130 %.
              numberOfLines={2}
            >
              {recap.title ?? t("recap.title")}
            </Text>
            {recap.performedAt ? (
              <Text
                testID="recap-date"
                fontSize={12}
                color="textSecondary"
                // Two lines, like the title: at 130 % the hour was cut to "20 oct. 2026, 2…".
                numberOfLines={2}
              >
                {getDateTimeFormat(language, {
                  dateStyle: "medium",
                  timeStyle: "short",
                }).format(recap.performedAt)}
              </Text>
            ) : null}
          </>
        )}
      </YStack>
      {/* Words, not a bare icon: a lone glyph in a corner was the button nobody found. The share
          screen holds the picture and the GPX both, so this is the only door out of the recap. */}
      {recap?.sessionId != null && fixes && fixes.length > 0 ? (
        <ShareButton testID="recap-export" sessionId={recap.sessionId} />
      ) : null}
    </XStack>
  );

  return (
    // `bgDark` and not `background`: the theme background is translucent over the app's city
    // illustration, and the map's ground is opaque `bgDark`. Painting the page in anything else
    // draws exactly the rectangle edge this whole design exists to remove.
    <YStack testID="expedition-recap-screen" flex={1} bg="bgDark">
      {header}

      <YStack flex={1}>
        {recap === null ? (
          // The map's place, held open. "Chargement…" in the middle of the page is a sentence
          // where a picture is about to be, and it reads as a verdict on the walk when the read
          // then comes back empty.
          <YStack testID="recap-loading" flex={1} px="5" justify="center">
            <Skeleton height={260} radius={16} bg="surface" />
          </YStack>
        ) : trace.bounds === null ? (
          // No fixes, which is every strength quest ever logged. An empty basemap centred on
          // nowhere is worse than no map: it says the trace was lost when there never was one.
          <YStack flex={1} items="center" justify="center" px="6">
            <Text
              testID="recap-no-trace"
              fontSize={15}
              color="textSecondary"
              style={{ textAlign: "center" }}
            >
              {t("recap.no_trace")}
            </Text>
          </YStack>
        ) : (
          <YStack flex={1} testID="recap-map">
            <MapLibreMap
              style={{ flex: 1 }}
              mapStyle={basemap}
              // The credit is our own line under the map, in the app's type — which is exactly
              // what OpenFreeMap asks of a client that switches its widget off.
              attribution={false}
              logo={false}
              compass={false}
              touchRotate={false}
              touchPitch={false}
              onRegionWillChange={(event) => {
                // Read now: the updater runs later, once the native event is already released.
                const byHand = event.nativeEvent.userInteraction;
                setFramed((was) => was && !byHand);
              }}
            >
              <Camera {...frameStop(framed, trace.bounds)} />

              {/* Under today's line, drawn first. The camera keeps framing today's bounds: the
                  ghost may run off the edge, today is the picture. */}
              <RouteGhostLayer ghost={ghost} />

              {/* The glow reads the unbroken geometry, and the stroke reads the banded one. A
                  wide layer drawn from the bands beads at every join with round caps and notches
                  with flat ones; a 4 px stroke's own caps vanish into its own width. See
                  `Trace.path`. */}
              {/* biome-ignore lint/correctness/useUniqueElementIds: MapLibre source and layer ids
                  are its own style namespace, not DOM ids — a layer finds its source by this
                  exact string. */}
              <GeoJSONSource id="trace-path" data={trace.path}>
                {/* The glow is the same gold at low opacity behind a wide blur, so it needs no
                    colour of its own. Everything else on this map sits between 4% and 15%
                    lightness; the trace is the only lit thing on the screen. */}
                {/* biome-ignore lint/correctness/useUniqueElementIds: same MapLibre namespace */}
                <Layer
                  id="trace-glow"
                  type="line"
                  layout={{ "line-cap": "round", "line-join": "round" }}
                  paint={TRACE_GLOW_PAINT}
                />
              </GeoJSONSource>

              {/* The best league, as a cuff around the line rather than a colour in it. It has to
                  sit under the stroke: painted *into* the ramp it would be gold on gold, since
                  the quickest stretch of a run is usually already at the gold end. Under it, the
                  gradient still reads and the stretch is visibly lit. */}
              {/* biome-ignore lint/correctness/useUniqueElementIds: same MapLibre namespace */}
              <GeoJSONSource id="trace-best" data={trace.bestLine}>
                {/* biome-ignore lint/correctness/useUniqueElementIds: same MapLibre namespace */}
                <Layer
                  id="trace-best-cuff"
                  type="line"
                  layout={{ "line-cap": "round", "line-join": "round" }}
                  paint={{
                    "line-color": rawColors.resourceGold,
                    "line-width": 9,
                    "line-opacity": 0.35,
                  }}
                />
              </GeoJSONSource>

              {/* biome-ignore lint/correctness/useUniqueElementIds: same MapLibre namespace */}
              <GeoJSONSource id="trace" data={trace.line}>
                {/* biome-ignore lint/correctness/useUniqueElementIds: same MapLibre namespace */}
                <Layer
                  id="trace-line"
                  type="line"
                  layout={{ "line-cap": "round", "line-join": "round" }}
                  paint={{ "line-color": traceColor(trace.speedRange), "line-width": 4 }}
                />
              </GeoJSONSource>

              {/* One ring per completed league. Circles and not numbers: the default basemap here
                  is the one with no tiles and no `glyphs`, so a text layer would draw on a map
                  with the tiles on and vanish on the map most heroes actually see. */}
              {/* biome-ignore lint/correctness/useUniqueElementIds: same MapLibre namespace */}
              <GeoJSONSource id="trace-leagues" data={trace.leagues}>
                {/* biome-ignore lint/correctness/useUniqueElementIds: same MapLibre namespace */}
                <Layer id="trace-league-pips" type="circle" paint={LEAGUE_PIP_PAINT} />
              </GeoJSONSource>

              {/* biome-ignore lint/correctness/useUniqueElementIds: same MapLibre namespace */}
              <GeoJSONSource id="trace-ends" data={endpoints(trace.start, trace.end)}>
                {/* biome-ignore lint/correctness/useUniqueElementIds: same MapLibre namespace */}
                <Layer
                  id="trace-pips"
                  type="circle"
                  paint={{
                    "circle-radius": 5,
                    "circle-color": [
                      "match",
                      ["get", "kind"],
                      "start",
                      rawColors.success,
                      rawColors.resourceFire,
                    ],
                    "circle-stroke-width": 2,
                    "circle-stroke-color": rawColors.bgDark,
                  }}
                />
              </GeoJSONSource>
            </MapLibreMap>

            {/* The vignette: the map fades into the page instead of ending at an edge. Two
                gradients rather than a paper texture, which would need a sprite this style
                deliberately does not serve. */}
            <LinearGradient
              colors={[rawColors.bgDark, "transparent"]}
              style={{ position: "absolute", top: 0, left: 0, right: 0, height: 56 }}
              pointerEvents="none"
            />
            <LinearGradient
              colors={["transparent", rawColors.bgDark]}
              style={{ position: "absolute", bottom: 0, left: 0, right: 0, height: 56 }}
              pointerEvents="none"
            />

            <MapRecenterButton
              visible={!framed}
              top={12}
              testID="recap-recenter"
              onPress={() => setFramed(true)}
            />
          </YStack>
        )}
      </YStack>

      {/* Scrolls inside its own block, capped by the window height rather than a percentage so
          nothing measures a conditional parent: a 42-league marathon scrolls here and the map
          above keeps its room. */}
      <ScrollView
        style={{ flexGrow: 0, maxHeight: Math.round(height * 0.45) }}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          paddingHorizontal: 20,
          paddingTop: 8,
          paddingBottom: insets.bottom + 20,
          gap: 16,
        }}
      >
        {/* Silence rather than three zeros. An outing whose service never started has no
            `leaguesM`, and "0 m · 0:00 · —" reads as a verdict on the walk instead of as an
            absence of measurement. */}
        {/* No guard for "this quest never left the walls": a run with no fixes has no ramp and
            no best league, and the legend already draws nothing when it has nothing to say. */}
        <SpeedLegend
          range={trace.speedRange}
          best={trace.bestLeague}
          unit={distanceUnit}
          locomotion={recap?.display}
        />

        <RouteGhostLegend shape={ghostShape} language={language} />

        {/* What the ground moved, above what the ground was.
            This screen used to open on distance, moving time and pace, which is what every other
            running app pays in. Leagues are the one currency nothing else in this game earns, and
            they raise the road out of the village: the word appeared once here, as a unit on a
            pace figure, and the village was not mentioned at all. Same sentence the victory
            screen prints, from the same query, so the two agree on what a walk bought. */}
        <RoadLine road={road} language={language} />

        {recap?.leaguesM ? (
          <Figures
            leaguesM={recap.leaguesM}
            movingSeconds={recap.movingSeconds}
            ascentM={recap.ascentM}
            unit={distanceUnit}
            locomotion={recap.display}
          />
        ) : null}

        {/* The note and photos of this outing, the same notebook as the Journal detail. The whole
            block already scrolls under a height cap, so three photos cannot squeeze the map. */}
        {recap?.sessionId != null ? <SessionNotebook sessionId={recap.sessionId} /> : null}

        <GapLines fixes={drawn} language={language} />

        <LeaguesTable splits={trace.splits} unit={distanceUnit} locomotion={recap?.display} />

        {footnote}
      </ScrollView>
    </YStack>
  );
}
