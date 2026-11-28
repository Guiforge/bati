"""G8L-19b, A1: the champion's, the watcher's and the sage's face sprites were flat unpainted figures. Klein repaints each
one in the style of the painted smith, standing on the same spot at the same height; the sidecar's tap mask is
rewritten from the new alpha.

    python3 -I villagers.py paint <attempt>      # 3 figures x 3 candidates, through iso_loop's guard, probe g8l_19b
    python3 -I villagers.py sheet <attempt>      # <cache>/villagers_sheet_a<attempt>.png
    python3 -I villagers.py pick <attempt> <role>=<c> ...

Image 1 (768 x 576, under Klein's 768 x 768 tier) holds two figures on flat green: on the left the shipped smith, on
the right the flat figure, each its 210 x 300 crop scaled 1.8 times. The right half of a candidate is scaled back,
keyed off its green, then pasted into the 768 x 768 sprite canvas where it was.
"""
import concurrent.futures, json, pathlib, sys, time
from PIL import Image, ImageChops, ImageFilter
ROOT = pathlib.Path(__file__).resolve().parents[6]
sys.path[:0] = [str(ROOT / "scripts" / "iso"), str(ROOT / "scripts" / "lib"), str(ROOT / "scripts" / "bld")]
import iso_loop as I  # noqa: E402
import flux  # noqa: E402

PROBE = "g8l_19b"
CACHE = I.L.WORK / "g8l-19b"
PIECES = ROOT / "assets/images/village/iso/pieces"
PROV = ROOT / "scripts/provenance.json"
CROP = (280, 440, 490, 740)
K = 1.8
SIZE = (768, 576)
GREEN = (0, 180, 0)
LOOK = {
    "champion": "dull steel plate armour over brown leather, a dark red cloth tabard, a round steel helmet, a long steel sword held point down",
    "watcher": "a dark blue wool cloak with a deep hood, brown leather boots and belt, a long brass spyglass resting on the shoulder",
    "sage": "a deep blue wool robe with a hood, a small silver clasp at the chest, a tall dark wooden staff with an iron tip",
}
PROMPT = ("Image 1 shows two small standing figures on a flat green background. The left figure is a hand-painted "
          "villager, inked like a Belgian comic, lit from the upper left, with a face, shaded cloth, worn leather and "
          "small details. The right figure is a rough flat mock-up of a person: paint it as a real villager in exactly "
          "the left figure's style and finish, with a face and hands: {look}. Muted dark-fantasy colours, the same ink "
          "line and shading as the left figure. The right figure keeps its height, its place and the spot it stands on, "
          "and faces the viewer. Keep the left figure as it is. Flat green background.")


def on_green(src: pathlib.Path) -> Image.Image:
    im = Image.open(src).convert("RGBA").crop(CROP)
    bg = Image.new("RGBA", im.size, GREEN + (255,))
    bg.alpha_composite(im)
    w, h = im.size
    return bg.convert("RGB").resize((round(w * K), round(h * K)), Image.LANCZOS)


def board(role: str) -> Image.Image:
    out = Image.new("RGB", SIZE, GREEN)
    left, right = on_green(PIECES / "villageois_smith_face.webp"), on_green(PIECES / f"villageois_{role}_face.webp")
    out.paste(left, ((SIZE[0] // 2 - left.width) // 2, (SIZE[1] - left.height) // 2))
    out.paste(right, (SIZE[0] // 2 + (SIZE[0] // 2 - right.width) // 2, (SIZE[1] - right.height) // 2))
    return out


def paint(attempt: int) -> None:
    CACHE.mkdir(parents=True, exist_ok=True)
    jobs = []
    for role in LOOK:
        i1 = CACHE / f"{role}_in_a{attempt}.png"
        board(role).save(i1)
        jobs += [(role, i1, CACHE / f"{role}_a{attempt}_c{i}.png", i) for i in range(I.CANDIDATES)]
    if any(o.exists() for _, _, o, _ in jobs):
        sys.exit("an attempt is never re-rolled in place")
    each = I.klein_price(*SIZE)
    batch = I.reserve(len(jobs), max(I.RESERVE["klein"], each), f"g8l-19b villagers a{attempt}", PROBE)
    batch["expected"] = each
    responses: list = []
    try:
        with concurrent.futures.ThreadPoolExecutor(max_workers=len(jobs)) as pool:
            fs = [pool.submit(flux.generate, slug=f"g8l-19b/{role}_face", prompt=PROMPT.format(look=LOOK[role]), out=o,
                              width=SIZE[0], height=SIZE[1], attempts=1,
                              seed=flux.seed_for(f"g8l-19b/{role}_face") + 100 * attempt + i, references=(i1,),
                              submitted_log=responses, endpoint=I.KLEIN) for role, i1, o, i in jobs]
            for f in fs:
                f.result()
    finally:
        entry = I.settle(batch, responses)
    if entry.get("klein_stop"):
        sys.exit(f"!! {entry['klein_stop']}")
    print(json.dumps({"made": sum(o.exists() for _, _, o, _ in jobs), "cost": entry["cost"]}))


def keyed(role: str, c: pathlib.Path) -> Image.Image:
    """The candidate's right figure back on the sprite canvas, keyed off its green, clipped to the old alpha."""
    old = Image.open(PIECES / f"villageois_{role}_face.webp").convert("RGBA")
    w, h = CROP[2] - CROP[0], CROP[3] - CROP[1]
    cw, ch = round(w * K), round(h * K)
    x0, y0 = SIZE[0] // 2 + (SIZE[0] // 2 - cw) // 2, (SIZE[1] - ch) // 2
    rgb = Image.open(c).convert("RGB").resize(SIZE, Image.LANCZOS).crop((x0, y0, x0 + cw, y0 + ch)).resize((w, h), Image.LANCZOS)
    r, g, b = rgb.split()
    # keyed as G8L-16's campfire: background where green leads red and blue by 40 or more, spill pulled back
    lead = ImageChops.subtract(g, ImageChops.lighter(r, b))
    alpha = lead.point(lambda v: 0 if v >= 40 else (255 if v <= 15 else round(255 * (40 - v) / 25)))
    alpha = alpha.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.6))
    g2 = ImageChops.darker(g, ImageChops.add(r.point(lambda v: v // 2), b.point(lambda v: v // 2)).point(lambda v: min(255, v + 20)))
    piece = Image.merge("RGBA", (r, g2, b, alpha))
    out = Image.new("RGBA", old.size, (0, 0, 0, 0))
    out.alpha_composite(piece, CROP[:2])
    return out


def sheet(attempt: int) -> None:
    rows = []
    for role in LOOK:
        cells = [Image.open(PIECES / f"villageois_{role}_face.webp").convert("RGBA").crop(CROP)]
        cells += [keyed(role, CACHE / f"{role}_a{attempt}_c{i}.png").crop(CROP) for i in range(I.CANDIDATES)
                  if (CACHE / f"{role}_a{attempt}_c{i}.png").exists()]
        cells.append(Image.open(PIECES / "villageois_smith_face.webp").convert("RGBA").crop(CROP))
        rows.append(cells)
    w, h = CROP[2] - CROP[0], CROP[3] - CROP[1]
    s = Image.new("RGB", (w * max(len(r) for r in rows), h * len(rows)), (90, 110, 70))
    for j, cells in enumerate(rows):
        for i, c in enumerate(cells):
            bg = Image.new("RGBA", c.size, (90, 110, 70, 255))
            bg.alpha_composite(c)
            s.paste(bg.convert("RGB"), (i * w, j * h))
    s.save(CACHE / f"villagers_sheet_a{attempt}.png")
    print(CACHE / f"villagers_sheet_a{attempt}.png")


def replace_entry(text: str, key: str, entry: dict, ascii_only: bool = False) -> str:
    """The file's text with only `key`'s block rewritten: the rest of provenance.json keeps its own formatting."""
    start = text.index(f'  "{key}": {{')
    depth, i = 0, text.index("{", start)
    while True:
        depth += {"{": 1, "}": -1}.get(text[i], 0)
        if depth == 0:
            break
        i += 1
    body = json.dumps(entry, indent=2, ensure_ascii=ascii_only).replace("\n", "\n  ")
    return text[:start] + f'  "{key}": ' + body + text[i + 1:]


def pick(attempt: int, picks: dict) -> None:
    for role, c in picks.items():
        dst = PIECES / f"villageois_{role}_face.webp"
        keyed(role, CACHE / f"{role}_a{attempt}_c{c}.png").save(dst, "WEBP", quality=90, method=6)
        # the sidecar's tap mask from the new alpha, by its own rule (checked on the smith: a block is 1 when any of
        # its pixels is over half opaque), and its source
        side = dst.with_suffix(".json")
        meta = json.loads(side.read_text())
        a = Image.open(dst).getchannel("A").point(lambda v: 255 if v > 128 else 0)
        m = meta["mask"]
        m["rows"] = ["".join("1" if a.crop((x * m["step"], y * m["step"], (x + 1) * m["step"], (y + 1) * m["step"])).getbbox()
                             else "0" for x in range(m["w"])) for y in range(m["h"])]
        side.write_text(json.dumps(meta))
        key = f"assets/images/village/iso/pieces/villageois_{role}_face.webp"
        prov = json.loads(PROV.read_text())
        prov[key] = {
            "model": "flux-3-image-klein",
            "provider": "Black Forest Labs (direct API)",
            "licence": prov[key]["licence"],
            "derived_from": f"{key} (the T36 flat mock-up) and assets/images/village/iso/pieces/villageois_smith_face.webp",
            "how": (f"G8L-19b A1: repainted by Klein in the smith's style (docs/architecture/engine/g8-look/tracks/"
                    f"g8l-19b/villagers.py, attempt {attempt}, candidate {c}), keyed off its green on the 768 x 768 "
                    "sprite canvas, re-encoded WebP q90; the sidecar's tap mask rewritten from the new alpha."),
            "edited": True,
            "generated": time.strftime("%Y-%m-%d"),
        }
        PROV.write_text(replace_entry(PROV.read_text(), key, prov[key]))
        print("picked", role, attempt, c)


if __name__ == "__main__":
    cmd, attempt = sys.argv[1], int(sys.argv[2])
    assert I.KLEIN.endswith("/flux-3-image-klein"), I.KLEIN
    if cmd == "board":
        board(sys.argv[3]).save(CACHE / f"board_{sys.argv[3]}.png")
    elif cmd == "paint":
        paint(attempt)
    elif cmd == "sheet":
        sheet(attempt)
    else:
        pick(attempt, {k: int(v) for k, v in (a.split("=") for a in sys.argv[3:])})
