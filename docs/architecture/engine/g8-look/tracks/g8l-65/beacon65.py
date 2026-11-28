"""G8L-65 B: a far-reading sign for level 11 on the skyline: a lit beacon on the highest roof point of the tallest
trophies, a decor prop like G8L-62's gold pennants of 12 (`onTop` + `roofOffset`, so it rides whatever stage the rank
draws). One OpenAI gpt-image-2.6-sunburst call paints two designs side by side (the two candidates); the model answers
on transparency, so its own alpha is used. Canvas 240 x 220, foot at (120, 212), as every prop.

    U="uv run --no-project --with numpy --with pillow python -I"; $U beacon65.py paint            # one call, ledger.jsonl here
    U="uv run --no-project --with numpy --with pillow python -I"; $U beacon65.py cut <k>          # k 0 left design, 1 right: day + night into WORK
    U="uv run --no-project --with numpy --with pillow python -I"; $U beacon65.py apply <k>        # into assets/.../accessoires/fanal_1.*, art.json, provenance

Night: famille_jour.nuit on the body, then the flame (warm bright day pixels) kept at its day value and a soft warm
halo painted round it on the canvas, so the beacon reads as a lit point by night without a new emitter.
"""
import json, pathlib, sys

import numpy as np
from PIL import Image, ImageFilter

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[5]
sys.path[:0] = [str(HERE), str(ROOT / "scripts" / "iso")]
import oai  # noqa: E402

WORK = pathlib.Path.home() / ".cache/bati-art-loop/iso/g8l-65"
ACC = ROOT / "assets/images/village/iso/accessoires"
NAME = "fanal_1"
FIT = 118  # px tall on the 220 px canvas (the pennant's 125)

PROMPT = (
    "Two separate small props for an isometric medieval dark-fantasy village, side by side, each alone in its own half "
    "of the picture, upright, seen from slightly above like the lantern of image 1, painted in the same hand-painted "
    "inked style as images 1 and 2 (a Franco-Belgian comic), light from the upper left, thin broken dark-brown ink "
    "lines, muted palette with worn ochre gold. Each is a roof-top BEACON that crowns the highest point of a proud "
    "building, burning bright: a strong warm orange flame with a bright yellow core and a few sparks, clearly the "
    "brightest thing in the picture. Left: a wrought-iron fire cage (a round basket of curved iron bars with a gilded "
    "rim) full of burning logs, on a short thin iron rod with a small gilded collar. Right: a small round gilded bronze "
    "fire bowl on a short iron spike, a big flame rising from it. Each is tall and narrow, the flame about half its "
    "height. No ground, no roof, no shadow, no base, no smoke column, no text, nothing else. The background is fully "
    "transparent.")


def paint() -> None:
    WORK.mkdir(parents=True, exist_ok=True)
    refs = []
    for src, crop in ((ACC / "lanterne_2.webp", None), (ACC / "fanion_or_1.webp", None)):
        i = Image.open(src).convert("RGBA")
        bg = Image.new("RGBA", i.size, (255, 0, 255, 255))
        bg.alpha_composite(i)
        refs.append(WORK / f"ref_{src.stem}.png")
        bg.convert("RGB").save(refs[-1])
    print(json.dumps(oai.call(WORK / "beacon_c0.png", PROMPT, refs, "1536x1024", "high", "low"))[:300])


def flame_mask(rgb: np.ndarray, a: np.ndarray) -> np.ndarray:
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    return (a > 0.5) & (r > 200) & (g > 110) & (r > b + 60)


def cut(k: int) -> None:
    im = Image.open(WORK / "beacon_c0.png").convert("RGBA")
    half = im.crop((k * im.width // 2, 0, (k + 1) * im.width // 2, im.height))
    a = np.asarray(half.getchannel("A")) > 128
    ys, xs = np.nonzero(a)
    piece = half.crop((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1))
    h = FIT
    w = round(piece.width * h / piece.height)
    piece = piece.resize((w, h), Image.LANCZOS)
    aa = np.asarray(piece.getchannel("A")) > 128
    rows = np.nonzero(aa.any(1))[0]
    foot_x = int(np.median(np.nonzero(aa[rows[-1] - 3: rows[-1] + 1].any(0))[0]))
    day = Image.new("RGBA", (240, 220), (0, 0, 0, 0))
    day.paste(piece, (min(max(120 - foot_x, 0), 240 - w), 212 - h))
    day.save(WORK / f"{NAME}_k{k}.webp", "WEBP", quality=92, method=6)
    from famille_jour import nuit
    n = nuit(day.copy(), None).convert("RGBA")
    d = np.asarray(day, float)
    nn = np.asarray(n, float).copy()
    fm = flame_mask(d[..., :3], d[..., 3] / 255)
    nn[fm, :3] = d[fm, :3]
    # a soft warm halo round the flame, under the sprite's own pixels
    glow = Image.fromarray((fm * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(9)).filter(ImageFilter.GaussianBlur(10))
    g = np.asarray(glow, float)[..., None] / 255 * 0.85
    halo = np.zeros_like(nn)
    halo[..., :3] = (255, 170, 80)
    halo[..., 3:] = g * 255
    sa = nn[..., 3:] / 255
    out = nn.copy()
    out[..., 3:] = 255 * (sa + (1 - sa) * halo[..., 3:] / 255)
    safe = np.maximum(out[..., 3:], 1)
    out[..., :3] = (nn[..., :3] * nn[..., 3:] + halo[..., :3] * halo[..., 3:] * (1 - sa)) / safe
    Image.fromarray(np.clip(out, 0, 255).astype(np.uint8), "RGBA").save(WORK / f"{NAME}_k{k}.nuit.webp", "WEBP",
                                                                         quality=92, method=6)
    print(json.dumps({"k": k, "size": [w, h], "flame_px": int(fm.sum())}))


def apply(k: int) -> None:
    Image.open(WORK / f"{NAME}_k{k}.webp").save(ACC / f"{NAME}.webp", "WEBP", quality=90, method=6)
    Image.open(WORK / f"{NAME}_k{k}.nuit.webp").save(ACC / f"{NAME}.nuit.webp", "WEBP", quality=90, method=6)
    sys.path[:0] = [str(ROOT / "scripts" / "bld")]
    from integrate import ecrire_json
    ap = ROOT / "content/village/map/art.json"
    art = json.loads(ap.read_text())
    art["decor"][NAME] = {"day": f"assets/images/village/iso/accessoires/{NAME}.webp",
                          "night": f"assets/images/village/iso/accessoires/{NAME}.nuit.webp", "production": True}
    art["decor"] = dict(sorted(art["decor"].items()))
    ecrire_json(ap, art)
    pp = ROOT / "scripts/provenance.json"
    prov = json.loads(pp.read_text())
    rel = f"assets/images/village/iso/accessoires/{NAME}"
    prov[f"{rel}.webp"] = {
        "derived_from": f"~/.cache/bati-art-loop/iso/g8l-65/beacon_c0.png ({'left' if k == 0 else 'right'} half; "
                        "images: lanterne_2.webp, fanion_or_1.webp)",
        "how": ("G8L-65: a roof-top beacon for level 11 (docs/architecture/engine/g8-look/tracks/g8l-65/beacon65.py, "
                "PROMPT), the model's own alpha, fitted on the 240 x 220 prop canvas foot (120, 212), WebP q90."),
        "licence": "OpenAI terms: the API customer owns the output. Shipped with the rest of assets/ under CC BY-SA 4.0",
        "model": oai.MODEL,
        "provider": "OpenAI Images API",
    }
    prov[f"{rel}.nuit.webp"] = {
        "derived_from": f"{rel}.webp",
        "how": "G8L-65 (beacon65.py cut): famille_jour.nuit on the body, the flame kept at its day value, a soft warm "
               "halo painted round it on the canvas.",
        "licence": prov[f"{rel}.webp"]["licence"],
        "model": prov[f"{rel}.webp"]["model"],
        "provider": "OpenAI Images API",
    }
    # scripts/provenance.json keeps its own mixed layout: the two entries go in as text, before fanion_or_1's
    text = pp.read_text()
    for key in (f"{rel}.nuit.webp", f"{rel}.webp"):
        start = text.find(f'  "{key}": {{')
        if start >= 0:  # a re-run replaces its own entry
            text = text[:start] + text[text.index("\n  },\n", start) + 6:]
    block = "".join("  " + json.dumps(k) + ": " + json.dumps(prov[k], indent=2, ensure_ascii=False).replace("\n", "\n  ")
                    + ",\n" for k in (f"{rel}.nuit.webp", f"{rel}.webp"))
    anchor = '  "assets/images/village/iso/accessoires/fanion_or_1.nuit.webp": {'
    text = text.replace(anchor, block + anchor)
    json.loads(text)
    pp.write_text(text)


if __name__ == "__main__":
    cmd, *rest = sys.argv[1:]
    {"paint": paint, "cut": lambda: cut(int(rest[0])), "apply": lambda: apply(int(rest[0]))}[cmd]()
