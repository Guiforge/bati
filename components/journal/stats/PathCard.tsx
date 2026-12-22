import { useRouter } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { XStack, YStack } from "tamagui";
import { ChevronRight } from "@/components/icons";
import { NBlock, NImage, NMuted, NText } from "@/components/journal/nocturne";
import { Pips } from "@/components/paths/Pips";
import { focusOf, nodeLabel, openingOf, pipsOf, treeLabel } from "@/components/paths/pathGeometry";
import { PATH_BACKDROPS } from "@/constants/pathAssets";
import { PATH_PLACES } from "@/constants/pathMap";
import { getPathTrees, type PathTreeNode, type PathTrees } from "@/db/exercises";
import { useReloadOnChange } from "@/hooks/useReloadOnChange";
import { localizedName } from "@/src/i18n/localized";
import { useSettingsStore } from "@/stores/settings";

const THUMB = 54;

/** The step in progress: its name, "set aside" when it is, and its pips when they are owed. */
function StepLine({ step, lightened }: { step: PathTreeNode; lightened: boolean }) {
  const { t } = useTranslation();
  const language = useSettingsStore((s) => s.language);
  const pips = pipsOf(step, lightened);
  const words = [localizedName(step.exercise, language)];
  if (step.setAside) words.push(t("pathTrees.aside"));
  return (
    <XStack items="center" gap={8}>
      <NMuted shrink={1} fontSize={13} numberOfLines={1}>
        {words.join(" · ")}
      </NMuted>
      {pips !== null ? <Pips done={pips} size={8} gap={3} /> : null}
    </XStack>
  );
}

/**
 * The door to "Tes voies": the tree worked last and the step in progress on it.
 *
 * It reads for itself rather than through `loadJournalStats`: the Journal's version does not move
 * when the hero sets a movement aside or changes their kit, and both move the step shown here.
 * Until the trees are read, or if they cannot be, it is the plain door to the screen.
 */
export function PathCard() {
  const { t } = useTranslation();
  const router = useRouter();
  const language = useSettingsStore((s) => s.language);
  const [data, setData] = useState<PathTrees | null>(null);

  useReloadOnChange("journal.pathCard", async (isCancelled) => {
    const next = await getPathTrees();
    if (!isCancelled()) setData(next);
  });

  const { lightened, trees } = data ?? { lightened: false, trees: [] };
  const { tree } = openingOf(trees);
  const place = tree ? PATH_PLACES[tree.root.enName] : undefined;
  const group = tree ? treeLabel(tree, language, t) : null;
  const focus = tree ? focusOf(tree) : undefined;
  // A tree with nothing in progress is climbed: its name alone, not its summit as a thing to do.
  const step = focus?.state === "current" ? focus : null;
  const label = [t("pathTrees.title"), group];
  if (step) label.push(nodeLabel(step, localizedName(step.exercise, language), lightened, t));

  return (
    <NBlock
      testID="journal-paths"
      mx="5"
      mb={17}
      // The thumb and the padding: the card keeps its height while the trees are read.
      minH={THUMB + 22}
      justify="center"
      accessibilityLabel={label.filter(Boolean).join(", ")}
      onPress={() => router.push((place ? `/paths?tree=${place.key}` : "/paths") as never)}
    >
      <XStack items="center" gap={11}>
        {place ? <NImage source={PATH_BACKDROPS[place.key]} size={THUMB} position="top" /> : null}
        <YStack flex={1} minW={0}>
          <NMuted>{t("pathTrees.title")}</NMuted>
          {group ? (
            <NText fontWeight="500" fontSize={16}>
              {group}
            </NText>
          ) : null}
          {step ? <StepLine step={step} lightened={lightened} /> : null}
        </YStack>
        <ChevronRight size={18} color="textSecondary" />
      </XStack>
    </NBlock>
  );
}
