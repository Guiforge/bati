/** @jest-environment node */

import { crossesThisWave, dayMood } from "@/src/engine/behaviour/mood";

const days = Array.from({ length: 3000 }, (_, i) => i + 1);

describe("dayMood", () => {
  test("one day keeps its mood, and each mood takes about a third of the days", () => {
    expect(days.map(dayMood)).toEqual(days.map(dayMood));
    for (const mood of ["misty", "birds", "plain"] as const) {
      const share = days.filter((d) => dayMood(d) === mood).length / days.length;
      expect(share).toBeGreaterThan(0.28);
      expect(share).toBeLessThan(0.39);
    }
  });
});

describe("crossesThisWave", () => {
  const share = (mood: string) => {
    const mine = days.filter((d) => dayMood(d) === mood).slice(0, 300);
    const waves = mine.flatMap((d) =>
      [0, 1, 2, 3, 4, 5, 6, 7].map((w) => crossesThisWave(d, w, "flock", 0.15)),
    );
    return waves.filter(Boolean).length / waves.length;
  };

  test("a flier without flights crosses every wave", () => {
    expect(days.slice(0, 50).every((d) => crossesThisWave(d, 3, "birds", undefined))).toBe(true);
  });

  test("a flock crosses about one wave in seven, three times as often on a bird day", () => {
    expect(share("plain")).toBeGreaterThan(0.1);
    expect(share("plain")).toBeLessThan(0.2);
    expect(share("birds")).toBeGreaterThan(0.38);
    expect(share("birds")).toBeLessThan(0.52);
  });
});
