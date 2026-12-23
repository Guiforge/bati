import { type ReactNode, useEffect } from "react";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  Easing,
  SlideInLeft,
  SlideInRight,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { YStack } from "tamagui";
import { useReducedMotion } from "@/hooks/useReducedMotion";

const EASE = Easing.out(Easing.cubic);
/** How far a card is pushed before it turns by itself, as a share of its width, or how fast (dp/s). */
const TURN_AT = 0.25;
const FLICK = 600;

/**
 * The year's panels as a pile of cards: the one on top follows the finger and leaves, the next one
 * slides in, and a corner of the pile shows under it. A row of dots alone did not say there was more.
 *
 * The transforms are around the card, never in it: what is captured to be sent is the card itself.
 */
export function Deck({
  index,
  count,
  forward,
  width,
  locked,
  onTurn,
  children,
}: {
  index: number;
  count: number;
  /** Which way the last turn went: the side the card comes in from. */
  forward: boolean;
  width: number;
  /** A picture is being sent: the card stays put. */
  locked: boolean;
  onTurn: (index: number) => void;
  children: ReactNode;
}) {
  const reducedMotion = useReducedMotion();
  const x = useSharedValue(0);
  const last = count - 1;

  // The card that left is gone: the one that took its place stands straight.
  // biome-ignore lint/correctness/useExhaustiveDependencies: a turn is what puts the card back
  useEffect(() => x.set(0), [index]);

  // One nudge as the pile opens, the way a hand would show it turns.
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, on opening
  useEffect(() => {
    if (count < 2 || reducedMotion) return;
    x.set(
      withDelay(
        1600,
        withSequence(
          withTiming(-36, { duration: 260, easing: EASE }),
          withTiming(0, { duration: 320, easing: EASE }),
        ),
      ),
    );
  }, []);

  const pan = Gesture.Pan()
    .withTestId("chronicle-pan")
    .enabled(count > 1 && !locked)
    // The page scrolls under it: only a sideways drag is the pile's.
    .activeOffsetX([-14, 14])
    .failOffsetY([-14, 14])
    .onUpdate((e) => {
      "worklet";
      const wall = e.translationX < 0 ? index === last : index === 0;
      x.set(wall ? e.translationX * 0.2 : e.translationX);
    })
    .onEnd((e) => {
      "worklet";
      const to = index + (e.translationX < 0 ? 1 : -1);
      const flicked = Math.abs(e.velocityX) > FLICK && e.velocityX * e.translationX > 0;
      const turns =
        to >= 0 && to <= last && (Math.abs(e.translationX) > width * TURN_AT || flicked);
      if (!turns) {
        x.set(withTiming(0, { duration: 220, easing: EASE }));
        return;
      }
      if (reducedMotion) {
        scheduleOnRN(onTurn, to);
        return;
      }
      x.set(
        withTiming(Math.sign(e.translationX) * (width + 40), { duration: 170 }, (done) => {
          "worklet";
          if (done) scheduleOnRN(onTurn, to);
        }),
      );
    });

  const held = useAnimatedStyle(() => ({
    transform: [{ translateX: x.get() }, { rotate: `${(x.get() / width) * 5}deg` }],
  }));
  const slide = (forward ? SlideInRight : SlideInLeft).duration(260);

  return (
    <YStack width={width}>
      {index < last ? (
        <YStack
          testID="chronicle-pile"
          position="absolute"
          t={0}
          l={0}
          r={0}
          b={0}
          x={4}
          rotate="1.6deg"
          bg="surface2"
          rounded={16}
          borderWidth={1}
          borderColor="borderStrong"
          pointerEvents="none"
        />
      ) : null}
      <GestureDetector gesture={pan}>
        {/* `collapsable={false}`: the detector needs a native view of its own to listen on. */}
        <Animated.View
          key={index}
          collapsable={false}
          {...(reducedMotion ? {} : { entering: slide })}
        >
          <Animated.View style={held}>{children}</Animated.View>
        </Animated.View>
      </GestureDetector>
    </YStack>
  );
}
