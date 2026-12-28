import { z } from "zod";
import trade from "../../../content/village/behaviours/trade.json";
import { PRACTICES } from "../../../db/crestRules";
import { WALK } from "../../../src/engine/behaviour/gait";
import { bandsOf, byBand, weights } from "./band";
import { stripSheet } from "./sheet";

export const ref = z
  .string()
  .regex(/^(building|place):[A-Za-z][A-Za-z0-9_]*$/, "a building: or place: ref");
const name = z.string().min(1);
// The shared places of trade.json, which an actor's byBand may weight too: imported once, beside this file, whatever the cwd.
// shortcut: the repo's trade.json, not a content root passed in; move the check to actors-check.ts when a task may write it.
const sharedPlaces: readonly string[] = trade.sharedPlaces;
// A walk is one still painting, or the strip of a drawn walk (gait.ts WALK), stored `scale` times under the figures' 12 px per dp.
const walk = stripSheet
  .safeExtend({ scale: z.number().positive().optional() })
  .refine((s) => s.frames === 1 || s.frames === WALK.frames, `1 frame, or ${WALK.frames} drawn`);
const sheets = z.strictObject({ walk, walkBack: walk, idle: stripSheet });

export const actor = z
  .strictObject({
    id: z.string().regex(/^[a-z][a-z0-9_]*$/),
    system: z.literal("trade"),
    home: z.string().regex(/^building:[A-Za-z][A-Za-z0-9_]*$/, "a building: ref"),
    // an extra (G8L-27, `lines: null`) stands at its one post; a villager who speaks walks between two or more
    places: z.array(ref).min(1),
    styles: z.tuple([name, name]),
    sheets,
    gesture: z.enum(["hammer", "dig", "pick", "watch", "nod", "dance", "jump"]),
    practice: z.enum(PRACTICES).nullable(),
    // null: a silent extra, drawn and placed but no villager of the game (no name, no line, never tapped)
    lines: name.nullable(),
    byBand: byBand(z.strictObject({ places: weights.optional() })).optional(),
    looks: z.array(
      z.strictObject({
        from: z.strictObject({ villageLevel: z.int().min(1).max(12) }),
        sheets,
      }),
    ),
  })
  .superRefine((a, ctx) => {
    const issue = (path: string, message: string) =>
      ctx.addIssue({ code: "custom", path: [path], message });
    if (new Set(a.places).size !== a.places.length) issue("places", "no duplicate place");
    if (a.lines !== null && a.places.length < 2)
      issue("places", "two places or more for a villager");
    if (
      a.looks.some(
        (l, i) => i > 0 && l.from.villageLevel <= (a.looks[i - 1]?.from.villageLevel ?? 0),
      )
    )
      issue("looks", "strictly increasing villageLevel");
    for (const [band, e] of bandsOf(a.byBand))
      for (const k of Object.keys(e.places ?? {}))
        if (!a.places.includes(k) && !sharedPlaces.includes(k))
          ctx.addIssue({
            code: "custom",
            path: ["byBand", band, "places"],
            message: `a place of places, not ${k}`,
          });
  });
