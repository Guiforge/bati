import { z } from "zod";

const cell = z.tuple([z.int(), z.int()]);
const point = z.tuple([z.number(), z.number()]);
const level = z.int().min(1).max(12);
const name = z.string().min(1);

const idOk = (id: string, n: string, c: readonly unknown[]) =>
  !c.every(Number.isInteger) || id === `decor:${n}@${c[0]},${c[1]}`;

const edgePiece = z
  .strictObject({
    id: z.string(),
    name,
    kind: z.string(),
    cell,
    family: z.string(),
    building: z.string().nullable(),
    mirror: z.boolean(),
  })
  .refine((p) => idOk(p.id, p.name, p.cell), {
    path: ["id"],
    message: "decor:<name>@gx,gy",
  });

const prop = z
  .strictObject({
    id: z.string(),
    name,
    cell,
    footprint: z.tuple([z.literal(1), z.literal(1)]),
    building: z.string().nullable(),
    from: level,
    until: level.nullable(),
    foot: point.nullable(),
    onTop: z.string().nullable(),
    roofOffset: z.record(z.string(), point).nullable(),
    offIsland: z.boolean().nullable(),
    mirror: z.boolean().nullable(),
  })
  .superRefine((p, ctx) => {
    if (!idOk(p.id, p.name, p.cell))
      ctx.addIssue({ code: "custom", path: ["id"], message: "decor:<name>@gx,gy" });
    if (p.until !== null && p.until <= p.from)
      ctx.addIssue({ code: "custom", path: ["until"], message: "greater than from" });
  });

export const decor = z
  .strictObject({
    edge: z.array(edgePiece),
    props: z.array(prop),
    forestMasses: z.array(z.string()),
    forestBorders: z.array(z.string()),
  })
  .superRefine((d, ctx) => {
    const seen = new Set<string>();
    for (const part of ["edge", "props"] as const)
      d[part].forEach((p, i) => {
        if (seen.has(p.id))
          ctx.addIssue({ code: "custom", path: [part, i, "id"], message: "unique id" });
        seen.add(p.id);
      });
  });
