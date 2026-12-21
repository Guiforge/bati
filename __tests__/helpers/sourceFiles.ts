import fs from "node:fs";
import path from "node:path";

/**
 * Files under `dir` whose name matches `ext`, depth first, in readdir order, as `path.join` paths.
 * `keep` sees every entry, directory or file, before `ext` does: a directory it refuses is not
 * entered. Directory symlinks are not followed, and a non-directory is judged by its name alone.
 */
export function sourceFiles(
  dir: string,
  ext: RegExp,
  keep: (entry: fs.Dirent) => boolean = () => true,
): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (!keep(entry)) return [];
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(full, ext, keep);
    return ext.test(entry.name) ? [full] : [];
  });
}
