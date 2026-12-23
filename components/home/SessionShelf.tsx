import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { type ReactNode, useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { ScrollView, useWindowDimensions } from "react-native";
import { getTokens, XStack, YStack } from "tamagui";
import { AppText } from "@/components/common/AppText";
import { ProgressBar } from "@/components/common/ProgressBar";
import { Castle, Check, ChevronRight, Clock, Dumbbell, Play, Sparkles } from "@/components/icons";
import { type ArtSource, getAdventureAsset, getQuestThumb } from "@/constants/assetMap";
import { CONTENT_MAX_WIDTH } from "@/constants/layout";
import { formatDurationEstimate } from "@/db/estimate";
import { homeShelf, type ShelfQuest } from "@/db/homeShelf";
import { type BuildingCode, questType } from "@/db/schema";
import { BUILDING_LABELS } from "@/db/village";
import { useFontScaled } from "@/hooks/useFontScaled";
import { useReloadOnChange } from "@/hooks/useReloadOnChange";
import { localizedTitle } from "@/src/i18n/localized";
import { reportError } from "@/src/reportError";
import { useSettingsStore } from "@/stores/settings";
import { type SmartActionConfig, useSmartAction } from "./useSmartAction";
import { useStartQuest } from "./useStartQuest";

const CARD_HEIGHT = 104;
const GAP = 8;
/** What the next card shows of itself: the cue that the row scrolls. */
const PEEK = 44;

type CardProps = {
  testID: string;
  art: ArtSource;
  /** Why this one, over the title: "Recommended", "Last session". Nothing when there is no reason. */
  kicker?: string;
  title: string;
  /** How long, then its type or why it is put forward. */
  facts: string;
  /** The building it raises: the rule of the game, on the card that applies it. */
  building?: BuildingCode | null;
  /** Steps done, 0 to 100: a programme under way. */
  progress?: number;
  /** The one filled button of the screen: the recommended session's. */
  main?: boolean;
  /** Absent: the card only opens. The play mark is drawn for a tap that starts a session at once. */
  onStart?: () => void;
  onOpen: () => void;
  width: number;
};

/** How long, then why it is put forward, or the building it raises. */
function Facts({
  testID,
  facts,
  raises,
}: {
  testID: string;
  facts: string;
  raises: string | null;
}) {
  // Enlarged, the two no longer fit side by side: the building's name was cut to its first letter.
  const large = useWindowDimensions().fontScale > 1.15;
  const stacked = large && raises !== null;
  return (
    <XStack gap={stacked ? 2 : 8} flexDirection={stacked ? "column" : "row"}>
      <XStack gap={5} {...(raises ? {} : { flex: 1 })}>
        <YStack pt={2}>
          <Clock size={12} color="textSecondary" />
        </YStack>
        {/* Two lines: the reason a session is put forward is the part a cut would take. */}
        <AppText
          {...(raises ? {} : { flex: 1 })}
          fontSize={12}
          lineHeight="16px"
          color="textSecondary"
          numberOfLines={2}
        >
          {facts}
        </AppText>
      </XStack>
      {raises ? (
        <XStack testID={`${testID}-raises`} {...(stacked ? {} : { flex: 1 })} minW={0} gap={4}>
          <YStack pt={1}>
            <Castle size={13} color="resourceGold" />
          </YStack>
          <AppText flex={1} fontSize={12} lineHeight="16px" color="textSecondary" numberOfLines={1}>
            {raises}
          </AppText>
        </XStack>
      ) : null}
    </XStack>
  );
}

/** The card's round button: starts the session, or opens it when it cannot start from here. */
function GoButton({
  testID,
  main,
  title,
  onStart,
  onOpen,
}: { main: boolean } & Pick<CardProps, "testID" | "title" | "onStart" | "onOpen">) {
  const { t } = useTranslation();
  return (
    <YStack
      testID={testID}
      width={48}
      height={48}
      mr="2-5"
      rounded={24}
      items="center"
      justify="center"
      bg={`${main ? "primary" : "surface2"}`}
      borderWidth={1}
      borderColor={`${main ? "primary" : "borderStrong"}`}
      scale="press:0.94"
      onPress={onStart ?? onOpen}
      accessibilityRole="button"
      accessibilityLabel={
        onStart ? t("home.outside_start_a11y", { quest: title }) : t("home.open_a11y", { title })
      }
    >
      {onStart ? (
        <Play size={20} color={`${main ? "onPrimary" : "text"}`} />
      ) : (
        <ChevronRight size={22} color={`${main ? "onPrimary" : "text"}`} />
      )}
    </YStack>
  );
}

/** One session: its picture, its name, how long. The card opens it, the round button starts it. */
function SessionCard({
  testID,
  art,
  kicker,
  title,
  facts,
  building = null,
  progress,
  main = false,
  onStart,
  onOpen,
  width,
}: CardProps) {
  const { t } = useTranslation();
  const language = useSettingsStore((s) => s.language);
  const height = useFontScaled(CARD_HEIGHT);
  const raises = building ? BUILDING_LABELS[building][language] : null;
  return (
    <XStack
      testID={testID}
      width={width}
      height={height}
      bg="surface"
      borderWidth={1.5}
      borderColor={`${main ? "primary" : "borderStrong"}`}
      rounded="3"
      overflow="hidden"
      items="center"
      opacity="press:0.9"
      onPress={onOpen}
      accessibilityRole="button"
      accessibilityLabel={[
        kicker,
        title,
        facts,
        raises ? t("home.raises_a11y", { building: raises }) : null,
      ]
        .filter(Boolean)
        .join(". ")}
    >
      <Image source={art} style={{ width: 84, height: "100%" }} contentFit="cover" />
      <YStack flex={1} minW={0} px="2-5" gap={3} justify="center">
        {kicker ? (
          <AppText
            variant="label"
            fontSize={11}
            fontWeight="700"
            color={`${main ? "primaryText" : "textSecondary"}`}
            numberOfLines={1}
          >
            {kicker}
          </AppText>
        ) : null}
        <AppText
          fontFamily="heading"
          fontSize={17}
          lineHeight="20px"
          fontWeight="700"
          color="text"
          numberOfLines={2}
        >
          {title}
        </AppText>
        {progress === undefined ? (
          <Facts testID={testID} facts={facts} raises={raises} />
        ) : (
          <YStack gap={5}>
            <AppText fontSize={12} color="textSecondary" numberOfLines={1}>
              {facts}
            </AppText>
            <ProgressBar progress={progress} height={4} color="resourceGold" />
          </YStack>
        )}
      </YStack>
      <GoButton
        testID={`${testID}-start`}
        main={main}
        title={title}
        {...(onStart ? { onStart } : {})}
        onOpen={onOpen}
      />
    </XStack>
  );
}

/** The end of the row: a door to a whole gallery. */
function DoorTile({
  testID,
  icon,
  label,
  onPress,
}: {
  testID: string;
  icon: ReactNode;
  label: string;
  onPress: () => void;
}) {
  const height = useFontScaled(CARD_HEIGHT);
  return (
    <YStack
      testID={testID}
      width={112}
      height={height}
      px="2"
      gap="2"
      bg="surface"
      borderWidth={1.5}
      borderColor="borderStrong"
      rounded="3"
      items="center"
      justify="center"
      opacity="press:0.85"
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      {icon}
      <AppText fontSize={13} fontWeight="700" color="text" text="center" numberOfLines={2}>
        {label}
      </AppText>
    </YStack>
  );
}

/** The day's session is behind the hero: said in one card, and the others stay in reach. */
function DoneCard({ config, width }: { config: SmartActionConfig; width: number }) {
  const height = useFontScaled(CARD_HEIGHT);
  return (
    <XStack
      testID="home-done-today"
      width={width}
      height={height}
      px="3"
      gap="3"
      bg="surface"
      borderWidth={1.5}
      borderColor="borderStrong"
      rounded="3"
      items="center"
      accessible
    >
      <Check size={26} color="success" />
      <YStack flex={1} gap={3}>
        <AppText fontFamily="heading" fontSize={17} fontWeight="700" color="text">
          {config.scene?.title}
        </AppText>
        {config.subtext ? (
          <AppText fontSize={12} color="textSecondary" numberOfLines={2}>
            {config.subtext}
          </AppText>
        ) : null}
      </YStack>
    </XStack>
  );
}

/** The one session the app puts forward, or the programme under way. */
function RecommendedCard({
  config,
  width,
  start,
}: {
  config: SmartActionConfig;
  width: number;
  start: (id: number) => () => void;
}) {
  const { t } = useTranslation();
  const { scene, variant, rest, subtext, startQuestId } = config;
  if (!scene || (variant !== "quest" && variant !== "adventure")) return null;
  const steps = scene.progress;
  return (
    <SessionCard
      testID="home-start-session"
      main={rest === undefined}
      width={width}
      art={
        variant === "adventure"
          ? getAdventureAsset(scene.imagePath ?? "")
          : getQuestThumb(scene.imagePath)
      }
      kicker={rest ?? (steps ? (scene.kicker ?? "") : t("home.recommended"))}
      title={scene.title}
      facts={steps ? subtext : (scene.meta ?? subtext)}
      building={scene.building ?? null}
      {...(steps && steps.total > 0 ? { progress: (steps.done / steps.total) * 100 } : {})}
      {...(startQuestId === null ? {} : { onStart: start(startQuestId) })}
      onOpen={config.onPress}
    />
  );
}

/**
 * The sessions Home offers, side by side: the recommended one first, then a few others the hero
 * can swipe to, then the door to all of them. One quest alone read as an order nobody had
 * explained; the recommendation is the same (`decideHomeOffer`), it is no longer the only answer.
 *
 * `programmes` adds the door to the programmes, once a first session exists (`db/disclosure.ts`).
 */
export function SessionShelf({ programmes }: { programmes: boolean }) {
  const { t } = useTranslation();
  const router = useRouter();
  const language = useSettingsStore((s) => s.language);
  const inset = getTokens().space["4"].val;
  const window = useWindowDimensions();
  const column = Math.min(window.width, CONTENT_MAX_WIDTH);
  const width = column - inset - GAP - PEEK;
  const height = useFontScaled(CARD_HEIGHT);
  const { config, isLoading } = useSmartAction();
  const startQuest = useStartQuest();
  const [shelf, setShelf] = useState<ShelfQuest[]>([]);
  const recommended = config?.variant === "quest" ? config.questId : null;

  useReloadOnChange(
    "home.shelf",
    useCallback(
      (isCancelled: () => boolean) =>
        // Once the recommendation is known, so the shelf fills around it and never repeats it.
        isLoading
          ? Promise.resolve()
          : homeShelf(recommended).then((next) => {
              if (!isCancelled()) setShelf(next);
            }),
      [isLoading, recommended],
    ),
  );

  // The row's height is held: nothing under or over it moves when the cards land.
  if (isLoading) return <YStack height={height} />;

  const start = (id: number) => () => {
    startQuest(id).catch((error) => reportError("home.startQuest", error));
  };

  return (
    <ScrollView
      testID="home-shelf"
      horizontal
      showsHorizontalScrollIndicator={false}
      snapToInterval={width + GAP}
      decelerationRate="fast"
      style={{ flexGrow: 0 }}
      contentContainerStyle={{ gap: GAP, paddingHorizontal: inset }}
    >
      {config?.variant === "done" ? <DoneCard config={config} width={width} /> : null}
      {config ? <RecommendedCard config={config} width={width} start={start} /> : null}
      {shelf.map(({ quest, seconds, why, building }) => (
        <SessionCard
          key={quest.id}
          testID={`home-shelf-${quest.id}`}
          width={width}
          art={getQuestThumb(quest.imagePath)}
          {...(why ? { kicker: t(`home.shelf_${why}`) } : {})}
          title={localizedTitle(quest, language)}
          facts={[
            formatDurationEstimate(seconds, language),
            building || !quest.archetype
              ? null
              : t(`quests.archetype_${questType(quest.archetype)}`),
          ]
            .filter(Boolean)
            .join(" · ")}
          building={building}
          onStart={start(quest.id)}
          onOpen={() => router.push(`/quests/${quest.id}` as never, { withAnchor: true })}
        />
      ))}
      <DoorTile
        testID="home-all-sessions"
        icon={<Dumbbell size={22} color="primaryText" />}
        label={t("home.all_sessions")}
        onPress={() => router.push("/quests" as never)}
      />
      {programmes && config?.variant !== "adventure" ? (
        <DoorTile
          testID="home-programmes"
          icon={<Sparkles size={22} color="primaryText" />}
          label={t("home.follow_programme")}
          onPress={() => router.push("/adventures" as never)}
        />
      ) : null}
    </ScrollView>
  );
}
