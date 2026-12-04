// A copy of the repo root the bake steps may write to: every top-level entry is a symlink to the real one, except the
// folders in `copied` (repo-relative), which are real copies with symlinked siblings. Used with a jest.mock of
// tools/engine/format's ROOT, so a step that rewrites content/village/generated/lit in place rewrites the copy.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const REAL = path.join(__dirname, "../..");

export function sandboxRoot(
  copied: readonly string[],
  thin: Readonly<Record<string, readonly string[]>> = {},
): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "engine-root-"));
  const link = (dir: string) => {
    const from = path.join(REAL, dir);
    const to = path.join(root, dir);
    fs.mkdirSync(to, { recursive: true });
    for (const name of fs.readdirSync(from)) {
      const rel = path.join(dir, name);
      // `thin`: a folder that keeps only the names listed for it
      if (thin[dir] && !thin[dir]?.includes(name)) continue;
      const onWay =
        Object.keys(thin).some((t) => t === rel || t.startsWith(`${rel}${path.sep}`)) ||
        copied.some((c) => c === rel || c.startsWith(`${rel}${path.sep}`));
      if (copied.includes(rel))
        fs.cpSync(path.join(REAL, rel), path.join(root, rel), { recursive: true });
      else if (onWay) link(rel);
      else fs.symlinkSync(path.join(REAL, rel), path.join(root, rel));
    }
  };
  link(".");
  // a folder the step writes (or empties) must be a real one here: through a symlink it would be the repo's own
  for (const dir of [...Object.keys(thin), ...copied.map((c) => path.dirname(c))])
    if (!fs.lstatSync(path.join(root, dir)).isDirectory())
      throw new Error(
        `sandboxRoot: ${dir} is a link to the repo, refusing to hand it to a step that writes`,
      );
  return root;
}
