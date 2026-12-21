"""PR4 item 2, round 3: the armory's legendary stage painted anew (owner: the roof collage is the right idea, but paint
it). One FLUX 3 Image Klein edit ON the shipped collage (image 1, on magenta), with the grand and mythic stages as
images 2 and 3 for the step between them; CANDIDATES candidates. Writes candidates to ~/.cache/bati-art-loop/iso/pr4/,
appends every call's billed cost to pr4-ledger.jsonl there (BFL bills in credits, 1 credit = 0.01 $).
Usage: BFL_API_KEY=... python3 armory_paint.py <attempt> [candidates]. Run from the repo root (reads the stages at HEAD)."""
import json
import pathlib
import sys
import time
import urllib.request

sys.path.insert(0, "scripts/lib")
import flux  # noqa: E402
from PIL import Image  # noqa: E402

OUT = pathlib.Path.home() / ".cache/bati-art-loop/iso/pr4"
KLEIN = "https://api.bfl.ai/v1/flux-3-image-klein"
LEDGER = OUT / "pr4-ledger.jsonl"
DIR = "content/village/buildings/armory"
PR_BEFORE = 0.10  # the PR's spend before round 3 as the brief counts it (5.00 cap, 4.90 left)
CAP = 4.50
PROMPTS = {
    "1": (
        "Image 1 is a timber-framed stone workshop on a patch of dirt and dry grass, on a flat magenta background. "
        "Repaint image 1 as one whole, finished, well-kept building: the step between image 2 (the smaller stage) and "
        "image 3 (the larger stage), in their exact painted style. Keep in place and at the same size: the stone left "
        "wall with its small barred window, the timber posts and beams, the open front bay with its racks of swords, "
        "round shields and iron helmets, the two mail-shirt mannequins on their stands, the wooden door leaf on the "
        "right with the round shield beside it, the swords leaning on the stone footing, the ground patch and its "
        "outline. Repaint the top of the building, the upper third of the image: two tight wooden plank roofs with "
        "straight ridges and even eaves, every plank in place, and between them a square stone tower that rises about "
        "one sixth of the image above the roofs, capped by a steep four-sided wooden plank roof with a small iron "
        "finial. Same ink outlines, same muted painted texture, same soft light from the upper left, same flat magenta "
        "background around the building."
    ),
}
# attempt 2, one change: attempt 1's towers rose to the mythic's height; the tower is short and its roof low
PROMPTS["2"] = PROMPTS["1"].replace(
    "a square stone tower that rises about one sixth of the image above the roofs, capped by a steep four-sided wooden "
    "plank roof with a small iron finial",
    "a short square stone tower that rises about one tenth of the image above the roofs, capped by a low four-sided "
    "wooden plank roof with a small iron finial",
)
assert PROMPTS["2"] != PROMPTS["1"]


def at_magenta(stage):
    im = Image.open(f"{DIR}/{stage}.jour.webp").convert("RGBA")
    bg = Image.new("RGBA", im.size, (255, 0, 255, 255))
    bg.alpha_composite(im)
    p = OUT / f"armory_{stage}_in.png"
    bg.convert("RGB").save(p)
    return p


def entries():
    if not LEDGER.exists():
        return []
    return [json.loads(line) for line in LEDGER.read_text().splitlines() if line.strip()]


def spent():
    """The PR's running total as the brief counts it: its spend before round 3 plus round 3's calls."""
    return PR_BEFORE + sum(e.get("usd", 0.0) for e in entries() if e.get("round") == 3)


def credits(key):
    req = urllib.request.Request("https://api.bfl.ai/v1/credits", headers={"x-key": key})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.loads(r.read()).get("credits")


attempt = sys.argv[1]
n = int(sys.argv[2]) if len(sys.argv) > 2 else 3
refs = tuple(at_magenta(s) for s in ("legendary", "grand", "mythic"))
w, h = Image.open(refs[0]).size  # 896 x 1152, both multiples of 16
key = flux.load_key()
before = credits(key)
print(f"running total before: {spent():.3f} $ (cap {CAP}), credits {before}")
for i in range(n):
    if spent() >= CAP:
        sys.exit("cap reached, stop")
    print(f"call {i}: running total before it {spent():.3f} $")
    log = []
    ok = flux.generate(
        slug=f"pr4-armory-legendary-{attempt}-{i}", prompt=PROMPTS[attempt], out=OUT / f"armory_leg_{attempt}_{i}.png",
        width=w, height=h, attempts=1, references=refs, submitted_log=log, endpoint=KLEIN, seed=3000 + 100 * int(attempt) + i,
    )
    for s in log:
        with LEDGER.open("a") as f:
            f.write(json.dumps({"at": time.strftime("%F %T"), "round": 3, "item": "2 armory legendary", "attempt": attempt,
                                "candidate": i, "model": "flux-3-image-klein", "credits": s.get("cost", 0.0),
                                "usd": round(s.get("cost", 0.0) / 100, 4), "ok": ok}) + "\n")
    print(f"candidate {i}: ok={ok} cost={[s.get('cost') for s in log]} total={spent():.3f} $")
print(f"credits after: {credits(key)} (before {before})")
