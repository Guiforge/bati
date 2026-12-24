import { useRouter } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable } from "react-native";
import Svg, { Line, Path, Text as SvgText } from "react-native-svg";
import { Theme, XStack, YStack } from "tamagui";
import { ImageViewer } from "@/components/common/ImageViewer";
import { Target } from "@/components/icons";
import { shortDate } from "@/components/journal/journalFormat";
import { NBlock, NImage, NMuted, NNum, NSeg, NText } from "@/components/journal/nocturne";
import { Legend, Stroke } from "@/components/journal/stats/Legend";
import { getDateTimeFormat } from "@/constants/dateFormatters";
import { rawColors } from "@/constants/rawColors";
import { chartWindow, type MovementUnit } from "@/db/movementSheet";
import type { SessionBestPoint } from "@/db/personalRecords";
import { SEASON_DAYS } from "@/db/progress";
import { formatTargetValue, perSideLabel } from "@/db/targets";
import { useSettingsStore } from "@/stores/settings";

const HEIGHT = 150;
const LEFT = 30;
const PAD = 8;
const RANGES = { "3m": SEASON_DAYS, "1y": 365, all: null } as const;
type Range = keyof typeof RANGES;

/** The round step that puts about two gridlines under `top`. */
function gridStep(top: number): number {
  const rough = top / 3;
  const power = 10 ** Math.floor(Math.log10(rough));
  return power * ([1, 2, 5].find((m) => m * power >= rough) ?? 10);
}

/** A hold's axis reads as a clock, under a minute too. */
const axisLabel = (value: number, hold: boolean) =>
  hold ? `${Math.floor(value / 60)}:${String(value % 60).padStart(2, "0")}` : `${value}`;

/**
 * One dot per session, the record's staircase over them. A dot is far too small to be a target, so
 * the whole plot takes the press and answers with the nearest one.
 */
function Chart({
  view,
  record,
  hold,
  label,
  picked,
  onPick,
}: {
  view: ReturnType<typeof chartWindow>;
  /** Null on an outing: no staircase. */
  record: number | null;
  /** Holds: the axis reads as a clock. */
  hold: boolean;
  label: string;
  picked: SessionBestPoint | null;
  onPick: (point: SessionBestPoint) => void;
}) {
  const [width, setWidth] = useState(0);
  const top = Math.max(1, record ?? 0, ...view.dots.map((p) => p.best)) * 1.15;
  const left = hold ? 36 : LEFT;
  const from = view.from.getTime();
  const span = view.to.getTime() - from;
  const x = (at: Date) =>
    span > 0 ? left + ((at.getTime() - from) / span) * (width - left - PAD) : width - PAD;
  const y = (v: number) => HEIGHT - PAD - (v / top) * (HEIGHT - 2 * PAD);
  const step = gridStep(top);
  const stairs = view.rises.reduce(
    (path, p) => `${path} H${x(p.at).toFixed(1)} V${y(p.best).toFixed(1)}`,
    `M${left} ${y(view.standing).toFixed(1)}`,
  );

  // A screen reader cannot aim at a dot: it steps through them, newest first.
  const move = (by: number) => {
    const at = view.dots.findIndex((p) => p.sessionId === picked?.sessionId);
    const next = view.dots[at < 0 ? view.dots.length - 1 : at + by];
    if (next) onPick(next);
  };

  return (
    <Pressable
      testID="movement-chart"
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
      onAccessibilityAction={(e) => move(e.nativeEvent.actionName === "increment" ? 1 : -1)}
      onLayout={(e) => setWidth(Math.round(e.nativeEvent.layout.width))}
      onPress={(e) => {
        const { locationX, locationY } = e.nativeEvent;
        const distance = (p: SessionBestPoint) =>
          Math.hypot(x(p.at) - locationX, y(p.best) - locationY);
        const [nearest] = [...view.dots].sort((a, b) => distance(a) - distance(b));
        if (nearest) onPick(nearest);
      }}
      style={{ height: HEIGHT }}
    >
      {width > 0 ? (
        // No touches of its own, so `locationX` is measured from the plot.
        <YStack pointerEvents="none">
          <Svg width={width} height={HEIGHT}>
            {[step, 2 * step]
              .filter((g) => g < top)
              .flatMap((g) => [
                <Line
                  key={`l${g}`}
                  x1={left}
                  x2={width - PAD}
                  y1={y(g)}
                  y2={y(g)}
                  stroke={rawColors.ink800}
                />,
                <SvgText
                  key={`t${g}`}
                  x={left - 8}
                  y={y(g) + 4}
                  fill={rawColors.textSecondary}
                  fontSize={11}
                  textAnchor="end"
                >
                  {axisLabel(g, hold)}
                </SvgText>,
              ])}
            {record === null ? null : (
              <Path
                d={`${stairs} H${width - PAD}`}
                fill="none"
                stroke={rawColors.resourceGold}
                strokeWidth={2.5}
              />
            )}
            <Path
              d={view.dots
                .map((p) => `M${x(p.at).toFixed(1)} ${y(p.best).toFixed(1)}h0.01`)
                .join(" ")}
              stroke={rawColors.chartDone}
              strokeWidth={view.dots.length > 60 ? 4 : 7}
              strokeLinecap="round"
            />
          </Svg>
        </YStack>
      ) : null}
    </Pressable>
  );
}

/** One movement in one unit, and how its figures are said. */
type Sheet = {
  unit: MovementUnit;
  /** A one-sided movement's figures are one side's, and say so. */
  perSide: boolean;
  /** How long a walk lasted is not a record anyone holds: dots and sessions, no gold. */
  outing: boolean;
};

function useSay({ unit, perSide }: Sheet) {
  const language = useSettingsStore((s) => s.language);
  const now = new Date();
  const say = (value: number) => formatTargetValue({ type: unit.type, value }, language);
  return {
    language,
    say,
    sided: (text: string) => perSideLabel(text, perSide, language),
    date: (at: Date) => shortDate(language, at, now),
  };
}

/** The art, which a tap enlarges, and the record beside it. */
function HeaderBlock({
  sheet,
  name,
  image,
}: {
  sheet: Sheet;
  name: string;
  image?: number | { uri: string };
}) {
  const { t } = useTranslation();
  const { say, sided } = useSay(sheet);
  const [zoom, setZoom] = useState(false);
  const { unit, outing } = sheet;
  if (image === undefined && outing) return null;
  const since = [
    unit.start === null ? null : t("exercises.sheet_start", { value: say(unit.start) }),
    unit.recent === null ? null : t("exercises.sheet_recent", { value: say(unit.recent) }),
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <NBlock>
      <XStack items="center" justify={outing ? "center" : undefined} gap={11}>
        {image === undefined ? null : (
          <>
            <YStack
              onPress={() => setZoom(true)}
              accessibilityRole="imagebutton"
              accessibilityLabel={t("exercises.sheet_zoom", { name })}
              opacity="press:0.8"
            >
              <NImage source={image} size={88} />
            </YStack>
            <ImageViewer source={image} name={name} visible={zoom} onClose={() => setZoom(false)} />
          </>
        )}
        {outing ? null : (
          <YStack flex={1} minW={0} accessible>
            <XStack items="baseline" flexWrap="wrap" columnGap={6}>
              <NNum testID="movement-record" fontSize={40} lineHeight="46px" color="resourceGold">
                {say(unit.record)}
              </NNum>
              <NMuted>
                {sided(
                  unit.type === "time"
                    ? t("exercises.sheet_record_time")
                    : t("exercises.sheet_record_reps", { count: unit.record }),
                )}
              </NMuted>
            </XStack>
            {since ? <NMuted testID="movement-since">{since}</NMuted> : null}
          </YStack>
        )}
      </XStack>
    </NBlock>
  );
}

/** Held, matched, or only set once, and when it was last done. */
function StandingBlock({ sheet }: { sheet: Sheet }) {
  const { t } = useTranslation();
  const { say, sided, date } = useSay(sheet);
  const { unit } = sheet;
  // "Matched" needs a second time: a record reached once is only a record.
  const again = unit.hits > 1 ? "exercises.sheet_matched" : "exercises.record_label";
  return (
    <NBlock testID="movement-standing">
      <XStack items="center" gap={11} accessible>
        <Target size={26} color="resourceGold" />
        <YStack flex={1} minW={0}>
          <NText fontWeight="500">{t(unit.held ? "exercises.sheet_held" : again)}</NText>
          <NMuted>
            {t(unit.held ? "exercises.sheet_held_sub" : "exercises.sheet_hit_sub", {
              value: sided(say(unit.record)),
              date: date(unit.lastHit),
            })}
          </NMuted>
        </YStack>
      </XStack>
    </NBlock>
  );
}

function ChartBlock({ sheet, name }: { sheet: Sheet; name: string }) {
  const { t } = useTranslation();
  const router = useRouter();
  const { language, say, sided, date } = useSay(sheet);
  const [range, setRange] = useState<Range>("1y");
  const [pickedId, setPickedId] = useState<number | null>(null);
  const { unit, outing } = sheet;
  const month = getDateTimeFormat(language, { month: "short", year: "numeric" });
  const view = chartWindow(unit.points, unit.anchor, RANGES[range]);
  // By id, read from the fresh points: an edited set shows its new value, a deleted one leaves.
  const picked = view.dots.find((p) => p.sessionId === pickedId) ?? null;

  return (
    <NBlock>
      <NSeg
        stretch
        value={range}
        onChange={(value) => {
          setRange(value);
          setPickedId(null);
        }}
        options={[
          { value: "3m", label: t("exercises.range_3m"), testID: "movement-range-3m" },
          { value: "1y", label: t("exercises.range_1y"), testID: "movement-range-1y" },
          { value: "all", label: t("exercises.range_all"), testID: "movement-range-all" },
        ]}
      />
      {outing ? null : (
        <NText mt={8} fontSize={12} lineHeight="17px" style={{ textAlign: "right" }}>
          {t("exercises.chart_record", { value: sided(say(unit.record)) })}
        </NText>
      )}
      <Chart
        view={view}
        record={outing ? null : unit.record}
        hold={unit.type === "time"}
        label={t(outing ? "exercises.chart_a11y_plain" : "exercises.chart_a11y", {
          name,
          record: sided(say(unit.record)),
          n: view.dots.length,
        })}
        picked={picked}
        onPick={(p) => setPickedId(p.sessionId)}
      />
      <XStack justify="space-between" pl={LEFT}>
        <NMuted>{month.format(view.from)}</NMuted>
        <NMuted>{month.format(view.to)}</NMuted>
      </XStack>
      {/* The answer to a press, and the door to that night: it stands before any press, so
          nothing moves under the finger. */}
      <YStack
        testID="movement-picked"
        accessibilityLiveRegion="polite"
        minH={44}
        items="center"
        justify="center"
        onPress={picked ? () => router.push(`/journal/${picked.sessionId}` as never) : undefined}
        accessibilityRole={picked ? "link" : undefined}
        opacity="press:0.8"
      >
        <NText fontSize={13} style={{ textAlign: "center" }}>
          {picked ? `${date(picked.at)} : ${sided(say(picked.best))} ›` : t("exercises.chart_hint")}
        </NText>
      </YStack>
      <XStack justify="center" flexWrap="wrap" gap={14}>
        <Legend label={t("exercises.legend_session")}>
          <YStack width={10} height={10} rounded={5} bg="chartDone" />
        </Legend>
        {outing ? null : (
          <Legend label={t("exercises.legend_record")}>
            <Stroke color={rawColors.resourceGold} />
          </Legend>
        )}
      </XStack>
    </NBlock>
  );
}

/** The last sessions, set by set. */
function SessionsBlock({ sheet }: { sheet: Sheet }) {
  const { t } = useTranslation();
  const router = useRouter();
  const { say, sided, date } = useSay(sheet);
  return (
    <NBlock>
      <XStack justify="space-between" flexWrap="wrap" columnGap={8} mb={4}>
        <NMuted>{t("exercises.last_sessions")}</NMuted>
        <NMuted>{sided(t("exercises.sets"))}</NMuted>
      </XStack>
      {sheet.unit.last.map((session) => (
        <XStack
          key={session.sessionId}
          testID="movement-session"
          onPress={() => router.push(`/journal/${session.sessionId}` as never)}
          accessibilityRole="link"
          items="center"
          content="center"
          justify="space-between"
          flexWrap="wrap"
          columnGap={8}
          minH={44}
          opacity="press:0.8"
        >
          <NText>{date(session.at)}</NText>
          <NNum>{session.sets.map(say).join(" · ")}</NNum>
        </XStack>
      ))}
    </NBlock>
  );
}

/**
 * What the hero has done on one movement in one unit: the record, every session, and the last
 * three set by set. The pieces of the Journal, under its theme.
 */
export function ProgressTrail({
  unit,
  exercise,
  name,
  image,
  outing,
}: {
  unit: MovementUnit;
  exercise: { perSide: boolean };
  name: string;
  /** The two-pose art, on the first sheet only. */
  image?: number | { uri: string };
  outing: boolean;
}) {
  const sheet = { unit, perSide: exercise.perSide, outing };
  return (
    <Theme name="journal">
      <YStack testID={`movement-sheet-${unit.type}`} gap="3">
        <HeaderBlock sheet={sheet} name={name} image={image} />
        {outing ? null : <StandingBlock sheet={sheet} />}
        <ChartBlock sheet={sheet} name={name} />
        <SessionsBlock sheet={sheet} />
      </YStack>
    </Theme>
  );
}
