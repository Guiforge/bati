/** A route's numeric `id`: the first value of an array param, `null` when absent or not a number. */
export function numericParam(param: string | string[] | undefined): number | null {
  const raw = Array.isArray(param) ? param[0] : param;
  const n = Number(raw);
  return raw != null && Number.isFinite(n) ? n : null;
}
