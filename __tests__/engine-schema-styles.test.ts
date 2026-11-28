/**
 * @jest-environment node
 */
import { readFileSync } from "node:fs";
import { validateContent } from "@/tools/engine/validate";

const real = () => JSON.parse(readFileSync("content/village/actors/styles.json", "utf8"));
const errorsOf = (data: unknown) => validateContent("styles", data);
const pathsOf = (data: unknown) => errorsOf(data).map((e) => e.path);
const one = { speed: 1.5, pause: [100, 200], stop: 0 };

describe("styles schema", () => {
  test("the real styles.json is valid and holds the four legacy styles", () => {
    expect(errorsOf(real())).toEqual([]);
    expect(real()).toEqual({
      styles: {
        brisk: { speed: 1.7, pause: [600, 1400], stop: 0 },
        quick: { speed: 2.1, pause: [400, 900], stop: 0 },
        stroller: { speed: 1.0, pause: [2500, 4500], stop: 0 },
        chatty: { speed: 1.3, pause: [1000, 2000], stop: 2500 },
      },
    });
  });

  test("a small file, and an equal pause, have no error", () => {
    expect(errorsOf({ styles: { a: one, b: { ...one, pause: [0, 0], stop: 2500 } } })).toEqual([]);
  });

  test("a pause whose min exceeds its max is reported at styles.styles.<name>.pause", () => {
    expect(pathsOf({ styles: { a: { ...one, pause: [900, 400] } } })).toEqual([
      "styles.styles.a.pause",
    ]);
  });

  test("a zero speed is reported at styles.styles.<name>.speed", () => {
    expect(pathsOf({ styles: { a: { ...one, speed: 0 } } })).toEqual(["styles.styles.a.speed"]);
  });

  test("a negative pause bound is reported at styles.styles.<name>.pause.0", () => {
    expect(pathsOf({ styles: { a: { ...one, pause: [-1, 5] } } })).toEqual([
      "styles.styles.a.pause.0",
    ]);
  });

  test("a negative stop is reported at styles.styles.<name>.stop", () => {
    expect(pathsOf({ styles: { a: { ...one, stop: -1 } } })).toEqual(["styles.styles.a.stop"]);
  });

  test("an unknown key in a style is reported at styles.styles.<name>", () => {
    expect(pathsOf({ styles: { a: { ...one, gait: 1 } } })).toEqual(["styles.styles.a"]);
  });

  test("an unknown top-level key is reported at styles", () => {
    expect(pathsOf({ styles: { a: one }, extra: 1 })).toEqual(["styles"]);
  });
});
