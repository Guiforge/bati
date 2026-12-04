/** @jest-environment node */
import { finite } from "@/src/engine/core/finite";
import { hull, meet } from "@/src/engine/scene/ground";
import { round3 } from "@/src/engine/scene/round";
import { shadowPath } from "@/src/engine/scene/shadows";

test("finite returns a finite number unchanged", () => {
  expect(finite(1.5, "x")).toBe(1.5);
});

test("finite throws naming where on NaN and Infinity", () => {
  expect(() => finite(NaN, "ground.subpath")).toThrow(/non-finite.*ground\.subpath/);
  expect(() => finite(Infinity, "stream.r1")).toThrow(/non-finite.*stream\.r1/);
  expect(() => finite(-Infinity, "fields.num")).toThrow(/non-finite.*fields\.num/);
});

test("round3 throws on a non-finite input instead of emitting NaN", () => {
  expect(() => round3(NaN)).toThrow(/non-finite/);
  expect(() => round3(Infinity)).toThrow(/non-finite/);
});

test("shadowPath throws on a polygon holding NaN", () => {
  expect(() =>
    shadowPath([
      [
        [0, 0],
        [NaN, 1],
        [2, 2],
      ],
    ]),
  ).toThrow(/non-finite/);
});

test("hull throws non-finite on no rects instead of an Infinity rect", () => {
  expect(() => hull([])).toThrow(/non-finite/);
});

test("hull throws non-finite on a NaN rect", () => {
  expect(() => hull([{ x: NaN, y: 0, w: 1, h: 1 }])).toThrow(/non-finite/);
});

test("meet throws non-finite on a NaN rect", () => {
  expect(() => meet({ x: 0, y: 0, w: NaN, h: 1 }, { x: 0, y: 0, w: 1, h: 1 })).toThrow(
    /non-finite/,
  );
});
