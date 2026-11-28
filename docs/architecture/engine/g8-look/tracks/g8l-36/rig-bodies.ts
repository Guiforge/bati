// G8L-36: each rig villager's painted height (legs and body parts, tools and targets aside) in figure px and in dp at
// its preset scale, and the scale that puts it at the common standing height.  npx tsx rig-bodies.ts [heightDp]
import * as content from "@/content/village/generated/index.node";
import { RIG_K } from "@/src/engine/effects/motion";
import { decodeArt } from "@/tools/engine/png/index";

const H = Number(process.argv[2] ?? 20);
const presets = content.effectsConfig() as Record<
  string,
  {
    kind: string;
    scale?: number;
    parts?: { art: string; at: [number, number]; px: number }[];
    day?: string;
  }
>;
for (const [id, p] of Object.entries(presets)) {
  if (p.kind !== "rig" || id.endsWith(".left") || !p.parts) continue;
  let [top, bot] = [Infinity, -Infinity];
  for (const part of p.parts) {
    if (!/\.(legs|body|head)$/.test(part.art)) continue;
    const key = presets[part.art]?.day;
    if (!key) continue;
    const art = decodeArt(new Set([key])).get(key);
    if (!art) continue;
    let [r0, r1] = [Infinity, -1];
    for (let y = 0; y < art.h; y++)
      for (let x = 0; x < art.w; x++)
        if ((art.data[(y * art.w + x) * 4 + 3] ?? 0) >= 128)
          [r0, r1] = [Math.min(r0, y), Math.max(r1, y)];
    const u = part.px / art.h; // the part's square is `px` figure px tall
    top = Math.min(top, part.at[1] - part.px / 2 + r0 * u);
    bot = Math.max(bot, part.at[1] - part.px / 2 + (r1 + 1) * u);
  }
  const px = bot - top;
  const s = p.scale ?? 1;
  process.stdout.write(
    `${JSON.stringify({
      id,
      bodyPx: Math.round(px),
      dp: Math.round(px * RIG_K * s * 10) / 10,
      scale: s,
      fit: Math.round((H / (px * RIG_K)) * 1000) / 1000,
    })}\n`,
  );
}
