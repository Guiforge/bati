"""G8L-42: the quarry sunk in the ground at every stage, and a second round of archery range candidates (Klein only,
through iso_loop's guard, probe g8l_42, caps 0.50 $ for the quarry and 0.10 $ for the archery range).

    python3 -I paint.py quarry <stage> <attempt> <source.png|webp> [--dry]  # 3 Klein edits of a source on the plot
    python3 -I paint.py cut <stage> <attempt> <i>       # candidate i keyed, fitted on the plot, earth regraded (cache)
    python3 -I paint.py apply <stage> <attempt> <i>     # the cut written as content/.../quarry/<stage>.jour.webp
    python3 -I paint.py finish                          # nights (relight.py), masks.json, provenance, for all five
    python3 -I paint.py archery <attempt> [--dry]       # 3 candidates of the archery range's mythic stage
    python3 -I paint.py cut-archery <attempt>           # each keyed and fitted on the shipped mythic's footprint

Every quarry stage is cut to the plot's diamond (anchor 448,1089, a 2x2 footprint is 768 x 384 canvas px): inside it
the painting is kept, its outer ring feathered so the painted rim melts into the yard; above the two back edges only
what rises (the crane, stacked blocks) is kept; below the two front edges nothing (no side face, no earth slab). So
the sprite never leaves its footprint except upward at the back, which is what the footprint draw order assumes.
The earth is regraded toward the yard's own earth (content/village/paint/yards/quarry.webp, measured: h 37, s 0.46,
v 0.44): Klein paints it about 6 degrees more orange and a quarter brighter. Renders in ~/.cache/bati-art-loop/iso/g8l-42.
"""
import colorsys, concurrent.futures, json, pathlib, sys
from PIL import Image, ImageChops, ImageDraw, ImageFilter
HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[5]
sys.path[:0] = [str(ROOT / "scripts" / "iso"), str(ROOT / "scripts" / "lib"), str(ROOT / "scripts" / "bld")]
import iso_loop as I  # noqa: E402
import flux  # noqa: E402

PROBE = "g8l_42"
CAPS = {"quarry": 0.50, "archery": 0.10}
CACHE = I.L.WORK / "g8l-42"
SPEND = CACHE / "spend.jsonl"  # one line per settled batch: what each sprite cost
KEY = (255, 0, 255)
B = ROOT / "content" / "village" / "buildings"
Q = B / "quarry"
STAGES = ["rough", "solid", "grand", "legendary", "mythic"]
ANCHOR, HW, HH = (448, 1089), 384, 192  # the plot's front corner and half diamond, canvas px
YARD_EARTH = (37 / 360, 0.46, 0.44)  # hsv of the yard's earth

COMMON = ("Everything but the crane sits in the ground, below the level of the field: the outer edge of the diamond is "
          "a thin border of grass and dark trodden earth, flush with the flat field around it, with a soft painted "
          "edge; no side face, no slab of earth under its edges, like a hole dug in a flat field seen from above. The "
          "earth is a muted olive and grey brown like a trodden village path, never orange. Pale cream cut stone, "
          "weathered wood, dark iron. Same ink as image 1, hand painted like a Belgian comic, nothing vector, light "
          "from the upper left, soft shadows to the lower right, no glow, no coloured lines, no magic. The background "
          "stays flat pure magenta.")
EDIT = ("Image 1 is a hand-painted isometric stone quarry dug into the ground, on a flat magenta background. Repaint it "
        "as {}, keeping exactly the same diamond plot, its place, size and outline, the same camera, and the crane or "
        "hoist on the back rim where it stands: {} ")
QUARRY = {
    "mythic": ("the grandest quarry of the realm, one coherent painting: keep the tall crane exactly as tall as it is, its block hanging from the end of its rope",
               "the pit goes down in five stepped terraces of pale cut stone to a deep floor in shadow; a great timber "
               "treadwheel crane, much taller than the one in image 1 (as tall as the plot is wide), with a big "
               "wooden treadwheel at its foot, stands on the back corner of the rim, its long jib holding a squared block on a rope over the "
               "pit; a ramp of packed earth runs down along the left wall; neat stacks of squared ashlar blocks on "
               "the right rim; a lit iron brazier with a small flame on the front rim; a small red pennant on top of "
               "the crane"),
    "legendary": ("the same quarry one stage earlier, a little less deep and less grand",
                  "the pit goes down in four stepped terraces of pale cut stone; a tall timber crane with a treadwheel "
                  "on the back rim, a block hanging from its rope; a ramp of packed earth down the left wall; stacks "
                  "of squared blocks on the right rim; a lit iron brazier on the front rim"),
    "grand": ("the same quarry at a middle stage, clearly smaller and shallower",
              "a pit three terraces deep with pale stone walls and ladders down them; a timber hoist crane on the back "
              "rim with a rope and a hanging block; a few stacks of squared blocks on the rim; a lantern on a post "
              "by the crane, lit"),
    "solid": ("the same quarry at an early stage, a modest cut much smaller and shallower than image 1",
              "a rectangular cut two steps deep in the middle of the plot, pale stone walls with pick marks, a wooden "
              "ladder; a small wooden shear-legs hoist on the back rim with a rope; a few rough blocks on the rim; "
              "a lit lantern hanging from the hoist; around the cut, the plot is mostly grass and trodden earth"),
    "rough": ("the same quarry at its very beginning, a first shallow scrape far smaller than image 1",
              "a small shallow cut one step deep in the middle of the plot showing pale stone, a simple wooden hand "
              "winch (a windlass on two posts) at its back edge with a rope, a pick and two rough blocks beside it, "
              "a lit lantern on the winch post; the rest of the plot is grass and trodden earth"),
}


def on_key(im: Image.Image) -> Image.Image:
    bg = Image.new("RGBA", im.size, KEY + (255,))
    bg.alpha_composite(im.convert("RGBA"))
    return bg.convert("RGB")


def spent() -> float:
    return float(json.loads(I.BUDGET.read_text()).get(PROBE, 0.0))


def spent_on(group: str) -> float:
    if not SPEND.exists():
        return 0.0
    return sum(e["cost"] for e in map(json.loads, SPEND.read_text().splitlines()) if e["group"] == group)


def call(group: str, label: str, refs: tuple, size: tuple[int, int], text: str, outs: list[pathlib.Path], seed0: int) -> float:
    each = I.klein_price(*size)
    if spent_on(group) + len(outs) * max(I.RESERVE["klein"], each) > CAPS[group]:
        sys.exit(f"{group} cap: {spent_on(group):.3f} spent, {label} would pass {CAPS[group]}")
    if any(o.exists() for o in outs):
        sys.exit("an attempt is never re-rolled in place")
    batch = I.reserve(len(outs), max(I.RESERVE["klein"], each), label, PROBE)
    batch["expected"] = each
    responses: list = []
    try:
        with concurrent.futures.ThreadPoolExecutor(max_workers=len(outs)) as pool:
            fs = [pool.submit(flux.generate, slug=label, prompt=text, out=o, width=size[0], height=size[1], attempts=1,
                              seed=seed0 + i, references=refs, submitted_log=responses, endpoint=I.KLEIN)
                  for i, o in enumerate(outs)]
            for f in fs:
                f.result()
    finally:
        entry = I.settle(batch, responses)
        with SPEND.open("a") as fh:
            fh.write(json.dumps({"group": group, "label": label, "cost": entry["cost"]}) + "\n")
    if entry.get("klein_stop"):
        sys.exit(f"!! {entry['klein_stop']}")
    return entry["cost"]


TWO = ("Image 2 is the same quarry drawn with the wrong framing: follow its design, details and proportions (a tall "
       "upright crane, its parts vertical), but keep image 1's diamond plot and framing exactly. ")


PLATE = ("Image 1 is a flat brown diamond on a flat magenta background: a plot of ground seen from above at an angle. "
         "Image 2 is how the village's buildings are painted, only for the style of painting, not for the shape. Paint, "
         "on exactly image 1's diamond and filling it to its four corners, {}, a stone quarry dug below ground level: "
         "{}. The crane stands inside the diamond, on the rim near its back corner. ")


def plate() -> Image.Image:
    (ax, ay) = ANCHOR
    im = Image.new("RGB", (896, 1152), KEY)
    ImageDraw.Draw(im).polygon([(ax - HW, ay - HH), (ax, ay - 2 * HH), (ax + HW, ay - HH), (ax, ay)], fill=(112, 96, 70))
    return im


def quarry(stage: str, attempt: int, source: str, dry: bool, ref2: str | None = None) -> None:
    if source == "plate":
        return quarry_on_plate(stage, attempt, ref2, dry)
    head, desc = QUARRY[stage]
    text = EDIT.format(head, desc) + (TWO if ref2 else "") + COMMON
    if dry:
        print(text)
        return
    CACHE.mkdir(parents=True, exist_ok=True)
    i1 = CACHE / f"in_quarry_{stage}_a{attempt}.png"
    src = Image.open(source).resize((896, 1152), Image.LANCZOS)
    src = src if src.mode == "RGBA" else keyed(src)
    on_key(fit(src)).save(i1)  # the source's plot put on the true diamond, so Klein starts from the right framing
    outs = [CACHE / f"quarry_{stage}_a{attempt}_c{i}.png" for i in range(I.CANDIDATES)]
    refs = (i1,)
    if ref2:
        i2 = CACHE / f"in_quarry_{stage}_a{attempt}_ref2.png"
        on_key(Image.open(ref2).resize((896, 1152), Image.LANCZOS)).save(i2)
        refs = (i1, i2)
    cost = call("quarry", f"g8l-42/quarry_{stage}", refs, (896, 1152), text, outs,
                flux.seed_for(f"g8l-42/quarry_{stage}") + 100 * attempt)
    print(json.dumps({"quarry": stage, "attempt": attempt, "cost": cost, "group_total": spent_on("quarry")}))


def quarry_on_plate(stage: str, attempt: int, design: str, dry: bool) -> None:
    head, desc = QUARRY[stage]
    text = PLATE.format(head, desc) + COMMON.replace("Same ink as image 1", "Same ink as image 2")
    if dry:
        print(text)
        return
    CACHE.mkdir(parents=True, exist_ok=True)
    i1, i2 = CACHE / f"in_quarry_{stage}_a{attempt}.png", CACHE / f"in_quarry_{stage}_a{attempt}_ref2.png"
    plate().save(i1)
    on_key(Image.open(design).resize((896, 1152), Image.LANCZOS)).save(i2)
    outs = [CACHE / f"quarry_{stage}_a{attempt}_c{i}.png" for i in range(I.CANDIDATES)]
    cost = call("quarry", f"g8l-42/quarry_{stage}", (i1, i2), (896, 1152), text, outs,
                flux.seed_for(f"g8l-42/quarry_{stage}") + 100 * attempt)
    print(json.dumps({"quarry": stage, "attempt": attempt, "cost": cost, "group_total": spent_on("quarry")}))


def keyed(im: Image.Image) -> Image.Image:
    """Magenta to alpha, the fringe despilled (G8L-36's cut)."""
    im = im.convert("RGB")
    px = im.load()
    a = Image.new("L", im.size, 0)
    ap = a.load()
    for y in range(im.height):
        for x in range(im.width):
            r, g, b = px[x, y]
            key = min(r, b) - g
            ap[x, y] = 0 if key > 90 else 255 if key < 30 else int(255 * (90 - key) / 60)
            if key > 0:
                px[x, y] = (min(r, g + 40), g, min(b, g + 40))
    a = a.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.8))
    out = im.convert("RGBA")
    out.putalpha(a)
    return out


def plot_masks(size: tuple[int, int], inset: float = 6, feather: float = 7) -> tuple[Image.Image, Image.Image]:
    """(soft diamond, everything above its two back edges)."""
    (ax, ay), w, h = ANCHOR, HW - inset * 2, HH - inset
    cy = ay - HH
    dia = Image.new("L", size, 0)
    ImageDraw.Draw(dia).polygon([(ax - w, cy), (ax, cy - h), (ax + w, cy), (ax, ay - inset)], fill=255)
    dia = dia.filter(ImageFilter.GaussianBlur(feather))
    up = Image.new("L", size, 0)
    ImageDraw.Draw(up).polygon([(ax - HW, cy), (ax, cy - HH + 4), (ax + HW, cy), (ax + HW, 0), (ax - HW, 0)], fill=255)
    return dia, up.filter(ImageFilter.GaussianBlur(2))


def corners(im: Image.Image) -> tuple[tuple[float, float], ...]:
    """The painted plot's left, front and right corners: the opaque pixels furthest down-left (max y - x), down
    (max y) and down-right (max x + y). Its edges slope about 0.5 to 0.6, so a mound Klein raises at the back rim, a
    crane or a vertical face never wins."""
    # opened, so the stray specks Klein leaves on the magenta do not count
    a = im.getchannel("A").point(lambda v: 255 if v > 128 else 0).filter(ImageFilter.MinFilter(9)).filter(ImageFilter.MaxFilter(9))
    pts = [(x, y) for y in range(0, a.height, 2) for x in range(0, a.width, 2) if a.getpixel((x, y))]
    best = lambda f: max(pts, key=f)  # noqa: E731
    return best(lambda p: p[1] - p[0]), best(lambda p: (p[1], -abs(p[0] - 448))), best(lambda p: p[0] + p[1])


def warp(im: Image.Image, src: tuple[tuple[float, float], ...]) -> Image.Image:
    """The affine map that puts the painted plot's left, front and right corners on the plot's: Klein draws the plot
    as a skewed lozenge (G8L-36 B's own plot was one), never the 2:1 diamond."""
    (ax, ay) = ANCHOR
    dst = ((ax - HW, ay - HH), (ax, ay), (ax + HW, ay - HH))
    # PIL wants the inverse: for each output (x, y), the input (a x + b y + c, d x + e y + f)
    (u0, v0), (u1, v1), (u2, v2) = dst
    (x0, y0), (x1, y1), (x2, y2) = src
    det = (u1 - u0) * (v2 - v0) - (u2 - u0) * (v1 - v0)

    def solve(p0: float, p1: float, p2: float) -> tuple[float, float, float]:
        a = ((p1 - p0) * (v2 - v0) - (p2 - p0) * (v1 - v0)) / det
        b = ((u1 - u0) * (p2 - p0) - (u2 - u0) * (p1 - p0)) / det
        return a, b, p0 - a * u0 - b * v0
    return im.transform(im.size, Image.AFFINE, solve(x0, x1, x2) + solve(y0, y1, y2), Image.BICUBIC)


def fit(cut: Image.Image) -> Image.Image:
    return warp(cut, corners(cut))


def despill(im: Image.Image) -> Image.Image:
    """A magenta fringe left on the plot's rim by the key (seen as a pink line on the legendary's left edge): any pixel
    whose red and blue both stand over its green takes its green, a grey of the same value."""
    px = im.load()
    for y in range(im.height):
        for x in range(im.width):
            r, g, b, a = px[x, y]
            if a and r > g + 25 and b > g + 25:
                v = (r + g + b) // 3
                px[x, y] = (v, v, v, a)
    return im


def regrade(im: Image.Image) -> Image.Image:
    """Earth pixels (warm, saturated, not pale stone, not dark wood) pulled toward the yard's earth: hue, and value."""
    px = im.load()
    th, ts, tv = YARD_EARTH
    for y in range(im.height):
        for x in range(im.width):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            h, s, v = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
            # weight: earth is hue 15-48, saturation over 0.22 and value 0.25-0.62; stone (s < 0.2) and lights untouched
            wh = 1.0 if 15 / 360 <= h <= 48 / 360 else 0.0
            ws = min(1.0, max(0.0, (s - 0.22) / 0.12))
            # pale stone kept (bright and greyish); bright earth (saturated) still regraded
            wv = 0.0 if v < 0.25 or v > 0.88 else 1.0 if v <= 0.62 or s > 0.38 else max(0.0, 1 - (v - 0.62) / 0.1)
            w = wh * ws * wv
            if v > 0.85 and s > 0.5:  # a lit flame or lantern stays as painted
                w = 0.0
            if w == 0:
                continue
            nh = h + (th - h) * 0.8 * w
            ns = min(s, s + (ts - s) * 0.8 * w)  # never more saturated
            nv = v * (1 - 0.08 * w) if v <= 0.62 else v - (v - 0.55) * 0.6 * w  # bright earth brought down
            nr, ng, nb = colorsys.hsv_to_rgb(nh, ns, nv)
            px[x, y] = (round(nr * 255), round(ng * 255), round(nb * 255), a)
    return im


# Klein paints the crane's rim beyond the plot's back edges (its plot is deeper than a 2x2 diamond): the crane, its
# base and the stacked blocks are lifted out (a feathered polygon, fitted canvas px) and set down inside the plot by
# (dx, dy); the ground they stood on, outside the plot, is then cut away with the rest.
MOVES: dict[str, list[tuple[list[tuple[int, int]], int, int]]] = {
    "quarry_mythic_a1_c0": [([(420, 330), (730, 330), (730, 585), (850, 585), (850, 775), (640, 775), (520, 705),
                              (420, 705)], -40, 105)],
}


# boxes (fitted canvas px) cleared after the cut: a block Klein left hanging in the air once its thin rope was keyed out
ERASE: dict[str, list[tuple[int, int, int, int]]] = {
    "quarry_mythic_a8_c0": [(240, 620, 295, 675)],
}


def cut(stage: str, attempt: int, i: int) -> pathlib.Path:
    name = f"quarry_{stage}_a{attempt}_c{i}"
    src = Image.open(CACHE / f"{name}.png").resize((896, 1152), Image.LANCZOS)
    im = fit(keyed(src))
    dia, up = plot_masks(im.size)
    moves = MOVES.get(name, [])
    keep = dia if moves else ImageChops.lighter(dia, up)
    base = im.copy()
    base.putalpha(ImageChops.multiply(im.getchannel("A"), keep))
    for poly, dx, dy in moves:
        m = Image.new("L", im.size, 0)
        ImageDraw.Draw(m).polygon(poly, fill=255)
        layer = im.copy()
        layer.putalpha(ImageChops.multiply(im.getchannel("A"), m.filter(ImageFilter.GaussianBlur(5))))
        moved = Image.new("RGBA", im.size, (0, 0, 0, 0))
        moved.paste(layer, (dx, dy))  # no mask: the layer's own alpha is copied, not squared
        base.alpha_composite(moved)
    im = base
    for box in ERASE.get(name, []):
        m = Image.new("L", im.size, 255)
        ImageDraw.Draw(m).rectangle(box, fill=0)
        im.putalpha(ImageChops.multiply(im.getchannel("A"), m.filter(ImageFilter.GaussianBlur(2))))
    im = regrade(despill(im))
    out = CACHE / f"quarry_{stage}_a{attempt}_c{i}.cut.webp"
    im.save(out, "WEBP", quality=90, method=6)
    print(json.dumps({"cut": str(out)}))
    return out


def apply(stage: str, attempt: int, i: int) -> None:
    src = CACHE / f"quarry_{stage}_a{attempt}_c{i}.cut.webp"
    if not src.exists():
        cut(stage, attempt, i)
    Image.open(src).convert("RGBA").save(Q / f"{stage}.jour.webp", "WEBP", quality=90, method=6)
    prov_path = Q / "provenance.json"
    prov = json.loads(prov_path.read_text())
    side = json.loads((CACHE / f"quarry_{stage}_a{attempt}_c{i}.json").read_text())
    k = f"content/village/buildings/quarry/{stage}.jour.webp"
    prov[k] = {
        "model": f"{side['model']} ({side['provider']})",
        "derived_from": f"~/.cache/bati-art-loop/iso/g8l-42/quarry_{stage}_a{attempt}_c{i}.png (signed original "
                        f"{side['signed_original']['file']})",
        "how": ("G8L-42: the quarry repainted as a pit sunk in the ground by a FLUX 3 Image Klein edit "
                "(docs/architecture/engine/g8-look/tracks/g8l-42/paint.py, quarry/cut/apply), keyed from magenta, cut "
                "to the plot's diamond with a feathered rim (nothing below its front edges, only what rises above its "
                "back edges), its earth regraded toward the yard's, WebP q90."),
        "licence": side["licence"],
    }
    from integrate import ecrire_json
    ecrire_json(prov_path, dict(sorted(prov.items())))
    print(json.dumps({"wrote": k, "from": src.name}))


def finish() -> None:
    """Nights from the new days (relight.py, alpha equal to day), masks.json from the new alphas."""
    import relight
    from integrate import contact, ecrire_json, masque
    prov_path = Q / "provenance.json"
    prov = json.loads(prov_path.read_text())
    alphas = {}
    for s in STAGES:
        relight.ecrire(Q / f"{s}.jour.webp", Q / f"{s}.nuit.webp", comme_avant=False)
        k = f"content/village/buildings/quarry/{s}.nuit.webp"
        prov[k]["how"] = relight.RELIT + " G8L-42: rebuilt from the sunk quarry's day."
        prov[k]["derived_from"] = prov[f"content/village/buildings/quarry/{s}.jour.webp"]["derived_from"]
        prov[k]["model"] = prov[f"content/village/buildings/quarry/{s}.jour.webp"]["model"]
        alphas[s] = Image.open(Q / f"{s}.jour.webp").getchannel("A")
    ecrire_json(prov_path, dict(sorted(prov.items())))
    m = json.loads((Q / "masks.json").read_text())
    bld = json.loads((Q / "building.json").read_text())
    m["masks"] = {s: masque(alphas[s]) for s in STAGES}
    m["top"] = min(a.point(lambda v: 255 if v > 128 else 0).getbbox()[1] for a in alphas.values())
    m["contact"] = contact(alphas["rough"], ANCHOR, tuple(bld["footprint"]))
    ecrire_json(Q / "masks.json", dict(sorted(m.items())))
    # the ledger mirrors the folder (npm run content merges it too)
    print(json.dumps({"top": m["top"], "contact": m["contact"]}))


# ---- the archery range, round 2: candidates only ----
ARCHERY = {
    0: "a tall covered shooting gallery: a long timber hall open on its long side under a steep shingled roof on stout "
       "carved posts, long red and gold banners hanging from its eaves, a rack of longbows and quivers along its back "
       "wall; across the trodden earth, at the far end, a great butt wall of stacked turf and straw with three large "
       "painted target faces, arrows stuck in them",
    1: "a champion's archery yard: an open shooting shed on posts with a high shingled roof and a carved ridge, a "
       "raised wooden champion's stand with a canopy and a banner beside it, racks of bows and barrels of arrows "
       "under the roof; at the far end a row of four large round straw targets on sturdy wooden trestles",
    2: "a grand shooting range: a covered gallery of dark timber with a two-tier shingled roof and pennants on its "
       "ridge, a long shooting rail of polished wood in front of it, bow racks and a weapon chest; at the far end a "
       "tall earthen butt bank faced with straw, three big targets set into it, a small wooden lane marker post",
}
ARCHERY_BASE = ("Image 1 is a hand-painted isometric archery range on a flat magenta background, seen from above at "
                "an angle, inked like a Belgian comic. Repaint it as the proudest archery range of the village, a top "
                "rank trophy that reads at a glance as the place where archers train, on the same diamond of trodden "
                "earth with the same size, place and edges: {}. Nothing on a tall frame, no hanging discs, no streaks, "
                "no glow, no magic, nothing that looks vector. Same ink, muted palette of weathered wood, straw, "
                "earth, deep red cloth, light from the upper left, soft shadows to the lower right. The background "
                "stays flat pure magenta.")


def archery(attempt: int, dry: bool) -> None:
    if dry:
        print(json.dumps({k: ARCHERY_BASE.format(v) for k, v in ARCHERY.items()}, indent=1))
        return
    CACHE.mkdir(parents=True, exist_ok=True)
    i1 = CACHE / f"in_archery_a{attempt}.png"
    # image 1: the first round's C (an open shooting shed on posts), the direction the owner found right in kind
    Image.open(I.L.WORK / "g8l-36" / "archery_a1_c2.png").convert("RGB").save(i1)
    for k, v in ARCHERY.items():
        out = CACHE / f"archery_a{attempt}_c{k}.png"
        call("archery", f"g8l-42/archery_{k}", (i1,), (896, 1152), ARCHERY_BASE.format(v), [out],
             flux.seed_for("g8l-42/archery") + 100 * attempt + k)
    print(json.dumps({"archery": attempt, "group_total": spent_on("archery")}))


def cut_archery(attempt: int) -> None:
    """Each candidate keyed, fitted on the shipped mythic's left, right and front corners (G8L-36's cut)."""
    ref = Image.open(B / "archery_range" / "mythic.jour.webp").getchannel("A").point(lambda v: 255 if v > 128 else 0).getbbox()
    for k in range(3):
        src = CACHE / f"archery_a{attempt}_c{k}.png"
        out = keyed(Image.open(src).resize((896, 1152), Image.LANCZOS))
        got = out.getchannel("A").point(lambda v: 255 if v > 128 else 0).getbbox()
        s = (ref[2] - ref[0]) / (got[2] - got[0])
        big = out.resize((round(out.width * s), round(out.height * s)), Image.LANCZOS)
        fitted = Image.new("RGBA", out.size, (0, 0, 0, 0))
        fitted.paste(big, (round(ref[0] - got[0] * s), round(ref[3] - got[3] * s)), big)
        dest = CACHE / f"archery_a{attempt}_c{k}.cut.webp"
        fitted.save(dest, "WEBP", quality=90)
        print(json.dumps({"cut": str(dest), "scale": round(s, 3)}))


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    dry = "--dry" in sys.argv
    assert I.KLEIN.endswith("/flux-3-image-klein"), I.KLEIN
    cmd = args[0]
    if cmd == "quarry":
        quarry(args[1], int(args[2]), args[3], dry, args[4] if len(args) > 4 else None)
    elif cmd == "cut":
        cut(args[1], int(args[2]), int(args[3]))
    elif cmd == "apply":
        apply(args[1], int(args[2]), int(args[3]))
    elif cmd == "finish":
        finish()
    elif cmd == "archery":
        archery(int(args[1]), dry)
    elif cmd == "cut-archery":
        cut_archery(int(args[1]))
