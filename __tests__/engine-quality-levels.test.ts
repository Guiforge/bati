/** @jest-environment node */
import { initialLevel, LITE_BELOW_BYTES } from "@/src/engine/quality/levels";

test("the cut sits at 3.5 GiB (questions/G8-28.md)", () => {
  expect(LITE_BELOW_BYTES).toBe(3_758_096_384);
});

test("a roomy phone starts rich", () => {
  expect(initialLevel({ lowRam: false, totalMemBytes: 8e9 })).toBe("rich");
});

test("a phone Android flags low RAM starts lite whatever it reports", () => {
  expect(initialLevel({ lowRam: true, totalMemBytes: 8e9 })).toBe("lite");
});

test("3 GB starts lite", () => {
  expect(initialLevel({ lowRam: false, totalMemBytes: 3e9 })).toBe("lite");
});

test("exactly the threshold starts rich", () => {
  expect(initialLevel({ lowRam: false, totalMemBytes: LITE_BELOW_BYTES })).toBe("rich");
});

test("one byte under the threshold starts lite", () => {
  expect(initialLevel({ lowRam: false, totalMemBytes: LITE_BELOW_BYTES - 1 })).toBe("lite");
});

test("a phone sold as 4 GB reporting 3.7 GiB starts rich", () => {
  expect(initialLevel({ lowRam: false, totalMemBytes: 3.7 * 1024 ** 3 })).toBe("rich");
});

test("the missing-native-module fallback (Infinity) starts rich", () => {
  expect(initialLevel({ lowRam: false, totalMemBytes: Number.POSITIVE_INFINITY })).toBe("rich");
});

test("never picks standard, in v1 nothing selects it", () => {
  const levels = [0, 1e9, 3e9, LITE_BELOW_BYTES, 4e9, 8e9, Number.POSITIVE_INFINITY].flatMap(
    (m) => [
      initialLevel({ lowRam: false, totalMemBytes: m }),
      initialLevel({ lowRam: true, totalMemBytes: m }),
    ],
  );
  expect(levels.filter((l) => l === "standard")).toEqual([]);
  expect(new Set(levels)).toEqual(new Set(["rich", "lite"]));
});
