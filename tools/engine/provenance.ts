import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT } from "./format";

// Which licensed provider made an image: provider, then model, then the image it derives from.
export type Entry = {
  provider?: string | null;
  model?: string | null;
  derived_from?: string | string[] | null;
};

/** The generators whose output is an engine raster under content/village/generated/. */
export const ENGINE_GENERATORS: Readonly<Record<string, string>> = {
  "generate-skirts": "content/village/generated/skirts/",
  "trophy-light": "content/village/generated/lit/",
};

/** An engine raster's entry: the engine provider, a known generator and content it derives from. */
function engineMade(key: string, e: Entry | undefined): boolean {
  const from = Array.isArray(e?.derived_from) ? e.derived_from : [];
  return (
    e?.provider === "engine" &&
    key.startsWith(ENGINE_GENERATORS[e.model ?? ""] ?? "\0") &&
    from.length > 0 &&
    from.every(
      (f) =>
        // the rampart's paintings still live in assets/, licensed there (the ledger holds their provider)
        (f.startsWith("content/village/") && !f.startsWith("content/village/generated/")) ||
        f.startsWith("assets/images/village/iso/rempart/"),
    )
  );
}

type Licences = { providers: Record<string, { match: string }> };

export function providerOf(
  key: string,
  ledger: Record<string, Entry>,
  licences: Licences,
): string | null {
  if (key.startsWith("content/village/generated/"))
    return engineMade(key, ledger[key]) ? "engine" : null;
  return licensedProvider(key, ledger, licences);
}

function licensedProvider(
  key: string,
  ledger: Record<string, Entry>,
  licences: Licences,
): string | null {
  const providers = Object.entries(licences.providers);
  const seen = new Set<string>();
  for (let k: string | undefined = key; k !== undefined && !seen.has(k); ) {
    seen.add(k);
    const entry: Entry | undefined = ledger[k];
    if (entry === undefined) return null;
    for (const field of [entry.provider, entry.model]) {
      const hit = field ? providers.find(([, p]) => field.includes(p.match)) : undefined;
      if (hit) return hit[0];
    }
    const d: string | string[] | null | undefined = entry.derived_from;
    k = (Array.isArray(d) ? d[0] : d) ?? undefined;
  }
  return null;
}

/**
 * The building code that owns a ledger key (longest code wins), or null.
 * `iso/<code>/` and `content/village/buildings/<code>/` keys, at any depth, belong to `<code>`.
 * shortcut: iso/rempart/* and iso/windmill_sails/* stay in the global ledger, move them when a rule reads them per building.
 */
export function ownerOf(key: string, codes: readonly string[]): string | null {
  const iso = /^(?:assets\/images\/village\/iso|content\/village\/buildings)\/([^/]+)\//.exec(
    key,
  )?.[1];
  const flat = /^assets\/images\/village\/buildings\/([^/]+)\.webp$/.exec(key)?.[1];
  const hits = codes.filter((c) =>
    iso !== undefined ? iso === c : flat === c || flat?.startsWith(`${c}_`) === true,
  );
  return hits.reduce<string | null>((a, c) => (a === null || c.length > a.length ? c : a), null);
}

/** The ledger with the keys a folder owns replaced by the folder files, other entries kept, keys sorted; throws on a foreign key. */
export function mergeProvenance(
  ledger: Record<string, unknown>,
  folders: Record<string, Record<string, unknown>>,
): Record<string, unknown> {
  const codes = Object.keys(folders);
  // the folders are the only source of the keys they own: an entry removed there leaves the ledger too
  const out = Object.fromEntries(
    Object.entries(ledger).filter(([k]) => ownerOf(k, codes) === null),
  );
  for (const [code, entries] of Object.entries(folders))
    for (const [key, value] of Object.entries(entries)) {
      if (ownerOf(key, codes) !== code)
        throw new Error(`${code}/provenance.json: key ${key} is not owned by ${code}`);
      out[key] = value;
    }
  return Object.fromEntries(Object.entries(out).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
}

/** The Biome-formatted text of scripts/provenance.json. */
export function provenanceText(ledger: Record<string, unknown>): string {
  const path = "scripts/provenance.json";
  // format.ts's spawn has the default 1 MiB buffer, this file is larger
  const r = spawnSync(
    join(ROOT, "node_modules/.bin/biome"),
    ["check", "--write", `--stdin-file-path=${path}`],
    { input: JSON.stringify(ledger, null, 2), encoding: "utf8", cwd: ROOT, maxBuffer: 64 << 20 },
  );
  if (r.status !== 0 || !r.stdout)
    throw new Error(`biome failed on ${path}: ${r.error?.message ?? ""}${r.stderr}${r.stdout}`);
  return r.stdout;
}

/** Every content/village/buildings/<code>/provenance.json, by building code. */
export function readFolders(): Record<string, Record<string, unknown>> {
  const dir = join(ROOT, "content/village/buildings");
  return Object.fromEntries(
    readdirSync(dir)
      .filter((c) => existsSync(join(dir, c, "provenance.json")))
      .map((c) => [c, JSON.parse(readFileSync(join(dir, c, "provenance.json"), "utf8"))]),
  );
}
