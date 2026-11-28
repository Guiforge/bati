"""G8L-05b: review Klein candidates, write the lit-opening points into hand.json, paste under discs.

    python3 -I paste.py review OUT.png <attempt> <building:stage> ...
        per sprite: the shipped night, then each candidate with numbered proposals. A proposal is a blob where the
        candidate got warmer and brighter than the shipped night; it only proposes a point, a person keeps or drops it.
    python3 -I paste.py keep <building:stage> <attempt> <candidate> <n[d|o]>,... or p|d|o@x/y  (d: a doorway, o: an open front, else a pane)
        writes the kept proposals as hand.json points pane_<stage>_<i> / doorway_<stage>_<i> (replacing the stage's),
        then pastes the candidate under relight.disques around them onto the shipped night, alpha asserted identical
        to the day sprite, and appends the Klein sentence to the night's provenance (folder and ledger).
The paste mask is the discs only, never the colour difference."""
import json, pathlib, re, sys
from PIL import Image, ImageChops, ImageDraw, ImageFilter
HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[5]
sys.path[:0] = [str(ROOT / "scripts/iso"), str(ROOT / "scripts/bld")]
import relight as R  # noqa: E402
CACHE = pathlib.Path.home() / ".cache/bati-art-loop/iso/g8l-05b"
B = ROOT / "content/village/buildings"
CELL = 8  # proposal grid, px
KIND = {"p": "pane", "d": "doorway", "o": "opening"}


def load(b, s, a, c):
    ship = Image.open(B / b / f"{s}.nuit.webp").convert("RGBA")
    k = Image.open(CACHE / f"{b}_{s}_a{a}_c{c}.png").convert("RGB").resize(ship.size, Image.LANCZOS)
    return ship, k


def proposals(ship, k):
    """Blobs (x, y, cells) on a CELL grid where the candidate is >= 30 brighter and >= 25 warmer, inside the alpha."""
    rs, gs, bs, a = ship.split()
    rk, gk, bk = k.split()
    lum = lambda im: im.convert("L")  # noqa: E731
    brighter = ImageChops.subtract(lum(k), lum(ship.convert("RGB"))).point(lambda v: 255 if v >= 30 else 0)
    warm = ImageChops.subtract(ImageChops.subtract(rk, bk), ImageChops.subtract(rs, bs)).point(lambda v: 255 if v >= 25 else 0)
    m = ImageChops.multiply(ImageChops.multiply(brighter, warm), a.point(lambda v: 255 if v > 200 else 0))
    w, h = ship.size[0] // CELL, ship.size[1] // CELL
    g = m.resize((w, h), Image.BOX).load()
    on = {(x, y) for x in range(w) for y in range(h) if g[x, y] >= 64}
    blobs = []
    while on:
        st, comp = [on.pop()], []
        while st:
            p = st.pop(); comp.append(p)
            for dx in (-1, 0, 1):
                for dy in (-1, 0, 1):
                    q = (p[0] + dx, p[1] + dy)
                    if q in on:
                        on.remove(q); st.append(q)
        if len(comp) >= 2:
            blobs.append((round((sum(p[0] for p in comp) / len(comp) + 0.5) * CELL),
                          round((sum(p[1] for p in comp) / len(comp) + 0.5) * CELL), len(comp)))
    return sorted(blobs, key=lambda t: (t[1], t[0]))


def review(out, a, items):
    W = 300
    S = Image.new("RGB", (W * 4, W * len(items)), (24, 26, 34))
    d = ImageDraw.Draw(S)
    for r, it in enumerate(items):
        b, s = it.split(":")
        ship = Image.open(B / b / f"{s}.nuit.webp").convert("RGBA")
        box = ship.getchannel("A").getbbox()
        sc = min(W / (box[2] - box[0]), (W - 12) / (box[3] - box[1]))
        def put(im, col, pts=()):
            t = im.crop(box).resize((round((box[2] - box[0]) * sc), round((box[3] - box[1]) * sc)), Image.LANCZOS)
            S.paste(t, (col * W, r * W + 12), t if t.mode == "RGBA" else None)
            for i, (x, y, n) in enumerate(pts):
                X, Y = col * W + (x - box[0]) * sc, r * W + 12 + (y - box[1]) * sc
                d.ellipse((X - 4, Y - 4, X + 4, Y + 4), outline=(255, 40, 200))
                d.text((X + 5, Y - 6), f"{i}{'d' if n >= 12 else ''}", fill=(255, 80, 220))
        put(ship, 0)
        d.text((2, r * W), f"{it} shipped", fill="white")
        for c in range(3):
            p = CACHE / f"{b}_{s}_a{a}_c{c}.png"
            if not p.exists():
                continue
            sh, k = load(b, s, a, c)
            kk = k.convert("RGBA"); kk.putalpha(sh.getchannel("A"))
            put(kk, c + 1, proposals(sh, k))
            d.text(((c + 1) * W + 2, r * W), f"c{c}", fill="white")
    S.save(out)


def ledger_how(how, sentence):
    return re.sub(r" Its lit windows and doorways are a flux-3-image-klein.*$", "", how) + sentence


def keep(it, a, c, picks):
    b, s = it.split(":")
    ship, k = load(b, s, a, c)
    props = proposals(ship, k)
    pts = []
    for p in picks.split(","):
        if p in ("", "-"):  # -: the candidate is not used, the stage keeps the script light
            continue
        if "@" in p:  # a point placed by hand: kind@x/y
            kind, xy = p.split("@"); x, y = map(int, xy.split("/"))
            pts.append((KIND[kind], x, y)); continue
        x, y, _ = props[int(p.rstrip("do"))]
        pts.append((KIND.get(p[-1], "pane"), x, y))
    hp = B / b / "hand.json"
    hand = json.loads(hp.read_text())
    hand["points"] = {n: v for n, v in hand["points"].items() if not ((m := R.POINT.match(n)) and m[2] == s)}
    count = {k: 0 for k in R.DISC}
    for kind, x, y in pts:
        hand["points"][f"{kind}_{s}_{count[kind]}"] = [x, y]
        count[kind] += 1
    hand["points"] = dict(sorted(hand["points"].items()))
    hp.write_text(json.dumps(hand, indent=2) + "\n")
    jour = Image.open(B / b / f"{s}.jour.webp").convert("RGBA")
    base = R.rallumer(jour, R.SAT, R.stade_de(B / b / f"{s}.nuit.webp")[0])  # fresh, so a second keep replaces the first
    out = Image.composite(k.convert("RGBA"), base, R.disques(ship.size, pts)) if pts else base
    out.putalpha(jour.getchannel("A"))
    p = B / b / f"{s}.nuit.webp"
    out.save(p, "WEBP", quality=90, method=6)
    assert Image.open(p).getchannel("A").tobytes() == jour.getchannel("A").tobytes(), f"{p}: alpha moved"
    key = f"content/village/buildings/{b}/{s}.nuit.webp"
    sentence = R.KLEIN.format(c=c, a=a) if pts else ""
    for path in (B / b / "provenance.json", ROOT / "scripts/provenance.json"):
        prov = json.loads(path.read_text())
        prov[key]["how"] = ledger_how(prov[key]["how"], sentence)
        path.write_text(json.dumps(prov, indent=2, ensure_ascii=False) + "\n")
    print(json.dumps({"sprite": it, "candidate": c, "points": pts}))


def zoom(out, items):
    """After keep: each sprite's shipped night at 200 % around its lit points, with the day beside it."""
    tiles = []
    for it in items:
        b, s = it.split(":")
        n = Image.open(B / b / f"{s}.nuit.webp").convert("RGBA")
        j = Image.open(B / b / f"{s}.jour.webp").convert("RGBA")
        _, pts = R.stade_de(B / b / f"{s}.nuit.webp")
        box = n.getchannel("A").getbbox()
        if pts:
            xs, ys = [p[1] for p in pts], [p[2] for p in pts]
            box = (max(0, min(xs) - 120), max(0, min(ys) - 120), max(xs) + 120, max(ys) + 120)
        row = Image.new("RGB", ((box[2] - box[0]) * 4, (box[3] - box[1]) * 2), (24, 26, 34))
        for col, im in enumerate((j, n)):
            t = im.crop(box).resize(((box[2] - box[0]) * 2, (box[3] - box[1]) * 2), Image.LANCZOS)
            row.paste(t, (col * t.width, 0), t)
        ImageDraw.Draw(row).text((4, 4), it, fill="white")
        tiles.append(row)
    S = Image.new("RGB", (max(t.width for t in tiles), sum(t.height for t in tiles)), (24, 26, 34))
    y = 0
    for t in tiles:
        S.paste(t, (0, y)); y += t.height
    S.save(out)


if __name__ == "__main__":
    if sys.argv[1] == "zoom":
        zoom(sys.argv[2], sys.argv[3:])
    elif sys.argv[1] == "review":
        review(sys.argv[2], sys.argv[3], sys.argv[4:])
    else:
        keep(sys.argv[2], sys.argv[3], int(sys.argv[4]), sys.argv[5] if len(sys.argv) > 5 else "")
