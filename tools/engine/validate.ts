import { SCHEMAS } from "./schema";

export type ContentError = { path: string; expected: string; found: string | null };

const valueAt = (data: unknown, path: readonly PropertyKey[]): unknown =>
  path.reduce<unknown>(
    (v, k) =>
      typeof v === "object" && v !== null ? (v as Record<PropertyKey, unknown>)[k] : undefined,
    data,
  );

export function validateContent(kind: string, data: unknown): ContentError[] {
  const schema = (SCHEMAS as Record<string, (typeof SCHEMAS)[keyof typeof SCHEMAS]>)[kind];
  if (schema === undefined) throw new Error(`unknown content kind "${kind}"`);
  const result = schema.safeParse(data);
  if (result.success) return [];
  return result.error.issues.map((issue) => {
    const params = "params" in issue ? (issue.params as { found?: string } | undefined) : undefined;
    const value = valueAt(data, issue.path);
    return {
      path: [kind, ...issue.path].join("."),
      expected: issue.message,
      found: params?.found ?? (value === undefined ? null : JSON.stringify(value)),
    };
  });
}
