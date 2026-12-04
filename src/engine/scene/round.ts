// Every float an entity emits goes through here: 1e-3, never -0.

import { finite } from "../core/finite";

export const round3 = (n: number): number => finite(Math.round(n * 1e3) / 1e3 + 0, "round3");
