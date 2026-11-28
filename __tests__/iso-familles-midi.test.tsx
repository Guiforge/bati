// iso-familles at noon, in a jest worker of its own: both hours in one file run out of heap.
(globalThis as { __isoHeures?: [string, number, number][] }).__isoHeures = [["noon", 12, 0]];
require("./iso-familles.test");
