import { ISO_POC } from "@/constants/isoPoc";

export type MarkName =
  | "mount"
  | "content"
  | "compose"
  | "plan"
  | "first commit"
  | "ground loaded"
  | "ready";
export type Mark = { name: MarkName; t: number };

type Bridge = { marks: Mark[] };
const bridgeOf = () => (globalThis as { __BATI__?: Bridge }).__BATI__;

/** This open's marks, kept apart: the gate's bridgeArm empties the bridge after compose already marked. */
let open: Mark[] = [];

/** Called by useHeldInput before the first compose (the hooks VillageMap calls before it stay outside), so the compose falls inside mount..ready. VillageMap's own `mark("mount")` then only restores this open's marks after bridgeArm emptied them. */
export function markOpening(): void {
  open = [];
  mark("mount");
}

/** Atelier (bridge installed): pushed to `globalThis.__BATI__.marks`; `.perf` build: console.error; otherwise nothing. Once per open. */
export function mark(name: MarkName): void {
  const bridge = bridgeOf();
  if (name === "mount" && open.some((m) => m.name === "mount")) {
    // VillageMap's own mount mark, right after bridgeArm emptied the marks: put this open's back.
    bridge?.marks.splice(0, bridge.marks.length, ...open);
    return;
  }
  if (open.some((m) => m.name === name)) return;
  const t = performance.now();
  open.push({ name, t });
  if (bridge) bridge.marks.push({ name, t });
  else if (!__DEV__ && ISO_POC) console.error(`[bati-perf] ${name} ${t}`);
}

/** `.perf` build: logs the zoom level the camera settled on, each time it changes (perf plan 0.3: what grows in pans). */
export function markLevel(level: number): void {
  if (!__DEV__ && ISO_POC && !bridgeOf())
    console.error(`[bati-perf] level ${level} ${performance.now()}`);
}
