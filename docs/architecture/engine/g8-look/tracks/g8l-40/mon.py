"""G8L-40: the monument's day separation, painted into the sprite by script (0 $).

    python3 -I mon.py rim [--preview]     # monument.jour.webp: a warm rim on the bronze's lit (left) contour, the
                                          # bronze's lit half lifted a little, its shade-side contour darkened,
                                          # the plinth and steps lighter;
                                          # monument_chantier.jour.webp: the same plinth. --preview writes to the cache.
    python3 -I mon.py crowns [factor]     # building.json, masks.json, hand.json: the crowns at factor x their G8L-35
                                          # scale (default 1.3), the worksite's tap mask from its new painting, its
                                          # fire lights on its two painted lanterns (no brazier flame there), and
                                          # bigger braziers at 12 than at 11 (`brazier`, not `brazier.small`).

The light comes from the upper left (one light). The rim is where the bronze meets the sky toward the light: a pixel of
bronze whose neighbour 1 to 11 px up-left is transparent, feathered, screen-blended with a warm sunlight. Alpha is never
touched, so the night (G8L-21c's painting) keeps its alpha equal to the day's; the night is not changed (the rim is a
day light). Reruns start from git's committed source (`git show <BASE>:<path>`), never from an earlier output.
"""
import io, pathlib, subprocess, sys
from PIL import Image, ImageFilter

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[5]
B = ROOT / "content" / "village" / "buildings" / "campfire"
CACHE = pathlib.Path.home() / ".cache" / "bati-art-loop" / "iso" / "g8l-40"
BASE = "7b399d672"  # g8l/36-corrections: the paintings before this task
SUN = (255, 206, 140)  # warm sunlight, the family's day light
RIM = 0.85       # the rim's strength at the contour (screen blend)
REACH = 11       # px up-left the rim looks for open sky
LIFT = 0.30      # the bronze's lit half, lifted at most this much, falling to 0 at the body's middle
PLINTH = 0.22    # the plinth's and steps' stone, pulled this much toward a warm pale stone
PALE = (236, 222, 196)
INK = 4          # px the shade-side contour reaches in
OUTLINE = 0.45   # how much the shade-side contour is darkened at the edge
PLINTH_ROWS = {"monument": (612, 1000), "monument_chantier": (600, 1015)}
STATUE_BOTTOM = {"monument": 625}


def source(name: str) -> Image.Image:
    rel = f"content/village/buildings/campfire/{name}.jour.webp"
    raw = subprocess.run(["/usr/bin/git", "-C", str(ROOT), "show", f"{BASE}:{rel}"], capture_output=True, check=True).stdout
    return Image.open(io.BytesIO(raw)).convert("RGBA")


def blurred(vals: list[float], size: tuple[int, int], r: float) -> list[float]:
    im = Image.new("L", size)
    im.putdata([int(v * 255) for v in vals])
    return [v / 255 for v in im.filter(ImageFilter.GaussianBlur(r)).getdata()]


def rim(name: str, preview: bool) -> None:
    im = source(name)
    w, h = im.size
    px = list(im.getdata())
    out = [list(p[:3]) for p in px]
    if name in STATUE_BOTTOM:
        bottom = STATUE_BOTTOM[name]
        # bronze: opaque statue pixels above the plinth, not the red banner or bunting
        m = [p[3] > 0 and i // w < bottom and p[0] < p[1] * 1.35 + 12 for i, p in enumerate(px)]
        opq = [p[3] > 40 for p in px]
        lit = [0.0] * (w * h)
        for i in range(w * h):
            if not m[i]:
                continue
            x, y = i % w, i // w
            for d in range(1, REACH + 1):
                xx, yy = x - d, y - round(d * 0.7)
                if xx < 0 or yy < 0 or not opq[yy * w + xx]:
                    lit[i] = 1 - (d - 1) / REACH
                    break
        lit = [v * mm for v, mm in zip(blurred(lit, (w, h), 1.2), m)]
        xs = [i % w for i in range(w * h) if m[i]]
        x0, x1 = min(xs), max(xs)
        half = max(1, (x1 - x0) / 2)
        for i in range(w * h):
            if not m[i]:
                continue
            u = min(1, max(0, (i % w - x0) / half))
            lift = LIFT * (1 - u)
            k = RIM * lit[i]
            out[i] = [255 - (255 - v * (1 + lift * s / 255)) * (1 - k * s / 255) for v, s in zip(out[i], SUN)]
        # the shade side's contour darkened, so the bronze parts from the dark hall behind it by an edge, not by
        # darkening the hall: a pixel whose neighbour 1 to INK px right (and a little down) is open sky
        ink = [0.0] * (w * h)
        for i in range(w * h):
            if not m[i]:
                continue
            x, y = i % w, i // w
            for d in range(1, INK + 1):
                xx, yy = x + d, y + round(d * 0.3)
                if xx >= w or yy >= h or not opq[yy * w + xx]:
                    ink[i] = 1 - (d - 1) / INK
                    break
        ink = [v * mm for v, mm in zip(blurred(ink, (w, h), 0.8), m)]
        for i in range(w * h):
            if ink[i] > 0:
                out[i] = [v * (1 - OUTLINE * ink[i]) for v in out[i]]
    y0, y1 = PLINTH_ROWS[name]
    stone = []
    for i, p in enumerate(px):
        mx, mn = max(p[:3]), min(p[:3])
        stone.append(float(p[3] > 0 and y0 <= i // w < y1 and mx > 60 and (mx - mn) / mx < 0.32))
    soft = blurred(stone, (w, h), 1.5)
    for i in range(w * h):
        if soft[i] > 0 and px[i][3] > 0:
            out[i] = [v + (q - v) * PLINTH * soft[i] for v, q in zip(out[i], PALE)]
    res = Image.new("RGBA", (w, h))
    res.putdata([tuple(max(0, min(255, round(v))) for v in o) + (p[3],) for o, p in zip(out, px)])
    if preview:
        CACHE.mkdir(parents=True, exist_ok=True)
        res.save(CACHE / f"{name}_rim.png")
        print(CACHE / f"{name}_rim.png")
    else:
        res.save(B / f"{name}.jour.webp", "WEBP", quality=90, method=6)
        print(f"wrote {name}.jour.webp")


SCALE_G8L35 = 1.7784  # 0.2223 dp per px, the size the paintings had as decor
LANTERNS = {"left": [88, 718], "right": [499, 718]}  # the worksite's two painted lantern heads (G8L-40 repaint)


def crowns(factor: float) -> None:
    import json
    sys.path.insert(0, str(ROOT / "scripts" / "bld"))
    from integrate import masque  # noqa: E402
    load = lambda p: json.loads(p.read_text())  # noqa: E731
    dump = lambda p, d: p.write_text(json.dumps(d, ensure_ascii=False) + "\n")  # noqa: E731
    b, masks, hand = load(B / "building.json"), load(B / "masks.json"), load(B / "hand.json")
    masks["masks"]["monument_fondation"] = masque(Image.open(B / "monument_fondation.jour.webp").convert("RGBA").getchannel("A"))
    for side, p in LANTERNS.items():
        hand["points"].pop(f"g8l35_brazier_{side}_monument_fondation", None)
        hand["points"][f"g8l40_lantern_{side}_monument_fondation"] = p
    hand["points"] = dict(sorted(hand["points"].items()))
    for c in b["crowns"]:
        c["scale"] = round(SCALE_G8L35 * factor, 4)
        if c["visual"] == "monument_fondation":
            pts = [f"hand:g8l40_lantern_{s}_monument_fondation" for s in LANTERNS]
            c["effects"] = []
            c["lights"] = [{"at": a, "from": {"rank": 0}, "kind": "fire"} for a in pts]
        if c["visual"] == "monument":
            for e in c["effects"]:
                e["use"] = "brazier"
    dump(B / "building.json", b)
    dump(B / "masks.json", masks)
    dump(B / "hand.json", hand)
    print(json.dumps({"scale": round(SCALE_G8L35 * factor, 4)}))


if __name__ == "__main__":
    preview = "--preview" in sys.argv
    if sys.argv[1] == "rim":
        for n in ("monument", "monument_chantier"):
            rim(n, preview)
    elif sys.argv[1] == "crowns":
        crowns(float(sys.argv[2]) if len(sys.argv) > 2 else 1.3)
