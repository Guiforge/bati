/** @jest-environment node */
// dev-iso's `?dump=`: scripts/iso/loupe_dump_pull.py joins the logcat chunks back.
import { dumpLines } from "@/components/village/engine/dev/logDump";

test("the logcat lines carry the dump whole, in chunks a line can hold", () => {
  const dump = {
    camera: { zoom: 1 },
    sprites: Array.from({ length: 200 }, (_, k) => ({ id: `tree_${k}`, x: k })),
  };
  const lines = dumpLines("palier-12", dump);
  expect(lines.length).toBeGreaterThan(1);
  const n = lines.length;
  const pieces = lines.map((l, k) => {
    const m = l.match(/^ISO_DUMP palier-12 (\d+)\/(\d+) (.*)$/);
    expect([Number(m?.[1]), Number(m?.[2])]).toEqual([k + 1, n]);
    expect((m?.[3] ?? "").length).toBeLessThanOrEqual(3000);
    return m?.[3];
  });
  expect(JSON.parse(pieces.join(""))).toEqual(dump);
});
