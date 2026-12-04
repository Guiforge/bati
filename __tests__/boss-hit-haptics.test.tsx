import { act, renderHook } from "@testing-library/react-native";

import { useBossHitHaptics } from "@/hooks/useBossHitHaptics";
import { useSessionStore } from "@/stores/session";

// The store lands a hit and moves to the next step in one write, so the hook lives above the step
// views: these drive the store the way `completeExercise` does and count `success`.

jest.mock("@/db/client", () => ({ db: {}, schema: {}, runMigrations: jest.fn() }));
const mockSuccess = jest.fn();
jest.mock("@/hooks/useHaptics", () => ({ useHaptics: () => ({ success: mockSuccess }) }));

const hit = (isCritical: boolean) =>
  ({ damage: 40, isCritical, weaknessBonus: false, roundIndex: 0, exerciseIndex: 0 }) as never;
const fight = (currentHp: number) => ({ currentHp, totalHp: 400 }) as never;
const quest = {
  exercises: [{ exercise: { id: 1 } }, { exercise: { id: 2 } }],
  rounds: 2,
  restSeconds: 30,
} as never;
const land = (over: object) => act(() => useSessionStore.setState(over));

beforeEach(() => {
  mockSuccess.mockClear();
  useSessionStore.setState({
    status: "running",
    quest,
    currentExerciseIndex: 0,
    lastDamageResult: null,
    pendingDamage: [],
    bossFight: fight(400),
  });
});

test("a critical hit is felt once, though the step view changes in the same write", async () => {
  await renderHook(() => useBossHitHaptics());
  await land({ pendingDamage: [hit(true)], bossFight: fight(360), status: "resting" });
  expect(mockSuccess).toHaveBeenCalledTimes(1);

  await land({ status: "running" });
  expect(mockSuccess).toHaveBeenCalledTimes(1);
});

test("correcting the last set rebuilds the hit but does not buzz again", async () => {
  await renderHook(() => useBossHitHaptics());
  await land({ pendingDamage: [hit(true)], bossFight: fight(360), status: "resting" });
  expect(mockSuccess).toHaveBeenCalledTimes(1);

  await land({ lastDamageResult: hit(true), pendingDamage: [hit(true)] });
  expect(mockSuccess).toHaveBeenCalledTimes(1);
});

test("an ordinary hit is not felt", async () => {
  await renderHook(() => useBossHitHaptics());
  await land({ pendingDamage: [hit(false)], bossFight: fight(360), status: "resting" });
  expect(mockSuccess).not.toHaveBeenCalled();
});

test("a mid-session kill is felt, critical or not", async () => {
  await renderHook(() => useBossHitHaptics());
  await land({ pendingDamage: [hit(false)], bossFight: fight(0), status: "resting" });
  expect(mockSuccess).toHaveBeenCalledTimes(1);
});

test("the last set's blow is left to the victory screen when the session finishes", async () => {
  await renderHook(() => useBossHitHaptics());
  await land({ pendingDamage: [hit(true)], bossFight: fight(0), status: "finished" });
  expect(mockSuccess).not.toHaveBeenCalled();
});

test("the last set's blow is left to the victory screen on the default rest path", async () => {
  await renderHook(() => useBossHitHaptics());
  // `advanceAfterSet`: the last rest keeps the session open, the index points past the last movement.
  await land({
    pendingDamage: [hit(true)],
    bossFight: fight(0),
    status: "resting",
    currentExerciseIndex: 2,
  });
  expect(mockSuccess).not.toHaveBeenCalled();
});

test("a hit already in the store at mount (a resumed session) is not replayed", async () => {
  useSessionStore.setState({ pendingDamage: [hit(true)], bossFight: fight(0) });
  await renderHook(() => useBossHitHaptics());
  expect(mockSuccess).not.toHaveBeenCalled();
});
