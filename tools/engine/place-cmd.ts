// `place <building> [--json]`: every cell where the building can stand (SPEC.md, "The engine proposes a place").
import { buildingCodes } from "../../db/schema";
import { placeCells } from "./placement-check";
import { bad, flagError, flagsOf, line, type Result } from "./scene-cmd";

export function runPlace(argv: readonly string[]): Result {
  const json = argv.includes("--json");
  const flags = flagsOf(argv, [], 2);
  const failed = flagError(flags, json, "--json", "place");
  if (failed) return failed;
  const id = flags.positional[1];
  if (id === undefined || !(buildingCodes as readonly string[]).includes(id))
    return bad("building", `a building id: ${buildingCodes.join(" | ")}`, id ?? null, json);
  const cells = placeCells(id);
  return {
    code: 0,
    stdout: json ? line({ building: id, cells }) : `${id}: ${cells.length} cells\n`,
    stderr: "",
  };
}
