/**
 * @jest-environment node
 */
import assert from "node:assert/strict";
import { bandAt, lightAt, nextBandEdge } from "@/src/village/light";

const at = (h: number, m: number) => new Date(2026, 10, 9, h, m);

describe("village light", () => {
  test("6:59 is night", () => {
    expect(lightAt(at(6, 59), { dayOnly: false })).toBe("night");
  });
  test("7:00 is day", () => {
    expect(lightAt(at(7, 0), { dayOnly: false })).toBe("day");
  });
  test("19:59 is day", () => {
    expect(lightAt(at(19, 59), { dayOnly: false })).toBe("day");
  });
  test("20:00 is night", () => {
    expect(lightAt(at(20, 0), { dayOnly: false })).toBe("night");
  });
  test("12:00 is day", () => {
    expect(lightAt(at(12, 0), { dayOnly: false })).toBe("day");
  });
  test("23:00 is night", () => {
    expect(lightAt(at(23, 0), { dayOnly: false })).toBe("night");
  });
  test("23:00 is day when dayOnly", () => {
    expect(lightAt(at(23, 0), { dayOnly: true })).toBe("day");
  });
  test("6:59 is day when dayOnly", () => {
    expect(lightAt(at(6, 59), { dayOnly: true })).toBe("day");
  });

  describe("band", () => {
    const band = (h: number, m = 0, dayOnly = false) => bandAt(at(h, m), { dayOnly });
    test("6:59 is night", () => expect(band(6, 59)).toBe("night"));
    test("7:00 is dawn", () => expect(band(7, 0)).toBe("dawn"));
    test("8:59 is dawn", () => expect(band(8, 59)).toBe("dawn"));
    test("9:00 is day", () => expect(band(9, 0)).toBe("day"));
    test("17:59 is day", () => expect(band(17, 59)).toBe("day"));
    test("18:00 is dusk", () => expect(band(18, 0)).toBe("dusk"));
    test("19:59 is dusk", () => expect(band(19, 59)).toBe("dusk"));
    test("20:00 is night", () => expect(band(20, 0)).toBe("night"));
    test("0:00 is night", () => expect(band(0, 0)).toBe("night"));
    test("every hour is day when dayOnly", () => {
      const all = Array.from({ length: 24 }, (_, h) => band(h, 0, true));
      expect(all).toEqual(Array(24).fill("day"));
    });
    test("the band is night exactly when the light is night, at all 24 hours", () => {
      const hours = Array.from({ length: 24 }, (_, h) => h);
      expect(hours.map((h) => band(h) === "night")).toEqual(
        hours.map((h) => lightAt(at(h, 0), { dayOnly: false }) === "night"),
      );
    });
    test("the 24 hours map to the four bands in order", () => {
      expect(Array.from({ length: 24 }, (_, h) => band(h))).toEqual([
        ...Array(7).fill("night"),
        "dawn",
        "dawn",
        ...Array(9).fill("day"),
        "dusk",
        "dusk",
        ...Array(4).fill("night"),
      ]);
    });
  });
});

describe("nextBandEdge", () => {
  const next = (d: Date, dayOnly = false) => nextBandEdge(d, { dayOnly });
  const band = (d: Date) => bandAt(d, { dayOnly: false });

  test("is the next hour at which the band changes, strictly after now", () => {
    expect(next(at(6, 59))).toEqual(at(7, 0));
    expect(next(at(7, 0))).toEqual(at(9, 0));
    expect(next(at(12, 30))).toEqual(at(18, 0));
    expect(next(at(18, 0))).toEqual(at(20, 0));
  });

  test("after the last edge, and through midnight, it is tomorrow's first", () => {
    expect(next(at(20, 0))).toEqual(new Date(2026, 10, 10, 7, 0));
    expect(next(at(23, 59))).toEqual(new Date(2026, 10, 10, 7, 0));
    expect(next(at(0, 0))).toEqual(at(7, 0));
    // the end of a month and of a year
    expect(next(new Date(2026, 11, 31, 22, 0))).toEqual(new Date(2027, 0, 1, 7, 0));
  });

  test("never comes with dayOnly: the band never changes", () => {
    expect(next(at(12, 0), true)).toBeNull();
  });

  test("on every day around a clock change, it is a real edge: the band changes there and not just before", () => {
    // the European and American clock changes of 2026
    for (const [month, day] of [
      [2, 8],
      [2, 29],
      [9, 25],
      [10, 1],
    ] as const) {
      for (let hour = 0; hour < 24; hour++) {
        const from = new Date(2026, month, day, hour, 30);
        const edge = next(from);
        assert(edge);
        expect(edge.getTime()).toBeGreaterThan(from.getTime());
        expect(band(edge)).not.toBe(band(from));
        expect(band(new Date(edge.getTime() - 1))).toBe(band(from));
      }
    }
  });
});
