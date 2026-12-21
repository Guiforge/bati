/** @jest-environment node */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { sourceFiles } from "./helpers/sourceFiles";

let root: string;
const put = (rel: string) => {
  fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
  fs.writeFileSync(path.join(root, rel), "");
};

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "source-files-"));
});
afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

describe("sourceFiles", () => {
  it("walks nested folders and returns joined paths", () => {
    put("a.ts");
    put("sub/deep/b.tsx");
    put("sub/c.js");
    expect(sourceFiles(root, /\.tsx?$/).sort()).toEqual(
      [path.join(root, "a.ts"), path.join(root, "sub", "deep", "b.tsx")].sort(),
    );
  });

  it("skips files whose extension does not match, even inside a folder named like one", () => {
    put("x.ts/inner.md");
    put("y.tsx");
    expect(sourceFiles(root, /\.tsx$/)).toEqual([path.join(root, "y.tsx")]);
  });

  it("does not enter a directory that keep refuses", () => {
    put("keep/a.ts");
    put("skip/b.ts");
    put("keep/skip/c.ts");
    const found = sourceFiles(root, /\.ts$/, (e) => !(e.isDirectory() && e.name === "skip"));
    expect(found).toEqual([path.join(root, "keep", "a.ts")]);
  });

  it("drops a file that keep refuses", () => {
    put("a.ts");
    put("a.d.ts");
    expect(sourceFiles(root, /\.ts$/, (e) => !e.name.endsWith(".d.ts"))).toEqual([
      path.join(root, "a.ts"),
    ]);
  });

  it("lists a folder's own files and its subtree together", () => {
    put("top.ts");
    put("dir/inner.ts");
    expect(sourceFiles(root, /\.ts$/).sort()).toEqual(
      [path.join(root, "top.ts"), path.join(root, "dir", "inner.ts")].sort(),
    );
  });

  it("does not follow a directory symlink", () => {
    put("real/a.ts");
    fs.symlinkSync(path.join(root, "real"), path.join(root, "link"), "dir");
    expect(sourceFiles(root, /\.ts$/)).toEqual([path.join(root, "real", "a.ts")]);
  });
});
