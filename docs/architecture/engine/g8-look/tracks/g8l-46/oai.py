"""G8L-46: one OpenAI image call, through scripts/iso/openai_loop.py (its key handling, shared budget and reservations),
plus this test round's own ledger (ledger.jsonl here, one line per call) and cap of 4.00 $.

    from oai import call; call(out, prompt, images, size, quality="high", complexity="medium")

Model: gpt-image-2.6-sunburst, read on https://developers.openai.com/api/docs/models on 2026-11-26 ("Image generation
and editing for detailed visual work"; its sibling gpt-image-2.6-flare is the fast one). The account's key lacks
api.model.read, so GET /v1/models answers 403: the id comes from the docs and openai_loop's ALLOWED list.
`complexity` (low|medium|high, default high: "higher complexity can ... introduce unwanted changes", image generation
guide) is not a field openai_loop sends, so it is added to the multipart form here. Provenance goes to
provenance.json here instead of the repo's ledger: nothing of this round ships.
"""
import json, pathlib, sys, time

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[5]
sys.path[:0] = [str(ROOT / "scripts" / "iso")]
import openai_loop as O  # noqa: E402

MODEL = "gpt-image-2.6-sunburst"
SESSION = "g8l-46"
CAP = 4.00
LEDGER = HERE / "ledger.jsonl"
PROV = HERE / "provenance.json"


def spent() -> float:
    return sum(json.loads(l)["dollars"] for l in LEDGER.read_text().splitlines()) if LEDGER.exists() else 0.0


def _record(rel, entry):
    prov = json.loads(PROV.read_text()) if PROV.exists() else {}
    prov[rel] = entry
    PROV.write_text(json.dumps(prov, indent=1) + "\n")


O.flux.record = _record


def call(out, prompt, images, size, quality="high", complexity="medium") -> dict:
    out = pathlib.Path(out)
    w, h = map(int, size.split("x"))
    reserve = O.estimate(size, quality, len(images))
    if spent() + reserve > CAP:
        sys.exit(f"cap: {spent():.3f} $ spent, a call reserves {reserve:.2f} $, over {CAP:.2f} $")
    real = O._multipart

    def with_complexity(fields, files, mask=None):
        return real({**fields, "complexity": complexity}, files, mask)

    O._multipart = with_complexity
    t = time.time()
    try:
        res = O.edit(out, prompt, images, size, quality, SESSION, MODEL)
    finally:
        O._multipart = real
        # one line per call, paid or failed: the shared ledger's last call is this one
        last = O.ledger()["calls"][-1]
        if last.get("out") == str(out):
            with LEDGER.open("a") as fh:
                fh.write(json.dumps({"model": MODEL, "size": size, "quality": quality, "complexity": complexity,
                                     "dollars": last["cost"], "out": out.name, "seconds": round(time.time() - t),
                                     "error": last.get("error")}) + "\n")
    (out.with_suffix(".prompt.txt")).write_text(prompt + "\n")
    return res
