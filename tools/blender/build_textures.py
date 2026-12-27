# Ground textures (original, numpy-generated) written as WebP for the Three.js world:
# asphalt (colour + normal), sidewalk slabs, curb concrete, lawn grass, leaf litter decal.
import bpy, os, sys
sys.path.insert(0, os.path.dirname(__file__))
from common import *
import numpy as np

OUT = out_dir()

def save(name, rgba, srgb=True):
    img = make_image(name, rgba, srgb)
    img.filepath_raw = os.path.join(OUT, name + ".webp")
    img.file_format = "WEBP"
    sc = bpy.context.scene; sc.render.image_settings.file_format = "WEBP"; sc.render.image_settings.quality = 86
    img.save_render(img.filepath_raw, scene=sc)
    print("[tex]", name, os.path.getsize(img.filepath_raw) // 1024, "KB")

reset()
S = 1024
yy, xx = np.mgrid[0:S, 0:S].astype(np.float32)

# Asphalt: dark aggregate, tar-sealed cracks, patches and oil staining. 1 tile = 4 m.
agg = fbm(S, S, 3, 128, 1)
large = fbm(S, S, 4, 3, 2)
stain = np.clip((fbm(S, S, 4, 2, 3) - 0.55) * 4, 0, 1)
crack = np.zeros((S, S), np.float32)
r = np.random.default_rng(9)
for _ in range(7):
    x, y = r.uniform(0, S, 2); a = r.uniform(0, np.pi * 2)
    for _ in range(260):
        a += r.normal(0, 0.25); x = (x + np.cos(a) * 2) % S; y = (y + np.sin(a) * 2) % S
        crack[int(y) - 1:int(y) + 2, int(x) - 1:int(x) + 2] = 1
patch = (fbm(S, S, 2, 2, 8) > 0.7).astype(np.float32)
v = 0.16 + agg * 0.10 + large * 0.05 - stain * 0.06 - crack * 0.08 - patch * 0.03
asp = np.stack([v, v * 1.01, v * 1.05], 2)
save("asphalt", to_rgba(asp))
save("asphalt_n", height_to_normal(agg * 0.6 - crack * 1.2 + large * 0.3, 3), srgb=False)

# Sidewalk: 1.5 m slabs with tooled joints and broom finish. 1 tile = 3 m (2x2 slabs).
slab = ((xx % (S / 2)) < 6) | ((yy % (S / 2)) < 6)
broom = np.sin(yy / S * 400 + fbm(S, S, 2, 32, 4) * 3) * 0.02
sv = 0.50 + fbm(S, S, 5, 6, 5) * 0.12 + broom - slab * 0.18 - stain * 0.05
save("sidewalk", to_rgba(np.stack([sv, sv * 0.99, sv * 0.96], 2)))
save("sidewalk_n", height_to_normal(1 - slab.astype(np.float32) + broom * 4, 3), srgb=False)

# Curb concrete (smoother, slightly lighter).
cv = 0.58 + fbm(512, 512, 4, 8, 6) * 0.1
save("curb", to_rgba(np.repeat(cv[..., None], 3, 2)))

# Lawn: blades as streaks over patchy colour, autumn browning. 1 tile = 4 m.
blades = fbm(S, S, 2, 200, 10)
patchy = fbm(S, S, 4, 4, 11)
brown = np.clip((fbm(S, S, 4, 3, 12) - 0.5) * 3, 0, 1)
g = colorize(blades * 0.6 + patchy * 0.4, rgb(0x1c2d14), rgb(0x3f5a26))
g = g * (1 - brown[..., None] * 0.5) + rgb(0x5a4a26) * brown[..., None] * 0.5
save("grass", to_rgba(g))
save("grass_n", height_to_normal(blades, 2), srgb=False)

# Fallen leaves decal (alpha) for gutters and lawns.
img = np.zeros((512, 512, 4), np.float32)
r = np.random.default_rng(4)
yy2, xx2 = np.mgrid[0:512, 0:512].astype(np.float32)
pal = [rgb(0xb4501c), rgb(0xd08a2e), rgb(0x7d2a14), rgb(0x9a6a2a)]
for _ in range(160):
    cx, cy = r.uniform(0, 512, 2); a = r.uniform(0, np.pi); L = r.uniform(7, 14)
    dx, dy = xx2 - cx, yy2 - cy
    u = dx * np.cos(a) + dy * np.sin(a); w = -dx * np.sin(a) + dy * np.cos(a)
    m = (u / L) ** 2 + (w / (L * 0.5)) ** 2 < 1
    img[m, :3] = pal[r.integers(4)] * r.uniform(0.7, 1.1); img[m, 3] = 1
save("leaf_litter", img)
