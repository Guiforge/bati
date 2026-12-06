import { renderHook, waitFor } from "@testing-library/react-native";

// The device and the module are mocked, never the rule: the channel, the sale switch, the native
// module and the stored cache are what `src/plus.ts` reads.
type Purchase = { productId: string; token: string; acknowledged: boolean };
type Native = { queryPurchases: jest.Mock<Promise<Purchase[]>, []>; acknowledge: jest.Mock };

let store: Record<string, string> = {};
// resetModules gives each load a fresh registry, and a second React would break the hooks.
const React = require("react");

function load(opts: { channel: string; onSale: boolean; native: Native | null }) {
  jest.resetModules();
  jest.doMock("react", () => React);
  jest.doMock("@/src/distribution", () => ({
    DISTRIBUTION: opts.channel,
    PLUS_ON_SALE: opts.onSale,
  }));
  jest.doMock("expo", () => ({ requireOptionalNativeModule: () => opts.native }));
  jest.doMock("@/db/preferences", () => ({
    getPreference: async (k: string) => store[k] ?? null,
    setPreference: (k: string, v: string) => {
      store[k] = v;
      return Promise.resolve();
    },
  }));
  jest.doMock("@/src/reportError", () => ({ reportError: jest.fn() }));
  return require("@/src/plus") as typeof import("@/src/plus");
}

const native = (owned: Purchase[]): Native => ({
  queryPurchases: jest.fn(async () => owned),
  acknowledge: jest.fn(async () => true),
});
const bought = (productId: string, acknowledged = true): Purchase => ({
  productId,
  token: "t",
  acknowledged,
});

beforeEach(() => {
  store = {};
});

describe("usePlus", () => {
  test.each(["fdroid", "github"])("%s: always true, on sale or not", async (channel) => {
    for (const onSale of [false, true]) {
      const { usePlus } = load({ channel, onSale, native: null });
      expect((await renderHook(() => usePlus())).result.current).toBe(true);
    }
  });

  test("play, not on sale: true at the first frame, the module is never asked", async () => {
    const n = native([]);
    const { usePlus } = load({ channel: "play", onSale: false, native: n });
    expect((await renderHook(() => usePlus())).result.current).toBe(true);
    expect(n.queryPurchases).not.toHaveBeenCalled();
  });

  test("play, on sale: false without a purchase", async () => {
    const { usePlus } = load({ channel: "play", onSale: true, native: native([]) });
    const { result } = await renderHook(() => usePlus());
    expect(result.current).toBe(false);
    await waitFor(() => expect(store.plusEntitledCache).toMatch(/^0:\d+$/));
    expect(result.current).toBe(false);
  });

  test("play, on sale: true once a product is owned, which is cached and acknowledged", async () => {
    const n = native([bought("bati_plus_lifetime", false)]);
    const { usePlus } = load({ channel: "play", onSale: true, native: n });
    const { result } = await renderHook(() => usePlus());
    await waitFor(() => expect(result.current).toBe(true));
    expect(store.plusEntitledCache).toMatch(/^1:\d+$/);
    expect(n.acknowledge).toHaveBeenCalledWith("t");
  });

  test("play, on sale: a product that is not ours does not unlock", async () => {
    const { usePlus } = load({ channel: "play", onSale: true, native: native([bought("other")]) });
    const { result } = await renderHook(() => usePlus());
    await waitFor(() => expect(store.plusEntitledCache).toMatch(/^0:\d+$/));
    expect(result.current).toBe(false);
  });

  test("play, on sale, module absent: the cached entitlement is used", async () => {
    store.plusEntitledCache = `1:${Date.now()}`;
    const { usePlus } = load({ channel: "play", onSale: true, native: null });
    const { result } = await renderHook(() => usePlus());
    await waitFor(() => expect(result.current).toBe(true));
  });

  test("play, on sale, module throwing: the cache answers", async () => {
    store.plusEntitledCache = `1:${Date.now()}`;
    const n = native([]);
    n.queryPurchases.mockRejectedValue(new Error("offline"));
    const { usePlus } = load({ channel: "play", onSale: true, native: n });
    const { result } = await renderHook(() => usePlus());
    await waitFor(() => expect(result.current).toBe(true));
  });
});

describe("entitlement edge cases", () => {
  const DAY = 86_400_000;

  test("an acknowledge that throws still grants a fresh purchase and caches it", async () => {
    const n = native([bought("bati_plus", false)]);
    n.acknowledge.mockRejectedValue(new Error("ack"));
    const { usePlus } = load({ channel: "play", onSale: true, native: n });
    const { result } = await renderHook(() => usePlus());
    await waitFor(() => expect(result.current).toBe(true));
    expect(store.plusEntitledCache).toMatch(/^1:/);
  });

  test("concurrent reads acknowledge a token once", async () => {
    const n = native([]);
    let release: (v: Purchase[]) => void = () => undefined;
    n.queryPurchases.mockReturnValue(new Promise((r) => (release = r)));
    const { usePlus } = load({ channel: "play", onSale: true, native: n });
    const first = await renderHook(() => usePlus());
    const second = await renderHook(() => usePlus());
    release([bought("bati_plus", false)]);
    await waitFor(() => expect(first.result.current && second.result.current).toBe(true));
    expect(n.queryPurchases).toHaveBeenCalledTimes(1);
    expect(n.acknowledge).toHaveBeenCalledTimes(1);
  });

  test("an offline cached yes is honoured inside the grace window", async () => {
    store.plusEntitledCache = `1:${Date.now() - 29 * DAY}`;
    const n = native([]);
    n.queryPurchases.mockRejectedValue(new Error("offline"));
    const { usePlus } = load({ channel: "play", onSale: true, native: n });
    const { result } = await renderHook(() => usePlus());
    await waitFor(() => expect(result.current).toBe(true));
  });

  test("an offline cached yes is refused after the grace window", async () => {
    store.plusEntitledCache = `1:${Date.now() - 31 * DAY}`;
    const n = native([]);
    n.queryPurchases.mockRejectedValue(new Error("offline"));
    const { usePlus } = load({ channel: "play", onSale: true, native: n });
    const { result } = await renderHook(() => usePlus());
    await waitFor(() => expect(n.queryPurchases).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 20));
    expect(result.current).toBe(false);
  });

  test("a query failure with no cache gives false", async () => {
    const n = native([]);
    n.queryPurchases.mockRejectedValue(new Error("offline"));
    const { usePlus } = load({ channel: "play", onSale: true, native: n });
    const { result } = await renderHook(() => usePlus());
    await waitFor(() => expect(n.queryPurchases).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 20));
    expect(result.current).toBe(false);
  });
});

describe("canCreate", () => {
  test("true at any count while no limit is set, whatever the entitlement", async () => {
    const { canCreate } = load({ channel: "play", onSale: true, native: native([]) });
    for (const count of [0, 5, 10_000]) {
      expect(await canCreate("exercises", async () => count)).toBe(true);
      expect(await canCreate("quests", async () => count)).toBe(true);
    }
  });

  test("reads no count while no limit is set", async () => {
    const { canCreate } = load({ channel: "play", onSale: true, native: native([]) });
    const count = jest.fn(async () => 0);
    await canCreate("quests", count);
    expect(count).not.toHaveBeenCalled();
  });
});
