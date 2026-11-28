// `life <id> [--days N]`: how often a kind shows its rare act in a session, from the planner.

import * as content from "@/content/village/generated/index.node";
import { type LifeConfig, rareReport } from "@/src/engine/behaviour/life";
import { waveTarget } from "@/src/engine/core/time";
import { bad, flagError, flagsOf, line, type Result } from "./scene-cmd";

export function runLife(argv: readonly string[]): Result {
  const json = argv.includes("--json");
  const flags = flagsOf(argv, ["--days"], 2);
  const failed = flagError(flags, json, "--days | --json", "the animal id");
  if (failed) return failed;
  const id = flags.positional[1];
  const life: Readonly<Record<string, LifeConfig>> = content.lifeConfig();
  const config = id === undefined ? undefined : life[id];
  if (id === undefined || !config)
    return bad("id", Object.keys(life).join(" | "), id ?? null, json);
  const raw = flags.values.get("--days") ?? "30";
  const days = Number(raw);
  if (!/^\d+$/.test(raw) || days < 1) return bad("days", "a whole number, 1 or more", raw, json);
  // A session is one life after a touch at rich quality, a wave every waveTarget(0).
  const waves = Math.ceil(content.mapMeta.quality.rich.lifeAfterTouchMs / waveTarget(0));
  const report = rareReport(id, config, days, waves, content.tradeConfig().horizonMs);
  const text = `${id}: ${report.rareActsPerSession} rare acts a session over ${days} days\n`;
  return { code: 0, stdout: json ? line(report) : text, stderr: "" };
}
