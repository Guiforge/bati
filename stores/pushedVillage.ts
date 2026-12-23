import { create } from "zustand";

/**
 * How many villages stand over the victory screen ("See your village" pushes a second one). While
 * there is one, the home under it takes its map down: held together, the two peaked some 65 MB higher (emulator).
 * Written by the pushed village alone, for as long as it is mounted.
 */
export const usePushedVillage = create<{ count: number }>(() => ({ count: 0 }));

/** Counts one in; the returned function counts it out. */
export function pushVillage(): () => void {
  usePushedVillage.setState((s) => ({ count: s.count + 1 }));
  return () => usePushedVillage.setState((s) => ({ count: s.count - 1 }));
}
