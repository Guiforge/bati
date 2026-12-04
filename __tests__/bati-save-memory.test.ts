import { deviceMemory } from "@/modules/bati-save";
import { initialLevel } from "@/src/engine/quality/levels";

let mockNative: object | null = null;
jest.mock("expo", () => ({ requireOptionalNativeModule: () => mockNative }));

test("hands back the memory class the native module reports", () => {
  mockNative = { ramInfo: () => ({ lowRam: true, totalMemBytes: 2e9 }) };

  expect(deviceMemory()).toEqual({ lowRam: true, totalMemBytes: 2e9 });
});

test("without the native module it reports unlimited memory and starts rich", () => {
  mockNative = null;

  expect(deviceMemory()).toEqual({ lowRam: false, totalMemBytes: Number.POSITIVE_INFINITY });
  expect(initialLevel(deviceMemory())).toBe("rich");
});
