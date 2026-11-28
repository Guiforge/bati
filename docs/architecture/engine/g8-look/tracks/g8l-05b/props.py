"""G8L-05b: print the proposals of chosen candidates. python3 -I props.py <attempt> building:stage:cand ..."""
import pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import paste as P  # noqa: E402
a = sys.argv[1]
for it in sys.argv[2:]:
    b, s, c = it.split(":")
    sh, k = P.load(b, s, a, int(c))
    print(it, " ".join(f"{i}:{x}/{y}/{n}" for i, (x, y, n) in enumerate(P.proposals(sh, k))))
