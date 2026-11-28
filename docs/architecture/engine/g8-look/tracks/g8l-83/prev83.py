# G8L-83: prev83.py IN.rgba OUT.jpg [scale]: a preview83 raster over a flat night blue, downscaled.
import struct, sys
from PIL import Image
b = open(sys.argv[1], "rb").read()
w, h = struct.unpack(">II", b[:8])
im = Image.frombytes("RGBA", (w, h), b[8:])
bg = Image.new("RGBA", (w, h), (24, 31, 44, 255))
bg.alpha_composite(im)
s = float(sys.argv[3]) if len(sys.argv) > 3 else 0.5
bg.convert("RGB").resize((int(w * s), int(h * s)), Image.LANCZOS).save(sys.argv[2], quality=88)
