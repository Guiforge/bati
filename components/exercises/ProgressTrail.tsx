import { useRouter } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable } from "react-native";
import Svg, { Line, Path, Text as SvgText } from "react-native-svg";
import { Theme, XStack, YStack } from "tamagui";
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

/**
 * One dot per session, the record's staircase over them. A dot is far too small to be a target, so
 * the whole plot takes the press and answers with the nearest one.
 */
function Chart({
  view,
  record,
  label,
  onPick,
}: {
  view: ReturnType<typeof chartWindow>;
  record: number;
  label: string;
  onPick: (point: SessionBestPoint) => void;
}) {
  const [width, setWidth] = useState(0);
  const top = record * 1.15;
  const from = view.from.getTime();
  const span = view.to.getTime() - from;
  const x = (at: Date) =>
    span > 0 ? LEFT + ((at.getTime() - from) / span) * (width - LEFT - PAD) : width - PAD;
  const y = (v: number) => HEIGHT - PAD - (v / top) * (HEIGHT - 2 * PAD);
  const step = gridStep(top);
  const stairs = view.rises.reduce(
    (path, p) => `${path} H${x(p.at).toFixed(1)} V${y(p.best).toFixed(1)}`,
    `M${LEFT} ${y(view.standing).toFixed(1)}`,
  );

  return (
    <Pressable
      testID="movement-chart"
      accessibilityRole="image"
      accessibilityLabel={label}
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
                  x1={LEFT}
                  x2={width - PAD}
                  y1={y(g)}
                  y2={y(g)}
                  stroke={rawColors.ink800}
                />,
                <SvgText
                  key={`t${g}`}
                  x={LEFT - 8}
                  y={y(g) + 4}
                  fill={rawColors.textSecondary}
                  fontSize={11}
                  textAnchor="end"
                >
                  {g}
                </SvgText>,
              ])}
            <Path
              d={`${stairs} H${width - PAD}`}
              fill="none"
              stroke={rawColors.resourceGold}
              strokeWidth={2.5}
            />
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

/**
 * What the hero has done on one movement in one unit: the record, every session, and the last
 * three set by set. The pieces of the Journal, under its theme.
 */
export function ProgressTrail({
  unit,
  exercise,
  name,
  image,
  target,
}: {
  unit: MovementUnit;
  exercise: { perSide: boolean };
  name: string;
  image: number | { uri: string };
  /** False on an outing: how long a walk lasted is not a record anyone holds. */
  target: boolean;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const language = useSettingsStore((s) => s.language);
  const [range, setRange] = useState<Range>("1y");
  const [picked, setPicked] = useState<SessionBestPoint | null>(null);
  const now = new Date();

  const say = (value: number) => formatTargetValue({ type: unit.type, value }, language);
  const sided = (text: string) => perSideLabel(text, exercise.perSide, language);
  const date = (at: Date) => shortDate(language, at, now);
  const month = getDateTimeFormat(language, { month: "short", year: "numeric" });
  const view = chartWindow(unit.points, unit.anchor, RANGES[range]);
  const open = (sessionId: number) => router.push(`/journal/${sessionId}` as never);
  const since = [
    unit.start === null ? null : t("exercises.sheet_start", { value: say(unit.start) }),
    unit.recent === null ? null : t("exercises.sheet_recent", { value: say(unit.recent) }),
  ]
    .filter(Boolean)
    .join(" · ");
  const hit = { value: say(unit.record), date: date(unit.lastHit) };
  // "Matched" needs a second time: a record reached once is only a record.
  const standing = unit.held
    ? "exercises.sheet_held"
    : unit.hits > 1
      ? "exercises.sheet_matched"
      : "exercises.record_label";

  return (
    <Theme name="journal">
      <YStack testID={`movement-sheet-${unit.type}`} gap="3">
        <NBlock>
          <XStack items="center" gap={11} accessible>
            <NImage source={image} size={88} />
            <YStack flex={1} minW={0}>
              <XStack items="baseline" flexWrap="wrap" columnGap={6}>
                <NNum testID="movement-record" fontSize={40} lineHeight="46px" color="resourceGold">
                  {say(unit.record)}
                </NNum>
                <NMuted>
                  {sided(
                    t(
                      unit.type === "time"
                        ? "exercises.sheet_record_time"
                        : "exercises.sheet_record_reps",
                    ),
                  )}
                </NMuted>
              </XStack>
              {since ? <NMuted testID="movement-since">{since}</NMuted> : null}
            </YStack>
          </XStack>
        </NBlock>

        {target ? (
          <NBlock testID="movement-standing">
            <XStack items="center" gap={11} accessible>
              <Target size={26} color="resourceGold" />
              <YStack flex={1} minW={0}>
                <NText fontWeight="500">{t(standing)}</NText>
                <NMuted>
                  {t(unit.held ? "exercises.sheet_held_sub" : "exercises.sheet_hit_sub", hit)}
                </NMuted>
              </YStack>
            </XStack>
          </NBlock>
        ) : null}

        <NBlock>
          <NSeg
            stretch
            value={range}
            onChange={(value) => {
              setRange(value);
              setPicked(null);
            }}
            options={[
              { value: "3m", label: t("exercises.range_3m"), testID: "movement-range-3m" },
              { value: "1y", label: t("exercises.range_1y"), testID: "movement-range-1y" },
              { value: "all", label: t("exercises.range_all"), testID: "movement-range-all" },
            ]}
          />
          <NText mt={8} fontSize={12} lineHeight="17px" style={{ textAlign: "right" }}>
            {t("exercises.chart_record", { value: say(unit.record) })}
          </NText>
          <Chart
            view={view}
            record={unit.record}
            label={t("exercises.chart_a11y", {
              name,
              record: say(unit.record),
              n: view.dots.length,
            })}
            onPick={setPicked}
          />
          <XStack justify="space-between" pl={LEFT}>
            <NMuted>{month.format(view.from)}</NMuted>
            <NMuted>{month.format(view.to)}</NMuted>
          </XStack>
          {/* The answer to a press, and the door to that night: it stands before any press, so
              nothing moves under the finger. */}
          <YStack
            testID="movement-picked"
            minH={44}
            items="center"
            justify="center"
            onPress={picked ? () => open(picked.sessionId) : undefined}
            accessibilityRole={picked ? "link" : undefined}
            opacity="press:0.8"
          >
            <NText fontSize={13} style={{ textAlign: "center" }}>
              {picked ? `${date(picked.at)} : ${say(picked.best)} ›` : t("exercises.chart_hint")}
            </NText>
          </YStack>
          <XStack justify="center" flexWrap="wrap" gap={14}>
            <Legend label={t("exercises.legend_session")}>
              <YStack width={10} height={10} rounded={5} bg="chartDone" />
            </Legend>
            <Legend label={t("exercises.legend_record")}>
              <Stroke color={rawColors.resourceGold} />
            </Legend>
          </XStack>
        </NBlock>

        <NBlock>
          <XStack justify="space-between" flexWrap="wrap" columnGap={8}>
            <NMuted>{t("exercises.last_sessions")}</NMuted>
            <NMuted>{sided(t("exercises.sets"))}</NMuted>
          </XStack>
          {unit.last.map((session) => (
            <XStack
              key={session.sessionId}
              testID="movement-session"
              onPress={() => open(session.sessionId)}
              accessibilityRole="link"
              items="center"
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
      </YStack>
    </Theme>
  );
}
