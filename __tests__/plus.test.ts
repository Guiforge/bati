// The device and the module are mocked, never the rule: the channel, the sale switch, the native
// module and the stored cache are what `src/plus.ts` reads.
type Purchase = { productId: string; token: string; acknowledged: boolean };
type Native = { queryPurchases: jest.Mock<Promise<Purchase[]>, []>; acknowledge: jest.Mock };

let store: Record<string, string> = {};

function load(opts: { channel: string; onSale: boolean; native: Native | null }) {
  jest.resetModules();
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

const offline = (): Native => {
  const n = native([]);
  n.queryPurchases.mockRejectedValue(new Error("offline"));
  return n;
};
const play = (n: Native | null) => load({ channel: "play", onSale: true, native: n });

describe("hasRight", () => {
  test.each(["fdroid", "github"])("%s: always yes, on sale or not", async (channel) => {
    for (const onSale of [false, true]) {
      const n = native([]);
      expect(await load({ channel, onSale, native: n }).hasRight("creation")).toBe(true);
      expect(n.queryPurchases).not.toHaveBeenCalled();
    }
  });

  test("play, not on sale: yes, and the store is never asked", async () => {
    const n = native([]);
    expect(await load({ channel: "play", onSale: false, native: n }).hasRight("creation")).toBe(
      true,
    );
    expect(n.queryPurchases).not.toHaveBeenCalled();
  });

  test("play, on sale: no without a purchase", async () => {
    expect(await play(native([])).hasRight("creation")).toBe(false);
  });

  test("bati_plus opens everything, is remembered without its token, and acknowledged", async () => {
    const n = native([bought("bati_plus", false)]);
    expect(await play(n).hasRight("creation")).toBe(true);
    expect(store).toEqual({ ownedProducts: '["bati_plus"]' });
    expect(n.acknowledge).toHaveBeenCalledWith("t");
  });

  test.each(["other", "bati_plus_lifetime", "constructor"])(
    "a product that is not in the table (%s) opens nothing",
    async (id) => {
      expect(await play(native([bought(id)])).hasRight("creation")).toBe(false);
      expect(store.ownedProducts).toBe("[]");
    },
  );

  test("a refund closes the right: the store answered without the purchase", async () => {
    store.ownedProducts = '["bati_plus"]';
    expect(await play(native([])).hasRight("creation")).toBe(false);
    expect(store.ownedProducts).toBe("[]");
  });

  test("offline or without the module, what was last known stands", async () => {
    store.ownedProducts = '["bati_plus"]';
    expect(await play(offline()).hasRight("creation")).toBe(true);
    expect(await play(null).hasRight("creation")).toBe(true);
    expect(store.ownedProducts).toBe('["bati_plus"]');
  });

  test("a year offline takes nothing away", async () => {
    jest.useFakeTimers({ now: new Date("2027-01-01T12:00:00Z") });
    try {
      await play(native([bought("bati_plus")])).hasRight("creation");
      jest.setSystemTime(new Date("2028-01-01T12:00:00Z"));
      expect(await play(offline()).hasRight("creation")).toBe(true);
    } finally {
      jest.useRealTimers();
    }
  });

  test("offline and never bought: no", async () => {
    expect(await play(offline()).hasRight("creation")).toBe(false);
  });

  test("an acknowledge that throws still opens the right and remembers it", async () => {
    const n = native([bought("bati_plus", false)]);
    n.acknowledge.mockRejectedValue(new Error("ack"));
    expect(await play(n).hasRight("creation")).toBe(true);
    expect(store.ownedProducts).toBe('["bati_plus"]');
  });

  test("two questions at once ask the store and acknowledge once", async () => {
    const n = native([bought("bati_plus", false)]);
    const { hasRight } = play(n);
    expect(await Promise.all([hasRight("creation"), hasRight("creation")])).toEqual([true, true]);
    expect(n.queryPurchases).toHaveBeenCalledTimes(1);
    expect(n.acknowledge).toHaveBeenCalledTimes(1);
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
