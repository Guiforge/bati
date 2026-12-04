/** @jest-environment node */
import { spawnSync } from "node:child_process";
import path from "node:path";
import { exitDrained } from "@/tools/engine/atelier";

const ROOT = path.join(__dirname, "..");

// The boxes child writes one JSON line to a pipe and exits: everything past the pipe's 64 KiB must still arrive.
test("exitDrained exits only once more than 64 KiB written to a pipe has arrived", () => {
  const size = 300_000;
  const script = `
    const { exitDrained } = require(${JSON.stringify(path.join(ROOT, "tools/engine/atelier.ts"))});
    process.stdout.write("x".repeat(${size}) + "\\n");
    exitDrained(process.stdout, process.exit)(3);
  `;
  const { status, stdout } = spawnSync(process.execPath, ["--import", "tsx", "-e", script], {
    cwd: ROOT,
    encoding: "utf8",
    maxBuffer: 4 * size,
  });
  expect(status).toBe(3);
  expect(stdout.length).toBe(size + 1);
});

test("exitDrained calls exit with the code only from the stream's write callback, after an empty write", () => {
  const writes: string[] = [];
  let flush: (() => void) | undefined;
  const out = {
    write: (chunk: string, done: () => void) => {
      writes.push(chunk);
      flush = done;
      return true;
    },
  } as unknown as NodeJS.WritableStream;
  const codes: number[] = [];
  exitDrained(out, (c) => codes.push(c))(3);
  expect([writes, codes]).toEqual([[""], []]);
  flush?.();
  expect(codes).toEqual([3]);
});
