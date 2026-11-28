"""G8L-25b: cut-out rigs with a body. Every worker is cut into legs (still), a body (torso, head, arms; it leans about
the hips) and a tool (it turns in the fist, carried by the body); the elder has a head that nods.

    python3 -I rigs.py cut [name ...]     # assets/images/village/iso/rigs/<fig>_<part>.webp and _night.webp; prints the
                                          # parts' joints in figure px from the feet (work/parts.json, read by place.py) and writes
                                          # their provenance
    python3 -I rigs.py show <name> <out>  # the parts side by side on magenta, x2, for reading the cut

Parts are cut in the listed order: each takes its `take` region (minus its `keep`) from what the parts before it left;
`rest` takes all that is left. `under`: original pixels in those regions laid under the part, never seen at rest (the
part above covers them), shown when the part above leans: the hip under a leaning body, so no hole opens. `fill`:
smeared back into what is left after the part is taken (the robe behind a staff). Every part is saved as a square
centred on its joint, so a turn about the image centre is a turn about the joint in the app and in png alike. Night =
day x 0.5, the figures' NIGHT_FIGURE_BRIGHTNESS, baked.
"""
import json, math, pathlib, sys, time
from PIL import Image, ImageChops, ImageDraw, ImageFilter

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[5]
PIECES = ROOT / "assets/images/village/iso/pieces"
OUT = ROOT / "assets/images/village/iso/rigs"
PROV = ROOT / "scripts/provenance.json"
NIGHT = 0.5


def below(y: int) -> list:
    return [(0, y), (768, y), (768, 768), (0, 768)]


def box(x0: int, y0: int, x1: int, y1: int) -> list:
    return [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]


# figure: source painting, the feet (the point it stands on), parts in cut order
FIGURES = {
    "smith": {
        "src": PIECES / "villageois_smith_face.webp",
        "feet": (384, 704),
        "parts": [
            # the hammer: its handle under the fingers painted back from the bare handle above them (rows 530 to 545)
            ("tool", {"take": [[(405, 465), (481, 465), (481, 524), (445, 524), (445, 616), (425, 616), (425, 524),
                                (419, 516), (406, 509)]], "keep": [box(414, 563, 452, 591)], "pivot": (433, 578), "thicken": 1,
                      "patch": ((428, 530, 442, 545), (428, 545, 442, 598))}),
            # under the belt; the left fist hangs with the body
            ("legs", {"take": [below(612)], "keep": [box(312, 598, 348, 648)], "under": [box(345, 585, 422, 612)]}),
            ("body", {"take": "rest", "pivot": (375, 612)}),
        ],
    },
    "champion": {
        "src": PIECES / "villageois_champion_face.webp",
        "feet": (384, 704),
        "parts": [
            ("tool", {"take": [[(420, 551), (434, 551), (434, 601), (447, 601), (447, 611), (436, 611), (436, 627),
                                (431, 627), (431, 722), (419, 722), (419, 627), (415, 627), (415, 611), (403, 611),
                                (403, 601), (420, 601)]], "keep": [box(416, 611, 436, 628)], "pivot": (426, 617), "thicken": 1,
                      # the arm behind the hilt and the cross, smeared back from the arm round them
                      "fill": [box(420, 551, 434, 601), box(403, 601, 447, 611)]}),
            ("legs", {"take": [below(614)], "keep": [box(310, 598, 346, 648), box(408, 598, 446, 634)],
                      "under": [box(346, 588, 408, 614)]}),
            ("body", {"take": "rest", "pivot": (372, 614)}),
        ],
    },
    "sage": {
        "src": PIECES / "villageois_sage_face.webp",
        "feet": (384, 704),
        "parts": [
            ("tool", {"take": [[(409, 452), (432, 452), (420, 571), (426, 571), (426, 593), (415, 593), (406, 737),
                                (395, 737), (404, 593), (409, 571)]], "keep": [box(403, 571, 428, 593)],
                      "pivot": (415, 582), "thicken": 2, "fill": [[(404, 593), (415, 593), (406, 737), (395, 737)]]}),
            # the bald head and the beard, not the hood: what it leaves is smeared back from the hood round it
            ("head", {"take": [[(350, 462), (385, 462), (389, 500), (387, 527), (373, 536), (356, 536), (346, 521),
                                (346, 494)]], "pivot": (366, 530),
                      # the hood behind the jaw only: above it the head stands against nothing
                      "fill": [[(346, 506), (389, 506), (387, 527), (373, 536), (356, 536), (346, 521)]]}),
            ("legs", {"take": [below(622)], "keep": [box(298, 600, 340, 668)], "under": [box(338, 598, 402, 622)]}),
            ("body", {"take": "rest", "pivot": (362, 622)}),
        ],
    },
    "well": {
        "src": HERE / "work" / "well.webp",
        "feet": (384, 728),
        "parts": [
            ("tool", {"take": [box(412, 573, 474, 638)], "keep": [box(424, 558, 456, 579)], "pivot": (438, 575)}),
            ("legs", {"take": [below(598)], "under": [box(325, 576, 412, 598)]}),
            ("body", {"take": "rest", "pivot": (372, 598)}),
        ],
    },
    "cook": {
        "src": HERE / "work" / "cook.webp",
        "feet": (384, 728),
        "parts": [
            ("tool", {"take": [box(430, 586, 520, 692)], "keep": [box(434, 564, 460, 592)], "pivot": (447, 580),
                      "thicken": 2}),
            ("legs", {"take": [below(590)], "under": [box(330, 568, 425, 590)]}),
            ("body", {"take": "rest", "pivot": (372, 590)}),
        ],
    },
    "poker": {
        "src": HERE / "work" / "poker.webp",
        "feet": (384, 728),
        "parts": [
            ("tool", {"take": [box(418, 566, 525, 696)], "keep": [box(408, 546, 438, 570)], "pivot": (428, 564),
                      "thicken": 3}),
            ("legs", {"take": [below(600)], "under": [box(340, 578, 408, 600)]}),
            ("body", {"take": "rest", "pivot": (370, 600)}),
        ],
    },
    "wrestlers": {
        "src": HERE / "work" / "wrestlers.webp",
        "feet": (384, 728),
        "parts": [
            ("legs", {"take": [below(600)], "under": [box(300, 578, 440, 600)]}),
            ("body", {"take": "rest", "pivot": (368, 600)}),
        ],
    },
    # pass 2: a broad wooden practice sword and his own straw dummy on a stake, which rocks when the blade lands
    "soldier": {
        "src": HERE / "work" / "soldier.webp",
        "feet": (384, 728),
        "parts": [
            ("target", {"take": [box(458, 525, 528, 738)], "pivot": (493, 728)}),
            ("tool", {"take": [[(378, 497), (455, 398), (478, 406), (404, 510)]], "keep": [box(362, 486, 402, 542)],
                      "pivot": (382, 505)}),
            ("legs", {"take": [below(612)], "under": [box(320, 590, 392, 612)]}),
            ("body", {"take": "rest", "pivot": (350, 612)}),
        ],
    },
    "mower": {
        "src": HERE / "work" / "mower.webp",
        "feet": (384, 728),
        "parts": [
            ("tool", {"take": [box(425, 630, 545, 712)], "keep": [box(434, 612, 462, 636)], "pivot": (447, 627),
                      "thicken": 2}),
            # the right arm, its fist and the shaft above it go with the body
            ("legs", {"take": [below(590)], "keep": [box(398, 584, 470, 640)], "under": [box(335, 568, 400, 590)]}),
            ("body", {"take": "rest", "pivot": (370, 590)}),
        ],
    },
}


def mask(size, polys) -> Image.Image:
    m = Image.new("L", size, 0)
    d = ImageDraw.Draw(m)
    for p in polys:
        d.polygon(p, fill=255)
    return m


def square(img: Image.Image, pivot) -> Image.Image:
    """The part's opaque pixels in a square centred on the pivot, side even, just wide enough for any turn."""
    a = img.getchannel("A")
    bb = a.getbbox()
    reach = 0.0
    if bb:
        px = a.load()
        for y in range(bb[1], bb[3]):
            for x in range(bb[0], bb[2]):
                if px[x, y] > 8:
                    reach = max(reach, math.hypot(x + 0.5 - pivot[0], y + 0.5 - pivot[1]))
    half = math.ceil(reach) + 2
    out = Image.new("RGBA", (2 * half, 2 * half))
    out.alpha_composite(img.crop((pivot[0] - half, pivot[1] - half, pivot[0] + half, pivot[1] + half)))
    return out


def smear(img: Image.Image, m: Image.Image) -> Image.Image:
    """Fills the mask's pixels from their opaque neighbours outside it, ring by ring (a cheap inpaint for a few px)."""
    img = img.copy()
    px, mp = img.load(), m.load()
    w, h = img.size
    todo = {(x, y) for y in range(h) for x in range(w) if mp[x, y]}
    for _ in range(64):
        if not todo:
            break
        done = {}
        for x, y in todo:
            near = [px[x + dx, y + dy] for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))
                    if 0 <= x + dx < w and 0 <= y + dy < h and (x + dx, y + dy) not in todo]
            near = [p for p in near if p[3] > 0]
            if near:
                done[(x, y)] = tuple(sum(p[k] for p in near) // len(near) for k in range(4))
        for k, v in done.items():
            px[k] = v
        todo -= set(done)
    return img


# pass 2, the night grade: the figures' NIGHT x 0.5, and on the side that faces their work (the source's right: the
# forge's hearth, the pot, the great fire, the well's torch) a warm half-tone, isoLueur's warm, rising across the figure
WARM = (240, 168, 72)
LIT = 0.6


def night_of(src: Image.Image) -> Image.Image:
    """The figure by night: dimmed, then lit warm from its right, alpha unchanged."""
    bb = src.getchannel("A").getbbox()
    x0, w = bb[0] + 0.3 * (bb[2] - bb[0]), 0.7 * (bb[2] - bb[0])
    row = [round(255 * LIT * min(1.0, max(0.0, (x - x0) / w)) ** 1.5) for x in range(src.width)]
    g = Image.new("L", (src.width, 1))
    g.putdata(row)
    g = g.resize(src.size, Image.NEAREST)
    r, gr, b, a = src.split()
    dim = Image.merge("RGB", [c.point(lambda v: round(v * NIGHT)) for c in (r, gr, b)])
    lit = Image.merge("RGB", [c.point(lambda v, k=k: min(255, round(v * k / 255 * 1.15))) for c, k in zip((r, gr, b), WARM)])
    out = Image.composite(lit, dim, g)
    out.putalpha(a)
    return out


def cut_figure(name: str) -> dict:
    day = Image.open(FIGURES[name]["src"]).convert("RGBA")
    out = cut_source(name, day, "")
    cut_source(name, night_of(day), "_night")
    return out


def cut_source(name: str, src: Image.Image, suffix: str) -> dict:
    fig = FIGURES[name]
    size, clear = src.size, Image.new("RGBA", src.size)
    left = src.copy()
    out = {}
    for part, spec in fig["parts"]:
        if spec["take"] == "rest":
            m = left.getchannel("A").point(lambda v: 255 if v else 0)
        else:
            m = mask(size, spec["take"])
            if spec.get("keep"):
                m = Image.composite(Image.new("L", size, 0), m, mask(size, spec["keep"]))
        piece = Image.composite(left, clear, m)
        left = Image.composite(clear, left, m)
        if spec.get("patch"):
            (sx0, sy0, sx1, sy1), (dx0, dy0, dx1, dy1) = spec["patch"]
            strip = src.crop((sx0, sy0, sx1, sy1))
            for y in range(dy0, dy1, sy1 - sy0):
                piece.paste(strip.crop((0, 0, sx1 - sx0, min(sy1 - sy0, dy1 - y))), (dx0, y))
        if spec.get("thicken"):
            # a stage prop: a thin shaft grown `thicken` px each side, the ring painted from its own pixels
            a = piece.getchannel("A").point(lambda v: 255 if v > 96 else 0)
            ring = ImageChops.subtract(a.filter(ImageFilter.MaxFilter(2 * spec["thicken"] + 1)), a)
            piece = smear(piece, ring)
        if spec.get("fill"):
            left = smear(left, mask(size, spec["fill"]))
        if spec.get("under"):
            base = Image.composite(src, clear, mask(size, spec["under"]))
            base.alpha_composite(piece)
            piece = base
        bb = piece.getchannel("A").getbbox()
        pivot = spec.get("pivot") or ((bb[0] + bb[2]) // 2, (bb[1] + bb[3]) // 2)
        sq = square(piece, pivot)
        sq.save(OUT / f"{name}_{part}{suffix}.webp", "WEBP", quality=90, method=6)
        out[part] = {"at": [pivot[0] - fig["feet"][0], pivot[1] - fig["feet"][1]], "px": sq.width}
    return out


def provenance(names) -> None:
    prov = json.loads(PROV.read_text())
    picks = json.loads((HERE / "work" / "picks.json").read_text())
    for name in names:
        fig = FIGURES[name]
        painted = fig["src"].parent == HERE / "work"
        src = str(fig["src"].relative_to(ROOT))
        for part, _ in fig["parts"]:
            for suffix in ("", "_night"):
                key = f"assets/images/village/iso/rigs/{name}_{part}{suffix}.webp"
                if painted:
                    p = picks[name]
                    prov[key] = {
                        "derived_from": src,
                        "model": "flux-3-image-klein",
                        "provider": "Black Forest Labs (direct API)",
                        "licence": prov["assets/images/village/iso/pieces/villageois_smith_face.webp"]["licence"],
                        "how": (f"G8L-25b: a new villager at work painted by Klein from a flat mock-up, the shipped smith "
                                f"and sage as style references (docs/architecture/engine/g8-look/tracks/g8l-25b/paint.py, "
                                f"attempt {p['attempt']}, candidate {p['candidate']}), keyed off its green; one cut-out "
                                f"part ({part}) by a drawn mask, a thin tool thickened from its own pixels, square round its joint, by rigs.py"
                                + (", night graded by rigs.py night_of (x 0.5, warm from the side facing the work)" if suffix else "")),
                        "generated": time.strftime("%Y-%m-%d"),
                        "edited": True,
                    }
                else:
                    prov[key] = {
                        "derived_from": src,
                        "model": prov[src]["model"],
                        "provider": prov[src]["provider"],
                        "licence": prov[src]["licence"],
                        "how": (f"G8L-25b: one cut-out part ({part}) of the painted figure, cut by a drawn mask, square "
                                "round its joint, by docs/architecture/engine/g8-look/tracks/g8l-25b/rigs.py, no paint "
                                "call" + (", night graded by rigs.py night_of (x 0.5, warm from the side facing the work)" if suffix else "")),
                    }
    # the G8L-25 parts these replace, and its window figure
    for old in ("smith_tool", "smith_body", "champion_tool", "champion_body", "sage_tool", "sage_body", "window_figure"):
        for suffix in ("", "_night"):
            key = f"assets/images/village/iso/rigs/{old}{suffix}.webp"
            if not (ROOT / key).exists():
                prov.pop(key, None)
    PROV.write_text(json.dumps(prov, indent=2, ensure_ascii=False) + "\n")


def show(name: str, out: str) -> None:
    ims = [Image.open(OUT / f"{name}_{part}.webp") for part, _ in FIGURES[name]["parts"]]
    s = Image.new("RGBA", (sum(i.width for i in ims) * 2, max(i.height for i in ims) * 2), (255, 0, 255, 255))
    x = 0
    for i in ims:
        j = i.resize((i.width * 2, i.height * 2), Image.NEAREST)
        s.alpha_composite(j, (x, 0))
        x += j.width
    s.save(out)


if __name__ == "__main__":
    if sys.argv[1] == "cut":
        names = sys.argv[2:] or list(FIGURES)
        OUT.mkdir(parents=True, exist_ok=True)
        made = {n: cut_figure(n) for n in names}
        known = HERE / "work" / "parts.json"
        known.write_text(json.dumps({**(json.loads(known.read_text()) if known.exists() else {}), **made}) + "\n")
        print(json.dumps(made))
        provenance(names)
    else:
        show(sys.argv[2], sys.argv[3])
