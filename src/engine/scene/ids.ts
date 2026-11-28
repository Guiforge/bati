// Entity id grammar: <kind>:<configId>[@gx,gy][/part].
import type { Cell } from "../core/grid";
import { type EntityKind, KINDS } from "./kinds";
import type { EntityId } from "./types";

const INT = "(?:0|-?[1-9]\\d*)";
const CONFIG = "[a-z][a-z0-9_]*(?:\\.[a-z][a-z0-9_]*)*";
const PART = "[A-Za-z][A-Za-z0-9_]*";
const RE = new RegExp(`^([a-zA-Z]+):(${CONFIG})(?:@(${INT}),(${INT}))?(?:/(${PART}))?$`);
const ok = (pattern: string, s: string) => new RegExp(`^${pattern}$`).test(s);

export function entityId(kind: EntityKind, configId: string, cell?: Cell, part?: string): EntityId {
  const bad =
    !ok(CONFIG, configId) ||
    (cell !== undefined && !(ok(INT, String(cell[0])) && ok(INT, String(cell[1])))) ||
    (part !== undefined && !ok(PART, part));
  const id = `${kind}:${configId}${cell ? `@${cell[0]},${cell[1]}` : ""}${part === undefined ? "" : `/${part}`}`;
  if (bad || parseEntityId(id) === null) throw new Error(`bad entity id part: ${id}`);
  return id;
}

export function parseEntityId(
  id: string,
): { kind: EntityKind; configId: string; cell?: Cell; part?: string } | null {
  const m = RE.exec(id);
  if (!m || !Object.hasOwn(KINDS, m[1] as string)) return null;
  const out: { kind: EntityKind; configId: string; cell?: Cell; part?: string } = {
    kind: m[1] as EntityKind,
    configId: m[2] as string,
  };
  if (m[3] !== undefined) out.cell = [Number(m[3]), Number(m[4])];
  if (m[5] !== undefined) out.part = m[5];
  return out;
}
