import { PanResponder } from "react-native";

/** How far a finger travels, in dp, before the touch stops being a tap. Android's own slop is 8. */
const DRAG_SLOP = 10;

/**
 * A drag is never a press. Spread on a screen's root view.
 *
 * Tamagui's Android press handler (`mainThreadPressEvents`) fires `onPress` on release with no
 * distance check: it counts on a scroll view taking the touch away first, and one does not always.
 * Home fits its viewport, so its `ScrollView` never scrolled and a swipe up the scene opened the
 * quest screen; on the Adventures gallery a swipe that began on a poster opened it (21/12).
 *
 * So the screen claims any touch that has moved past the slop, which terminates the press under it
 * (Tamagui's pressables accept termination), and blocks nothing: the native scroll views keep
 * scrolling, and either one takes the touch back when it asks.
 *
 * shortcut: per screen, not in the root layout, because a root capture would also end JS drags
 * (sheets, steppers). Spread it on the next screen that shows the bug.
 */
export const dragCancelsPress = PanResponder.create({
  onMoveShouldSetPanResponderCapture: (_, { dx, dy }) =>
    Math.abs(dx) > DRAG_SLOP || Math.abs(dy) > DRAG_SLOP,
  onShouldBlockNativeResponder: () => false,
}).panHandlers;
