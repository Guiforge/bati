"""G8L-36: Klein retouches of building sprites, through iso_loop's guard (probe g8l_36, task cap 0.80 $).

    python3 -I paint.py fix <job> <attempt> [--dry]     # 3 candidates of a crop with one painted element removed
    python3 -I paint.py apply <job> <attempt> <i>       # paste candidate i back into the day sprite, under a soft mask
    python3 -I paint.py archery <attempt> [--dry]       # 3 candidate repaints of the archery range's mythic stage
    python3 -I paint.py cut-archery <attempt>           # each candidate cut out on its key, as a sprite (cache only)
    python3 -I paint.py quarry <stage> <attempt>        # 3 candidate quarries sunk in the ground, for that stage's plot
    python3 -I paint.py cut-quarry <stage> <attempt>    # the same cut, fitted on the stage's plot
    python3 -I paint.py stream <attempt> / plaza <attempt> / cut-plaza <attempt> <i> <out.webp>

A crop of the day sprite on flat magenta is sent at 1.5 times (under Klein's first tier). `apply` keeps the
original sprite outside the pixels Klein changed (diff, dilated and feathered), so the silhouette, anchor and the rest
of the paint stay byte for byte; where Klein painted magenta over what was the removed element, the alpha drops
there (the element was the only thing there). The night is then rebuilt by scripts/bld/relight.py from the day,
as every shipped night is, so night alpha equals day alpha. Renders land in ~/.cache/bati-art-loop/iso/g8l-36.
"""
import concurrent.futures, json, pathlib, sys
from PIL import Image, ImageChops, ImageFilter
HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[5]
sys.path[:0] = [str(ROOT / "scripts" / "iso"), str(ROOT / "scripts" / "lib")]
import iso_loop as I  # noqa: E402
import flux  # noqa: E402

PROBE = "g8l_36"
CAP = 0.80
CACHE = I.L.WORK / "g8l-36"
KEY = (255, 0, 255)
B = ROOT / "content" / "village" / "buildings"
KEEP = ("Keep everything else exactly as it is: the same drawing, ink lines, colours, light from the upper left, "
        "the same camera and framing. The background stays flat pure magenta.")
# job: (building, stage, crop box in sprite px, what to remove and what to paint in its place)
JOBS = {
    "archery_streaks": ("archery_range", "mythic", (128, 256, 640, 768),
                        "Image 1 is a crop of a hand-painted wooden archery range on a flat magenta background. Remove the "
                        "pale blue and white wind streaks that trail from the three round straw targets and over the shed "
                        "roof. Where they were, paint what is behind them: the straw targets, the wooden posts and the shed "
                        "roof, or flat magenta where there was only background."),
    "forge_spiral": ("forge", "mythic", (240, 128, 624, 512),
                     "Image 1 is a crop of a hand-painted stone forge tower on a flat magenta background. Remove the orange "
                     "twisted rope spiral that winds around the tall chimney. Where it was, paint the chimney's grey stone "
                     "blocks and iron bands, continuing them as they are above and below, or flat magenta where there was "
                     "only background. Keep the flame at the top."),
    "quarry_mythic_cyan": ("quarry", "mythic", (384, 256, 832, 832),
                           "Image 1 is a crop of a hand-painted stone quarry on a flat magenta background. Remove the thin "
                           "glowing cyan and green lines that run down the stone walls and the tower. Where they were, paint "
                           "the pale cut stone blocks and their joints, continuing them as they are around."),
    "quarry_legendary_cyan": ("quarry", "legendary", (512, 192, 832, 512),
                              "Image 1 is a crop of a hand-painted stone quarry on a flat magenta background. Remove the "
                              "thin glowing cyan line that runs down the back stone wall. Where it was, paint the pale cut "
                              "stone of the wall and its cracks, continuing them as they are around."),
}


def on_key(im: Image.Image) -> Image.Image:
    bg = Image.new("RGBA", im.size, KEY + (255,))
    bg.alpha_composite(im.convert("RGBA"))
    return bg.convert("RGB")


def spent() -> float:
    data = json.loads(I.BUDGET.read_text())
    return float(data.get(PROBE, 0.0))


def call(label: str, i1: pathlib.Path, size: tuple[int, int], text: str, outs: list[pathlib.Path], seed0: int) -> float:
    each = I.klein_price(*size)
    if spent() + len(outs) * max(I.RESERVE["klein"], each) > CAP:
        sys.exit(f"task cap: {spent():.3f} spent, {label} would pass {CAP}")
    batch = I.reserve(len(outs), max(I.RESERVE["klein"], each), label, PROBE)
    batch["expected"] = each
    responses: list = []
    try:
        with concurrent.futures.ThreadPoolExecutor(max_workers=len(outs)) as pool:
            fs = [pool.submit(flux.generate, slug=label, prompt=text, out=o, width=size[0], height=size[1], attempts=1,
                              seed=seed0 + i, references=(i1,), submitted_log=responses, endpoint=I.KLEIN)
                  for i, o in enumerate(outs)]
            for f in fs:
                f.result()
    finally:
        entry = I.settle(batch, responses)
    if entry.get("klein_stop"):
        sys.exit(f"!! {entry['klein_stop']}")
    return entry["cost"]


def fix(job: str, attempt: int, dry: bool) -> None:
    bid, stage, box, text = JOBS[job]
    text = f"{text} {KEEP}"
    if dry:
        print(text)
        return
    CACHE.mkdir(parents=True, exist_ok=True)
    sprite = Image.open(B / bid / f"{stage}.jour.webp")
    crop = on_key(sprite).crop(box)
    f = min(2.0, (0.97 * 768 * 768 / (crop.width * crop.height)) ** 0.5)
    size = (int(crop.width * f / 16) * 16, int(crop.height * f / 16) * 16)
    i1 = CACHE / f"in_{job}_a{attempt}.png"
    outs = [CACHE / f"{job}_a{attempt}_c{i}.png" for i in range(I.CANDIDATES)]
    if any(o.exists() for o in outs):
        sys.exit("an attempt is never re-rolled in place")
    crop.resize(size, Image.LANCZOS).save(i1)
    cost = call(f"g8l-36/{job}", i1, size, text, outs, flux.seed_for(f"g8l-36/{job}") + 100 * attempt)
    print(json.dumps({"job": job, "cost": cost, "probe_total": spent()}))


def apply(job: str, attempt: int, i: int) -> None:
    bid, stage, box, _ = JOBS[job]
    path = B / bid / f"{stage}.jour.webp"
    sprite = Image.open(path).convert("RGBA")
    w, h = box[2] - box[0], box[3] - box[1]
    got = Image.open(CACHE / f"{job}_a{attempt}_c{i}.png").convert("RGB").resize((w, h), Image.LANCZOS)
    was = on_key(sprite).crop(box)
    # what Klein changed: a per-pixel difference, its small noise dropped, grown and feathered (soft edges)
    # (not eroded: a removed streak or line is only 2 or 3 px wide)
    diff = ImageChops.difference(got, was).convert("L").point(lambda v: 255 if v > 28 else 0)
    diff = diff.filter(ImageFilter.MaxFilter(7)).filter(ImageFilter.GaussianBlur(2))
    # despill: a pixel Klein left magenta-tinted takes its neighbour paint, never the key's pink
    px = got.load()
    for y in range(got.height):
        for x in range(got.width):
            r, g, b = px[x, y]
            if r > g + 50 and b > g + 50:
                px[x, y] = (g, g, g) if min(r, b) < 200 else px[x, y]
    # where Klein left background: near pure magenta
    keyed = got.point(lambda v: v).convert("RGB")
    r, g, b = keyed.split()
    near = ImageChops.lighter(ImageChops.lighter(r.point(lambda v: 0 if v > 200 else 255), g.point(lambda v: 0 if v < 70 else 255)),
                              b.point(lambda v: 0 if v > 200 else 255))
    clear = near.point(lambda v: 255 - v).filter(ImageFilter.GaussianBlur(1))  # 255 where background
    a0 = sprite.getchannel("A").crop(box)
    # the alpha only drops where Klein both changed the pixel and left background there
    drop = ImageChops.multiply(diff, clear)
    alpha = ImageChops.subtract(a0, drop)
    # the colour of a background pixel is irrelevant; elsewhere the changed paint, un-premultiplied from the key
    rgb = Image.composite(got, was, diff)
    patch = rgb.convert("RGBA")
    patch.putalpha(alpha)
    # outside the changed pixels the original is kept exactly (colour and alpha)
    orig = sprite.crop(box)
    out = Image.composite(patch, orig, diff.point(lambda v: 255 if v > 0 else 0))
    sprite.paste(out, box[:2])
    sprite.save(path, "WEBP", quality=90, method=6)
    print(json.dumps({"job": job, "wrote": str(path.relative_to(ROOT)), "from": f"{job}_a{attempt}_c{i}"}))


ARCHERY = {
    0: "straw butts: three thick round bales of straw stand low on the ground at the back, each with a painted target face; "
       "in front of them a covered shooting line, a long low lean-to of timber with a shingled roof open toward the butts; "
       "a wooden rack of longbows and a barrel of arrows beside it",
    1: "an earth bank: a low turf bank runs along the back with three straw target faces set into it; a long low "
       "shingled shed along one side with its front open, bows hanging inside; a low wooden rail marks the shooting line",
    2: "a low open shooting shed with a shingled roof on four posts fills the back half, a bench and a rack of longbows "
       "under it; at the front three straw butts on short wooden trestles at knee height, arrows stuck in them",
}


def archery(attempt: int, dry: bool) -> None:
    sprite = Image.open(B / "archery_range" / "mythic.jour.webp")
    base = ("Image 1 is a hand-painted isometric archery range on a flat magenta background, seen from above at an angle, "
            "inked like a Belgian comic. Repaint it as a lower and wider training ground for archers, on the same diamond of "
            "trodden earth with the same size, place and edges: {}. Nothing taller than half the image, no tall frame, no "
            "hanging discs, no streaks, no glow, no magic. Same ink, same muted palette of weathered wood, straw and earth, "
            "light from the upper left, soft shadows to the lower right. The background stays flat pure magenta.")
    if dry:
        print(json.dumps({k: base.format(v) for k, v in ARCHERY.items()}, indent=1))
        return
    CACHE.mkdir(parents=True, exist_ok=True)
    size = (896, 1152)
    i1 = CACHE / f"in_archery_a{attempt}.png"
    on_key(sprite).save(i1)
    total = 0.0
    for k, v in ARCHERY.items():
        out = CACHE / f"archery_a{attempt}_c{k}.png"
        if out.exists():
            continue
        total += call(f"g8l-36/archery_{k}", i1, size, base.format(v), [out], flux.seed_for("g8l-36/archery") + 100 * attempt + k)
    print(json.dumps({"archery": attempt, "cost": total, "probe_total": spent()}))


def cut_candidates(prefix: str, building: str, stage: str, attempt: int) -> None:
    """Each candidate keyed out (magenta to alpha, a fringe despilled), saved as a sprite of the same canvas."""
    for k in range(3):
        src = CACHE / f"{prefix}_a{attempt}_c{k}.png"
        if not src.exists():
            continue
        im = Image.open(src).convert("RGB").resize((896, 1152), Image.LANCZOS)
        plate = None
        if prefix.startswith("quarry"):
            # only a large flat area of the hint's brown: near it, opened so painted earth of that tone stays
            r_, g_, b_ = im.split()
            near = Image.merge("RGB", (r_.point(lambda v: abs(v - 122) * 4), g_.point(lambda v: abs(v - 96) * 4), b_.point(lambda v: abs(v - 66) * 4)))
            plate = near.convert("L").point(lambda v: 255 if v < 30 else 0).filter(ImageFilter.MinFilter(15)).filter(ImageFilter.MaxFilter(17))
        px = im.load()
        a = Image.new("L", im.size, 0)
        ap = a.load()
        for y in range(im.height):
            for x in range(im.width):
                r, g, b = px[x, y]
                key = min(r, b) - g  # magenta-ness
                if plate and plate.getpixel((x, y)):
                    key = 255  # the flat hint plate Klein sometimes leaves beside its painting
                ap[x, y] = 0 if key > 90 else 255 if key < 30 else int(255 * (90 - key) / 60)
                if key > 0:
                    px[x, y] = (min(r, g + 40), g, min(b, g + 40))  # despill the fringe
        a = a.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.8))
        out = im.convert("RGBA")
        out.putalpha(a)
        # Klein moved and resized the earth plate: fit it back on the shipped one's left, right and front corners,
        # so the candidate keeps the footprint and the anchor (the front corner) of the stage it would replace
        ref = Image.open(B / building / f"{stage}.jour.webp").getchannel("A").point(lambda v: 255 if v > 128 else 0).getbbox()
        got = a.point(lambda v: 255 if v > 128 else 0).getbbox()
        s = (ref[2] - ref[0]) / (got[2] - got[0])
        big = out.resize((round(out.width * s), round(out.height * s)), Image.LANCZOS)
        fit = Image.new("RGBA", out.size, (0, 0, 0, 0))
        fit.paste(big, (round(ref[0] - got[0] * s), round(ref[3] - got[3] * s)), big)
        fit.save(CACHE / f"{prefix}_a{attempt}_c{k}.cut.webp", "WEBP", quality=90)
        print(json.dumps({"cut": str(CACHE / f"{prefix}_a{attempt}_c{k}.cut.webp"), "scale": round(s, 3)}))


QUARRY = {
    0: "a wide open pit cut down into the ground in three stepped terraces of pale stone, the lowest one deep in shadow; "
       "a tall wooden treadwheel crane stands on the rim at the back, a cut block hanging from its rope; squared blocks "
       "stacked on the rim beside it; a wooden ladder down the terraces",
    1: "a deep square pit cut into the ground with sheer pale stone walls showing the marks of the picks, a ramp of "
       "packed earth spiralling down along its walls; a wooden winch with a rope over the edge on the near rim, a "
       "sledge loaded with cut blocks and a heap of rubble at the rim",
    2: "a quarry dug into the ground as a long trench of stepped benches of pale stone going down from the near edge to "
       "a deep back wall; timber scaffolds against the back wall, a wooden hoist frame over the edge, rows of squared "
       "blocks on the grass at the rim and a small lean-to for the tools",
}
QUARRY_BASE = ("Image 1 is a flat brown diamond on a flat magenta background: a plot of ground seen from above at an angle. "
               "Image 2 is how the village's buildings are painted. Paint, on exactly that diamond and filling it, a stone "
               "quarry dug below ground level: {}. Everything sits in the ground, below the level of the grass around "
               "it: the rim of the pit meets a thin border of grass and trodden earth with a painted edge all round, so "
               "the diamond is ground everywhere, never empty. The diamond's outer edge is flush with the flat ground around it: no side face, no cut-away block of earth below its edges, like a hole dug in a flat field and seen from above. Only the crane or hoist rises above the rim. Image 2 is only for the style of painting, not for the shape. Same ink as "
               "image 2, muted palette of pale stone, earth and weathered wood, light from the upper left, soft shadows "
               "to the lower right, no glow, no coloured lines, no magic. The background stays flat pure magenta.")


def plate_of(stage: str) -> Image.Image:
    """The current sprite's plot as a flat brown diamond on magenta: its alpha box's left, right and front corners."""
    from PIL import ImageDraw
    a = Image.open(B / "quarry" / f"{stage}.jour.webp").getchannel("A").point(lambda v: 255 if v > 128 else 0)
    x0, _, x1, y1 = a.getbbox()
    cx, hw = (x0 + x1) / 2, (x1 - x0) / 2
    mid = y1 - hw / 2  # an iso diamond is half as tall as wide
    im = Image.new("RGB", a.size, KEY)
    ImageDraw.Draw(im).polygon([(x0, mid), (cx, mid - hw / 2), (x1, mid), (cx, y1)], fill=(122, 96, 66))
    return im


def quarry(stage: str, attempt: int, dry: bool) -> None:
    if dry:
        print(json.dumps({k: QUARRY_BASE.format(v) for k, v in QUARRY.items()}, indent=1))
        return
    CACHE.mkdir(parents=True, exist_ok=True)
    i1 = CACHE / f"in_quarry_{stage}_a{attempt}.png"
    i2 = CACHE / f"in_quarry_{stage}_style.png"
    plate_of(stage).save(i1)
    on_key(Image.open(B / "quarry" / f"{stage}.jour.webp")).save(i2)
    total = 0.0
    for k, v in QUARRY.items():
        out = CACHE / f"quarry_{stage}_a{attempt}_c{k}.png"
        if out.exists():
            continue
        each = I.klein_price(896, 1152)
        if spent() + max(I.RESERVE["klein"], each) > CAP:
            sys.exit("task cap")
        batch = I.reserve(1, max(I.RESERVE["klein"], each), f"g8l-36/quarry_{stage}_{k}", PROBE)
        batch["expected"] = each
        responses: list = []
        try:
            flux.generate(slug=f"g8l-36/quarry_{stage}", prompt=QUARRY_BASE.format(v), out=out, width=896, height=1152,
                          attempts=1, seed=flux.seed_for(f"g8l-36/quarry_{stage}") + 100 * attempt + k,
                          references=(i1, i2), submitted_log=responses, endpoint=I.KLEIN)
        finally:
            total += I.settle(batch, responses)["cost"]
    print(json.dumps({"quarry": stage, "cost": total, "probe_total": spent()}))


STREAM = ("Image 1 is a piece of a hand-painted map seen from above at an angle, inked like a Belgian comic: a meadow "
          "with paths, crossed by a flat bright blue band. Paint that band as a narrow shallow stream painted by hand: "
          "dark green-grey water, darker in its middle, a few soft pale ripples and glints, fine dark ink lines along "
          "both banks, small pebbles, wet earth and a few reeds at its edges. The stream keeps exactly the course and "
          "the width of the band. Keep everything else exactly as it is: the same grass, paths, stones, colours, light "
          "and framing; the black around the island stays black.")


def stream(attempt: int, dry: bool) -> None:
    """3 candidates of the level 1 ground around the stream (stream-input.ts), the band repainted as water."""
    if dry:
        print(STREAM)
        return
    src = Image.open(CACHE / "stream-ground-l1.png").convert("RGB")
    f = min(1.0, (0.97 * 1536 * 1536 / (src.width * src.height)) ** 0.5)
    size = (int(src.width * f / 2 / 16) * 16, int(src.height * f / 2 / 16) * 16)  # 2 px per dp
    i1 = CACHE / f"in_stream_a{attempt}.png"
    outs = [CACHE / f"stream_a{attempt}_c{i}.png" for i in range(I.CANDIDATES)]
    if any(o.exists() for o in outs):
        sys.exit("an attempt is never re-rolled in place")
    src.resize(size, Image.LANCZOS).save(i1)
    cost = call("g8l-36/stream", i1, size, STREAM, outs, flux.seed_for("g8l-36/stream") + 100 * attempt)
    print(json.dumps({"stream": attempt, "cost": cost, "probe_total": spent()}))


# The monument's plaza (levels 10 to 12): ground-input.ts's box of the level 12 ground, the diamond to pave in it.
PLAZA_BOX = (-110, 228, 292, 156)  # map dp: x, y, w, h
PLAZA = (30, 300, 100, 50)  # map dp: centre x, centre y, half-width, half-height
PLAZA_TEXT = ("Image 1 is a piece of a hand-painted map seen from above at an angle, inked like a Belgian comic: grass, "
              "cobbled paths and a flat pale grey diamond. Paint the pale diamond as a town plaza of large pale cream "
              "flagstones, the same stone and paving as the floor in image 2, laid in rows parallel to the diamond's "
              "edges, worn and a little uneven, with thin dark joints, a few cracks, and grass growing in the joints "
              "along its outer edge, which is irregular and soft where tufts of grass grow over it. The paths that "
              "run into it end on the plaza. Nothing stands on it. Keep everything outside the diamond exactly as it "
              "is: the same grass, paths, colours, light and framing.")


def plaza_mask(size: tuple[int, int], soft: bool) -> Image.Image:
    """The plaza's diamond in the box's pixels; `soft`: shrunk a little, its edge roughened and feathered."""
    from PIL import ImageDraw
    import random
    w, h = size
    kx, ky = w / PLAZA_BOX[2], h / PLAZA_BOX[3]
    cx, cy, hw, hh = PLAZA
    px = lambda x, y: ((x - PLAZA_BOX[0]) * kx, (y - PLAZA_BOX[1]) * ky)  # noqa: E731
    m = Image.new("L", size, 0)
    d = ImageDraw.Draw(m)
    if not soft:
        d.polygon([px(cx - hw, cy), px(cx, cy - hh), px(cx + hw, cy), px(cx, cy + hh)], fill=255)
        return m
    rng = random.Random(36)
    pts = []
    corners = [(cx - hw, cy), (cx, cy - hh), (cx + hw, cy), (cx, cy + hh)]
    for i in range(4):
        (ax, ay), (bx, by) = corners[i], corners[(i + 1) % 4]
        for t in range(24):
            f = t / 24
            j = 1 - rng.uniform(0.0, 0.10)  # in toward the centre, never out
            x, y = ax + (bx - ax) * f, ay + (by - ay) * f
            pts.append(px(cx + (x - cx) * j, cy + (y - cy) * j))
    d.polygon(pts, fill=255)
    return m.filter(ImageFilter.GaussianBlur(3 * kx))


def plaza(attempt: int, dry: bool) -> None:
    if dry:
        print(PLAZA_TEXT)
        return
    src = Image.open(CACHE / "plaza-ground-l12.png").convert("RGB")
    hint = src.copy()
    hint.paste(Image.new("RGB", src.size, (168, 162, 150)), (0, 0), plaza_mask(src.size, False))
    f = min(1.0, (0.97 * 1024 * 1024 / (src.width * src.height)) ** 0.5)
    size = (int(src.width * f / 16) * 16, int(src.height * f / 16) * 16)
    i1 = CACHE / f"in_plaza_a{attempt}.png"
    i2 = CACHE / f"in_plaza_floor_a{attempt}.png"
    hint.resize(size, Image.LANCZOS).save(i1)
    mon = on_key(Image.open(B / "campfire" / "monument.jour.webp")).crop((60, 800, 520, 1010))
    mon.resize((mon.width * 2, mon.height * 2), Image.LANCZOS).save(i2)  # a small reference was refused (422)
    outs = [CACHE / f"plaza_a{attempt}_c{i}.png" for i in range(I.CANDIDATES)]
    if any(o.exists() for o in outs):
        sys.exit("an attempt is never re-rolled in place")
    each = I.klein_price(*size)
    if spent() + len(outs) * max(I.RESERVE["klein"], each) > CAP:
        sys.exit("task cap")
    batch = I.reserve(len(outs), max(I.RESERVE["klein"], each), "g8l-36/plaza", PROBE)
    batch["expected"] = each
    responses: list = []
    try:
        with concurrent.futures.ThreadPoolExecutor(max_workers=len(outs)) as pool:
            fs = [pool.submit(flux.generate, slug="g8l-36/plaza", prompt=PLAZA_TEXT, out=o, width=size[0], height=size[1],
                              attempts=1, seed=flux.seed_for("g8l-36/plaza") + 100 * attempt + i, references=(i1, i2),
                              submitted_log=responses, endpoint=I.KLEIN) for i, o in enumerate(outs)]
            for fu in fs:
                fu.result()
    finally:
        entry = I.settle(batch, responses)
    print(json.dumps({"plaza": attempt, "cost": entry["cost"], "probe_total": spent()}))


def cut_plaza(attempt: int, i: int, out: str) -> None:
    """The chosen plaza under its soft diamond, straight alpha, as a ground dressing source."""
    got = Image.open(CACHE / f"plaza_a{attempt}_c{i}.png").convert("RGB")
    got = got.resize((PLAZA_BOX[2] * 2, PLAZA_BOX[3] * 2), Image.LANCZOS)  # 2 px per dp, like the stream
    im = got.convert("RGBA")
    im.putalpha(plaza_mask(im.size, True))
    im.save(out, "WEBP", quality=90, method=6)
    print(json.dumps({"plaza": out, "box": dict(zip("xywh", PLAZA_BOX))}))


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    dry = "--dry" in sys.argv
    assert I.KLEIN.endswith("/flux-3-image-klein"), I.KLEIN
    if args[0] == "fix":
        fix(args[1], int(args[2]), dry)
    elif args[0] == "apply":
        apply(args[1], int(args[2]), int(args[3]))
    elif args[0] == "archery":
        archery(int(args[1]), dry)
    elif args[0] == "plaza":
        plaza(int(args[1]), dry)
    elif args[0] == "cut-plaza":
        cut_plaza(int(args[1]), int(args[2]), args[3])
    elif args[0] == "stream":
        stream(int(args[1]), dry)
    elif args[0] == "cut-archery":
        cut_candidates("archery", "archery_range", "mythic", int(args[1]))
    elif args[0] == "quarry":
        quarry(args[1], int(args[2]), dry)
    elif args[0] == "cut-quarry":
        cut_candidates(f"quarry_{args[1]}", "quarry", args[1], int(args[2]))
