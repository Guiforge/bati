import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { Fragment, type ReactNode, useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { ScrollView } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { XStack, YStack } from "tamagui";
import { VillagerMedallion, VillagerSays } from "@/components/chorus/VillagerLine";
import { AppButton, AppIconButton } from "@/components/common/AppButton";
import { Paragraph } from "@/components/common/Paragraph";
import { SectionLabel } from "@/components/common/SectionLabel";
import { Text } from "@/components/common/Text";
import type { ForgeSectionKey } from "@/components/forge/ForgeButton";
import { ChevronLeft, ChevronRight, Share2 } from "@/components/icons";
import { ImportFileButton } from "@/components/quests/QuestFileButtons";
import {
  type ArtSource,
  getAdventureAsset,
  getBossAsset,
  getExerciseThumb,
  getQuestAsset,
} from "@/constants/assetMap";
import { fade, rawColors } from "@/constants/rawColors";
import { listAdventures } from "@/db/adventures";
import { isUserExercise, listExercises } from "@/db/exercises";
import { listHeroBosses } from "@/db/heroBosses";
import { isUserQuest, listQuestTemplates, USER_QUEST_AUTHOR } from "@/db/quests";
import { localizedName, localizedTitle } from "@/src/i18n/localized";
import { reportError } from "@/src/reportError";
import { useSettingsStore } from "@/stores/settings";

/** How many of each the page lists: the rest is one tap away in the gallery. */
const SHOWN = 3;

/** Every kind has a picture: each helper below falls back to the placeholder medallion. */
type Row = { id: number; name: string; image: ArtSource };
type Made = { quests: Row[]; adventures: Row[]; exercises: Row[]; bosses: Row[] };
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
  primary,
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
  /** The section drawn first: its "New …" is the page's one filled button. */
  primary: boolean;
}) {
  const { t } = useTranslation();
  return (
    <YStack testID={testID} gap="2">
      {/* "See all" beside the label, and only when there is more than the page shows: under one row
          it promised a list that did not exist, and stacked a third storey on every section. */}
      <XStack minH={44} items="center" justify="space-between" gap="2">
        <SectionLabel flex={1} minW={0}>
          {title}
        </SectionLabel>
        {rows.length > SHOWN ? (
          <XStack
            testID={`${testID}-all`}
            self="stretch"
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
      </XStack>
      {rows.length === 0 ? (
        // Quieter than the rows it stands in for: what is missing must not outweigh what exists.
        empty ? (
          <Paragraph color="textSecondary" size="2">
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
              <Image
                testID={`${testID}-${row.id}-image`}
                source={row.image}
                style={{ width: THUMB, height: THUMB }}
                contentFit="cover"
                accessible={false}
              />
            </YStack>
            <Text flex={1} minW={0} color="text" fontSize={15} numberOfLines={2}>
              {row.name}
            </Text>
            <ChevronRight size={16} color="textSecondary" />
          </XStack>
        ))
      )}
      <AppButton
        testID={`${testID}-new`}
        variant={primary ? "primary" : "outline"}
        fontSize={16}
        onPress={create}
      >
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
              // The gallery's picture: `listQuestTemplates` gives a quest with no cover
              // `assets/placeholder.jpg`, which `getQuestAsset` draws as the medallion the
              // gallery shows. `getQuestThumb` read it as no cover, and the row an empty box.
              image: getQuestAsset(q.imagePath ?? ""),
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
    }, [language]),
  );

  // Said only once the read is in, and not four times in a column for a hero who has made nothing:
  // then the smith's greeting is the one voice and the buttons are the way in.
  const nothingYet =
    made !== null &&
    made.quests.length + made.adventures.length + made.exercises.length + made.bosses.length === 0;
  const emptyLine = (key: Parameters<typeof t>[0]) => (made === null || nothingYet ? null : t(key));

  // The usual order puts a boss right after the adventures it can only end. A gallery's "Create"
  // asks for its own section, drawn first under the smith: a scroll to it would hang on the
  // lists' layout, which arrives after the first frame.
  const usual = ["quests", "adventures", "bosses", "exercises"] as const;
  // The param is a deep link's text, not a key: anything else opens on the usual order.
  const first = usual.find((k) => k === section);
  const sections = first ? [first, ...usual.filter((k) => k !== first)] : usual;
  // One filled button on the page: the first section's, the one the hero came for.
  const lead = sections[0];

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
        primary={lead === "quests"}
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
        createLabel={t("adventures.editor_title_new")}
        primary={lead === "adventures"}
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
        primary={lead === "bosses"}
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
        primary={lead === "exercises"}
      />
    ),
  };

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
          gap: 32,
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
            {/* The smith who keeps the place, present without a word once the hero has made something:
                a fixed line read on every visit outweighed what they made. The 48 dp building
                painting that sat here read as a smudge, not as the village's Forge. */}
            {/* Its slot is held while the read is out, so the title does not jump when he arrives. */}
            {made === null ? <YStack width={48} height={48} /> : null}
            {made !== null && !nothingYet ? (
              <VillagerMedallion villager="smith" pose="talk" />
            ) : null}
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
          {/* Day one, nothing made: then he speaks, the one voice on the page. */}
          {nothingYet ? (
            <VillagerSays villager="smith" pose="talk" shown={t("forge.smith_greeting")} />
          ) : null}
        </YStack>

        {failed ? (
          <Text testID="forge-load-failed" color="textSecondary" fontSize={13}>
            {t("errors.generic")}
          </Text>
        ) : null}

        {sections.map((key) => (
          <Fragment key={key}>{sectionOf[key]}</Fragment>
        ))}

        {/* Exchanges: the way out for everything at once (`app/pack-share.tsx`), once there is
            something to send, and the one way in for a file someone sent, under one label so they
            read as a pair and not as two stray buttons after the lists. */}
        <YStack testID="forge-exchanges" gap="2">
          <SectionLabel>{t("forge.exchanges")}</SectionLabel>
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
