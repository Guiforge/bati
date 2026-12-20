import { renderHook, waitFor } from "@testing-library/react-native";
import { type GagKeptInput, useGagKept } from "@/components/village/useGagKept";
import { getGagKept, writeGagKeptOnce } from "@/db/village";
import type { BuildingId } from "@/src/engine/scene/types";

// `villageGagKept` (rank-9 gags a hero keeps): a preference of the shape of the claimed stages, written once.
let mockStore: Record<string, string> = {};
let mockGetFails = false;
let mockGetFailsOnce = false;
const mockReport = jest.fn();
jest.mock("@/src/reportError", () => ({ reportError: (...a: unknown[]) => mockReport(...a) }));
let mockSetFails = false;
const mockSet = jest.fn((key: string, value: string) => {
  if (mockSetFails) return Promise.reject(new Error("write failed"));
  mockStore[key] = value;
  return Promise.resolve();
});
jest.mock("@/db/client", () => ({ db: {}, schema: {}, runMigrations: jest.fn() }));
jest.mock("@/db/preferences", () => ({
  getPreference: (key: string) => {
    if (mockGetFails || mockGetFailsOnce) {
      mockGetFailsOnce = false;
      return Promise.reject(new Error("read failed"));
    }
    return Promise.resolve(mockStore[key] ?? null);
  },
  setPreference: (key: string, value: string) => mockSet(key, value),
}));

const KEY = "villageGagKept";

beforeEach(() => {
  mockStore = {};
  mockGetFails = false;
  mockGetFailsOnce = false;
  mockSetFails = false;
  mockSet.mockClear();
  mockReport.mockClear();
});

describe("getGagKept and writeGagKeptOnce", () => {
  test("absent reads as null, present as a parsed claim", async () => {
    expect(await getGagKept()).toBeNull();
    mockStore[KEY] = '{"forge":10,"nobody":10}';
    expect(await getGagKept()).toEqual({ forge: 10 });
  });

  test("writes when the key is absent, in one write, and says so", async () => {
    expect(await writeGagKeptOnce({ forge: 10, farm: 10 })).toBe(true);
    expect(mockSet).toHaveBeenCalledTimes(1);
    expect(JSON.parse(mockStore[KEY] ?? "null")).toEqual({ forge: 10, farm: 10 });
  });

  test("a second call never overwrites, and says so", async () => {
    await writeGagKeptOnce({ forge: 10 });
    expect(await writeGagKeptOnce({ forge: 10, farm: 10 })).toBe(false);
    expect(JSON.parse(mockStore[KEY] ?? "null")).toEqual({ forge: 10 });
  });

  test("an empty result is written as {} and counts as written", async () => {
    expect(await writeGagKeptOnce({})).toBe(true);
    expect(mockStore[KEY]).toBe("{}");
    expect(await writeGagKeptOnce({ forge: 10 })).toBe(false);
    expect(mockStore[KEY]).toBe("{}");
  });

  test("a failed read writes nothing and the failure reaches the caller", async () => {
    mockGetFails = true;
    await expect(writeGagKeptOnce({ forge: 10 })).rejects.toThrow("read failed");
    expect(mockSet).not.toHaveBeenCalled();
  });

  test("a failed write leaves the key absent: the next call writes", async () => {
    mockSetFails = true;
    await expect(writeGagKeptOnce({ forge: 10 })).rejects.toThrow("write failed");
    mockSetFails = false;
    expect(await writeGagKeptOnce({ forge: 10 })).toBe(true);
    expect(JSON.parse(mockStore[KEY] ?? "null")).toEqual({ forge: 10 });
  });
});

describe("useGagKept", () => {
  // watchtower extends archery_range
  const upgrades = { watchtower: "archery_range" } as const;
  const levels = { forge: 10, farm: 8, archery_range: 9, watchtower: 3 } as unknown as Record<
    BuildingId,
    number
  >;
  const ready: GagKeptInput = {
    levels,
    claimed: {},
    bases: { watchtower: 9 },
    upgrades,
    amorceDone: true,
  };
  const written = () => (mockStore[KEY] === undefined ? undefined : JSON.parse(mockStore[KEY]));
  // let the hook's reads settle before saying nothing was written
  const settle = () => new Promise((r) => setTimeout(r, 20));

  test("everything read and the amorce done: writes the kept gags once", async () => {
    const { rerender } = await renderHook((p: GagKeptInput) => useGagKept(p), {
      initialProps: ready,
    });
    await waitFor(() =>
      expect(written()).toEqual({ forge: 10, archery_range: 10, watchtower: 10 }),
    );
    await rerender({ ...ready });
    await settle();
    expect(mockSet).toHaveBeenCalledTimes(1);
  });

  test("only the drawn rank counts: a claimed stage under the level holds a gag back", async () => {
    await renderHook(() => useGagKept({ ...ready, claimed: { forge: 8, archery_range: 9 } }));
    await waitFor(() => expect(written()).toEqual({ archery_range: 10, watchtower: 10 }));
  });

  test("nothing to keep: {} is written, and counts as written", async () => {
    await renderHook(() => useGagKept({ ...ready, levels: { forge: 2 } as never, bases: {} }));
    await waitFor(() => expect(mockStore[KEY]).toBe("{}"));
  });

  test("the key already there: nothing is written, whatever it holds", async () => {
    mockStore[KEY] = "{}";
    await renderHook(() => useGagKept(ready));
    await settle();
    expect(mockSet).not.toHaveBeenCalled();
    expect(mockStore[KEY]).toBe("{}");
  });

  test("the amorce not done: nothing yet, then it is written when it is", async () => {
    const { rerender } = await renderHook((p: GagKeptInput) => useGagKept(p), {
      initialProps: { ...ready, amorceDone: false },
    });
    await settle();
    expect(mockSet).not.toHaveBeenCalled();
    await rerender({ ...ready, amorceDone: true });
    await waitFor(() =>
      expect(written()).toEqual({ forge: 10, archery_range: 10, watchtower: 10 }),
    );
  });

  test.each([
    ["the scene unread", { levels: null }],
    ["the stages unread or failed", { claimed: null }],
    ["the bases unread or failed (null, never {})", { bases: null }],
  ])("%s: nothing is written", async (_, patch) => {
    await renderHook(() => useGagKept({ ...ready, ...patch }));
    await settle();
    expect(mockSet).not.toHaveBeenCalled();
  });

  test("a failed read of the key is reported, and the floor follows the write that lands", async () => {
    mockGetFailsOnce = true;
    const { result } = await renderHook(() => useGagKept(ready));
    await waitFor(() =>
      expect(written()).toEqual({ forge: 10, archery_range: 10, watchtower: 10 }),
    );
    expect(mockReport).toHaveBeenCalledWith("village.gagKept", expect.any(Error));
    await waitFor(() =>
      expect(result.current).toEqual({ forge: 10, archery_range: 10, watchtower: 10 }),
    );
  });

  test("a failed bases read writes nothing, and the next visit tries again", async () => {
    const failed = await renderHook(() => useGagKept({ ...ready, bases: null }));
    await settle();
    expect(mockSet).not.toHaveBeenCalled();
    await failed.unmount();
    await renderHook(() => useGagKept(ready));
    await waitFor(() =>
      expect(written()).toEqual({ forge: 10, archery_range: 10, watchtower: 10 }),
    );
  });
});
