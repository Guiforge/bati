// The transitive half of the engine's import rules (SPEC.md, Import rules), read by __tests__/engine-imports.test.ts.
import path from "node:path";
import { parse } from "@babel/parser";

export const FORBIDDEN = [
  /^react(\/|$)/,
  /^react-native(-|\/|$)/,
  /^expo(-|\/|$)/,
  /^@\/db(\/|$)/,
  /^@\/constants\/isoPoc$/,
  /^@\/components(\/|$)/,
];

// The walker takes a file reader (root-relative path in, source or null out) so fixtures can feed it.
export type Read = (rel: string) => string | null;

function toRoot(from: string, spec: string): string | null {
  if (spec.startsWith("@/")) return spec.slice(2);
  return spec.startsWith(".") ? path.posix.join(path.posix.dirname(from), spec) : null;
}

export function resolveFile(read: Read, from: string, spec: string): string | null {
  const base = toRoot(from, spec);
  if (!base) return null;
  for (const c of [base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`]) {
    if (read(c) !== null) return c;
  }
  return null;
}

type Node = {
  type?: string;
  importKind?: string;
  exportKind?: string;
  source?: { type?: string; value?: string };
  callee?: { type?: string; name?: string };
  arguments?: { type?: string; value?: string }[];
};

function visit(n: unknown, fn: (node: Node) => void): void {
  if (Array.isArray(n)) for (const c of n) visit(c, fn);
  else if (n && typeof n === "object") {
    const node: Node = n;
    if (typeof node.type === "string") fn(node);
    for (const [k, v] of Object.entries(node)) if (k !== "loc") visit(v, fn);
  }
}

// The module a node loads by value: import/export declarations, require("x") and import("x").
function specOf(n: Node): string | undefined {
  if (/^(Import|ExportNamed|ExportAll)Declaration$/.test(n.type ?? "")) {
    return n.importKind === "type" || n.exportKind === "type" ? undefined : n.source?.value;
  }
  // Babel 8 parses import("x") as an ImportExpression, no longer a call on an Import callee.
  if (n.type === "ImportExpression")
    return n.source?.type === "StringLiteral" ? n.source.value : undefined;
  const first = n.arguments?.[0];
  const loads = n.callee?.type === "Identifier" && n.callee.name === "require";
  return n.type === "CallExpression" && loads && first?.type === "StringLiteral"
    ? first.value
    : undefined;
}

// Parses without the jsx plugin on `.ts`, where `<T>x` is a cast; `.tsx` needs it.
export function valueImports(src: string, file = "x.ts"): string[] {
  const ast = parse(src, {
    sourceType: "module",
    plugins: file.endsWith(".tsx") ? ["typescript", "jsx"] : ["typescript"],
  });
  const out: string[] = [];
  visit(ast.program, (n) => {
    const spec = specOf(n);
    if (spec !== undefined) out.push(spec);
  });
  return out;
}

// A relative path that lands in db/ or components/, or src/engine reaching into src/village.
function forbiddenTarget(from: string, spec: string): boolean {
  if (FORBIDDEN.some((re) => re.test(spec))) return true;
  const target = toRoot(from, spec);
  if (target === null) return false;
  if (/^(db|components)(\/|$)/.test(target)) return true;
  return from.startsWith("src/engine/") && /^src\/village(\/|$)/.test(target);
}

export function forbiddenImports(read: Read, entries: string[]): string[] {
  const seen = new Set<string>();
  const bad: string[] = [];
  const queue = [...entries];
  for (let f = queue.pop(); f; f = queue.pop()) {
    if (seen.has(f)) continue;
    seen.add(f);
    const src = read(f);
    if (src === null) continue;
    for (const spec of valueImports(src, f)) {
      if (forbiddenTarget(f, spec)) bad.push(`${f} -> ${spec}`);
      const next = resolveFile(read, f, spec);
      if (next) queue.push(next);
    }
  }
  return bad.sort();
}
