import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { Fragment, type ReactNode, useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { ScrollView } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text, XStack, YStack } from "tamagui";
import { VillagerSays } from "@/components/chorus/VillagerLine";
import { AppButton, AppIconButton } from "@/components/common/AppButton";
import { Paragraph } from "@/components/common/Paragraph";
import { SectionLabel } from "@/components/common/SectionLabel";
import type { ForgeSectionKey } from "@/components/forge/ForgeButton";
import { ChevronLeft, ChevronRight, Share2 } from "@/components/icons";
import { ImportFileButton } from "@/components/quests/QuestFileButtons";
import {
  type ArtSource,
  getAdventureAsset,
  getBossAsset,
  getBuildingIconAsset,
  getExerciseThumb,
  getQuestThumb,
} from "@/constants/assetMap";
import { fade, rawColors } from "@/constants/rawColors";
import { listAdventures } from "@/db/adventures";
import { isUserExercise, listExercises } from "@/db/exercises";
import { listHeroBosses } from "@/db/heroBosses";
import { isUserQuest, listQuestTemplates, USER_QUEST_AUTHOR } from "@/db/quests";
import { getVillageBuildings, type VillageBuilding } from "@/db/village";
import { localizedName, localizedTitle } from "@/src/i18n/localized";
import { reportError } from "@/src/reportError";
import { useSettingsStore } from "@/stores/settings";

/** How many of each the page lists: the rest is one tap away in the gallery. */
const SHOWN = 3;

/** `image` is null for a quest with no cover: the box is drawn anyway, so every row has one shape. */
type Row = { id: number; name: string; image: ArtSource | null };
type Made = { quests: Row[]; adventures: Row[]; exercises: Row[]; bosses: Row[] };
/** The building's painting, beside the title: small, so "New quest" stays above the fold at 130 % text. */
const ART = 48;
const THUMB = 40;

function ForgeSection({
  testID,
  title,
  rows,
  empty,
  open,
  seeAll,
  create,
  createLabel,
}: {
  testID: string;
  title: string;
  rows: Row[];
  /** What it says when the read found nothing; `null` says nothing (not read yet, or all empty). */
  empty: string | null;
  open: (id: number) => void;
  seeAll: () => void;
  create: () => void;
  createLabel: string;
}) {
  const { t } = useTranslation();
  return (
    <YStack testID={testID} gap="2">
      <SectionLabel>{title}</SectionLabel>
      {rows.length === 0 ? (
        empty ? (
          <Paragraph color="textSecondary" size="3">
            {empty}
          </Paragraph>
        ) : null
      ) : (
        rows.slice(0, SHOWN).map((row) => (
          <XStack
            key={row.id}
            testID={`${testID}-${row.id}`}
            minH={44}
            items="center"
            gap="2"
            opacity="press:0.7"
            onPress={() => open(row.id)}
            accessibilityRole="button"
            accessibilityLabel={row.name}
          >
            <YStack
              testID={`${testID}-${row.id}-thumb`}
              width={THUMB}
              height={THUMB}
              rounded="2"
              overflow="hidden"
              bg="background"
            >
              {row.image === null ? null : (
                <Image
                  testID={`${testID}-${row.id}-image`}
                  source={row.image}
                  style={{ width: THUMB, height: THUMB }}
                  contentFit="cover"
                  accessible={false}
                />
              )}
            </YStack>
            <Text flex={1} minW={0} color="text" fontSize={15} numberOfLines={2}>
              {row.name}
            </Text>
            <ChevronRight size={16} color="textSecondary" />
          </XStack>
        ))
      )}
      {rows.length > 0 ? (
        <XStack
          testID={`${testID}-all`}
          self="flex-start"
          minH={44}
          items="center"
          gap={4}
          opacity="press:0.7"
          onPress={seeAll}
          accessibilityRole="link"
          accessibilityLabel={t("forge.see_all")}
        >
          <Text fontSize={13} fontWeight="600" color="primaryText">
            {t("forge.see_all")}
          </Text>
          <ChevronRight size={16} color="primaryText" />
        </XStack>
      ) : null}
      <AppButton testID={`${testID}-new`} variant="outline" fontSize={16} onPress={create}>
        {createLabel}
      </AppButton>
    </YStack>
  );
}

/**
 * The Forge: what the hero has made, the doors to make more, and the one way in for a file
 * someone sent. It is the village's Forge building (its sheet says "Enter the forge"), and the
 * galleries' "Create" button, and it adds no data: each row opens the screen the galleries
 * already open, each button pushes the route they already push.
 *
 * A root route and not a tab: the tab bar is full, and out here it escapes the gallery stacks'
 * pop-to-top on blur.
 */
export default function ForgeScreen(): ReactNode {
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { section } = useLocalSearchParams<{ section?: string }>();
  const language = useSettingsStore((s) => s.language);
  // Null until the read finishes: a page that has not read yet says nothing, and one whose read
  // failed does not claim the hero has made nothing.
  const [made, setMade] = useState<Made | null>(null);
  const [failed, setFailed] = useState(false);
  const [forge, setForge] = useState<VillageBuilding | null>(null);
  // A quest or adventure screen lives in its tab's stack: without the anchor, opened from here it is
  // that stack's only route, and back (or the hero's next save) fell through to Home.
  const intoTab = (href: string) => router.push(href as never, { withAnchor: true });

  // On focus: coming back from an editor has to show what was just written.
  useFocusEffect(
    useCallback(() => {
      Promise.all([listQuestTemplates(), listAdventures(), listExercises(), listHeroBosses()])
        .then(([quests, adventures, exercises, bosses]) => {
          // Newest first: ids only grow, and the page keeps the last three.
          const newest = <T extends { id: number }>(list: T[]) =>
            [...list].sort((a, b) => b.id - a.id);
          setFailed(false);
          setMade({
            // The same pictures the pack-share list draws (`rowsOf` in app/pack-share.tsx).
            quests: newest(quests.filter(isUserQuest)).map((q) => ({
              id: q.id,
              name: localizedTitle(q, language),
              image: getQuestThumb(q.imagePath),
            })),
            adventures: newest(
              adventures.filter((a) => a.author === USER_QUEST_AUTHOR && a.isActive === 1),
            ).map((a) => ({
              id: a.id,
              name: localizedTitle(a, language),
              image: getAdventureAsset(a.imagePath ?? ""),
            })),
            exercises: newest(exercises.filter((e) => isUserExercise(e) && !e.retiredAt)).map(
              (e) => ({
                id: e.id,
                name: localizedName(e, language),
                image: getExerciseThumb(e.imagePath),
              }),
            ),
            bosses: newest(bosses).map((b) => ({
              id: b.id,
              name: b.name,
              image: getBossAsset(b.monster, 0, undefined, b.art),
            })),
          });
        })
        .catch((e: unknown) => {
          reportError("forge.load", e);
          setFailed(true);
        });
      // The building's own painting at the hero's rank, as the village draws it. Its own promise:
      // a village that fails to load costs the picture, never the lists.
      getVillageBuildings()
        .then((buildings) => setForge(buildings.find((b) => b.code === "forge") ?? null))
        .catch((e: unknown) => reportError("forge.building", e));
    }, [language]),
  );

  // Said only once the read is in, and not four times in a column for a hero who has made nothing:
  // then the smith's greeting is the one voice and the buttons are the way in.
  const nothingYet =
    made !== null &&
    made.quests.length + made.adventures.length + made.exercises.length + made.bosses.length === 0;
  const emptyLine = (key: Parameters<typeof t>[0]) => (made === null || nothingYet ? null : t(key));

  const sectionOf: Record<ForgeSectionKey | "bosses", ReactNode> = {
    quests: (
      <ForgeSection
        testID="forge-quests"
        title={t("forge.quests")}
        rows={made?.quests ?? []}
        empty={emptyLine("forge.quests_empty")}
        open={(id) => intoTab(`/quests/${id}`)}
        seeAll={() => router.push("/quests" as never)}
        create={() => intoTab("/quests/edit")}
        createLabel={t("quests.editor_new_title")}
      />
    ),
    adventures: (
      <ForgeSection
        testID="forge-adventures"
        title={t("forge.adventures")}
        rows={made?.adventures ?? []}
        empty={emptyLine("forge.adventures_empty")}
        open={(id) => intoTab(`/adventures/${id}`)}
        seeAll={() => router.push("/adventures" as never)}
        create={() => intoTab("/adventures/edit")}
        createLabel={t("adventures.write")}
      />
    ),
    bosses: (
      <ForgeSection
        testID="forge-bosses"
        title={t("forge.bosses")}
        rows={made?.bosses ?? []}
        empty={emptyLine("forge.bosses_empty")}
        open={(id) => router.push(`/bosses/edit?id=${id}` as never)}
        seeAll={() => router.push("/bosses" as never)}
        create={() => router.push("/bosses/edit" as never)}
        createLabel={t("boss_editor.title_new")}
      />
    ),
    exercises: (
      <ForgeSection
        testID="forge-exercises"
        title={t("forge.exercises")}
        rows={made?.exercises ?? []}
        empty={emptyLine("forge.exercises_empty")}
        open={(id) => router.push(`/exercises/${id}` as never)}
        seeAll={() => router.push("/exercises?mine=1" as never)}
        create={() => router.push("/exercises/new" as never)}
        createLabel={t("exercise_editor.title_new")}
      />
    ),
  };
  // The usual order puts a boss right after the adventures it can only end. A gallery's "Create"
  // asks for its own section, drawn first under the smith: a scroll to it would hang on the
  // lists' layout, which arrives after the first frame.
  const usual = ["quests", "adventures", "bosses", "exercises"] as const;
  // The param is a deep link's text, not a key: anything else opens on the usual order.
  const first = usual.find((k) => k === section);
  const sections = first ? [first, ...usual.filter((k) => k !== first)] : usual;

  return (
    <YStack testID="forge-screen" flex={1} bg="bgDark">
      {/* The fire inside the building: a warm glow from the top that dies before the lists. */}
      <LinearGradient
        colors={[fade(rawColors.primary, 0.2), fade(rawColors.primary, 0)]}
        style={{ position: "absolute", top: 0, left: 0, right: 0, height: insets.top + 320 }}
        pointerEvents="none"
      />
      <ScrollView
        contentContainerStyle={{
          paddingTop: insets.top + 12,
          paddingBottom: insets.bottom + 40,
          paddingHorizontal: 20,
          gap: 24,
        }}
      >
        <YStack gap="3">
          <XStack items="center" gap="3">
            <AppIconButton
              testID="forge-back"
              onPress={() => router.back()}
              accessibilityRole="button"
              accessibilityLabel={t("exercises.go_back")}
            >
              <ChevronLeft size={22} color="text" strokeWidth={2.5} />
            </AppIconButton>
            {/* Inside the village's Forge: its painting at the hero's rank (rough before it is built,
                nothing is locked), and below, the smith who keeps it. */}
            <YStack width={ART} height={ART}>
              {forge ? (
                <Image
                  testID="forge-building"
                  source={getBuildingIconAsset(forge.code, forge.relatedMuscle, forge.level)}
                  style={{ width: ART, height: ART }}
                  contentFit="contain"
                  accessible={false}
                />
              ) : null}
            </YStack>
            <Text
              flex={1}
              minW={0}
              fontFamily="heading"
              fontWeight="700"
              fontSize={20}
              color="text"
              numberOfLines={1}
            >
              {t("forge.title")}
            </Text>
          </XStack>
          <VillagerSays villager="smith" pose="talk" shown={t("forge.smith_greeting")} />
        </YStack>

        {failed ? (
          <Text testID="forge-load-failed" color="textSecondary" fontSize={13}>
            {t("errors.generic")}
          </Text>
        ) : null}

        {sections.map((key) => (
          <Fragment key={key}>{sectionOf[key]}</Fragment>
        ))}

        {/* The way out for everything at once, once there is something to send (`app/pack-share.tsx`). */}
        {made !== null && !nothingYet ? (
          <YStack gap="2">
            <AppButton
              testID="forge-share"
              variant="outline"
              fontSize={16}
              icon={<Share2 size={18} color="text" strokeWidth={2.5} />}
              onPress={() => router.push("/pack-share" as never)}
            >
              {t("forge.share")}
            </AppButton>
            <Text
              testID="forge-share-hint"
              fontSize={13}
              color="textSecondary"
              style={{ textAlign: "center" }}
            >
              {t("forge.share_hint")}
            </Text>
          </YStack>
        ) : null}

        {/* The one way in for a file someone sent: a quest, an adventure or a pack, the preview reads which. */}
        <YStack gap="2">
          <ImportFileButton
            label="forge.import"
            hint="forge.import_hint"
            failed="forge.import_failed"
            testID="forge-import"
          />
        </YStack>
      </ScrollView>
    </YStack>
  );
}
