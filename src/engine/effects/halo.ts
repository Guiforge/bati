/** erf, Abramowitz and Stegun 7.1.26 (error under 1.5e-7). */
export function erf(x: number): number {
  const t = 1 / (1 + 0.3275911 * Math.abs(x));
  const y =
    1 -
    ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) *
      t *
      Math.exp(-x * x);
  return x < 0 ? -y : y;
}

export const HALO_STEP = 0.25;

/** The shadow's alpha by distance r in HALO_STEP steps: the disc of radius R convolved with a 2D Gaussian, integrated along the axis (the disc's chord at x blurs as erf). */
export function haloTable(R: number, sigma: number, reach: number): number[] {
  const norm = 1 / (sigma * Math.sqrt(2 * Math.PI));
  const dx = 0.1;
  const rows = Array.from({ length: Math.ceil((2 * R) / dx) + 1 }, (_, i) => {
    const x = -R + i * dx;
    return { x, chord: erf(Math.sqrt(Math.max(0, R * R - x * x)) / (sigma * Math.SQRT2)) };
  });
  return Array.from({ length: Math.ceil(reach / HALO_STEP) + 2 }, (_, i) => {
    const r = i * HALO_STEP;
    let sum = 0;
    for (const row of rows)
      sum += norm * Math.exp(-((row.x - r) ** 2) / (2 * sigma * sigma)) * row.chord * dx;
    return sum;
  });
}

/** `stops` colour stops of the same falloff, for a radial gradient whose edge is the halo's reach (R + 3 sigma):
 * position 0..1 of that reach, alpha 0..1. The last stop is 0. */
export function haloStops(R: number, sigma: number, stops = 6): { at: number; alpha: number }[] {
  const reach = R + 3 * sigma;
  if (sigma <= 0 || reach <= 0) return [{ at: 0, alpha: 1 }];
  const table = haloTable(R, sigma, reach);
  return Array.from({ length: stops }, (_, i) => {
    const at = i / (stops - 1);
    const f = (at * reach) / HALO_STEP;
    const j = Math.floor(f);
    const alpha = (table[j] ?? 0) + ((table[j + 1] ?? 0) - (table[j] ?? 0)) * (f - j);
    return { at, alpha: i === stops - 1 ? 0 : Math.min(1, alpha) };
  });
}
