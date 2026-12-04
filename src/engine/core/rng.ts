// The only source of randomness in the engine: seeded, stateless apart from the closure it returns.

/** A generator of [0, 1) seeded by a string, reproducing the walkers' `hasard` bit for bit. */
export function rngFromKey(key: string): () => number {
  let a = 2166136261;
  // charCodeAt(0) on the code point: an astral one counts by its high surrogate only, as legacy.
  for (const ch of key) a = Math.imul(a ^ ch.charCodeAt(0), 16777619);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A stable number per string, 0 to 9999: the day seed of `graine.ts`, bit for bit. */
export function daySeed(text: string): number {
  let h = 7;
  for (const ch of text) h = (h * 31 + ch.charCodeAt(0)) % 10007;
  return h % 10000;
}
