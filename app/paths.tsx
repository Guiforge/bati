import { useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, ScrollView, type ScrollViewInstance, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { XStack, YStack } from "tamagui";
import { ScreenBackButton } from "@/components/common/ScreenBackButton";
import { Text } from "@/components/common/Text";
import { PathMap } from "@/components/paths/PathMap";
import { PathNodeSheet } from "@/components/paths/PathNodeSheet";
import { pointOf } from "@/components/paths/pathGeometry";
import { PATH_BOX, PATH_PLACES } from "@/constants/pathMap";
import { getPathTrees, type PathTreeNode, type PathTrees } from "@/db/exercises";
import { useReloadOnChange } from "@/hooks/useReloadOnChange";
import { localizedName } from "@/src/i18n/localized";
import { reportError } from "@/src/reportError";
import { useSettingsStore } from "@/stores/settings";

/** The painting's widest side: past it the picture would grow and the nodes would not. */
const MAP_MAX_WIDTH = 420;
const PLACE_ORDER = Object.keys(PATH_PLACES);

/**
 * "Tes voies": the variation ladder as one painted place per tree, start at the foot, summit at the
 * top, one tree at a time. Nothing is locked and nothing is scored: a node is acquired, in
 * progress or ahead, and a tap opens what is left to do and the movement's page.
 *
 * The edges and the states come from the database (`getPathTrees`, which reads the ladder the way
 * `getChainTo` does); `constants/pathMap.ts` only says where to draw each node.
 */
export default function PathsScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const language = useSettingsStore((s) => s.language);
  const { tree: wanted } = useLocalSearchParams<{ tree?: string }>();
  const [data, setData] = useState<PathTrees | null>(null);
  const [failed, setFailed] = useState(false);
  const [picked, setPicked] = useState<number | null>(null);
  const [selected, setSelected] = useState<PathTreeNode | null>(null);
  const tabs = useRef<ScrollViewInstance>(null);
  const tabX = useRef(new Map<number, number>());
  const scroller = useRef<ScrollViewInstance>(null);

  useReloadOnChange("paths.load", async (isCancelled) => {
    try {
      const next = await getPathTrees();
      if (isCancelled()) return;
      setData(next);
      setFailed(false);
    } catch (error) {
      reportError("paths.load", error);
      if (!isCancelled()) setFailed(true);
    }
  });

  const trees = [...(data?.trees ?? [])].sort((a, b) => {
    const rank = (root: string) => {
      const i = PLACE_ORDER.indexOf(root);
      return i === -1 ? PLACE_ORDER.length : i;
    };
    return rank(a.root.enName) - rank(b.root.enName);
  });
  // The tree asked for, else the one worked last, else the first.
  const byParam = trees.find((tr) => PATH_PLACES[tr.root.enName]?.key === wanted);
  const lastWorked = trees
    .filter((tr) => tr.lastWorkedAt !== null)
    .sort((a, b) => (b.lastWorkedAt ?? 0) - (a.lastWorkedAt ?? 0))[0];
  const tree = trees.find((tr) => tr.root.id === picked) ?? byParam ?? lastWorked ?? trees[0];

  const treeId = tree?.root.id;
  const showTab = (x: number) =>
    requestAnimationFrame(() =>
      tabs.current?.scrollTo({ x: Math.max(0, x - 16), animated: false }),
    );
  useEffect(() => {
    const x = treeId === undefined ? undefined : tabX.current.get(treeId);
    if (x !== undefined) tabs.current?.scrollTo({ x: Math.max(0, x - 16), animated: true });
  }, [treeId]);

  const width = Math.min(windowWidth, MAP_MAX_WIDTH);
  // Open on the step in progress, not at the summit: the hero came to see what is next.
  const focus =
    tree?.nodes.find((n) => n.state === "current") ?? tree?.nodes[tree.nodes.length - 1];
  const focusY = focus ? (pointOf(focus)[1] * width) / PATH_BOX.width : 0;
  const parent = selected?.parentId
    ? tree?.nodes.find((n) => n.exercise.id === selected.parentId)
    : undefined;

  return (
    <YStack flex={1} bg="background" pt={insets.top}>
      <XStack px="4" py="2" items="center" gap="3">
        <ScreenBackButton />
        <Text
          fontFamily="heading"
          fontSize={22}
          fontWeight="700"
          color="text"
          accessibilityRole="header"
        >
          {t("pathTrees.title")}
        </Text>
      </XStack>

      {failed && !data ? (
        <Text px="4" color="textSecondary">
          {t("pathTrees.load_error")}
        </Text>
      ) : null}

      {tree ? (
        <>
          <ScrollView
            ref={tabs}
            horizontal
            showsHorizontalScrollIndicator={false}
            style={{ flexGrow: 0 }}
            contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 8, gap: 8 }}
          >
            {trees.map((tr) => {
              const place = PATH_PLACES[tr.root.enName];
              const label = place
                ? t(`pathTrees.group_${place.key}`)
                : localizedName(tr.root, language);
              const on = tr.root.id === tree.root.id;
              return (
                <Pressable
                  key={tr.root.id}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: on }}
                  onLayout={(e) => {
                    tabX.current.set(tr.root.id, e.nativeEvent.layout.x);
                    // On the first render the effect above runs before any tab has a position.
                    if (on) showTab(e.nativeEvent.layout.x);
                  }}
                  onPress={() => setPicked(tr.root.id)}
                >
                  <YStack
                    minH={48}
                    px={14}
                    justify="center"
                    rounded="2"
                    borderWidth={1}
                    borderColor={on ? "primary" : "borderStrong"}
                    bg={on ? "primary" : "surface"}
                  >
                    <Text
                      fontSize={14}
                      maxFontSizeMultiplier={1.3}
                      fontWeight={on ? "700" : "400"}
                      color={on ? "onPrimary" : "text"}
                    >
                      {label}
                    </Text>
                  </YStack>
                </Pressable>
              );
            })}
          </ScrollView>
          <ScrollView
            key={tree.root.id}
            style={{ flex: 1 }}
            contentContainerStyle={{ alignItems: "center", paddingBottom: insets.bottom }}
            onLayout={(e) => {
              // Android ignores `contentOffset`: centre the step in progress once the viewport is known.
              const y = Math.max(0, focusY - e.nativeEvent.layout.height / 2);
              requestAnimationFrame(() => scroller.current?.scrollTo({ y, animated: false }));
            }}
            ref={scroller}
          >
            <PathMap
              tree={tree}
              width={width}
              lightened={data?.lightened ?? false}
              language={language}
              onSelect={setSelected}
            />
          </ScrollView>
        </>
      ) : null}

      <PathNodeSheet
        node={selected}
        parentName={parent ? localizedName(parent.exercise, language) : null}
        lightened={data?.lightened ?? false}
        language={language}
        onClose={() => setSelected(null)}
      />
    </YStack>
  );
}
