import { Image } from "expo-image";
import { type ComponentProps, type ReactNode, useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { XStack, YStack } from "tamagui";
import { NKickerQuiet, NMuted, NText, NTitle } from "@/components/journal/nocturne";
import { CardFrame } from "@/components/share/ShareCard";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { reportError } from "@/src/reportError";
import { runsOf, spokenLine } from "./struck";

export type PanelSize = { width: number; height: number };

/** The chronicler's line, over the picture and not on it. */
export function Caption({ children }: { children: string }) {
  return (
    <YStack px={12} pt={10} pb={11} borderBottomWidth={1} borderColor="glassBorder">
      <NTitle
        testID="chronicle-caption"
        fontSize={16}
        lineHeight="21px"
        accessibilityLabel={spokenLine(children)}
      >
        {runsOf(children).map((run) =>
          run.struck ? (
            <NTitle
              key={run.text}
              fontSize={16}
              lineHeight="21px"
              color="textSecondary"
              textDecorationLine="line-through"
            >
              {run.text}
            </NTitle>
          ) : (
            run.text
          ),
        )}
      </NTitle>
    </YStack>
  );
}

/** The picture settles into its frame as the card lands: a breath of life, sharp at any moment it is sent. */
function ComesNear({ children }: { children: ReactNode }) {
  const reducedMotion = useReducedMotion();
  const scale = useSharedValue(reducedMotion ? 1 : 1.1);
  useEffect(() => {
    scale.set(withTiming(1, { duration: 1100, easing: Easing.out(Easing.cubic) }));
  }, [scale]);
  const near = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  return <Animated.View style={[{ flex: 1 }, near]}>{children}</Animated.View>;
}

/** One picture of the year: the line, what it shows, and the one fact, signed for a stranger's chat. */
export function Panel({
  width,
  height,
  year,
  caption,
  title,
  figure,
  sub,
  children,
}: PanelSize & {
  year: number;
  caption: string;
  title: string;
  /** What was gained, in gold after the title. */
  figure?: string;
  sub?: string;
  children: ReactNode;
}) {
  return (
    <CardFrame testID="chronicle-panel" width={width}>
      <YStack height={height}>
        <Caption>{caption}</Caption>
        <View style={styles.art}>
          <ComesNear>{children}</ComesNear>
        </View>
        <XStack
          px={12}
          pt={9}
          pb={10}
          gap={10}
          items="flex-end"
          borderTopWidth={1}
          borderColor="glassBorder"
        >
          <YStack flex={1}>
            <NTitle
              testID="chronicle-title"
              fontSize={20}
              lineHeight="26px"
              fontVariant={["lining-nums"]}
            >
              {title}
              {figure === undefined ? null : (
                <NText fontSize={20} lineHeight="26px" fontWeight="600" color="resourceGold">
                  {` ${figure}`}
                </NText>
              )}
            </NTitle>
            {sub === undefined ? null : <NMuted testID="chronicle-sub">{sub}</NMuted>}
          </YStack>
          <NKickerQuiet style={{ textAlign: "right" }}>{`Bati\n${year}`}</NKickerQuiet>
        </XStack>
      </YStack>
    </CardFrame>
  );
}

/**
 * A panel's picture. Straight `expo-image`, for its load is what lets the panel be sent, and one
 * that fails counts as settled: a missing picture must not lock the button.
 */
export function PanelImage({
  onSettled,
  style,
  ...props
}: Omit<ComponentProps<typeof Image>, "onLoad" | "onError"> & { onSettled: () => void }) {
  return (
    <Image
      contentFit="cover"
      accessible={false}
      {...props}
      style={[StyleSheet.absoluteFill, style]}
      onLoad={onSettled}
      onError={(event) => {
        reportError("chronicle.painting", event.error);
        onSettled();
      }}
    />
  );
}

const styles = StyleSheet.create({ art: { flex: 1, overflow: "hidden" } });
