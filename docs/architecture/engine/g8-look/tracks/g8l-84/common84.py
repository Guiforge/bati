"""G8L-84 shared paths: G8L-80's helpers (common80, itself over common76) with this task's work folder, ledger and cap.
G8L-80's kept edits and wave 16's land stay read from its work folder (/tmp/g8l80/work); this task's edits go to WORK."""
import json, pathlib, sys, time

HERE = pathlib.Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE.parent / "g8l-80"), str(HERE.parent / "g8l-76")]
import common80 as C80  # noqa: E402

C = C80.C
WORK = pathlib.Path.home() / ".cache/g8l84/work"
WORK.mkdir(parents=True, exist_ok=True)
SESSION, CAP = "g8l-84", 1.5
LEDGER = HERE / "ledger.jsonl"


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
