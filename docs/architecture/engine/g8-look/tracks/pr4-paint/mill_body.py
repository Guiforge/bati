"""PR4 item 1, part 2: the golden windmill's body with its painted sails taken out, by one FLUX 3 Image Klein edit of
the shipped mythic day on magenta (padded to a multiple of 16), CANDIDATES candidates. Writes candidates to
~/.cache/bati-art-loop/iso/pr4/, each with its ledger entry beside it, and appends every call's billed cost to
pr4-ledger.jsonl there (BFL bills in credits, 1 credit = 0.01 $). Usage: BFL_API_KEY=... python3 mill_body.py <attempt> [candidates]. Run from the repo root."""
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
CAP = 4.50
PROMPT = (
    "The same golden windmill without its four sails and their long spars. Where the sails crossed, the painting "
    "shows what stands behind them: the blue slate dome with its gold ribs and the gold finial on top, the small "
    "gabled cap at the front of the dome with one round gold hub at its centre, the round cream stone tower with its "
    "blue slate bands and arched windows, and the carved stone balcony ring. Everything else stays exactly as it is: "
    "same building, same size and position, same colours and light from the upper left, same ink outlines and "
    "painted texture, same flat magenta background."
)


def spent():
    if not LEDGER.exists():
        return 0.0
    return sum(json.loads(line).get("usd", 0.0) for line in LEDGER.read_text().splitlines() if line.strip())


def credits(key):
    req = urllib.request.Request("https://api.bfl.ai/v1/credits", headers={"x-key": key})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.loads(r.read()).get("credits")


attempt = sys.argv[1]
n = int(sys.argv[2]) if len(sys.argv) > 2 else 3
src = Image.open(OUT / "mill_mythic_in.png").convert("RGB")
w, h = src.size
H = -(-h // 16) * 16
pad = Image.new("RGB", (w, H), (255, 0, 255))
pad.paste(src, (0, 0))
inp = OUT / "mill_mythic_in16.png"
pad.save(inp)
key = flux.load_key()
before = credits(key)
print(f"running total before: {spent():.3f} $ (cap {CAP}), credits {before}")
for i in range(n):
    if spent() >= CAP:
        sys.exit("cap reached, stop")
    log = []
    ok = flux.generate(
        slug=f"pr4-mill-body-{attempt}-{i}", prompt=PROMPT, out=OUT / f"mill_body_{attempt}_{i}.png",
        width=w, height=H, attempts=1, references=(inp,), submitted_log=log, endpoint=KLEIN,
        seed=1000 * int(attempt) + i,
    )
    for s in log:
        with LEDGER.open("a") as f:
            f.write(json.dumps({"at": time.strftime("%F %T"), "item": "1 mill body", "attempt": attempt, "candidate": i,
                                "model": "flux-3-image-klein", "credits": s.get("cost", 0.0),
                                "usd": round(s.get("cost", 0.0) / 100, 4), "ok": ok}) + "\n")
    print(f"candidate {i}: ok={ok} cost={[s.get('cost') for s in log]} total={spent():.3f} $")
print(f"credits after: {credits(key)} (before {before})")
