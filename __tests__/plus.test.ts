import { type AppStateStatus, AppState as RealAppState } from "react-native";

// Read once: react-native loads it lazily, so a read after resetModules is another object.
const AppState = RealAppState;

// The device and the module are mocked, never the rule: the channel, the sale switch, the native
// module and the stored products are what `src/plus.ts` reads.
type Purchase = { productId: string; token: string; acknowledged: boolean; pending?: boolean };
type Native = {
  queryPurchases: jest.Mock<Promise<Purchase[]>, []>;
  queryProductDetails: jest.Mock;
  launchPurchase: jest.Mock<Promise<boolean>, [string]>;
  acknowledge: jest.Mock;
};

let store: Record<string, string> = {};

function load(opts: { channel: string; onSale: boolean; native: Native | null }) {
  jest.resetModules();
  jest.doMock("@/src/distribution", () => ({
    DISTRIBUTION: opts.channel,
    PLUS_ON_SALE: opts.onSale,
  }));
  jest.doMock("expo", () => ({ requireOptionalNativeModule: () => opts.native }));
  jest.doMock("react-native", () => ({ AppState }));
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
  queryProductDetails: jest.fn(async () => []),
  launchPurchase: jest.fn(async (_id: string) => true),
  acknowledge: jest.fn(async () => true),
});
const bought = (productId: string, acknowledged = true): Purchase => ({
  productId,
  token: "t",
  acknowledged,
});
const waiting: Purchase = {
  productId: "bati_plus",
  token: "t",
  acknowledged: false,
  pending: true,
};
const offline = (): Native => {
  const n = native([]);
  n.queryPurchases.mockRejectedValue(new Error("offline"));
  return n;
};
const play = (n: Native | null) => load({ channel: "play", onSale: true, native: n });
const OWNED = '["bati_plus"]';

/** What a launch does, then the answer content gets. */
async function launch(n: Native | null): Promise<boolean> {
  const { refreshPurchases, hasRight } = play(n);
  await refreshPurchases();
  return hasRight("creation");
}

beforeEach(() => {
  store = {};
});

describe("off sale", () => {
  test.each([
    ["fdroid", true],
    ["github", true],
    ["fdroid", false],
    ["github", false],
    ["play", false],
  ])("%s, on sale %s: every right, and the store is never asked", async (channel, onSale) => {
    const n = native([]);
    const { hasRight, refreshPurchases, buy } = load({ channel, onSale, native: n });
    await refreshPurchases();
    expect(await hasRight("creation")).toBe(true);
    expect(await buy("bati_plus")).toBe(false);
    expect(n.queryPurchases).not.toHaveBeenCalled();
    expect(n.launchPurchase).not.toHaveBeenCalled();
    expect(store).toEqual({});
  });
});

describe("on play, on sale", () => {
  test("no without a purchase", async () => {
    expect(await launch(native([]))).toBe(false);
  });

  test("bati_plus opens everything, is remembered without its token, and acknowledged", async () => {
    const n = native([bought("bati_plus", false)]);
    expect(await launch(n)).toBe(true);
    expect(store).toEqual({ ownedProducts: OWNED });
    expect(n.acknowledge).toHaveBeenCalledWith("t");
  });

  test.each(["other", "bati_plus_lifetime", "constructor"])(
    "a product that is not in the table (%s) opens nothing",
    async (id) => {
      expect(await launch(native([bought(id)]))).toBe(false);
      expect(store.ownedProducts).toBe("[]");
    },
  );

  test("a refund closes the right: the store answered without the purchase", async () => {
    store.ownedProducts = OWNED;
    expect(await launch(native([]))).toBe(false);
  });

  test("offline or without the module, what was last known stands", async () => {
    store.ownedProducts = OWNED;
    expect(await launch(offline())).toBe(true);
    expect(await launch(null)).toBe(true);
    expect(store.ownedProducts).toBe(OWNED);
  });

  test("a year offline takes nothing away", async () => {
    jest.useFakeTimers({ now: new Date("2027-01-01T12:00:00Z") });
    try {
      await launch(native([bought("bati_plus")]));
      jest.setSystemTime(new Date("2028-01-01T12:00:00Z"));
      expect(await launch(offline())).toBe(true);
    } finally {
      jest.useRealTimers();
    }
  });

  test("a right never waits for the store: it answers while the store hangs", async () => {
    store.ownedProducts = OWNED;
    const n = native([]);
    n.queryPurchases.mockReturnValue(new Promise(() => undefined));
    const { refreshPurchases, hasRight } = play(n);
    refreshPurchases();
    expect(await hasRight("creation")).toBe(true);
  });

  test("a pending purchase opens nothing and is not acknowledged, then clears while the app is closed", async () => {
    const n = native([waiting]);
    expect(await launch(n)).toBe(false);
    expect(n.acknowledge).not.toHaveBeenCalled();
    expect(await launch(native([bought("bati_plus", false)]))).toBe(true);
  });

  test("an acknowledge that fails keeps the right, and the next launch tries again", async () => {
    const n = native([bought("bati_plus", false)]);
    n.acknowledge.mockRejectedValueOnce(new Error("ack"));
    expect(await launch(n)).toBe(true);
    expect(await launch(n)).toBe(true);
    expect(n.acknowledge).toHaveBeenCalledTimes(2);
  });

  test("two reads at once ask the store and acknowledge once", async () => {
    const n = native([bought("bati_plus", false)]);
    const { refreshPurchases } = play(n);
    await Promise.all([refreshPurchases(), refreshPurchases()]);
    expect(n.queryPurchases).toHaveBeenCalledTimes(1);
    expect(n.acknowledge).toHaveBeenCalledTimes(1);
  });

  test("the return to the app asks again, going away does not", () => {
    let fire: (s: AppStateStatus) => void = () => undefined;
    const spy = jest.spyOn(AppState, "addEventListener").mockImplementation((_, listener) => {
      fire = listener as typeof fire;
      return { remove: jest.fn() };
    });
    const n = native([]);
    play(n).keepPurchasesInStep();
    fire("background");
    expect(n.queryPurchases).not.toHaveBeenCalled();
    fire("active");
    expect(n.queryPurchases).toHaveBeenCalledTimes(1);
    spy.mockRestore();
  });
});

describe("buy", () => {
  test("a purchase opens the right at once", async () => {
    const n = native([]);
    n.launchPurchase.mockImplementation(() => {
      n.queryPurchases.mockResolvedValue([bought("bati_plus", false)]);
      return Promise.resolve(true);
    });
    const { buy, hasRight } = play(n);
    expect(await buy("bati_plus")).toBe(true);
    expect(await hasRight("creation")).toBe(true);
    expect(n.acknowledge).toHaveBeenCalledTimes(1);
  });

  test("a read already under way when the sheet closes does not hide the purchase", async () => {
    const n = native([]);
    let stale: (v: Purchase[]) => void = () => undefined;
    n.queryPurchases.mockReturnValueOnce(new Promise((r) => (stale = r)));
    const { buy, refreshPurchases } = play(n);
    n.launchPurchase.mockImplementation(() => {
      refreshPurchases();
      n.queryPurchases.mockResolvedValue([bought("bati_plus")]);
      setImmediate(() => stale([]));
      return Promise.resolve(true);
    });
    expect(await buy("bati_plus")).toBe(true);
  });

  test("backing out, or a pending payment, opens nothing", async () => {
    const out = native([]);
    out.launchPurchase.mockResolvedValue(false);
    expect(await play(out).buy("bati_plus")).toBe(false);
    expect(await play(native([waiting])).buy("bati_plus")).toBe(false);
  });

  test("a refused card throws, and a product owned already does not", async () => {
    const refused = native([]);
    refused.launchPurchase.mockRejectedValue(new Error("refused"));
    await expect(play(refused).buy("bati_plus")).rejects.toThrow("refused");
    const again = native([bought("bati_plus")]);
    again.launchPurchase.mockRejectedValue(new Error("ITEM_ALREADY_OWNED"));
    expect(await play(again).buy("bati_plus")).toBe(true);
  });
});

describe("the pretend store of a dev build", () => {
  const states = { none: false, purchased: true, pending: false, refunded: false } as const;

  function dev() {
    const plus = load({ channel: "github", onSale: false, native: null });
    const { setFakeState } =
      require("@/src/purchaseSource.fake") as typeof import("@/src/purchaseSource.fake");
    return { ...plus, setFakeState };
  }

  test.each(Object.entries(states))("%s: creation %s", async (state, right) => {
    const { setFakeState, refreshPurchases, hasRight } = dev();
    setFakeState(state as keyof typeof states);
    await refreshPurchases();
    expect(await hasRight("creation")).toBe(right);
  });

  test("offline keeps what was bought, and switching it off frees everything", async () => {
    const { setFakeState, refreshPurchases, hasRight, buy } = dev();
    setFakeState("none");
    expect(await buy("bati_plus")).toBe(true);
    setFakeState("offline");
    await refreshPurchases();
    expect(await hasRight("creation")).toBe(true);
    setFakeState("refunded");
    await refreshPurchases();
    expect(await hasRight("creation")).toBe(false);
    setFakeState(null);
    expect(await hasRight("creation")).toBe(true);
  });

  test("a release never reads it", async () => {
    const g = globalThis as { __DEV__?: boolean };
    g.__DEV__ = false;
    try {
      const { setFakeState, hasRight } = dev();
      setFakeState("none");
      expect(await hasRight("creation")).toBe(true);
    } finally {
      g.__DEV__ = true;
    }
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
