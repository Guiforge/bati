"""G8L-03: the sources of content/village/map/ground-paint.json, cut from the chosen Klein candidates.

    uv run --no-project --with numpy --with pillow --with scipy python cut.py [--raw DIR]
PICK names the candidate kept per job (by eye, see report.md). Every source is in the ground area's frame
(AREA in inputs.py, 2048 x 1328 px for 1156 x 748 dp) or a crop of it, pre-compensated for the day veil and wash.
  interior.webp      the interior job, opaque; the bake cuts it by each level's lawn
  rim-lNN.webp       level N's stage, RGBA: the closed island's bays (meadow), the band inside the outline, and, outside
                     it, only what the paint added over the plain (stones, hedge, posts), keyed by its difference from
                     the input. Toned to the interior first: the low-frequency difference between the two meadows,
                     measured on plain grass, is added to the stage, so no tone seam shows where they meet
  plots-lNN.webp     the calm, lighter patches under the plots of buildings that first stand at N (crop), same toning
  fields.webp        the striped fields as rim04 painted them (crop), levels 4 to 12
  dressing-l01.webp, dressing-l01-03.webp   the level 1 dressing groups (crops)
Writes content/village/paint/ground/ and prints the ground-paint.json day entries for them.
"""
import json, pathlib, sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[5]
sys.path.insert(0, str(HERE))
import inputs as I  # noqa: E402

RENDERS = pathlib.Path.home() / ".cache" / "bati-art-loop" / "iso" / "g8l-03"
DEST = ROOT / "content" / "village" / "paint" / "ground"
PICK = {"interior": "interior_a1_c1", "rim01": "rim01_a1_c0", "rim02": "rim02_a1_c0", "rim03": "rim03_a1_c2",
        "rim04": "rim04_a1_c1", "rim05": "rim05_a1_c0", "rim06": "rim06_a1_c0", "rim07": "rim07_a1_c0",
        "rim08": "rim08_a1_c1", "rim09": "rim09_a1_c1", "rim10": "rim10_a1_c0"}
CONTRAST = 1.25
CREAM, VEIL_A = np.array([242.0, 226.0, 180.0]), 1 - (1 - 0.18) * (1 - 0.14)
RAW = pathlib.Path(sys.argv[sys.argv.index("--raw") + 1]) if "--raw" in sys.argv else None
soft = lambda m, s: np.clip(nd.gaussian_filter(m.astype(float), s), 0, 1)


def paint(job):
    return np.asarray(Image.open(RENDERS / f"{PICK[job]}.png").convert("RGB").resize(I.SIZE, Image.LANCZOS)).astype(float)


def lowpass(x, w, s=40):
    """Normalised convolution: the mean of x where w is set, spread to everywhere around it."""
    num = nd.gaussian_filter(x * w[..., None], (s, s, 0))
    den = nd.gaussian_filter(w.astype(float), s)[..., None]
    return num / np.maximum(den, 1e-3)


def save(name, rgb, alpha=None, crop=None):
    """Pre-compensated WebP (alpha lossless); `crop` = the px rect kept; returns the ground-paint box in dp."""
    x0, y0, x1, y1 = crop or (0, 0, *I.SIZE)
    for out, comp in ((DEST, True), (RAW, False)):
        if out is None:
            continue
        out.mkdir(parents=True, exist_ok=True)
        px = np.clip((rgb - VEIL_A * CREAM) / (1 - VEIL_A), 0, 255) if comp else np.clip(rgb, 0, 255)
        img = px if alpha is None else np.dstack([px, np.clip(alpha, 0, 1) * 255])
        img = img[y0:y1, x0:x1].round().astype(np.uint8)
        Image.fromarray(img, "RGB" if alpha is None else "RGBA").save(out / name, "WEBP", quality=92, method=6,
                                                                       alpha_quality=100)
    a = I.AREA
    return {"x": round(a["x"] + x0 / I.SX, 3), "y": round(a["y"] + y0 / I.SY, 3),
            "w": round((x1 - x0) / I.SX, 3), "h": round((y1 - y0) / I.SY, 3)}


def bbox(alpha, pad=8):
    ys, xs = np.nonzero(alpha > 0.004)
    return (max(0, xs.min() - pad), max(0, ys.min() - pad), min(I.SIZE[0], xs.max() + pad + 1),
            min(I.SIZE[1], ys.max() + pad + 1))


def main():
    entries = []
    inner = paint("interior")
    # the meadow's own tufts and shadows a little stronger (x CONTRAST around its local mean): Klein's even green read
    # flat under the veil, and without the old black hedge the level 1 frame lost its darkest values (check map)
    inner = np.clip(lowpass(inner, np.ones(inner.shape[:2], bool), 12) + CONTRAST * (inner - lowpass(inner, np.ones(inner.shape[:2], bool), 12)), 0, 255)
    entries.append({"kind": "interior", "source": "interior.webp", "box": save("interior.webp", inner), "from": 1, "until": 12})
    for n in range(1, 11):
        m = dict(np.load(I.OUT / f"masks-l{n:02d}.npz"))
        p = paint(f"rim{n:02d}")
        dress = [m[k] for k in m if k.startswith("dress_")]
        busy = m["inner"] | m["outer"] | m["plots"] | m["fields"] | nd.binary_dilation(m["stream"], iterations=4)
        for d in dress:
            busy |= d
        grass = m["island"] & ~nd.binary_dilation(busy, iterations=6)
        p = p + lowpass(inner - p, grass)  # toned to the interior: no seam where the two meadows meet
        # outside the outline, keep only what the paint put on the plain: its difference from the input's plain
        given = np.asarray(Image.open(I.OUT / f"rim-l{n:02d}.png").convert("RGB")).astype(float)
        diff = np.linalg.norm(nd.gaussian_filter(paint(f"rim{n:02d}"), (1.5, 1.5, 0)) - nd.gaussian_filter(given, (1.5, 1.5, 0)), axis=2)
        added = (diff > 38) & nd.binary_dilation(m["outer"], iterations=4)
        added = nd.binary_closing(nd.binary_opening(added, iterations=1), iterations=2)
        bays = m["shape"] & ~m["island"]
        alpha = np.maximum.reduce([soft(nd.binary_dilation(m["inner"], iterations=3), 2.5) * m["shape"],
                                   soft(bays, 2.0), soft(added, 1.2)])
        until = 12 if n == 10 else n
        entries.append({"kind": "rim", "source": f"rim-l{n:02d}.webp", "box": save(f"rim-l{n:02d}.webp", p, alpha),
                        "from": n, "until": until})
        lab, k = nd.label(m["plots"])
        plots = np.isin(lab, 1 + np.nonzero(nd.sum(m["plots"], lab, range(1, k + 1)) >= 200)[0])  # no noise specks
        if plots.any():
            a = soft(nd.binary_dilation(plots, iterations=4), 2.5)
            entries.append({"kind": "dressing", "source": f"plots-l{n:02d}.webp",
                            "box": save(f"plots-l{n:02d}.webp", p, a, bbox(a)), "from": n, "until": 12})
        if n == 4:
            a = soft(nd.binary_dilation(m["fields"], iterations=1), 0.8)
            entries.append({"kind": "dressing", "source": "fields.webp", "box": save("fields.webp", p, a, bbox(a)),
                            "from": 4, "until": 12})
        for k in m:
            if k.startswith("dress_"):
                name = k.removeprefix("dress_")
                a = soft(m[k], 1.5)
                entries.append({"kind": "dressing", "source": f"dressing-{name}.webp",
                                "box": save(f"dressing-{name}.webp", p, a, bbox(a)), "from": 1,
                                "until": 3 if name.endswith("-03") else 1})
    print(json.dumps(entries, indent=1))
    (I.CACHE / "entries.json").write_text(json.dumps(entries, indent=1))


if __name__ == "__main__":
    main()
