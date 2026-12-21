"""PR4 item 2, round 4: the archery range's legendary stage painted anew (owner: the roof collage is not good, and the
whole stage is not pretty: regenerate it). As armory_paint.py: one FLUX 3 Image Klein edit ON the shipped stage (image
1, on magenta), with the grand and mythic stages as images 2 and 3 for the step between them; this time the whole
building is repainted, only the ground patch kept. Writes candidates to ~/.cache/bati-art-loop/iso/pr4/, appends every
call's billed cost to pr4-ledger.jsonl there (BFL bills in credits, 1 credit = 0.01 $).
Usage: BFL_API_KEY=... python3 archery_paint.py <attempt> [candidates]. Run from the repo root (reads the stages at HEAD)."""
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
DIR = "content/village/buildings/archery_range"
PR_BEFORE = 0.154  # the PR's spend before round 4 as the brief counts it
CAP = 4.50
PROMPTS = {
    "1": (
        "Image 1 is a small wooden archery yard on a patch of packed dirt, on a flat magenta background. Repaint image 1 "
        "as one whole, finished, well-kept building: the step between image 2 (the smaller stage) and image 3 (the "
        "larger stage), in their exact painted style. Keep the patch of packed dirt exactly where it is, with the same "
        "outline, the same size and the same viewpoint. On it: at the back, a timber-framed hall on a grey stone "
        "footing, open on its front between square wooden posts, under one whole steep wooden shingle roof with a "
        "straight ridge and even eaves, every shingle in place; at the hall's left end a short square timber tower on a "
        "stone base, two storeys, with a small four-sided shingle roof and a plain iron finial, its top about one tenth "
        "of the image above the hall's ridge; under the open front, wall racks of longbows and quivers of arrows; along "
        "the right side three round straw targets with red and white rings on wooden stands; two wooden barrels full of "
        "arrows; a low wooden rail fence along the front edge of the dirt. Same ink outlines, same muted painted texture, "
        "same soft light from the upper left, same flat magenta background around the building."
    ),
}

# attempt 2, one change: attempt 1's towers were plain boarded boxes; a grey stone lower storey under a timber-framed one
PROMPTS["2"] = PROMPTS["1"].replace(
    "a short square timber tower on a stone base, two storeys,",
    "a short square tower, its lower storey of grey stone blocks with a small arched door, its upper storey timber-framed "
    "with pale plaster and two small windows,",
)
assert PROMPTS["2"] != PROMPTS["1"]


def at_magenta(stage):
    im = Image.open(f"{DIR}/{stage}.jour.webp").convert("RGBA")
    bg = Image.new("RGBA", im.size, (255, 0, 255, 255))
    bg.alpha_composite(im)
    p = OUT / f"archery_{stage}_in.png"
    bg.convert("RGB").save(p)
    return p


def entries():
    if not LEDGER.exists():
        return []
    return [json.loads(line) for line in LEDGER.read_text().splitlines() if line.strip()]


def spent():
    """The PR's running total as the brief counts it: its spend before round 4 plus round 4's calls."""
    return PR_BEFORE + sum(e.get("usd", 0.0) for e in entries() if e.get("round") == 4)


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
        slug=f"pr4-archery-legendary-{attempt}-{i}", prompt=PROMPTS[attempt], out=OUT / f"archery_leg_{attempt}_{i}.png",
        width=w, height=h, attempts=1, references=refs, submitted_log=log, endpoint=KLEIN, seed=4000 + 100 * int(attempt) + i,
    )
    for s in log:
        with LEDGER.open("a") as f:
            f.write(json.dumps({"at": time.strftime("%F %T"), "round": 4, "item": "2 archery legendary", "attempt": attempt,
                                "candidate": i, "model": "flux-3-image-klein", "credits": s.get("cost", 0.0),
                                "usd": round(s.get("cost", 0.0) / 100, 4), "ok": ok}) + "\n")
    print(f"candidate {i}: ok={ok} cost={[s.get('cost') for s in log]} total={spent():.3f} $")
print(f"credits after: {credits(key)} (before {before})")
