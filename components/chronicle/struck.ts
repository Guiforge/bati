export type Run = { text: string; struck: boolean };

/** The chronicler's erasures: `~~held on~~` in the copy is a struck word, the boast before the truth. */
export function runsOf(line: string): Run[] {
  return line
    .split("~~")
    .map((text, i) => ({ text, struck: i % 2 === 1 }))
    .filter((run) => run.text !== "");
}

/** The line as TalkBack reads it, without the struck words. */
export const spokenLine = (line: string): string =>
  runsOf(line)
    .filter((run) => !run.struck)
    .map((run) => run.text)
    .join("")
    .replace(/ {2,}/g, " ")
    .trim();
