"""G8L-80 shared paths: G8L-76's helpers (common76) with this task's work folder, ledger and cap."""
import json, pathlib, sys, time

HERE = pathlib.Path(__file__).resolve().parent
sys.path[:0] = [str(HERE.parent / "g8l-76")]
import common76 as C  # noqa: E402

WORK = pathlib.Path("/tmp/g8l80/work")
C.WORK = WORK  # C.orig(n): wave 16's land, copied from G8L-76's work folder into WORK/orig
SESSION, CAP = "g8l-80", 1.0
LEDGER = HERE / "ledger.jsonl"
ROOT, GROUND, SOL, AREA, K, W, H = C.ROOT, C.GROUND, C.SOL, C.AREA, C.K, C.W, C.H


def spent():
    return sum(json.loads(l)["dollars"] for l in LEDGER.read_text().splitlines()) if LEDGER.exists() else 0.0


def call(out, prompt, src, size, extra=()):
    """One OpenAI gpt-image-2.6-sunburst edit through G8L-46's oai.py, logged in this task's ledger."""
    out = pathlib.Path(out)
    if out.exists():
        sys.exit("a candidate is never re-rolled in place")
    if spent() + 0.12 > CAP:
        sys.exit(f"cap: {spent():.3f} $")
    sys.path.insert(0, str(HERE.parent / "g8l-46"))
    import oai as O
    O.SESSION, O.LEDGER, O.PROV, O.CAP = SESSION, LEDGER, WORK / "provenance-calls.json", 50
    t = time.time()
    O.call(out, prompt, [src, *extra], f"{size[0]}x{size[1]}", "high", "low")
    print(json.dumps({"out": out.name, "seconds": round(time.time() - t), "spent": round(spent(), 4)}))
