import { act, renderHook } from "@testing-library/react-native";

import { useBossHitHaptics } from "@/hooks/useBossHitHaptics";
import { useSessionStore } from "@/stores/session";

// The store lands a hit and moves to the next step in one write, so the hook lives above the step
// views: these drive the store the way `completeExercise` does and count `success`.

jest.mock("@/db/client", () => ({ db: {}, schema: {}, runMigrations: jest.fn() }));
const mockSuccess = jest.fn();
jest.mock("@/hooks/useHaptics", () => ({ useHaptics: () => ({ success: mockSuccess }) }));

const hit = (isCritical: boolean) => ({ damage: 40, isCritical, weaknessBonus: false }) as never;
const fight = (currentHp: number) => ({ currentHp, totalHp: 400 }) as never;
const land = (over: object) => act(() => useSessionStore.setState(over));

beforeEach(() => {
  mockSuccess.mockClear();
  useSessionStore.setState({
    status: "running",
    lastDamageResult: null,
    bossFight: fight(400),
  });
});

test("a critical hit is felt once, though the step view changes in the same write", async () => {
  await renderHook(() => useBossHitHaptics());
  const crit = hit(true);
  await land({ lastDamageResult: crit, bossFight: fight(360), status: "resting" });
  expect(mockSuccess).toHaveBeenCalledTimes(1);

  await land({ status: "running" });
  expect(mockSuccess).toHaveBeenCalledTimes(1);
});

test("an ordinary hit is not felt", async () => {
  await renderHook(() => useBossHitHaptics());
  await land({ lastDamageResult: hit(false), bossFight: fight(360), status: "resting" });
  expect(mockSuccess).not.toHaveBeenCalled();
});

test("the blow that fells the boss is felt, critical or not", async () => {
  await renderHook(() => useBossHitHaptics());
  await land({ lastDamageResult: hit(false), bossFight: fight(0), status: "resting" });
  expect(mockSuccess).toHaveBeenCalledTimes(1);
});

test("the last set's blow is left to the victory screen, so it buzzes once", async () => {
  await renderHook(() => useBossHitHaptics());
  await land({ lastDamageResult: hit(true), bossFight: fight(0), status: "finished" });
  expect(mockSuccess).not.toHaveBeenCalled();
});

test("a hit already in the store at mount (a resumed session) is not replayed", async () => {
  useSessionStore.setState({ lastDamageResult: hit(true), bossFight: fight(0) });
  await renderHook(() => useBossHitHaptics());
  expect(mockSuccess).not.toHaveBeenCalled();
});
