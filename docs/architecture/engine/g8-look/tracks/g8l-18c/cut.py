"""G8L-15c: look at the yard candidates, then cut the chosen one into the repo.

    python3 -I cut.py sheet <attempt> [building ...]   # <cache>/sheet_a<attempt>.png: input, then each candidate over the ground
    python3 -I cut.py pick <building> <attempt> <candidate>   # content/village/paint/yards/<building>.webp + yards.json + provenance

A cut keeps the candidate under the yard mask only (straight alpha = the feathered mask), resized back to the ground
crop's size (4 px per dp of the box), so everything around the yard stays the engine's ground.
"""
import json, os, pathlib, subprocess, sys
from PIL import Image
HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[5]
CACHE = pathlib.Path.home() / ".cache/bati-art-loop/iso/g8l-18c"
IN = CACHE / os.environ.get("ENGINE_YARD_INPUTS", "inputs")  # G8L-16 on wave4: inputs-w4
OUT = ROOT / "content/village/paint/yards"


def raw(name: str, mode: str) -> Image.Image:
    b = (IN / name).read_bytes()
    w, h = int.from_bytes(b[0:4], "big"), int.from_bytes(b[4:8], "big")
    return Image.frombytes(mode, (w, h), b[8:])


def yard(bid: str, attempt: int, c: int) -> Image.Image:
    g = raw(f"{bid}.ground.rgba", "RGBA")
    m = raw(f"{bid}.mask.gray", "L")
    cand = Image.open(CACHE / f"{bid}_a{attempt}_c{c}.png").convert("RGB").resize(g.size, Image.LANCZOS)
    out = cand.convert("RGBA")
    out.putalpha(m)
    return out


def sheet(attempt: int, items: list[str]) -> None:
    rows = []
    for bid in items:
        g = raw(f"{bid}.ground.rgba", "RGBA")
        cells = [Image.open(IN / f"{bid}.hint.png").convert("RGB").resize(g.size)]
        for c in range(3):
            if (CACHE / f"{bid}_a{attempt}_c{c}.png").exists():
                bg = g.copy()
                bg.alpha_composite(yard(bid, attempt, c))
                cells.append(bg.convert("RGB"))
        rows.append(cells)
    W = max(c.width for r in rows for c in r)
    H = max(c.height for r in rows for c in r)
    s = Image.new("RGB", (W * 4, H * len(rows)), "black")
    for j, r in enumerate(rows):
        for i, c in enumerate(r):
            s.paste(c, (i * W, j * H))
    s.save(CACHE / f"sheet_a{attempt}.png")
    print(CACHE / f"sheet_a{attempt}.png")


def pick(bid: str, attempt: int, c: int) -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    y = yard(bid, attempt, c)
    y.save(OUT / f"{bid}.webp", "WEBP", quality=90, method=6)
    boxes = json.loads((IN / "boxes.json").read_text())
    yp = OUT / "yards.json"
    yards = json.loads(yp.read_text()) if yp.exists() else {}
    yards[bid] = {"box": boxes[bid]["box"], "corner": boxes[bid]["footprint"]["corner"], "source": f"{bid}.webp"}
    yp.write_text(json.dumps(dict(sorted(yards.items())), indent=2) + "\n")
    side = json.loads((CACHE / f"{bid}_a{attempt}_c{c}.json").read_text()) if (CACHE / f"{bid}_a{attempt}_c{c}.json").exists() else {}
    pp = OUT / "provenance.json"
    prov = json.loads(pp.read_text()) if pp.exists() else {}
    prov[f"content/village/paint/yards/{bid}.webp"] = {
        "provider": "Black Forest Labs (direct API)",
        "model": "flux-3-image-klein",
        "licence": "BFL Developer Terms §3.b (EU §4.b): the API account holder owns the output, personal or commercial use",
        "derived_from": "the day ground raster, at the level the building first stands at, of the building's skirt box (tools/engine/generate-ground-raster.ts)",
        "how": (f"G8L-18c (G8L-16 procedure, new plot of the portrait layout): a Klein paint-over of the yard in context (docs/architecture/engine/g8-look/tracks/g8l-18c/"
                f"paint.py, attempt {attempt}, candidate {c}, seed {side.get('seed', '?')}), cut by cut.py under the "
                "feathered yard mask of inputs.ts; the ground around is not kept"),
    }
    pp.write_text(json.dumps(dict(sorted(prov.items())), indent=2, ensure_ascii=False) + "\n")
    subprocess.run([str(ROOT / "node_modules/.bin/biome"), "format", "--write", str(yp), str(pp)], capture_output=True)
    print("cut", bid, attempt, c)


if __name__ == "__main__":
    cmd, rest = sys.argv[1], sys.argv[2:]
    if cmd == "sheet":
        sheet(int(rest[0]), rest[1:] or sorted(json.loads((IN / "boxes.json").read_text())))
    else:
        pick(rest[0], int(rest[1]), int(rest[2]))
