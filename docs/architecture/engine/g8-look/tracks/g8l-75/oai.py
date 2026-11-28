"""G8L-75 (copied from G8L-72): one OpenAI image edit through scripts/iso/openai_loop.py (its key handling, shared budget, reservations),
plus this task's own ledger (ledger.jsonl here, one line per call, paid or failed) and its cap of 3.00 $.

    from oai import call; call(out, prompt, images, size, quality="high", complexity="medium")

Same wrapper as G8L-46's (`complexity` added to the multipart form, provenance kept beside it), session g8l-75.
"""
import json, pathlib, sys, time

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[5]
sys.path[:0] = [str(ROOT / "scripts" / "iso")]
import openai_loop as O  # noqa: E402

MODEL = "gpt-image-2.6-sunburst"
SESSION = "g8l-75"
CAP = 3.00  # a ceiling on reservations (a 5-stage sheet reserves 1.75 $); the spend guide is 1.50 $ real
LEDGER = HERE / "ledger.jsonl"
PROV = HERE / "provenance.json"


def spent() -> float:
    return sum(json.loads(l)["dollars"] for l in LEDGER.read_text().splitlines()) if LEDGER.exists() else 0.0


def _record(rel, entry):
    prov = json.loads(PROV.read_text()) if PROV.exists() else {}
    prov[rel] = entry
    PROV.write_text(json.dumps(prov, indent=1) + "\n")


O.flux.record = _record


def call(out, prompt, images, size, quality="high", complexity="medium", model=MODEL) -> dict:
    out = pathlib.Path(out)
    reserve = O.estimate(size, quality, len(images))
    if spent() + reserve > CAP:
        sys.exit(f"cap: {spent():.3f} $ spent, a call reserves {reserve:.2f} $, over {CAP:.2f} $")
    real = O._multipart

    def with_complexity(fields, files, mask=None):
        return real({**fields, "complexity": complexity}, files, mask)

    if model.startswith("gpt-image-2.6"):
        O._multipart = with_complexity
    t = time.time()
    try:
        res = O.edit(out, prompt, images, size, quality, SESSION, model)
    finally:
        O._multipart = real
        last = O.ledger()["calls"][-1]
        if last.get("out") == str(out):
            with LEDGER.open("a") as fh:
                fh.write(json.dumps({"model": model, "size": size, "quality": quality, "complexity": complexity,
                                     "dollars": last["cost"], "out": out.name, "seconds": round(time.time() - t),
                                     "error": last.get("error")}) + "\n")
    out.with_suffix(".prompt.txt").write_text(prompt + "\n")
    return res
