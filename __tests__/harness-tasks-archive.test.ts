// The harness reads tasks.json plus its archive of done tasks as one list (tools/harness/lib.mjs).
// lib.mjs is plain ESM with import.meta, so each case runs in a node child rather than through babel.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const LIB = path.join(__dirname, "../tools/harness/lib.mjs");
const task = (id: string, status: string) => ({ id, status, title: id });

/** Runs `body` with `lib`, `file` and `archive` in scope, returns what it prints as JSON. */
function inNode(body: string, file: string, archive: string): unknown {
  const script = `const lib = await import(${JSON.stringify(LIB)}); const file = ${JSON.stringify(file)}; const archive = ${JSON.stringify(archive)}; ${body}`;
  const r = spawnSync(process.execPath, ["--input-type=module", "-e", script], {
    encoding: "utf8",
  });
  if (r.status !== 0) throw new Error(r.stderr);
  return JSON.parse(r.stdout);
}

describe("harness task archive", () => {
  let dir: string;
  let file: string;
  let archive: string;
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "tasks-"));
    file = path.join(dir, "tasks.json");
    archive = path.join(dir, "tasks-done.json");
    fs.writeFileSync(file, JSON.stringify({ wave: 2, tasks: [task("G8-07", "todo")] }));
    fs.writeFileSync(archive, JSON.stringify({ tasks: [task("G1-01", "done")] }));
  });
  afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

  test("loading gives the archived tasks first, then the active ones", () => {
    const ids = inNode(
      "console.log(JSON.stringify(lib.loadTasks(file, archive).tasks.map((t) => t.id)))",
      file,
      archive,
    );
    expect(ids).toEqual(["G1-01", "G8-07"]);
  });

  test("saving keeps an unchanged archived task out of tasks.json", () => {
    inNode(
      "lib.saveTasks(lib.loadTasks(file, archive), file, archive); console.log('{}')",
      file,
      archive,
    );
    const saved = JSON.parse(fs.readFileSync(file, "utf8"));
    expect(saved.tasks.map((t: { id: string }) => t.id)).toEqual(["G8-07"]);
    expect(saved.wave).toBe(2);
  });

  test("an archived task reset to todo is written back, and the active copy wins on load", () => {
    const ids = inNode(
      `const l = lib.loadTasks(file, archive);
       l.tasks.find((t) => t.id === "G1-01").status = "todo";
       lib.saveTasks(l, file, archive);
       console.log(JSON.stringify(lib.loadTasks(file, archive).tasks.map((t) => [t.id, t.status])))`,
      file,
      archive,
    );
    expect(ids).toEqual([
      ["G1-01", "todo"],
      ["G8-07", "todo"],
    ]);
  });

  test("no archive file reads tasks.json alone", () => {
    fs.rmSync(archive);
    const ids = inNode(
      "console.log(JSON.stringify(lib.loadTasks(file, archive).tasks.map((t) => t.id)))",
      file,
      archive,
    );
    expect(ids).toEqual(["G8-07"]);
  });
});
