"""G8L-46 test 2: three top stages repainted by OpenAI (gpt-image-2.6-sunburst), next to Klein's (G8L-44).

    python3 -I build46.py paint <building> <c> <complexity>     # one call: image 1 the mythic in the game today
                                                                 # (G8L-44's shipped Klein pick), image 2 the legendary
    ENGINE_CACHE=$PWD/.cache/engine TMPDIR=$PWD/.cache/tmp python3 -I build46.py sheet <building>

Sources are read from the g8l-44 worktree (read only): its shipped legendary and mythic paintings and their lit copies,
and Klein's campfire candidate (never shipped). G8L-44's own helpers are imported from there, never run against it:
paint.py's key (magenta key measured per image), despill and regrade, and sheet.py's one-light bake (toned), render
(swap one building's lit mythic, take the level 12 day still, put the bytes back, checked by hash) and layout, with
their paths pointed at this worktree. The cut is registered on the mythic's plot: the plot's width over the lowest
the plot's width at its side corners gives the scale, its front corner and centre the shift (see plot()).
"""
import json, pathlib, sys

sys.dont_write_bytecode = True  # the helpers live in another worktree: write nothing there
HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[5]
G44 = pathlib.Path("/home/guiforge/Documents/code/bati-harness/g8l-44")
T44 = G44 / "docs/architecture/engine/g8-look/tracks/g8l-44"
sys.path[:0] = [str(HERE), str(T44)]
import oai  # noqa: E402  (first: its scripts/iso modules are this worktree's, not g8l-44's)
from PIL import Image, ImageChops, ImageDraw, ImageFilter  # noqa: E402
import importlib.util  # noqa: E402

# g8l-44's paint.py and sheet.py under their own names: g8l-42 has a paint.py and a sheet.py too
_spec = importlib.util.spec_from_file_location("paint44", T44 / "paint.py")
P = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(P)
_spec = importlib.util.spec_from_file_location("sheet44", T44 / "sheet.py")
S = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(S)

for name, value in {"ROOT": ROOT, "LIT": ROOT / "content/village/generated/lit", "SRC": ROOT / "content/village/buildings",
                    "GEN": ROOT / "content/village/generated/buildings", "TMP": ROOT / ".cache/tmp/g8l46"}.items():
    setattr(S, name, value)
WORK = pathlib.Path.home() / ".cache/bati-art-loop/iso/g8l-46"
K44 = pathlib.Path.home() / ".cache/bati-art-loop/iso/g8l-44"
B44 = G44 / "content/village/buildings"
L44 = G44 / "content/village/generated/lit"
CANVAS = (896, 1152)

COMMON = (" Keep exactly the same ground plot as image 1: the same place, size and diamond outline, the same front "
          "corner, the same camera, angle and scale. Same ink as image 1, hand painted like a Belgian comic, nothing "
          "vector: no glow halo, no rings, no rays, no sparkles, no neon. Gold, bronze and copper are painted metal with "
          "soft highlights and dark ink. A muted desaturated palette, one light from the upper left, soft shadows to the "
          "lower right. The background stays one flat untextured pure magenta (#FF00FF) everywhere, as in image 1.")
PROMPTS = {
    "quarry": (
        "Image 1 is a hand-painted isometric stone quarry on a flat magenta background: a sunk stepped pit dug into the "
        "ground with a timber crane on its back rim, the top rank of a building a hero earns over years. Image 2 is the "
        "rank below it. Repaint image 1 as its grandest, proudest version, clearly more than image 2 at a glance: a "
        "monumental treadwheel crane of dark timber bound in bronze on the back rim, about half again as tall as the "
        "crane in image 1, its long jib holding a great dressed block of pale stone on ropes over the pit; two long red "
        "banners hanging from the crane; the pit's terraces faced with clean dressed stone, neat stacks of cut blocks. "
        "It stays a pit dug into the ground and it stays stone: no wooden crates, no barrels, no roof over the pit. "
        "Nothing on the plot rises higher than a quarter of the picture's height above image 1's highest point." + COMMON),
    "wizard_tower": (
        "Image 1 is a hand-painted isometric wizard's tower on a flat magenta background, the top rank of a building a "
        "hero earns over years. Image 2 is the rank below it. Repaint image 1 as its grandest, proudest version, "
        "clearly more than image 2 at a glance: the main tower crowned by a large dome of stained glass, deep blue, "
        "amber and red panes between bronze ribs, lit from inside so it reads bright and warm even by day (painted "
        "light inside the glass, not a halo around it), a gilded finial on top; the side turret's roof and the tower's "
        "roofs in verdigris green copper with bronze trim; the stone as in image 1. The tower may be up to a quarter "
        "taller than in image 2, never more; the same width." + COMMON),
    "campfire": (
        "Image 1 is a hand-painted isometric campfire on a flat magenta background, the top rank of the fire at the "
        "heart of a village. Image 2 is the rank below it. Repaint image 1 as the great fire of a village at its peak, "
        "a pride at a glance: a great round bronze brazier full of a painted fire, carried on the backs of three or "
        "four crouching bronze lions, two red banners on poles beside it, a ring of dressed stone flags on the ground "
        "around it. It stays low and wide: the brazier with its flames and the banners no taller than about a fifth of "
        "the picture's height, so it never hides the hall behind it; much lower than the tall frame of image 2." + COMMON),
}
# c0 and c1 of the quarry and the tower came back on black with a light halo around the building (both complexities):
# c2 and c3 are the same prompts with this added
FLAT = (" The background must stay flat pure magenta (#FF00FF) right up to the building's edges, exactly as in image 1: "
        "no black or dark background, no halo, no glow and no vignette around the building.")
# the two shown per building: the quarry's c0 and c1 after bgfix.py (m), the tower's flat-magenta re-roll
CANDS = {"quarry": ["c0m", "c1m"], "wizard_tower": ["c2", "c3"], "campfire": ["c0", "c1"]}
KLEIN = {"quarry": "great block, shipped", "wizard_tower": "shipped", "campfire": "today"}


def on_magenta(src: pathlib.Path, out: pathlib.Path) -> pathlib.Path:
    im = Image.open(src).convert("RGBA")
    assert im.size == CANVAS, im.size
    bg = Image.new("RGBA", CANVAS, (255, 0, 255, 255))
    bg.alpha_composite(im)
    bg.convert("RGB").save(out)
    return out


def paint(b: str, c: int, complexity: str) -> None:
    WORK.mkdir(parents=True, exist_ok=True)
    i1 = on_magenta(B44 / b / "mythic.jour.webp", WORK / f"in_{b}_mythic.png")
    i2 = on_magenta(B44 / b / "legendary.jour.webp", WORK / f"in_{b}_legendary.png")
    text = PROMPTS[b] + (FLAT if c >= 2 else "")
    print(json.dumps(oai.call(WORK / f"{b}_c{c}.png", text, [i1, i2], f"{CANVAS[0]}x{CANVAS[1]}", "high", complexity)))


def plot(a: Image.Image):
    """The opaque box, and the plot: (left, right, front corner y). Rising from the front corner the plot's outline
    widens 4 px per px (a 2:1 diamond); where it stops widening is its side corners, and that row's extent is the
    plot's width (a banner or a pole higher up does not count, which a whole-box width did: G8L-46's first cut)."""
    m = a.point(lambda v: 255 if v > 128 else 0)
    px, (w, _) = m.load(), m.size
    box = m.getbbox()

    def extent(y):
        xs = [x for x in range(w) if px[x, y]]
        return (xs[0], xs[-1]) if xs else (0, 0)

    y = box[3] - 1
    while extent(y)[1] - extent(y)[0] < 12:  # a stray pixel or two under the front corner
        y -= 1
    bottom = y
    while y - 12 > box[1] and (extent(y - 12)[1] - extent(y - 12)[0]) - (extent(y)[1] - extent(y)[0]) > 10:
        y -= 4
    left, right = extent(y)
    return box, (left, right, bottom)


def cut(b: str, c: str) -> tuple[pathlib.Path, dict]:
    ship = Image.open(B44 / b / "mythic.jour.webp").convert("RGBA")
    src = P.key(Image.open(WORK / f"{b}_{c}.png"))
    (_, ry0, _, _), (rl, rr, rb) = plot(ship.getchannel("A"))
    (_, gy0, _, _), (gl, gr, gb) = plot(src.getchannel("A"))
    s = (rr - rl) / (gr - gl)
    # the campfire's ring has no clean side corners (benches, logs): a scale past 15 % is the measure failing, not the
    # model (the quarry and the tower came back within 1 %), so it is kept at 1 and only the front corner is matched
    fallback = abs(s - 1) > 0.15
    s = 1.0 if fallback else s
    src = src.resize((round(src.width * s), round(src.height * s)), Image.LANCZOS)
    dx, dy = round((rl + rr) / 2 - (gl + gr) / 2 * s), round(rb - gb * s)
    out = Image.new("RGBA", CANVAS, (0, 0, 0, 0))
    out.paste(src, (dx, dy), src)
    a = out.getchannel("A")  # despill the fringe only (paint.py cut), so the stained glass keeps its purple
    edge = ImageChops.multiply(a.point(lambda v: 255 if v else 0),
                               ImageChops.invert(a.point(lambda v: 255 if v > 250 else 0).filter(ImageFilter.MinFilter(7))))
    out = Image.composite(P.despill(out.copy()), out, edge)
    if b == "quarry":
        out = P.regrade(out)  # as Klein's quarry cuts were (G8L-42): same treatment for both
    dest = WORK / f"{b}_{c}.cut.webp"
    out.save(dest, "WEBP", quality=92, method=6)
    (_, ny0, _, _), _ = plot(out.getchannel("A"))
    return dest, {"plot_scale": round(s, 3), "plot_measure_failed": fallback, "shift_px": [dx, dy],
                  "height_vs_klein_mythic": round((rb - ny0) / (rb - ry0), 3)}


def sheet(b: str) -> None:
    heart = b in S.HEART
    cuts, regs = [], {}
    for c in CANDS[b]:
        dest, reg = cut(b, c)
        cuts.append(dest)
        regs[c] = reg
    for f in cuts:  # toned() keeps a lit copy per file name: a new cut must be lit again
        (S.TMP / f"{f.name.split('.')[0]}.day.lit.webp").unlink(missing_ok=True)
    lits = S.toned(cuts)
    leg = Image.open(L44 / b / "legendary.jour.webp").convert("RGBA")
    klein = Image.open(L44 / b / "mythic.jour.webp").convert("RGBA")
    cells = [("legendary", leg), (f"Klein mythic ({KLEIN[b]})", klein)]
    swaps = [("Klein mythic", L44 / b / "mythic.jour.webp")]
    if b == "campfire":  # Klein's attempt at the same brief (G8L-44 ship.py, candidate 1), toned the same way
        kb = S.toned([K44 / "campfire_a1_i0.cut.webp"])[0]
        cells.append(("Klein brazier (G8L-44 cand.)", Image.open(kb).convert("RGBA")))
        swaps.append(("Klein brazier candidate", kb))
    cells += [(f"OpenAI {c}", Image.open(f).convert("RGBA")) for c, f in zip(CANDS[b], lits)]
    swaps += [(f"OpenAI {c}", f) for c, f in zip(CANDS[b], lits)]
    shots, ms = [], []
    for lab, f in swaps:
        img, m = S.render({b: f}, f"{b}_{lab.replace(' ', '_')}", heart=heart)
        shots.append((f"level 12 day{', no monument' if heart else ''}, {lab}", img))
        ms.append(m)
    scale = ms[0]["poses"][b]["pose"]["w"] / klein.width
    # cells[1:] are the swaps in order, each measured in its own render; the legendary's size read with the first
    rec = {lab: {"label": lab, **S.stats(b, im, m)} for (lab, im), m in zip(cells, [ms[0]] + ms)}
    rec["legendary"] = {k: rec["legendary"][k] for k in ("label", "w_dp", "h_dp")}
    rec["registration"] = regs
    top = S.row_x3(b, cells, scale)
    S.stack([top, S.stills_row(shots)], f"G8L-46 {b}: mythic, Klein vs OpenAI gpt-image-2.6-sunburst (day, one light "
            "applied), x3 then real size").save(HERE / f"{b}.png")
    mf = HERE / "measures.json"
    allm = json.loads(mf.read_text()) if mf.exists() else {}
    allm[b] = rec
    mf.write_text(json.dumps(allm, indent=1, sort_keys=True) + "\n")
    print(json.dumps({b: rec}))


if __name__ == "__main__":
    cmd, b = sys.argv[1], sys.argv[2]
    if cmd == "paint":
        paint(b, int(sys.argv[3]), sys.argv[4])
    else:
        sheet(b)
