"""G8L-30: look at paint_ground.py's candidates, then cut the chosen one into the ground paint.

    python3 -I cut_ground.py sheet <attempt> <job>                 # <cache>/sheet_<job>_a<attempt>.png: hint, then each candidate cut over the ground
    python3 -I cut_ground.py pick <job> <attempt> <candidate>      # content/village/paint/ground/<job>.webp + ground-paint.json + provenance

A cut keeps the candidate under the job's feathered mask only (straight alpha), resized back to the ground crop's size
(4 px per dp of its box), so everything around stays the engine's ground. A job's layer and box are in LAYERS.
"""
import json, pathlib, subprocess, sys
from PIL import Image
HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[5]
CACHE = pathlib.Path.home() / ".cache/bati-art-loop/iso/g8l-30"
GP = ROOT / "content/village/map/ground-paint.json"
DIR = ROOT / "content/village/paint/ground"
# job: map dp box (x, y, w, h) of its ground crop, from, until, what it is (provenance)
LAYERS = {
    "stakes_forge": ((14, 199, 211, 105), 1, 1, "level 1's staked plot of the forge to come: stakes, a slack rope, turned earth, over G8L-03's pale string"),
    "stakes_fountain": ((-177, 247, 211, 105), 1, 1, "level 1's staked plot of the fountain to come: stakes, a slack rope, turned earth, over G8L-03's pale string"),
    "square": ((-108, -138, 264, 132), 10, 12, "the monument's square at (-3, -5), paved, met by the north street"),
    "camp": ((-120, 190, 290, 160), 1, 1, "level 1's camp clearing (from 2 the square's cobbles take the place) round the fire, logs and seats, the tracks worn wide where they meet it"),
}


def cut(job: str, attempt: int, c: int) -> Image.Image:
    g = Image.open(CACHE / f"{job}.ground.png")
    m = Image.open(CACHE / f"{job}.mask.png").convert("L")
    out = Image.open(CACHE / f"{job}_a{attempt}_c{c}.png").convert("RGB").resize(g.size, Image.LANCZOS).convert("RGBA")
    out.putalpha(m)
    return out


def sheet(attempt: int, job: str) -> None:
    g = Image.open(CACHE / f"{job}.ground.png").convert("RGBA")
    cells = [Image.open(CACHE / f"{job}.hint.png").convert("RGB")]
    for c in range(3):
        if (CACHE / f"{job}_a{attempt}_c{c}.png").exists():
            bg = g.copy()
            bg.alpha_composite(cut(job, attempt, c))
            cells.append(bg.convert("RGB"))
    s = Image.new("RGB", (g.width * 2, g.height * 2), "black")
    for i, c in enumerate(cells):
        s.paste(c, ((i % 2) * g.width, (i // 2) * g.height))
    s.save(CACHE / f"sheet_{job}_a{attempt}.png")
    print(CACHE / f"sheet_{job}_a{attempt}.png")


def pick(job: str, attempt: int, c: int) -> None:
    (x, y, w, h), first, last, what = LAYERS[job]
    cut(job, attempt, c).save(DIR / f"{job}.webp", "WEBP", quality=90, method=6, exact=True)
    spec = json.loads(GP.read_text())
    entry = {"kind": "dressing", "source": f"{job}.webp", "box": {"x": float(x), "y": float(y), "w": float(w), "h": float(h)},
             "from": first, "until": last}
    spec["day"] = [e for e in spec["day"] if e["source"] != f"{job}.webp"]
    # after the level's other dressings, so it lies over the plots and the roads it wears
    at = max(i for i, e in enumerate(spec["day"]) if e["kind"] == "dressing" and e["from"] <= first) + 1
    spec["day"].insert(at, entry)
    GP.write_text(json.dumps(spec, indent=2) + "\n")
    side = CACHE / f"{job}_a{attempt}_c{c}.json"
    seed = json.loads(side.read_text()).get("seed", "?") if side.exists() else "?"
    pp = DIR / "provenance.json"
    prov = json.loads(pp.read_text())
    prov[f"{job}.webp"] = {
        "model": f"FLUX Klein (flux-3-image-klein, Black Forest Labs API), G8L-30 attempt {attempt}, candidate {c}, seed {seed}, prompt in docs/architecture/engine/g8-look/tracks/g8l-30/paint_ground.py",
        "derived_from": "the live day ground of level %d over the box (docs/architecture/engine/g8-look/tracks/g8l-30/ground.ts.txt), hint and mask by tracks/g8l-30/%s.py" % (first, "camp" if job == "camp" else "ground_jobs"),
        "licence": "BFL Developer Terms §3.b (EU §4.b): the API account holder owns the output, personal or commercial use",
        "how": f"G8L-30: {what}; cut by tracks/g8l-30/cut_ground.py under the feathered mask, the ground around not kept, WebP q90 (alpha lossless)",
    }
    pp.write_text(json.dumps(dict(sorted(prov.items())), indent=2, ensure_ascii=False) + "\n")
    subprocess.run([str(ROOT / "node_modules/.bin/biome"), "format", "--write", str(GP), str(pp)], capture_output=True)
    print("cut", job, attempt, c)


if __name__ == "__main__":
    cmd, rest = sys.argv[1], sys.argv[2:]
    if cmd == "sheet":
        sheet(int(rest[0]), rest[1])
    else:
        pick(rest[0], int(rest[1]), int(rest[2]))
