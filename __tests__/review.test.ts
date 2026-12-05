// The device and the store are mocked: the channel, the native module, the preference and the
// session count. `maybeAskForReview` itself runs for real.
let store: Record<string, string> = {};
let total = 0;

function load(channel: string, native: { requestReview: jest.Mock } | null) {
  jest.resetModules();
  jest.doMock("@/src/distribution", () => ({ DISTRIBUTION: channel, PLUS_ON_SALE: false }));
  jest.doMock("expo", () => ({ requireOptionalNativeModule: () => native }));
  jest.doMock("@/db/preferences", () => ({
    getPreference: async (k: string) => store[k] ?? null,
    setPreference: (k: string, v: string) => {
      store[k] = v;
      return Promise.resolve();
    },
  }));
  jest.doMock("@/db/completed", () => ({
    getSessionAggregates: async () => ({ totalSessions: total, totalXp: 0, uniqueQuests: 0 }),
  }));
  jest.doMock("@/src/reportError", () => ({ reportError: jest.fn() }));
  return (require("@/src/review") as typeof import("@/src/review")).maybeAskForReview;
}

const quiet = { tierUp: false, bossDefeated: false };
const module_ = () => ({ requestReview: jest.fn(async () => true) });

beforeEach(() => {
  store = {};
  total = 3;
});

test("asks on a tier up", async () => {
  const n = module_();
  await load("play", n)({ ...quiet, tierUp: true });
  expect(n.requestReview).toHaveBeenCalledTimes(1);
});

test("asks when a boss fell today", async () => {
  const n = module_();
  await load("play", n)({ ...quiet, bossDefeated: true });
  expect(n.requestReview).toHaveBeenCalledTimes(1);
});

test("asks at the fifth session, and not at the fourth or the sixth", async () => {
  for (const [count, asked] of [
    [4, 0],
    [5, 1],
    [6, 0],
  ] as const) {
    store = {};
    total = count;
    const n = module_();
    await load("play", n)(quiet);
    expect(n.requestReview).toHaveBeenCalledTimes(asked);
  }
});

test("never at the first session, even with a boss and a tier up", async () => {
  total = 1;
  const n = module_();
  await load("play", n)({ tierUp: true, bossDefeated: true });
  expect(n.requestReview).not.toHaveBeenCalled();
});

test("asks once, never twice", async () => {
  const n = module_();
  const ask = load("play", n);
  await ask({ ...quiet, tierUp: true });
  await ask({ ...quiet, bossDefeated: true });
  total = 5;
  await ask(quiet);
  expect(n.requestReview).toHaveBeenCalledTimes(1);
  expect(store.reviewAsked).toBe("1");
});

test("a no-op without the module, and the flag is left alone", async () => {
  await load("play", null)({ ...quiet, tierUp: true });
  expect(store.reviewAsked).toBeUndefined();
});

test.each(["github", "fdroid"])("a no-op on %s even with the module", async (channel) => {
  const n = module_();
  await load(channel, n)({ ...quiet, tierUp: true });
  expect(n.requestReview).not.toHaveBeenCalled();
});
