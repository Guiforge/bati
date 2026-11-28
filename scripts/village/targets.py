#!/usr/bin/env python3
"""Village target images (docs/village/targets/README.md): engine skeletons, paid edits, contact sheets.

    targets.py render                         engine PNG of the 5 key levels, day, flattened on the ground green
    targets.py flux <id> <prompt.txt> <img>... [--klein WxH]   one FLUX 3 Image (or Klein) edit to scratch/<id>.png
    targets.py gpt <id> <prompt.txt> <img>... [--size WxH] [--model m] [--quality q]   one OpenAI edit to scratch/<id>.png
    targets.py cost                           spent per family and left under each cap
    targets.py sheets                         contact sheets from the approved targets in manifest.json

Every paid call is appended to cost-log.jsonl and to manifest.json before the next one may start; a
call that would take its family past CAPS stops before any spend. Keys come from .env (BFL, via
scripts/lib/flux.py) and ~/.config/bati/openai.env (via scripts/iso/openai_loop.py), never printed.
"""
import json
import pathlib
import subprocess
import sys
import time

from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parent.parent.parent
sys.path.insert(0, str(ROOT / "scripts"))
sys.path.insert(0, str(ROOT / "scripts" / "iso"))
from lib import flux  # noqa: E402

D = ROOT / "docs" / "village" / "targets"
SCRATCH = pathlib.Path.home() / ".cache" / "bati-village-targets"  # paid outputs before approval, outside the repo
LOG, MANIFEST = D / "cost-log.jsonl", D / "manifest.json"
LEVELS = (1, 3, 6, 9, 12)
CAPS = {"image": 15.0, "video": 8.0}
GROUND = (73, 88, 72)  # the engine's ground green, under its half-transparent outside corners
KLEIN = "https://api.bfl.ai/v1/flux-3-image-klein"
# Worst case per call, checked before spending (bfl.ai/pricing, openai_loop.estimate).
WORST = {"flux": 0.11, "klein": 0.04}  # flux: 2K tier 0.10 $ at match_input on a 2x skeleton


def spent(family: str = "image") -> float:
    if not LOG.is_file():
        return 0.0
    return sum(e["cost"] for e in map(json.loads, LOG.read_text().splitlines()) if e.get("family", "image") == family)


def manifest() -> dict:
    return json.loads(MANIFEST.read_text()) if MANIFEST.is_file() else {"tiers": {}, "images": {}}


def save_manifest(m: dict) -> None:
    MANIFEST.write_text(json.dumps(m, indent=2, ensure_ascii=False) + "\n")


def log_call(entry: dict) -> None:
    with LOG.open("a") as f:
        f.write(json.dumps(entry, ensure_ascii=False) + "\n")
    m = manifest()
    m["images"][entry["id"]] = {**m["images"].get(entry["id"], {}), **entry, "status": m["images"].get(entry["id"], {}).get("status", "candidate")}
    save_manifest(m)


def guard(worst: float, family: str = "image") -> None:
    if spent(family) + worst > CAPS[family]:
        sys.exit(f"stop: {spent(family):.2f} $ spent + {worst:.2f} $ would pass the {family} cap of {CAPS[family]:g} $, ask Guillaume")


def render() -> None:
    out = D / "engine"
    out.mkdir(parents=True, exist_ok=True)
    for n in LEVELS:
        raw = SCRATCH / f"engine-{n}.png"
        raw.parent.mkdir(parents=True, exist_ok=True)
        subprocess.run(["npx", "tsx", "tools/engine/cli.ts", "png", "--level", str(n), "--light", "day", "--out", str(raw)],
                       cwd=ROOT, check=True, capture_output=True)
        im = Image.open(raw).convert("RGBA")
        flat = Image.new("RGBA", im.size, GROUND + (255,))
        flat.alpha_composite(im)
        flat.convert("RGB").save(out / f"level-{n}.png", optimize=True)
        print(out / f"level-{n}.png", im.size)


def paths(args: list[str]) -> list[pathlib.Path]:
    found = [pathlib.Path(a) for a in args]
    for p in found:
        if not p.is_file():
            sys.exit(f"missing input {p}")
    return found


def run_flux(ident: str, prompt_file: str, images: list[str], klein: str | None) -> None:
    out = SCRATCH / f"{ident}.png"
    if out.exists():
        sys.exit(f"{out} exists, never overwritten")
    prompt, refs = pathlib.Path(prompt_file).read_text().strip(), paths(images)
    guard(WORST["klein" if klein else "flux"])
    submitted: list = []
    w, h = map(int, klein.split("x")) if klein else Image.open(refs[0]).size
    t = time.time()
    ok = flux.generate(slug=ident, prompt=prompt, out=out, width=w, height=h, quality=95, references=tuple(refs), attempts=1,  # a moderated request is billed per retry
                       submitted_log=submitted, endpoint=KLEIN if klein else flux.ENDPOINT,
                       extra=None if klein else {"resolution": "match_input"}, seed=flux.seed_for(ident) if klein else None)
    cost = sum(float(s.get("cost") or 0) for s in submitted) / 100  # BFL bills in credits, 1 credit = 0.01 $
    log_call({"id": ident, "family": "image", "model": "flux-3-image-klein" if klein else "flux-3-image", "prompt": prompt,
              "seed": flux.seed_for(ident) if klein else None, "inputs": [str(r) for r in refs], "cost": round(cost, 4),
              "ok": bool(ok), "seconds": round(time.time() - t, 1), "out": str(out), "at": time.strftime("%Y-%m-%d %H:%M")})
    print(f"{ident}: {'ok' if ok else 'FAILED'}, {cost:.3f} $, image total {spent():.2f} / {CAPS['image']:g} $")


def run_gpt(ident: str, prompt_file: str, images: list[str], size: str, model: str, quality: str) -> None:
    import openai_loop as O
    O.flux.record = lambda *_: None  # scratch outputs stay out of scripts/provenance.json; manifest.json records them
    if model not in O.ALLOWED:
        O.ALLOWED = (*O.ALLOWED, model)  # shortcut: the brief of 09/11 allows GPT Image 2.6 Flare and Sunburst; widen openai_loop if it stays
    prompt, refs = pathlib.Path(prompt_file).read_text().strip(), paths(images)
    guard(O.estimate(size, quality, len(refs)))
    out = SCRATCH / f"{ident}.png"
    t = time.time()
    res = O.edit(out, prompt, refs, size=size, quality=quality, session="village-targets", model=model)
    log_call({"id": ident, "family": "image", "model": model, "prompt": prompt, "seed": None, "inputs": [str(r) for r in refs],
              "cost": round(res["cost"], 4), "ok": True, "seconds": round(time.time() - t, 1), "out": str(out),
              "at": time.strftime("%Y-%m-%d %H:%M")})
    print(f"{ident}: ok, {res['cost']:.3f} $, image total {spent():.2f} / {CAPS['image']:g} $")


def sheets() -> None:
    m, w = manifest(), 1156
    tiers = [(n, D / f"tier-{n}.jpg") for n in LEVELS if (D / f"tier-{n}.jpg").is_file()]
    for n, target in tiers:
        a = Image.open(D / "engine" / f"level-{n}.png").convert("RGB")
        b = Image.open(target).convert("RGB").resize(a.size, Image.LANCZOS)
        s = Image.new("RGB", (a.width * 2 + 16, a.height), (15, 21, 24))
        s.paste(a, (0, 0))
        s.paste(b, (a.width + 16, 0))
        s.save(D / f"sheet-tier-{n}.jpg", quality=85)
    if tiers:
        h = round(w * 748 / 1156)
        s = Image.new("RGB", (w * len(tiers) + 16 * (len(tiers) - 1), h), (15, 21, 24))
        for i, (_, target) in enumerate(tiers):
            s.paste(Image.open(target).convert("RGB").resize((w, h), Image.LANCZOS), (i * (w + 16), 0))
        s.save(D / "contact-sheet.jpg", quality=85)
    print(f"{len(tiers)} tier sheets; manifest has {len(m['images'])} images")


def main(argv: list[str]) -> None:
    cmd, rest = (argv[0], argv[1:]) if argv else ("", [])
    opt = lambda name, default=None: rest[rest.index(name) + 1] if name in rest else default  # noqa: E731
    pos = [a for i, a in enumerate(rest) if not a.startswith("--") and (i == 0 or not rest[i - 1].startswith("--"))]
    if cmd == "render":
        render()
    elif cmd == "flux" and len(pos) >= 3:
        run_flux(pos[0], pos[1], pos[2:], opt("--klein"))
    elif cmd == "gpt" and len(pos) >= 3:
        run_gpt(pos[0], pos[1], pos[2:], opt("--size", "1536x1024"), opt("--model", "gpt-image-2.6-sunburst"), opt("--quality", "high"))
    elif cmd == "cost":
        for fam, cap in CAPS.items():
            print(f"{fam}: {spent(fam):.2f} $ of {cap:g} $")
    elif cmd == "sheets":
        sheets()
    else:
        sys.exit(__doc__)


if __name__ == "__main__":
    main(sys.argv[1:])
