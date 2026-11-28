/**
 * `GrowthContext.captions`: the length in characters of every existing caption line, keyed
 * `village.iso.legende.<id>.<stage>`. `legende` is the current language's `village.iso.legende`
 * block (id -> stage -> line); a stage with no line has no key. The one builder: the screen and
 * the caption test both call it.
 */
export function captionLengths(
  legende: Readonly<Record<string, Readonly<Record<string, string>>>>,
): ReadonlyMap<string, number> {
  return new Map(
    Object.entries(legende).flatMap(([id, stages]) =>
      Object.entries(stages).map(
        ([stage, line]) => [`village.iso.legende.${id}.${stage}`, line.length] as const,
      ),
    ),
  );
}
