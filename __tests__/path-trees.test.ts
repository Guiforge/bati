import { breakable, labelFont } from "../components/paths/pathGeometry";
import { GOAL_STEPS, GOAL_TREE } from "../constants/goals";
import { PATH_PICTURES } from "../constants/pathAssets";
import { PATH_PLACES, PATH_POINTS } from "../constants/pathMap";
import { clientMock, createTestDb } from "./helpers/testDb";

/** The trees the Paths screen draws: edges and states from the ladder, positions from `pathMap`. */
describe("db/exercises — getPathTrees", () => {
  const t = createTestDb();

  beforeAll(() => {
    jest.resetModules();
    jest.doMock("../db/client", () => clientMock(t));
  });
  afterEach(() => {
    t.sqlite.exec("DELETE FROM completed_exercises");
    t.sqlite.exec("DELETE FROM completed_sessions");
  });
  afterAll(() => t.close());

  const api = () => require("../db/exercises") as typeof import("../db/exercises");
  const idOf = (enName: string) =>
    (t.sqlite.prepare("SELECT id FROM exercises WHERE enName = ?").get(enName) as { id: number })
      .id;

  /** Three clean sessions: the rung is owned. */
  function own(enName: string) {
    for (let i = 0; i < 3; i++) {
      const at = Math.floor(Date.now() / 1000) - i * 86400;
      const sid = Number(
        t.sqlite
          .prepare(
            "INSERT INTO completed_sessions (userLevel, xpEarned, performedAt) VALUES ('medium', 10, ?)",
          )
          .run(at).lastInsertRowid,
      );
      t.sqlite
        .prepare(
          `INSERT INTO completed_exercises (sessionId, exerciseId, roundIndex, sortOrder, resultType, resultValue, targetType, targetValue, performedAt)
           VALUES (?, ?, 0, 0, 'reps', 12, 'reps', 12, ?)`,
        )
        .run(sid, idOf(enName), at);
    }
  }

  const stateOf = (trees: import("../db/exercises").PathTrees, enName: string) =>
    trees.trees.flatMap((tr) => tr.nodes).find((n) => n.exercise.enName === enName)?.state;

  test("a new hero: six trees, fifteen summits, each root in progress", async () => {
    const { trees } = await api().getPathTrees();
    expect(trees).toHaveLength(6);
    const summits = new Set(
      trees.flatMap((tr) => tr.nodes.flatMap((n) => n.summits.map((s) => s.enName))),
    );
    expect(summits.size).toBe(15);
    for (const tr of trees) expect(tr.nodes[0]?.state).toBe("current");
  });

  test("owning Push-ups lights the three branches", async () => {
    own("Push-ups");
    const data = await api().getPathTrees();
    expect(stateOf(data, "Wall Push-Up")).toBe("acquired");
    expect(stateOf(data, "Push-ups")).toBe("acquired");
    for (const n of ["Dip", "Diamond Push-Up", "Pike Push-Up"])
      expect(stateOf(data, n)).toBe("current");
    expect(stateOf(data, "Archer Push-Up")).toBe("ahead");
  });

  test("every rung behind the hero on a branch is acquired in the tree", async () => {
    own("Push-ups");
    own("Plank");
    const data = await api().getPathTrees();
    const leaves = data.trees.flatMap((tr) => tr.nodes.filter((n) => n.next.length === 0));
    const chains = await Promise.all(leaves.map((l) => api().getChainTo(l.exercise.id)));
    // The tree may show more acquired than one chain does (a clean Plank), never less.
    const missing = chains.flatMap((chain) =>
      (chain?.rungs ?? [])
        .filter((_, i) => i < (chain?.position ?? 1) - 1 || chain?.climbed)
        .map((r) => r.exercise.enName)
        .filter((name) => stateOf(data, name) !== "acquired"),
    );
    expect(missing).toEqual([]);
  });

  test("every movement of the ladder has a point and its two pictures", async () => {
    const { trees } = await api().getPathTrees();
    const names = trees.flatMap((tr) => tr.nodes.map((n) => n.exercise.enName));
    expect(names).toHaveLength(51);
    expect(names.filter((n) => !(n in PATH_POINTS))).toEqual([]);
    expect(names.filter((n) => !(n in PATH_PICTURES))).toEqual([]);
    expect(trees.filter((tr) => !(tr.root.enName in PATH_PLACES))).toEqual([]);
  });

  test("a goal's link opens the tree its milestones stand on", async () => {
    const { trees } = await api().getPathTrees();
    for (const [theme, steps] of Object.entries(GOAL_STEPS)) {
      const tree = trees.find((tr) => PATH_PLACES[tr.root.enName]?.key === GOAL_TREE[theme]);
      const names = tree?.nodes.map((n) => n.exercise.enName);
      expect(names).toEqual(expect.arrayContaining(steps.map((m) => m.movement)));
    }
  });
});

describe("labelFont", () => {
  it("follows the font setting, capped, while the longest word fits", () => {
    expect(labelFont("Dips", 112, 1)).toBe(12);
    expect(labelFont("Dips", 112, 2)).toBeCloseTo(15.6);
  });
  it("shrinks for a word that would be cut in two, and counts a hyphen as a break", () => {
    expect(labelFont("Hohlkörperhaltung", 112, 1.3)).toBeLessThan(10);
    expect(labelFont("Schulterblatt-Klimmzug", 112, 1)).toBeGreaterThan(10);
    expect(labelFont("Приседания с прыжком", 112, 1.3)).toBeLessThan(14);
    expect(breakable("Essuie-glaces")).toBe("Essuie-\u200Bglaces");
    expect(breakable("L-Sit")).toBe("L-Sit");
  });
});
