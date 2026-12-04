import { z } from "zod";
import { parseEntityId } from "@/src/engine/scene/ids";

// The old-to-new id table, for the port only (SPEC.md § Ids): retired with the legacy renderer.
const INT = String.raw`(?:0|-?[1-9]\d*)`;
const INDEX = String.raw`(?:0|[1-9]\d*)`;
const KEY = new RegExp(
  `^(?:[a-z][a-z_]*|(?:piece|figurine|animal|lisiere):${INT},${INT}|pan:${INDEX}|h${INDEX})$`,
);

export const legacyIds = z.strictObject({
  ids: z.record(z.string(), z.string()).superRefine((ids, ctx) => {
    const seen = new Set<string>();
    for (const [key, id] of Object.entries(ids)) {
      const path = [key];
      if (!KEY.test(key))
        ctx.addIssue({
          code: "custom",
          path,
          params: { found: key },
          message:
            "a legacy key: <code>, piece:x,y, figurine:x,y, animal:x,y, lisiere:x,y, pan:<index> or h<index>",
        });
      if (parseEntityId(id) === null)
        ctx.addIssue({ code: "custom", path, message: "<kind>:<configId>[@gx,gy][/part]" });
      else if (seen.has(id))
        ctx.addIssue({ code: "custom", path, message: "one legacy key per new id" });
      else seen.add(id);
    }
  }),
});
