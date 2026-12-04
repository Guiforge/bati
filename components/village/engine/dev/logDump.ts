// dev-iso's `?dump=<name>`: the composed scene written to logcat in chunks,
// which scripts/iso/loupe_dump_pull.py joins back. Dev route only.

/** A logcat line holds about 4000 bytes; the dump is ASCII, so characters are bytes. */
const LINE_MAX = 3000;

/** `ISO_DUMP <name> <k>/<n> <chunk>` lines. */
export function dumpLines(name: string, dump: unknown): string[] {
  const json = JSON.stringify(dump);
  const n = Math.ceil(json.length / LINE_MAX);
  return Array.from(
    { length: n },
    (_, k) => `ISO_DUMP ${name} ${k + 1}/${n} ${json.slice(k * LINE_MAX, (k + 1) * LINE_MAX)}`,
  );
}

/**
 * Tag ReactNativeJS, level E: `console.error` is the one console call babel.config.js keeps in a
 * release build, and logcat is what plain adb reads from a build that is not debuggable.
 */
export function writeDump(name: string, dump: unknown) {
  for (const line of dumpLines(name, dump)) console.error(line);
}
