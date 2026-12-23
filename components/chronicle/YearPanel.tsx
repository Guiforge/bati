import type { TFunction } from "i18next";
import { type ReactElement, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { StyleSheet, View } from "react-native";
import { XStack, YStack } from "tamagui";
import { NMuted, NNum, NTitle } from "@/components/journal/nocturne";
import { chronicleStats } from "@/components/share/shareStats";
import { getBossAsset, getExerciseAsset } from "@/constants/assetMap";
import { formatDay } from "@/constants/dateFormatters";
import { formatDistance } from "@/constants/distanceFormat";
import { PATH_BACKDROPS } from "@/constants/pathAssets";
import { PATH_PLACES } from "@/constants/pathMap";
import type { Chronicle, ChronicleFeat } from "@/db/chronicle";
import { bestMonth, type ChronicleExercise, type ChronicleKill } from "@/db/chroniclePanels";
import { pathName } from "@/db/paths";
import type { DistanceUnit } from "@/db/preferences";
import type { Locomotion } from "@/db/schema";
import { TIER_NAMES } from "@/db/village";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import type { AppLanguage } from "@/src/i18n/deviceLanguage";
import { localizedName } from "@/src/i18n/localized";
import { useSettingsStore } from "@/stores/settings";
import { pictureOf, reached } from "./exerciseWords";
import { monthName, monthWords, type Said } from "./monthWords";
import { Panel, PanelImage, type PanelSize } from "./Panel";
import { LEAP_MS, type PanelKind, RISE_MS } from "./panels";
import { Towers } from "./Towers";
import { useSettled } from "./useSettled";
import { VillageImage } from "./VillageImage";
import type { VillagePicture } from "./VillagePictures";

type Props = PanelSize & {
  chronicle: Chronicle;
  t: TFunction;
  language: AppLanguage;
  unit: DistanceUnit;
  onPainted: () => void;
  /** The village at the close of the year, then at its start. */
  village: readonly VillagePicture[];
  /** The month's own words, when the panel stands for one and not for the year. */
  said?: Said;
};

/** The line a chronicle opens a span with: the year's start, or the hero's when they came during it. */
const arrivedInYear = ({ since }: Chronicle) => since.getMonth() > 0 || since.getDate() > 1;

/** The village as the year found it, small in the corner of the one it became. */
function Before({
  chronicle,
  label,
  picture,
  onSettled,
}: Pick<Props, "chronicle"> & {
  label: string;
  picture: VillagePicture;
  onSettled: () => void;
}) {
  return (
    <YStack
      position="absolute"
      l={10}
      b={10}
      bg="bgDark"
      p={2}
      borderWidth={1}
      borderColor="textSecondary"
    >
      <View style={styles.before}>
        <VillageImage
          testID="chronicle-village-before"
          small
          picture={picture}
          tier={chronicle.startTier}
          onSettled={onSettled}
        />
      </View>
      <NMuted color="text" px={4} pt={2} maxFontSizeMultiplier={1.2}>
        {label}
      </NMuted>
    </YStack>
  );
}

function VillagePanel({ chronicle, t, language, onPainted, village, said, ...size }: Props) {
  const { startTier, villageTier, year } = chronicle;
  const grew = startTier !== villageTier;
  const settled = useSettled(grew ? 2 : 1, onPainted);
  const [now, before] = village;
  const arrived = arrivedInYear(chronicle);
  return (
    <Panel
      {...size}
      year={year}
      caption={t(grew ? "chronicle.panels.village_caption" : "chronicle.panels.village_same")}
      title={TIER_NAMES[villageTier][language]}
      sub={
        grew
          ? t(
              arrived
                ? "chronicle.panels.village_since_arrival"
                : "chronicle.panels.village_since_january",
              { from: TIER_NAMES[startTier][language], to: TIER_NAMES[villageTier][language] },
            )
          : undefined
      }
      {...said}
    >
      <VillageImage
        testID="chronicle-village"
        picture={now}
        tier={villageTier}
        onSettled={settled}
      />
      {grew ? (
        <Before
          chronicle={chronicle}
          label={
            said?.before ?? t(arrived ? "chronicle.panels.arrival" : "chronicle.panels.january")
          }
          picture={before}
          onSettled={settled}
        />
      ) : null}
    </Panel>
  );
}

function MonthsPanel({
  chronicle,
  t,
  language,
  unit,
  onPainted,
  village: _,
  said,
  ...size
}: Props) {
  const reducedMotion = useReducedMotion();
  // Sent once the towers stand: a capture on the way up would have half of them.
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, as the panel mounts
  useEffect(() => {
    const built = setTimeout(onPainted, reducedMotion ? 0 : RISE_MS + LEAP_MS);
    return () => clearTimeout(built);
  }, []);
  const [art, setArt] = useState(0);
  const best = bestMonth(chronicle.months);
  const [sessions] = chronicleStats(chronicle, t, language, unit);
  return (
    <Panel
      {...size}
      year={chronicle.year}
      caption={t("chronicle.panels.months_caption")}
      title={`${sessions?.value} ${sessions?.label}`}
      sub={
        best
          ? t("chronicle.panels.months_best", {
              month: monthName(language, best.start),
              sessions: best.sessions,
            })
          : undefined
      }
      {...said}
    >
      <View style={StyleSheet.absoluteFill} onLayout={(e) => setArt(e.nativeEvent.layout.height)}>
        {art > 0 ? <Towers months={chronicle.months} width={size.width} height={art} /> : null}
      </View>
    </Panel>
  );
}

function ExercisePanel(props: Props & { exercise: ChronicleExercise }) {
  const { chronicle, exercise, t, language, onPainted, width, height, said } = props;
  const picture = pictureOf(exercise);
  const settled = useSettled(picture ? 1 : 0, onPainted);
  const figure = reached(exercise, language);
  return (
    <Panel
      width={width}
      height={height}
      year={chronicle.year}
      caption={t("chronicle.panels.exercise_caption")}
      title={localizedName(exercise.exercise, language)}
      figure={picture ? figure : undefined}
      sub={t("chronicle.panels.exercise_sub")}
      {...said}
    >
      {picture ? (
        <PanelImage source={picture} contentFit="contain" onSettled={settled} />
      ) : (
        <YStack flex={1} items="center" justify="center" px={17}>
          <NNum
            fontSize={34}
            lineHeight="44px"
            color="resourceGold"
            style={{ textAlign: "center" }}
          >
            {figure}
          </NNum>
        </YStack>
      )}
    </Panel>
  );
}

const PORTRAITS = 6;

/** Two by two, the first one alone on its row when they are odd. */
function rowsOf(kills: readonly ChronicleKill[]): ChronicleKill[][] {
  const odd = kills.length % 2;
  const rows = odd ? [kills.slice(0, 1)] : [];
  for (let i = odd; i < kills.length; i += 2) rows.push(kills.slice(i, i + 2));
  return rows;
}

function Tag({ label }: { label: string }) {
  return (
    <YStack
      bg="bgDark"
      borderWidth={1}
      borderColor="borderStrong"
      rounded={3}
      px={6}
      py={2}
      shrink={1}
    >
      <NTitle
        fontSize={14}
        lineHeight="18px"
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.7}
      >
        {label}
      </NTitle>
    </YStack>
  );
}

function BossesPanel({ chronicle, t, language, onPainted, said, ...size }: Props) {
  const { bosses, kills, year } = chronicle;
  const shown = kills.slice(0, PORTRAITS);
  const more = kills.length - shown.length;
  const settled = useSettled(shown.length, onPainted);
  return (
    <Panel
      width={size.width}
      height={size.height}
      year={year}
      caption={t("chronicle.panels.bosses_caption")}
      title={`${bosses} ${t("chronicle.bosses", { count: bosses })}`}
      sub={t(
        kills.length === 1
          ? "chronicle.panels.bosses_sub_one_boss"
          : "chronicle.panels.bosses_sub_several",
      )}
      {...said}
    >
      <YStack flex={1} gap={4}>
        {rowsOf(shown).map((row) => (
          <XStack key={row[0]?.adventureId} flex={1} gap={4}>
            {row.map((kill) => (
              <View key={kill.adventureId} style={styles.portrait}>
                <PanelImage
                  testID="chronicle-boss"
                  source={getBossAsset(kill.imagePath ?? "", 0, "defeated")}
                  contentPosition="center"
                  onSettled={settled}
                />
                <XStack position="absolute" l={6} r={6} b={6} gap={4}>
                  <Tag
                    label={`${kill.title[language] || kill.title.en}${kill.times > 1 ? ` ×${kill.times}` : ""}`}
                  />
                  {more > 0 && kill === shown.at(-1) ? <Tag label={`+${more}`} /> : null}
                </XStack>
              </View>
            ))}
          </XStack>
        ))}
      </YStack>
    </Panel>
  );
}

const ROAD: Record<Locomotion, string> = {
  walk: "wardens_walk",
  run: "messengers_run",
  ride: "outriders_ride",
};

/** What the feat's panel shows and says, whichever of the two it is. */
function featWords(feat: ChronicleFeat, { t, language, unit }: Props) {
  if (feat.kind === "path") {
    const place = PATH_PLACES[feat.root.enName];
    return {
      caption: t("chronicle.panels.path_caption"),
      picture: place ? PATH_BACKDROPS[place.key] : getExerciseAsset(feat.summit.imagePath ?? ""),
      title: pathName(feat.summit.enName, language) ?? localizedName(feat.summit, language),
      sub: t("chronicle.panels.path_sub"),
    };
  }
  return {
    caption: t("chronicle.panels.outing_caption"),
    picture: getExerciseAsset(ROAD[feat.outing]),
    title: formatDistance(feat.metres, unit, language),
    sub: t("chronicle.panels.outing_sub", {
      date: formatDay(language, feat.at, { month: "long", day: "numeric" }),
    }),
  };
}

function FeatPanel(props: Props & { feat: ChronicleFeat }) {
  const { chronicle, feat, onPainted, width, height, said } = props;
  const settled = useSettled(1, onPainted);
  const { picture, ...words } = featWords(feat, props);
  return (
    <Panel width={width} height={height} year={chronicle.year} {...words} {...said}>
      <PanelImage source={picture} contentPosition="top" onSettled={settled} />
    </Panel>
  );
}

/** One of the year's panels, or the month's only one. The final picture is `ChronicleCard`, and its own screen's business. */
export function YearPanel({
  kind,
  month = false,
  ...props
}: Omit<Props, "t" | "language" | "unit" | "said"> & {
  kind: Exclude<PanelKind, "final">;
  /** The chronicle is a month's: the panel says it. */
  month?: boolean;
}): ReactElement | null {
  const { t } = useTranslation();
  const language = useSettingsStore((s) => s.language);
  const unit = useSettingsStore((s) => s.distanceUnit);
  const said = month ? monthWords(props.chronicle, kind, { t, language, unit }) : undefined;
  const all = { ...props, t, language, unit, said };
  const { exercise, feat } = props.chronicle;
  if (kind === "village") return <VillagePanel {...all} />;
  if (kind === "months") return <MonthsPanel {...all} />;
  if (kind === "bosses") return <BossesPanel {...all} />;
  if (kind === "exercise") return exercise && <ExercisePanel {...all} exercise={exercise} />;
  return feat && <FeatPanel {...all} feat={feat} />;
}

const styles = StyleSheet.create({
  before: { width: 112, height: 84, overflow: "hidden" },
  portrait: { flex: 1, overflow: "hidden" },
});
