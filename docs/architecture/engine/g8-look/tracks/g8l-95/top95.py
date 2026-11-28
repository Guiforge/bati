"""G8L-95: retake of G8L-85's barn and fountain top stages (076a165b2), warmed. Judges found the stone tithe barn grey
against the blue-grey roofs, without the old lit red doors, and the tiered fountain a cold white-marble catalogue basin
with cyan water on the ochre square. Same method and code as tracks/g8l-85/top85.py (imported, its globals swapped):
image 1 the shipped mythic (G8L-85's painting, so the plot and the new shape stay), image 2 the shipped legendary;
this task's own ledger, cap and work folder. Only the prompt differs (COMMON + BRIEF + TAIL below).

    python3 -I top95.py paint <barn|fountain> <c>
    python3 -I top95.py cut <building> <c>
    python3 -I top95.py apply <building> <c>
"""
import importlib.util, json, pathlib, sys

HERE = pathlib.Path(__file__).resolve().parent
_spec = importlib.util.spec_from_file_location("top85", HERE.parent / "g8l-85" / "top85.py")
T = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(T)
oai = T.oai
oai.SESSION = "g8l-95"
oai.LEDGER = HERE / "ledger.jsonl"
oai.PROV = HERE / "provenance.json"
oai.CAP = 0.80  # spent + one reservation (0.66 $ for about 0.06 $ real): three calls passed run in parallel, the fourth was refused
T.BUDGET = 0.80
T.WORK = pathlib.Path.home() / ".cache/bati-art-loop/iso/g8l-95"

T.COMMON = (
    "Image 1 shows {what} of an isometric dark-fantasy village game at its TOP rank, alone on flat magenta. Image 2 is "
    "the same building one rank lower, which stays as it is. Repaint image 1 keeping {keep}, its ground "
    "plot, its front corner, the same camera, angle and scale, centred where it is; change its materials and colours "
    "as described below so it reads warm and proud, clearly a step above image 2. Keep it low and broad: {low}. Paint "
    "in the hand of image 2: hand painted and inked like a Belgian comic, nothing vector, nothing 3D-rendered, thin "
    "broken dark-brown ink lines, painted light from the upper left, warm earthy palette. Aucun animal ni emblème, "
    "tissu uni: no crest, no emblem, no heraldry, no animal, no bird, no weathercock, no figure, no statue, no carved "
    "sign or symbol anywhere, plain cloth only. ")
T.BRIEF = {
    "barn": dict(
        what="the village barn", name="barn", keep="its building shape",
        low="its highest point stays in the lower three fifths of the panel",
        brief=(
            "Keep image 1's great stone tithe barn: the long hall with stepped buttresses and quoins, the small "
            "louvre turret on the ridge, the lean-to wings, the outside stair, the hay wain, bales and sacks. Its walls "
            "become warm honey-coloured sandstone, golden ochre in the sun with warm brown shade. Its roof becomes "
            "warm red-brown clay tiles, rusty terracotta, with copper ridge rolls; no grey or blue slate. The great "
            "double doors on the long side are painted deep barn red with black iron strap hinges, thrown open on a "
            "warm orange glow of lamplight and golden hay inside, the doorway lit from within. Small gold accents: "
            "gilded hinge tips, a gilt finial on the louvre turret, brass lanterns glowing on iron brackets. The "
            "gable over the doors stays plain oak boarding with a small round loft hatch. No banners, no hangings.")),
    "fountain": dict(
        what="the village fountain", name="fountain", keep="its tiered height (its shape changes as described below)",
        low="its highest point, the top jet included, stays in the lower half of the panel",
        brief=(
            "A tiered summit fountain of its own shape: a broad square stepped basin of rough-hewn golden-ochre "
            "sandstone, the same warm ochre as a village square, hand-cut blocks with chisel marks and chipped "
            "edges, built up in three stacked square stone tiers, each smaller and higher, like a stepped stone "
            "cistern; heavy bronze spouts, plain open pipes with a green-brown patina, jut from each tier and pour "
            "thick arcs of water into the tier below, a jet bubbling from the top block. The water is warm "
            "green-amber, like a sunlit pond, with warm golden highlights and white foam; no cyan, no bright blue, "
            "no turquoise. No white marble, no polished stone, no round classical bowls, no column. Thin bronze "
            "bands as the only metal accent. No statue, no figure, no animal, no head, no face, no mask at any "
            "spout.")),
}


def apply(b: str, c: int) -> None:
    T.apply(b, c)
    p = T.B / b / "provenance.json"
    prov = json.loads(p.read_text())
    k = f"content/village/buildings/{b}/{T.STAGE}"
    j = prov[f"{k}.jour.webp"]
    j["derived_from"] = (f"~/.cache/bati-art-loop/iso/g8l-95/top_{b}_c{c}.png (image 1: G8L-85's shipped mythic on "
                         f"magenta, image 2 the shipped legendary)")
    j["how"] = ("G8L-95: G8L-85's top stage retaken warm ("
                + {"barn": "its shape kept, repainted in honey sandstone, red-brown tiles, red doors lit from within, gold accents",
                   "fountain": "its tiered height kept, a new shape: rough-hewn golden-ochre stepped tiers, bronze spouts, warm water"}[b]
                + ") by docs/architecture/engine/g8-look/tracks/g8l-95/top95.py (prompt in COMMON + BRIEF + TAIL, "
                "cut and placement by g8l-85/top85.py), keyed, scaled to at most MAX_W and MAX_H, its front corner "
                "on the stage anchor, WebP q90.")
    n = prov[f"{k}.nuit.webp"]
    n.update({kk: v for kk, v in j.items() if kk != "how"})
    n["how"] = n["how"].replace("G8L-85: rebuilt from the new day.", "G8L-95: rebuilt from the new day.")
    sys.path[:0] = [str(T.ROOT / "scripts" / "bld")]
    from integrate import ecrire_json
    ecrire_json(p, dict(sorted(prov.items())))


if __name__ == "__main__":
    cmd, b, *rest = sys.argv[1:]
    {"paint": lambda: T.paint(b, int(rest[0])), "cut": lambda: T.cut(b, int(rest[0])),
     "apply": lambda: apply(b, int(rest[0])), "prompt": lambda: print(T.prompt(b))}[cmd]()
