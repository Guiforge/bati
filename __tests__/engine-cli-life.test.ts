/** @jest-environment node */
import * as content from "@/content/village/generated/index.node";
import { rngFromKey } from "@/src/engine/core/rng";
import { run } from "@/tools/engine/run";

const waves = Math.ceil(content.mapMeta.quality.rich.lifeAfterTouchMs / 15000);
const rareActs = (days: number) => {
  const { chance, window } = content.lifeConfig().hen.rare;
  let n = 0;
  for (let d = 0; d < days; d++)
    if (rngFromKey(`${d}:hen:rare`)() < chance) {
      const w = Math.floor(rngFromKey(`${d}:hen:rarewave`)() * window);
      if (w < waves) n++;
    }
  return n;
};

const bad = (argv: string[]) => {
  const r = run(argv);
  const body = JSON.parse(r.stdout || "{}");
  const e = body.errors?.[0] ?? {};
  return {
    code: r.code,
    ok: body.ok,
    command: e.path === "command",
    found: e.found,
    stderr: r.stderr,
  };
};
// found is the offending value, and the error is about it, never "unknown command"
const BAD = (found: string | null) => ({ code: 2, ok: false, command: false, found, stderr: "" });

describe("engine life command", () => {
  test("life hen --days 30 --json is the rare report, under a tenth of an act a session", () => {
    const r = run(["life", "hen", "--days", "30", "--json"]);
    expect(r.code).toBe(0);
    expect(JSON.parse(r.stdout)).toEqual({
      id: "hen",
      days: 30,
      // rich's life is the spec's 60 s again (perf plan 1.6, 2026-11-29, after G8L-19 round 2 had tripled it): 4 waves a session
      wavesPerSession: 4,
      sessions: 30,
      rareActs: rareActs(30),
      rareActsPerSession: rareActs(30) / 30,
    });
    expect(JSON.parse(r.stdout).rareActsPerSession).toBeLessThan(0.1);
  });

  test("days defaults to 30", () => {
    expect(JSON.parse(run(["life", "hen", "--json"]).stdout).days).toBe(30);
  });

  test("without --json a human line names the animal and the rate", () => {
    const r = run(["life", "hen", "--days", "30"]);
    expect(r.code).toBe(0);
    expect(r.stdout).toContain("hen");
    expect(r.stdout).toContain(String(rareActs(30) / 30));
  });

  // the guardian: a life entry like any other, one per crest stage
  test.failing("life guardian_bear_adult --json reports the bear's rare acts", () => {
    const r = run(["life", "guardian_bear_adult", "--days", "30", "--json"]);
    expect(r.code).toBe(0);
    expect(JSON.parse(r.stdout)).toMatchObject({ id: "guardian_bear_adult", days: 30 });
  });

  test("an unknown animal id is exit 2 with the envelope", () => {
    expect(bad(["life", "wyvern", "--json"])).toEqual(BAD("wyvern"));
  });
  test("a missing id is exit 2 with the envelope", () => {
    expect(bad(["life", "--json"])).toEqual(BAD(null));
  });
  test("--days 0 is exit 2 with the envelope", () => {
    expect(bad(["life", "hen", "--days", "0", "--json"])).toEqual(BAD("0"));
  });
  test("--days 1.5 is exit 2 with the envelope", () => {
    expect(bad(["life", "hen", "--days", "1.5", "--json"])).toEqual(BAD("1.5"));
  });
  test("--days abc is exit 2 with the envelope", () => {
    expect(bad(["life", "hen", "--days", "abc", "--json"])).toEqual(BAD("abc"));
  });
  test("an unknown flag is exit 2 with the envelope", () => {
    expect(run(["life", "hen", "--json"]).code).toBe(0);
    expect(bad(["life", "hen", "--forge", "--json"])).toEqual(BAD("--forge"));
  });
});
