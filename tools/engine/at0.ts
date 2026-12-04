/** `a[i]` as a number: `noUncheckedIndexedAccess` makes every pixel and table read `number | undefined`, and one fallback beats one in each loop. */
export function at0(a: ArrayLike<number>, i: number): number;
export function at0(a: Readonly<Record<string, number>>, i: string | number): number;
export function at0(a: object, i: string | number): number {
  return (a as Readonly<Record<string, number | undefined>>)[i] ?? 0;
}
