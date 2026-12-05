import {
  formatClock,
  formatDistance,
  formatElevation,
  formatPace,
  formatRate,
  formatRateAt,
} from "@/constants/distanceFormat";
import { RULES } from "@/src/gps/track";

// A pace or a speed: the same two numbers, printed in the shape the hero chose.
describe("formatRate", () => {
  test("a speed reads km/h, in the hero's decimal separator, in km and in miles", () => {
    expect(formatRate(18_400, 3_600_000, "metric", "fr", "speed")).toBe("18,4 km/h");
    expect(formatRate(18_400, 3_600_000, "metric", "en", "speed")).toBe("18.4 km/h");
    expect(formatRate(18_400, 3_600_000, "imperial", "en", "speed")).toBe("11.4 mph");
  });

  test("a pace reads min per unit", () => {
    expect(formatRate(1000, 312_000, "metric", "fr", "pace")).toBe("5:12 /km");
    expect(formatRate(1000, 312_000, "imperial", "en", "pace")).toBe("8:22 /mi");
    expect(formatRate(1000, 312_000, "metric", "en", "pace")).toBe("5:12 /km");
  });

  test("a ride under the moving threshold says nothing, like a pace does", () => {
    expect(formatRate(RULES.movingThresholdM - 0.01, 28_000, "metric", "en", "speed")).toBe("...");
    expect(formatRate(1000, 0, "metric", "en", "speed")).toBe("...");
  });

  test("an instant speed goes through the same rule", () => {
    expect(formatRateAt(18_400 / 3600, "metric", "fr", "speed")).toBe("18,4 km/h");
    expect(formatRateAt(1000 / 312, "metric", "fr", "pace")).toBe("5:12 /km");
  });
});

// Russian writes its metric symbols in Cyrillic; a Latin "km" there read as untranslated.
test("Russian reads м, км, /км and км/ч, and keeps the imperial symbols", () => {
  expect(formatDistance(8100, "metric", "ru")).toBe("8,10 км");
  expect(formatDistance(500, "metric", "ru")).toBe("500 м");
  expect(formatRate(1000, 358_000, "metric", "ru", "pace")).toBe("5:58 /км");
  expect(formatRate(18_400, 3_600_000, "metric", "ru", "speed")).toBe("18,4 км/ч");
  expect(formatElevation(245, "metric", "ru")).toBe("245 м");
  expect(formatRate(1000, 312_000, "imperial", "ru", "pace")).toBe("8:22 /mi");
});

// The helper is the only converter in the app, so the numbers below are the contract: a mile is
// 1609.344 m and a foot 0.3048 m, exactly, and nothing here may round its way past a threshold.

describe("formatDistance", () => {
  test("metric reads metres below a kilometre and kilometres above", () => {
    expect(formatDistance(0, "metric", "en")).toBe("0 m");
    expect(formatDistance(100, "metric", "en")).toBe("100 m");
    expect(formatDistance(999, "metric", "en")).toBe("999 m");
    expect(formatDistance(1000, "metric", "en")).toBe("1.00 km");
    expect(formatDistance(42_195, "metric", "en")).toBe("42.20 km");
  });

  /** Rounding happens before the threshold: 999.6 m must not print as "1000 m". */
  test("the metric cut-over is on the rounded metre, not the raw one", () => {
    expect(formatDistance(999.4, "metric", "en")).toBe("999 m");
    expect(formatDistance(999.6, "metric", "en")).toBe("1.00 km");
  });

  test("imperial reads feet below a mile and miles above", () => {
    expect(formatDistance(0, "imperial", "en")).toBe("0 ft");
    expect(formatDistance(100, "imperial", "en")).toBe("328 ft");
    expect(formatDistance(999, "imperial", "en")).toBe("3278 ft");
    // 1000 m is well under a mile, so it is still feet — the unit switches at the mile, not at
    // the kilometre. Getting this wrong is how "1.00 mi" ends up meaning a kilometre.
    expect(formatDistance(1000, "imperial", "en")).toBe("3281 ft");
  });

  test("one mile is 1609.344 m, exactly, and the boundary sits on it", () => {
    // Whole metres first, like the stored row: 1609.344 is the 1609 m a row keeps, 5279 ft.
    expect(formatDistance(1610, "imperial", "en")).toBe("1.00 mi");
    expect(formatDistance(1609.0, "imperial", "en")).toBe("5279 ft");
    expect(formatDistance(42_195, "imperial", "en")).toBe("26.22 mi");
  });

  test("the live float and the stored whole metre print the same figure", () => {
    // 391.3 m is 1283.9 ft raw and 1282.9 ft once stored as 391 m: one outing, two screens.
    expect(formatDistance(391.3, "imperial", "en")).toBe(formatDistance(391, "imperial", "en"));
    expect(formatDistance(1234.4, "imperial", "en")).toBe(formatDistance(1234, "imperial", "en"));
  });

  test("a distance that is not a number says so instead of printing NaN", () => {
    expect(formatDistance(Number.NaN, "metric", "en")).toBe("...");
    expect(formatDistance(-1, "imperial", "en")).toBe("...");
  });
});

describe("formatPace", () => {
  test("five minutes for a kilometre", () => {
    expect(formatPace(1000, 300_000, "metric", "en")).toBe("5:00 /km");
  });

  test("the same run, per mile", () => {
    // 300 s/km × 1.609344 = 482.8 s = 8:03.
    expect(formatPace(1000, 300_000, "imperial", "en")).toBe("8:03 /mi");
    expect(formatPace(1609.344, 482_803, "imperial", "en")).toBe("8:03 /mi");
  });

  test("minutes are not clamped to an hour", () => {
    expect(formatPace(100, 378_000, "metric", "en")).toBe("63:00 /km");
  });

  test("nothing covered, or no time on the clock, is not a pace", () => {
    expect(formatPace(0, 300_000, "metric", "en")).toBe("...");
    expect(formatPace(1000, 0, "metric", "en")).toBe("...");
    expect(formatPace(Number.NaN, 1, "metric", "en")).toBe("...");
  });

  // Live on a Fairphone 6, twenty-eight seconds into a walk that had not started: the panel read
  // "0 m" and "20049:10 /km" on the line under it. Receiver noise arrives before the anchor moves,
  // and a pace divided by centimetres is not surprising, it is nonsense.
  test("receiver noise under the reducer's threshold is not a pace", () => {
    expect(formatPace(0.02, 28_000, "metric", "en")).toBe("...");
    expect(formatPace(RULES.movingThresholdM - 0.01, 28_000, "metric", "en")).toBe("...");
    expect(formatPace(RULES.movingThresholdM, 28_000, "metric", "en")).toBe("46:40 /km");
  });
});

/**
 * The recap printed "31 min 33s" through the estimate's formatter, wrapped it onto two lines at
 * 22 px, and disagreed with the panel the hero had just spent half an hour reading, which said
 * "31:33". One shape, one function.
 */
describe("formatClock", () => {
  test("milliseconds in, m:ss out", () => {
    expect(formatClock(0)).toBe("0:00");
    expect(formatClock(5_000)).toBe("0:05");
    expect(formatClock(65_000)).toBe("1:05");
    expect(formatClock(1_893_000)).toBe("31:33");
  });

  test("the leftover second is floored, never rounded up past its own minute", () => {
    expect(formatClock(59_999)).toBe("0:59");
    expect(formatClock(119_999)).toBe("1:59");
  });

  test("minutes wrap into hours, but only once there is an hour", () => {
    // The rule below the hour is unchanged: "0:14" for fourteen minutes would be wrong.
    expect(formatClock(3_599_000)).toBe("59:59");
    // Past it, hours. This is the 56 px figure of the session screen and the first thing the
    // ongoing notification says, and a two-hour ride used to read "127:34" in both places.
    expect(formatClock(3_600_000)).toBe("1:00:00");
    expect(formatClock(7_214_000)).toBe("2:00:14");
    expect(formatClock(7_654_000)).toBe("2:07:34");
  });

  test("a clock that is not a number says so instead of printing NaN", () => {
    expect(formatClock(Number.NaN)).toBe("...");
    expect(formatClock(-1)).toBe("...");
  });
});

describe("formatElevation", () => {
  // A height is never a distance on the road: 1200 m of climb is a mountain day, and "1.20 km"
  // reads as how far it was.
  test("stays in metres, or feet, however high", () => {
    expect(formatElevation(0, "metric", "en")).toBe("0 m");
    expect(formatElevation(245.4, "metric", "en")).toBe("245 m");
    expect(formatElevation(1200, "metric", "en")).toBe("1200 m");
    expect(formatElevation(1200, "imperial", "en")).toBe("3937 ft");
  });

  test("refuses what is not a height", () => {
    expect(formatElevation(Number.NaN, "metric", "en")).toBe("...");
    expect(formatElevation(-3, "metric", "en")).toBe("...");
  });
});

describe("formatDistance in a language", () => {
  const { formatDistance: format } =
    require("../constants/distanceFormat") as typeof import("../constants/distanceFormat");

  it("writes the language's decimal separator", () => {
    expect(format(13_200, "metric", "fr")).toMatch(/^13,20\skm$/);
    expect(format(13_200, "metric", "de")).toBe("13,20 km");
    expect(format(13_200, "metric", "en")).toBe("13.20 km");
  });
});
