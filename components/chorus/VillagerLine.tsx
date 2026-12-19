import { Image } from "expo-image";
import { useTranslation } from "react-i18next";
import { View, XStack, YStack } from "tamagui";
import { Paragraph } from "@/components/common/Paragraph";
import { Text } from "@/components/common/Text";

import { getVillagerAsset } from "@/constants/assetMap";
import { type FaceFrame, VILLAGER_FACES } from "@/constants/villagerFaces";
import type { VillagerId, VillagerPose } from "@/constants/villagers";
import { type CueOwner, useChorusStore } from "@/stores/chorus";
import { useCueOwner } from "./useCueOwner";
import { useGuideSeen } from "./useGuideSeen";
import { useTypedLine } from "./useTypedLine";

/**
 * A villager's line, in the flow of the screen that cued it, just under its header.
 *
 * Everywhere but the Village a villager is a line, not a figure: a line in the flow sits on top of
 * nothing, so it can never cover a control or take a tap meant for one. That was the whole bug of
 * the overlay it replaces (a tap on the figure rated a session "Too Easy" unseen), so this is
 * deliberately not tappable: no pressable, no responder, plain text for a screen reader.
 *
 * It draws only a cue it owns (`owner`, the screen that raised it) and only while that screen is
 * focused, with no linger timer, so content never jumps up under a finger. It sends its cue away
 * when the screen loses focus or unmounts (`useCueOwner`), and never touches anyone else's.
 *
 * `reserve` is for the victory banner, and is the slot's height: the cue fires after the save, so
 * the line cannot be known at the first frame, and a slot that appeared with it would push things
 * from under the finger. The slot is there from the first render, at that height, and the line is
 * clamped to three lines inside it. The caller sizes it, because it also lays out around it.
 */
/** The face's circle inside the 48 dp medallion. */
const FACE = 44;

/** The art at the size and offset that put its head-and-shoulders square on the circle. */
function faceStyle({ x, y, side }: FaceFrame) {
  const width = FACE / side;
  const height = width * (4 / 3); // the villager art is 3:4
  return { position: "absolute" as const, width, height, left: -x * width, top: -y * height };
}

export function VillagerLine({ owner, reserve }: { owner: CueOwner; reserve?: number }) {
  const current = useChorusStore((s) => s.current);
  const focused = useCueOwner(owner);
  const speaking = focused && current?.owner === owner ? current : null;
  const { shown, rest } = useTypedLine(speaking);
  useGuideSeen(speaking);

  const block = speaking ? (
    <VillagerSays
      villager={speaking.villager}
      pose={speaking.pose}
      shown={shown}
      rest={rest}
      numberOfLines={reserve != null ? 3 : undefined}
    />
  ) : null;

  if (reserve == null)
    return block ? (
      <YStack px="4" pb="2">
        {block}
      </YStack>
    ) : null;

  return (
    <YStack testID="villager-line-slot" height={reserve} overflow="hidden" justify="flex-start">
      {block}
    </YStack>
  );
}

/**
 * The medallion and the parchment bubble, without the cue machinery: `VillagerLine` types a cued
 * line into it, and a screen that is a villager's own place (the Forge) shows one line in it as is.
 * `shown` is what is visible, `rest` the untyped remainder, drawn transparent so the bubble has its
 * final size from the first character.
 */
export function VillagerSays({
  villager,
  pose,
  shown,
  rest = "",
  numberOfLines,
}: {
  villager: VillagerId;
  pose: VillagerPose;
  shown: string;
  rest?: string;
  numberOfLines?: number;
}) {
  const { t } = useTranslation();
  return (
    <XStack
      testID="villager-line-block"
      accessible
      accessibilityLabel={`${t(`villagers.names.${villager}`)}. ${shown}${rest}`}
      gap="2"
      items="flex-start"
    >
      <VillagerMedallion villager={villager} pose={pose} />
      {/* A parchment bubble beside the medallion, in the banner and in the flow alike. Its tail
          sits in the gap beside the medallion (overlapping it by 1 dp) and points at the face, so
          the slot's overflow never clips it. */}
      <YStack testID="villager-bubble" flex={1} minW={0} bg="parchment" rounded="1" p="2">
        <View
          testID="villager-tail"
          position="absolute"
          l={-8}
          t={17}
          width={0}
          height={0}
          borderTopWidth={7}
          borderBottomWidth={7}
          borderRightWidth={8}
          borderTopColor="transparent"
          borderBottomColor="transparent"
          borderRightColor="parchment"
        />
        {/* The speaker is the cue that this is speech; the line itself is regular weight, so it
            does not read as the screen's own instruction. */}
        <Text fontSize={12} fontWeight="700" color="ink800" accessible={false}>
          {t(`villagers.names.${villager}`)}
        </Text>
        {/* The untyped remainder is transparent rather than omitted, so the line is its final
            size from the first character. */}
        <Paragraph
          color="bgDark"
          fontSize={14}
          lineHeight="18px"
          numberOfLines={numberOfLines}
          accessible={false}
        >
          <Paragraph testID="villager-line" color="bgDark" fontSize={14} lineHeight="18px">
            {shown}
          </Paragraph>
          <Paragraph color="transparent" fontSize={14} lineHeight="18px">
            {rest}
          </Paragraph>
        </Paragraph>
      </YStack>
    </XStack>
  );
}

/**
 * The villager's face in its ink medallion, the one `VillagerSays` puts beside its bubble. Alone,
 * it is a villager present without speaking: the Forge's smith once the hero has made something.
 */
export function VillagerMedallion({
  villager,
  pose,
}: {
  villager: VillagerId;
  pose: VillagerPose;
}) {
  // The face, not the figure: at this size a full body is a smudge. It sits in an ink medallion,
  // top-aligned with a bubble beside it, so the tail points at its centre.
  return (
    <YStack
      testID="villager-medallion"
      width={48}
      height={48}
      rounded={24}
      bg="bgDark"
      borderWidth={1.5}
      borderColor="borderStrong"
      items="center"
      justify="center"
    >
      {/* Head and shoulders: the art is drawn larger than the circle and moved so the square
          `VILLAGER_FACES` measured around the head fills it. The whole half figure made a 13 dp
          face nobody could read (villager audit, 2026-10-06). */}
      <YStack width={FACE} height={FACE} rounded={FACE / 2} overflow="hidden">
        <Image
          testID="villager-face"
          source={getVillagerAsset(villager, pose)}
          style={faceStyle(VILLAGER_FACES[villager][pose])}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        />
      </YStack>
    </YStack>
  );
}
