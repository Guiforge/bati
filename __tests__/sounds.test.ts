import * as fs from "node:fs";
import * as path from "node:path";
import type { Cue } from "@/src/sounds";

/**
 * The beeps are fire-and-forget calls into `modules/bati-beeps`, and must never throw: a beep
 * that fails is allowed, one that takes a workout down is not.
 *
 * The audio policy itself (no MediaSession, no focus, media volume) lives in BatiBeepsModule.kt
 * and is checked on a phone with `dumpsys media_session`, not here.
 */

// `mock`-prefixed on purpose: jest hoists these factories above the declarations.
const mockLoad = jest.fn();
const mockPlay = jest.fn();
const mockState = { present: true };
const mockReportError = jest.fn();

jest.mock("@/modules/bati-beeps", () => ({
  batiBeeps: () => (mockState.present ? { load: mockLoad, play: mockPlay } : null),
}));
jest.mock("@/src/reportError", () => ({
  reportError: (context: string, error: unknown) => mockReportError(context, error),
}));

function sounds() {
  return require("@/src/sounds") as typeof import("@/src/sounds");
}

const ROOT = path.join(__dirname, "..");
const MODULE = path.join(ROOT, "modules", "bati-beeps", "android", "src", "main");

beforeEach(() => {
  jest.resetModules();
  mockLoad.mockReset();
  mockPlay.mockReset();
  mockReportError.mockReset();
  mockState.present = true;
});

describe("warm", () => {
  test("loads once, however many session views mount", () => {
    const { warm } = sounds();

    warm();
    warm();
    warm();

    expect(mockLoad).toHaveBeenCalledTimes(1);
  });

  test("a device with no audio stack is reported, not thrown", () => {
    mockLoad.mockImplementation(() => {
      throw new Error("SoundPool unavailable");
    });
    const { warm } = sounds();

    expect(() => warm()).not.toThrow();
    expect(mockReportError).toHaveBeenCalledWith("sound.warm", expect.any(Error));
  });

  test("a load that failed is tried again on the next mount, and nothing plays until it works", () => {
    mockLoad.mockImplementationOnce(() => {
      throw new Error("context lost");
    });
    const { warm, playCue } = sounds();

    warm();
    playCue("tick");
    expect(mockPlay).not.toHaveBeenCalled();

    warm();
    playCue("tick");
    expect(mockLoad).toHaveBeenCalledTimes(2);
    expect(mockPlay).toHaveBeenCalledWith("tick");
  });

  test("a build without the module stays silent", () => {
    mockState.present = false;
    const { warm, playCue } = sounds();

    expect(() => {
      warm();
      playCue("tick");
    }).not.toThrow();
    expect(mockReportError).not.toHaveBeenCalled();
  });
});

describe("playCue", () => {
  test("plays the named cue, every time", () => {
    const { warm, playCue } = sounds();
    warm();

    playCue("tick");
    playCue("tick");
    playCue("go");

    expect(mockPlay.mock.calls).toEqual([["tick"], ["tick"], ["go"]]);
  });

  test("says nothing when warm never ran", () => {
    const { playCue } = sounds();

    playCue("tick");

    expect(mockPlay).not.toHaveBeenCalled();
  });

  test("a play that throws is reported, not propagated", () => {
    const { warm, playCue } = sounds();
    warm();
    mockPlay.mockImplementation(() => {
      throw new Error("pool released");
    });

    expect(() => playCue("go")).not.toThrow();
    expect(mockReportError).toHaveBeenCalledWith("sound.play", expect.any(Error));
  });
});

/**
 * The JS cue names and the native table must agree, and each cue must be its own file: a
 * copy-paste pointing `go` at beep_tick would beep the zero in the same voice as the ticks.
 *
 * shortcut: regex over the Kotlin source; if CUES stops being a literal map, assert it another way.
 */
// A typo in the config makes `batiBeeps()` null: every beep silent, every test above green.
test("autolinking finds the module class it ships", () => {
  const config = JSON.parse(
    fs.readFileSync(path.join(ROOT, "modules", "bati-beeps", "expo-module.config.json"), "utf8"),
  ) as { platforms: string[]; android: { modules: string[] } };

  expect(config.platforms).toEqual(["android"]);
  expect(config.android.modules).toEqual(["expo.modules.batibeeps.BatiBeepsModule"]);
  expect(
    fs.existsSync(path.join(MODULE, "java", "expo", "modules", "batibeeps", "BatiBeepsModule.kt")),
  ).toBe(true);
  // The JS side asks for this exact name.
  const kotlin = fs.readFileSync(
    path.join(MODULE, "java", "expo", "modules", "batibeeps", "BatiBeepsModule.kt"),
    "utf8",
  );
  const js = fs.readFileSync(path.join(ROOT, "modules", "bati-beeps", "index.ts"), "utf8");
  expect(kotlin).toContain('Name("BatiBeeps")');
  expect(js).toContain('requireOptionalNativeModule<BatiBeeps>("BatiBeeps")');
});

test("every cue maps to its own raw file, and the file exists", () => {
  const kotlin = fs.readFileSync(
    path.join(MODULE, "java", "expo", "modules", "batibeeps", "BatiBeepsModule.kt"),
    "utf8",
  );
  const pairs = [...kotlin.matchAll(/"([a-z]+)" to R\.raw\.(\w+)/g)].map(([, cue, res]) => ({
    cue,
    res,
  }));
  const cues: Cue[] = ["tick", "go", "switch"];

  expect(pairs.map((p) => p.cue).sort()).toEqual([...cues].sort());
  for (const { cue, res } of pairs) {
    // Named after its cue, so a swap or a copy-paste between two cues fails here.
    expect(res).toBe(`beep_${cue}`);
    expect(fs.existsSync(path.join(MODULE, "res", "raw", `${res}.wav`))).toBe(true);
  }
});
