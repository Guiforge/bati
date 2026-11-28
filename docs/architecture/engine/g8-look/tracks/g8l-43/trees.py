"""G8L-43 round 3: the forest masses as two or three species with trunks (judge's point 4: "the same pale ball five
times"). Round 2 swapped the birches out and added contact shadows, but the broadleaf masses still read as one pale
blue-green ball: their own teal shade and yellow lights, then the recede and the day veil, wash them out. Each
broadleaf mass is repainted by Klein from its own original painting (the silhouette and the trunks kept, Klein keeps
the layout) as its own species in the style bible's greens (#4C7A3E foliage, #25402F deep shade, #6B4A2E wood):
feuillus a stand of oaks, melangee beeches under dark firs, dense a thicket of round chestnuts with dark trunks;
cut by the original's alpha, then forest.py lays round 2's contact shadow again. `npm run content` re-derives .recul and
.nuit.

    U="uv run --no-project --with numpy --with pillow --with scipy python -I"
    $U trees.py hint <originals dir>          # the originals of b3b308fc4^ (before round 2's shadow)
    python3 -I trees.py paint <name> <attempt>
    $U trees.py cut <name> <attempt> <c> <originals dir>
    $U forest.py <dir of the cut sources>     # round 2's shadow, on the new paintings
"""
import concurrent.futures, json, pathlib, sys

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[5]
CACHE = pathlib.Path.home() / ".cache/bati-art-loop/iso/g8l-43/r3"
BG = (118, 112, 78)  # a flat field ochre under the sprite, the colour the masses stand on
SPECIES = {
    "feuillus": "a small stand of five old oak trees: broad crowns of deep green leaves, each crown with a darker "
                "shaded underside, thick dark brown trunks and roots clearly visible below the crowns",
    "melangee": "a mixed wood: three tall dark green fir trees behind, rounded beech trees in front with smooth grey "
                "trunks clearly visible below their crowns",
    "dense": "a thicket of round chestnut trees with dense dark green crowns lit gold on their left side, short dark "
             "brown trunks and a few grey rocks at their feet",
}
PROMPT = ("Image 1 is a group of trees hand-painted for a map seen from above at an angle, inked like a Belgian comic, "
          "on a flat ochre ground. Repaint it as {what}. Foliage in deep natural greens: moss green #4C7A3E in the "
          "light, deep green #25402F in the shade, with a few warm olive lights on the left where the sun comes "
          "from; no teal, no blue, no pale yellow. Wood in dark brown #6B4A2E. Keep the same outline, the same trees "
          "in the same places and sizes, the same ink line and the same flat ochre ground, the same framing.")


def _np():
    import numpy as np
    from PIL import Image
    return np, Image


def hint(orig: str) -> None:
    np, Image = _np()
    for n in SPECIES:
        im = Image.open(pathlib.Path(orig) / f"{n}.webp").convert("RGBA")
        bg = Image.new("RGBA", im.size, BG + (255,))
        bg.alpha_composite(im)
        bg.convert("RGB").resize((im.width * 2, im.height * 2), Image.LANCZOS).save(CACHE / f"t_{n}.hint.png")


def paint(n: str, attempt: int) -> None:
    from PIL import Image
    sys.path[:0] = [str(ROOT / "scripts" / "iso"), str(ROOT / "scripts" / "lib")]
    import iso_loop as I
    import flux
    h = Image.open(CACHE / f"t_{n}.hint.png")
    size = (h.width // 16 * 16, h.height // 16 * 16)
    i1 = CACHE / f"in_t_{n}_a{attempt}.png"
    outs = [CACHE / f"t_{n}_a{attempt}_c{i}.png" for i in range(I.CANDIDATES)]
    if any(o.exists() for o in outs):
        sys.exit("an attempt is never re-rolled in place")
    h.resize(size, Image.LANCZOS).save(i1)
    each = I.klein_price(*size)
    batch = I.reserve(len(outs), max(I.RESERVE["klein"], each), f"g8l-43 r3 trees {n} a{attempt}", "g8l_43")
    batch["expected"] = each
    responses: list = []
    slug = f"g8l-43/trees-{n}"
    try:
        with concurrent.futures.ThreadPoolExecutor(max_workers=len(outs)) as pool:
            fs = [pool.submit(flux.generate, slug=slug, prompt=PROMPT.format(what=SPECIES[n]), out=o, width=size[0],
                              height=size[1], attempts=1, seed=flux.seed_for(slug) + 100 * attempt + i,
                              references=(i1,), submitted_log=responses, endpoint=I.KLEIN) for i, o in enumerate(outs)]
            for fu in fs:
                fu.result()
    finally:
        entry = I.settle(batch, responses)
    print(json.dumps({"name": n, "size": size, "made": sum(o.exists() for o in outs), "cost": entry["cost"]}))


def cut(n: str, attempt: int, c: int, orig: str) -> None:
    np, Image = _np()
    im = Image.open(pathlib.Path(orig) / f"{n}.webp").convert("RGBA")
    cand = Image.open(CACHE / f"t_{n}_a{attempt}_c{c}.png").convert("RGB").resize(im.size, Image.LANCZOS)
    o = np.dstack([np.asarray(cand), np.asarray(im)[..., 3]])
    o[o[..., 3] == 0, :3] = 0
    out = CACHE / "trees-cut"
    out.mkdir(exist_ok=True)
    Image.fromarray(o, "RGBA").save(out / f"{n}.webp", "WEBP", quality=90, method=6, exact=True)
    led = ROOT / "scripts/provenance.json"
    prov = json.loads(led.read_text())
    key = f"assets/images/village/iso/foret/{n}.webp"
    side = CACHE / f"t_{n}_a{attempt}_c{c}.json"
    seed = json.loads(side.read_text()).get("seed", "?") if side.exists() else "?"
    prov[key]["model"] = "FLUX Klein (flux-3-image-klein, Black Forest Labs API)"
    prov[key]["provider"] = "Black Forest Labs (direct API)"
    prov[key]["licence"] = ("BFL Developer Terms §3.b (EU §4.b): the API account holder owns the output, personal or "
                            "commercial use")
    prov[key]["how"] = (f"G8L-43 round 3 (docs/architecture/engine/g8-look/tracks/g8l-43/trees.py): repainted by Klein "
                        f"from its own earlier painting (attempt {attempt}, candidate {c}, seed {seed}, prompt PROMPT and "
                        f"SPECIES['{n}'] there) as its own species in the style bible's greens with visible trunks, cut "
                        "by the earlier painting's alpha; then forest.py's contact shadow (#2E3552 at 45 %), WebP q90")
    led.write_text(json.dumps(prov, indent=2, ensure_ascii=False) + "\n")
    print("cut", n)


if __name__ == "__main__":
    cmd = sys.argv[1]
    if cmd == "hint":
        hint(sys.argv[2])
    elif cmd == "paint":
        paint(sys.argv[2], int(sys.argv[3]))
    else:
        cut(sys.argv[2], int(sys.argv[3]), int(sys.argv[4]), sys.argv[5])
