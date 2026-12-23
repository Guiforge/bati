import { act, render, screen } from "@testing-library/react-native";
import { Dimensions, type GestureResponderEvent } from "react-native";
import { TamaguiProvider, YStack } from "tamagui";

import { HomeDock } from "@/components/home/HomeDock";
import config from "@/tamagui.config";

/**
 * The dock never scrolls up or down, so nothing takes a vertical touch away from the pressable under
 * it. Tamagui fires `onPress` on release whatever the finger did in between (since Tamagui 3: as
 * long as it stays on the pressable), so a drag that starts on a card and means the map opened a
 * quest. On a Fairphone 6 that navigation was measured as "Home scrolls at 29 ms a frame".
 *
 * RNTL does not run the responder negotiation, so these drive the handlers the way it does: the
 * dock's capture handler is asked on every move, and a yes terminates the pressable's press.
 */

// Everything the dock holds reads the database and has its own test; a drag over it is not about that.
jest.mock("@/components/home/NoticeSlot", () => ({ NoticeSlot: () => null }));
jest.mock("@/components/home/RestNote", () => ({ RestNote: () => null }));
jest.mock("@/components/home/SessionShelf", () => ({ SessionShelf: () => null }));
jest.mock("@/components/home/QuickActions", () => ({
  QuickActions: () =>
    require("react").createElement(require("react-native").View, { testID: "outings" }),
}));

let clock = 1;

/** One finger, from (100, 100) to (100 + dx, 100 + dy). */
function touch(dx: number, dy: number) {
  clock += 1;
  const record = {
    touchActive: true,
    startPageX: 100,
    startPageY: 100,
    startTimeStamp: 0,
    currentPageX: 100 + dx,
    currentPageY: 100 + dy,
    currentTimeStamp: clock,
    previousPageX: 100,
    previousPageY: 100,
    previousTimeStamp: 0,
  };
  return {
    nativeEvent: { touches: [{ pageX: 100 + dx, pageY: 100 + dy }] },
    // Tamagui 3 presses through RN's Pressability, which persists the event, ignores a release
    // with no responder, and measures it to drop a finger that leaves it: a scene-sized pressable.
    persist: () => {},
    currentTarget: { measure: (cb: (...n: number[]) => void) => cb(0, 0, 400, 900, 0, 0) },
    touchHistory: {
      numberActiveTouches: 1,
      indexOfSingleActiveTouch: 0,
      mostRecentTimeStamp: clock,
      touchBank: [record],
    },
  } as unknown as GestureResponderEvent;
}

type Handlers = {
  onStartShouldSetResponderCapture: (e: GestureResponderEvent) => boolean;
  onMoveShouldSetResponderCapture: (e: GestureResponderEvent) => boolean;
  onResponderGrant: (e: GestureResponderEvent) => boolean;
  onResponderTerminationRequest: (e: GestureResponderEvent) => boolean;
};

async function homeHandlers(): Promise<Handlers> {
  await render(
    <TamaguiProvider config={config} defaultTheme="dark">
      <HomeDock hidden={false} programmes />
    </TamaguiProvider>,
  );
  return screen.getByTestId("home-dock").props as Handlers;
}

/** A fresh touch that has travelled (dx, dy): does the screen take it from the press? */
function claims(home: Handlers, dx: number, dy: number) {
  home.onStartShouldSetResponderCapture(touch(0, 0));
  return home.onMoveShouldSetResponderCapture(touch(dx, dy));
}

test("a drag over the dock is taken from the pressable under it, a tap is not", async () => {
  const home = await homeHandlers();

  expect(claims(home, 3, 4)).toBe(false);
  expect(claims(home, 0, -40)).toBe(true);
  expect(claims(home, 40, 0)).toBe(true);
});

test("taking the touch blocks no native scroll and gives it back when asked", async () => {
  const home = await homeHandlers();

  expect(home.onResponderGrant(touch(0, -40))).toBe(false);
  expect(home.onResponderTerminationRequest(touch(0, -40))).toBe(true);
});

/**
 * Why any of this exists. The day Tamagui stops pressing on a release after a drag, this fails:
 * the capture above is then dead weight, and should go.
 */
test("a Tamagui pressable still presses on a release after a drag, and yields when asked", async () => {
  const onPress = jest.fn();
  await render(
    <TamaguiProvider config={config} defaultTheme="dark">
      <YStack testID="door" onPress={onPress} opacity="press:0.8" />
    </TamaguiProvider>,
  );
  const door = screen.getByTestId("door").props as Handlers & {
    onResponderMove: (e: GestureResponderEvent) => void;
    onResponderRelease: (e: GestureResponderEvent) => void;
  };

  await act(() => {
    door.onResponderGrant(touch(0, 0));
    door.onResponderMove(touch(0, 400));
    door.onResponderRelease(touch(0, 400));
  });
  expect(onPress).toHaveBeenCalledTimes(1);

  expect(door.onResponderTerminationRequest(touch(0, 400))).toBe(true);
});

test("the dock steps aside for a building without unmounting: a half-set goal survives", async () => {
  await render(
    <TamaguiProvider config={config} defaultTheme="dark">
      <HomeDock hidden programmes />
    </TamaguiProvider>,
  );
  const dock = screen.getByTestId("home-dock", { includeHiddenElements: true });
  expect(dock).toHaveStyle({ pointerEvents: "none" });
  expect(dock.props.accessibilityElementsHidden).toBe(true);
});

test("a phone on its side keeps the sessions only: the outings covered the whole village", async () => {
  const size = jest.spyOn(Dimensions, "get");
  const mount = (width: number, height: number) => {
    size.mockReturnValue({ width, height, scale: 2, fontScale: 1 });
    return render(
      <TamaguiProvider config={config} defaultTheme="dark">
        <HomeDock hidden={false} programmes />
      </TamaguiProvider>,
    );
  };
  try {
    const sideways = await mount(914, 411);
    expect(sideways.queryByTestId("outings")).toBeNull();
    await sideways.unmount();
    // A tablet on its side has the height for both.
    expect((await mount(1280, 800)).getByTestId("outings")).toBeTruthy();
  } finally {
    size.mockRestore();
  }
});
