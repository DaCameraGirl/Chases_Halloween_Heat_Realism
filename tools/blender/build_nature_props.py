# Trees, hedges and street furniture for Chase's Halloween Heat (one shared-texture GLB).
# Leaf/needle cards use an alpha texture; the game sets alphaTest on materials named Leaves*.
# Node names are the keys the game uses: tree_oak, tree_bare, tree_pine, hedge, lamp, hydrant,
# mailbox, trashcan, bench, fence, stop_sign, headstone_round, headstone_cross, utility_pole.
import bpy, bmesh, math, os, sys
sys.path.insert(0, os.path.dirname(__file__))
from common import *
import numpy as np
from mathutils import Vector, Matrix, Euler

OUT = out_dir()
rng = np.random.default_rng(2026)

def leaf_texture(name, palette, n=90, needle=False, S=512):
    img = np.zeros((S, S, 4), np.float32)
    yy, xx = np.mgrid[0:S, 0:S].astype(np.float32)
    r = np.random.default_rng(len(name) * 31)
    for i in range(n):
        cx, cy = r.uniform(40, S - 40, 2); ang = r.uniform(0, np.pi)
        L = r.uniform(26, 48) if not needle else r.uniform(60, 120); W = L * (0.45 if not needle else 0.05)
        dx, dy = xx - cx, yy - cy
        u = dx * np.cos(ang) + dy * np.sin(ang); v = -dx * np.sin(ang) + dy * np.cos(ang)
        m = (u / L) ** 2 + (v / W) ** 2 < 1
        if not needle:  # lobed oak-ish edge and a central vein
            m &= (np.abs(v) / W) < 0.75 + 0.25 * np.cos(u / L * 9)
        c = np.array(palette[r.integers(len(palette))], np.float32) * r.uniform(0.75, 1.15)
        shade = 0.8 + 0.2 * (u / L)
        vein = (np.abs(v) < 1.2) & (np.abs(u) < L * 0.9) & (not needle)
        col = np.clip(c[None, None, :] * shade[..., None], 0, 1)
        col = np.where(vein[..., None], col * 0.6, col)
        img[m, :3] = col[m]; img[m, 3] = 1.0
    return make_image(name, img)

def textures():
    T = {}
    T["leaves_autumn"] = leaf_texture("leaves_autumn", [rgb(0xc8571b), rgb(0xd9862a), rgb(0x9b2d17), rgb(0xe0b23a), rgb(0x6f3b17)])
    T["leaves_hedge"] = leaf_texture("leaves_hedge", [rgb(0x24411f), rgb(0x2f5426), rgb(0x1c3318)], 140)
    T["needles"] = leaf_texture("needles", [rgb(0x1d3a24), rgb(0x24452b), rgb(0x16301d)], 260, needle=True)
    S = 256; n = fbm(S, S, 5, 4, 41)
    ridges = (np.sin(np.arange(S)[None, :] / S * np.pi * 24 + fbm(S, S, 3, 8, 3) * 6) * 0.5 + 0.5)
    bark = colorize((ridges * 0.6 + n * 0.4).astype(np.float32), rgb(0x1e1611), rgb(0x55463a))
    T["bark"] = make_image("bark", to_rgba(bark.astype(np.float32)))
    T["bark_n"] = make_image("bark_n", height_to_normal(ridges, 4), srgb=False)
    st = fbm(S, S, 5, 6, 77)
    stone = colorize(st, rgb(0x5d5f60), rgb(0x9a9b97))
    moss = (fbm(S, S, 4, 5, 9) > 0.62)[..., None] * (np.arange(S)[:, None, None] / S > 0.5)
    stone = np.where(moss, rgb(0x3e4a2a), stone)
    T["stone"] = make_image("stone", to_rgba(stone.astype(np.float32)))
    w = fbm(S, S, 4, 10, 5); grain = (np.sin(np.arange(S)[:, None] / S * 80 + w * 8) * 0.5 + 0.5)
    T["wood"] = make_image("wood", to_rgba(colorize((grain * 0.5 + w * 0.5).astype(np.float32), rgb(0x4a321f), rgb(0x7a5636))))
    oct_ = np.ones((S, S, 3), np.float32) * rgb(0xb3121b)
    yy, xx = np.mgrid[0:S, 0:S] / S - 0.5
    edge = np.maximum(np.maximum(np.abs(xx), np.abs(yy)), (np.abs(xx) + np.abs(yy)) / 1.414)
    oct_[(edge > 0.44) & (edge < 0.47)] = 1.0
    T["stop"] = make_image("stop_face", to_rgba(oct_))
    return T

def materials(T):
    M = {}
    M["bark"] = mat("Bark", (1, 1, 1), 0.95, 0.0, image=T["bark"], normal_image=T["bark_n"], normal_strength=1.0)
    M["leaves"] = mat("LeavesAutumn", (1, 1, 1), 0.8, 0.0, image=T["leaves_autumn"], alpha="image")
    M["hedge"] = mat("LeavesHedge", (1, 1, 1), 0.85, 0.0, image=T["leaves_hedge"], alpha="image")
    M["needles"] = mat("LeavesPine", (1, 1, 1), 0.85, 0.0, image=T["needles"], alpha="image")
    M["iron"] = mat("CastIron", (0.05, 0.055, 0.06), 0.45, 0.8)
    M["lantern"] = mat("LanternGlass", (1.0, 0.8, 0.5), 0.15, 0.0, emissive=(1.0, 0.62, 0.3), emit_strength=6.0)
    M["hydrant"] = mat("HydrantPaint", (0.72, 0.1, 0.06), 0.45, 0.2)
    M["chrome"] = mat("Chrome", (0.8, 0.8, 0.82), 0.2, 1.0)
    M["mailbox"] = mat("MailboxPaint", (0.08, 0.1, 0.12), 0.4, 0.5)
    M["flag"] = mat("MailFlag", (0.8, 0.1, 0.08), 0.5, 0.0)
    M["bin"] = mat("BinMetal", (0.32, 0.34, 0.33), 0.5, 0.8)
    M["wood"] = mat("Wood", (1, 1, 1), 0.85, 0.0, image=T["wood"])
    M["picket"] = mat("PicketPaint", (0.86, 0.85, 0.8), 0.7, 0.0)
    M["stone"] = mat("Stone", (1, 1, 1), 0.95, 0.0, image=T["stone"])
    M["stop"] = mat("StopFace", (1, 1, 1), 0.4, 0.0, image=T["stop"])
    M["sign_back"] = mat("SignBack", (0.6, 0.62, 0.64), 0.4, 0.8)
    M["ceramic"] = mat("Insulator", (0.6, 0.65, 0.6), 0.2, 0.0)
    return M

def tapered(name, r0, r1, length, mat_, segs=8, rings=4, bend=0.0, seed=0):
    """Tapered, slightly bent branch along +Z, origin at its base."""
    bm = bmesh.new(); r = np.random.default_rng(seed)
    prev = None; off = Vector((0, 0, 0)); bendv = Vector((r.uniform(-1, 1), r.uniform(-1, 1), 0)) * bend
    for i in range(rings + 1):
        t = i / rings; rad = r0 + (r1 - r0) * t
        c = Vector((0, 0, length * t)) + bendv * (t * t)
        ring = [bm.verts.new(c + Vector((math.cos(a) * rad, math.sin(a) * rad, 0))) for a in np.linspace(0, 2 * np.pi, segs, endpoint=False)]
        if prev:
            for j in range(segs):
                bm.faces.new((prev[j], prev[(j + 1) % segs], ring[(j + 1) % segs], ring[j]))
        prev = ring
    bm.faces.new(list(reversed(prev)))
    ob = obj_from_bm(name, bm, mat_)
    uv_cube(ob, 1.0); smooth(ob, 80)
    tip = Vector((0, 0, length)) + bendv
    return ob, tip

def place(ob, base, direction):
    q = Vector((0, 0, 1)).rotation_difference(direction.normalized())
    ob.rotation_mode = "QUATERNION"; ob.rotation_quaternion = q; ob.location = base
    return q

def card_cluster(parts, M, centre, size, n=3):
    for k in range(n):
        bm = bmesh.new()
        s = size / 2
        vs = [bm.verts.new(v) for v in ((-s, 0, -s), (s, 0, -s), (s, 0, s), (-s, 0, s))]
        f = bm.faces.new(vs)
        uv = bm.loops.layers.uv.new("UVMap")
        for l, (u, v) in zip(f.loops, ((0, 0), (1, 0), (1, 1), (0, 1))): l[uv].uv = (u, v)
        ob = obj_from_bm("cards", bm, M)
        ob.rotation_euler = (rng.uniform(-0.5, 0.5), rng.uniform(-0.4, 0.4), k * math.pi / n + rng.uniform(0, 0.5))
        ob.location = centre; parts.append(ob)

def tree(kind, M):
    parts = []
    if kind == "pine":
        tr, _ = tapered("trunk", 0.22, 0.05, 7.5, M["bark"], 8, 3, 0.1, 4); parts.append(tr)
        for i, z in enumerate(np.linspace(1.4, 7.0, 7)):
            rad = 2.3 * (1 - (z - 1.4) / 6.4) + 0.4
            for a in np.linspace(0, 2 * np.pi, 7 + (6 - i), endpoint=False):
                a += rng.uniform(0, 0.4)
                bm = bmesh.new(); L = rad
                vs = [bm.verts.new(v) for v in ((-0.45, 0, 0), (0.45, 0, 0), (0.3, L, -L * 0.45), (-0.3, L, -L * 0.45))]
                f = bm.faces.new(vs); uv = bm.loops.layers.uv.new("UVMap")
                for l, (u, v) in zip(f.loops, ((0, 0), (1, 0), (1, 1), (0, 1))): l[uv].uv = (u, v)
                ob = obj_from_bm("bough", bm, M["needles"]); ob.rotation_euler = (0, 0, a); ob.location = (0, 0, z); parts.append(ob)
        return parts
    trunk_len = 3.2 if kind == "oak" else 3.6
    tr, top = tapered("trunk", 0.32, 0.18, trunk_len, M["bark"], 10, 4, 0.25, 7); parts.append(tr)
    # Root flare.
    for a in np.linspace(0, 2 * np.pi, 5, endpoint=False):
        rt, _ = tapered("root", 0.14, 0.03, 0.9, M["bark"], 6, 2, 0.0, int(a * 10))
        place(rt, Vector((0, 0, 0.25)), Vector((math.cos(a), math.sin(a), -0.35))); parts.append(rt)
    ends = []
    def grow(base, d, length, radius, depth, seed):
        b, tip = tapered("branch", radius, radius * 0.55, length, M["bark"], 6, 3, length * 0.12, seed)
        q = place(b, base, d); parts.append(b)
        end = base + q @ tip
        if depth == 0:
            ends.append(end); return
        for k in range(2 if kind == "oak" else 3):
            nd = (q @ Vector((rng.uniform(-0.9, 0.9), rng.uniform(-0.9, 0.9), 1.0))).normalized()
            if kind == "bare": nd = (nd + Vector((0, 0, -0.15))).normalized()
            grow(end, nd, length * rng.uniform(0.55, 0.75), radius * 0.6, depth - 1, seed * 3 + k)
    for i, a in enumerate(np.linspace(0, 2 * np.pi, 5, endpoint=False)):
        d = Vector((math.cos(a + rng.uniform(0, 0.6)), math.sin(a + rng.uniform(0, 0.6)), rng.uniform(0.6, 1.3)))
        grow(top + Vector((0, 0, -0.4 - i * 0.15)), d, 2.0 if kind == "oak" else 2.4, 0.16, 2, i + 1)
    if kind == "oak":
        for e in ends:
            card_cluster(parts, M["leaves"], e + Vector((0, 0, 0.2)), rng.uniform(1.6, 2.2), 3)
        for _ in range(18):  # fill the crown interior
            v = Vector((rng.uniform(-2.2, 2.2), rng.uniform(-2.2, 2.2), rng.uniform(0, 1.8)))
            card_cluster(parts, M["leaves"], top + v + Vector((0, 0, 1.2)), 2.0, 2)
    return parts

def hedge(M):
    parts = [box("hedge_core", (2.0, 0.8, 0.9), (0, 0, 0.45), mat("HedgeCore", (0.07, 0.13, 0.06), 1.0, 0.0), 0.2, 3)]
    for _ in range(22):
        card_cluster(parts, M["hedge"], Vector((rng.uniform(-0.95, 0.95), rng.uniform(-0.4, 0.4), rng.uniform(0.3, 0.95))), 0.8, 2)
    return parts

def lamp(M):
    p = []
    p.append(cylinder("base", 0.3, 0.5, (0, 0, 0.25), M["iron"], 8, bevel=0.03))
    p.append(cylinder("plinth", 0.22, 0.4, (0, 0, 0.65), M["iron"], 16, bevel=0.03))
    for k in range(8):  # fluting
        a = k * math.pi / 4
        p.append(box("flute", (0.04, 0.04, 2.6), (math.cos(a) * 0.12, math.sin(a) * 0.12, 2.1), M["iron"]))
    sh, _ = tapered("shaft", 0.12, 0.07, 3.9, M["iron"], 12, 2); sh.location = (0, 0, 0.8); p.append(sh)
    p.append(cylinder("collar", 0.11, 0.12, (0, 0, 3.4), M["iron"], 12, bevel=0.02))
    arm = box("arm", (1.0, 0.07, 0.07), (0.45, 0, 4.65), M["iron"]); p.append(arm)
    scroll = cylinder("scroll", 0.2, 0.05, (0.35, 0, 4.42), M["iron"], 16, rot=(math.radians(90), 0, 0)); p.append(scroll)
    p.append(box("hanger", (0.05, 0.05, 0.22), (0.9, 0, 4.55), M["iron"]))
    p.append(cylinder("cap", 0.3, 0.12, (0.9, 0, 4.47), M["iron"], 6, bevel=0.02))
    p.append(cylinder("roof", 0.05, 0.2, (0.9, 0, 4.6), M["iron"], 6))
    p.append(cylinder("glass", 0.2, 0.5, (0.9, 0, 4.15), M["lantern"], 6))
    for k in range(6):
        a = k * math.pi / 3 + math.pi / 6
        p.append(box("frame", (0.025, 0.025, 0.52), (0.9 + math.cos(a) * 0.2, math.sin(a) * 0.2, 4.15), M["iron"]))
    p.append(cylinder("bottom", 0.16, 0.08, (0.9, 0, 3.87), M["iron"], 6))
    return p

def hydrant(M):
    p = [cylinder("body", 0.14, 0.6, (0, 0, 0.35), M["hydrant"], 16, bevel=0.02),
         cylinder("flange", 0.19, 0.06, (0, 0, 0.06), M["hydrant"], 16),
         cylinder("bonnet", 0.16, 0.1, (0, 0, 0.7), M["hydrant"], 16, bevel=0.03),
         cylinder("nut", 0.04, 0.08, (0, 0, 0.79), M["chrome"], 5)]
    for s in (-1, 1):
        p.append(cylinder("nozzle", 0.06, 0.16, (s * 0.18, 0, 0.45), M["hydrant"], 12, rot=(0, math.radians(90), 0)))
        p.append(cylinder("cap", 0.07, 0.04, (s * 0.27, 0, 0.45), M["chrome"], 12, rot=(0, math.radians(90), 0)))
    p.append(cylinder("pumper", 0.08, 0.16, (0, -0.2, 0.42), M["hydrant"], 12, rot=(math.radians(90), 0, 0)))
    return p

def mailbox(M):
    p = [box("post", (0.1, 0.1, 1.05), (0, 0, 0.52), M["wood"]), box("arm", (0.08, 0.5, 0.08), (0, 0, 1.08), M["wood"])]
    body = box("box", (0.24, 0.48, 0.2), (0, 0, 1.22), M["mailbox"], 0.0); p.append(body)
    p.append(cylinder("lid", 0.12, 0.48, (0, 0, 1.32), M["mailbox"], 16, rot=(math.radians(90), 0, 0)))
    p.append(box("flag", (0.02, 0.16, 0.08), (0.14, 0.08, 1.38), M["flag"]))
    return p

def trashcan(M):
    p = [cylinder("can", 0.28, 0.85, (0, 0, 0.43), M["bin"], 20, bevel=0.01)]
    for z in (0.2, 0.45, 0.7):
        p.append(cylinder("rib", 0.29, 0.03, (0, 0, z), M["bin"], 20))
    p.append(cylinder("lid", 0.31, 0.06, (0, 0, 0.88), M["bin"], 20, bevel=0.02))
    p.append(box("handle", (0.2, 0.03, 0.05), (0, 0, 0.94), M["bin"]))
    return p

def bench(M):
    p = []
    for k in range(4):
        p.append(box("slat", (1.8, 0.09, 0.04), (0, -0.2 + k * 0.11, 0.46), M["wood"], 0.01))
    for k in range(3):
        sl = box("back", (1.8, 0.09, 0.04), (0, 0.22, 0.62 + k * 0.12), M["wood"], 0.01); sl.rotation_euler = (math.radians(75), 0, 0); p.append(sl)
    for s in (-1, 1):
        p.append(box("leg", (0.06, 0.5, 0.06), (s * 0.8, 0, 0.44), M["iron"]))
        p.append(box("legf", (0.06, 0.06, 0.46), (s * 0.8, -0.22, 0.23), M["iron"]))
        p.append(box("legb", (0.06, 0.06, 0.9), (s * 0.8, 0.25, 0.45), M["iron"]))
    return p

def fence(M):
    p = [box("rail_t", (2.0, 0.04, 0.08), (0, 0.03, 0.75), M["picket"]), box("rail_b", (2.0, 0.04, 0.08), (0, 0.03, 0.3), M["picket"])]
    for k in range(11):
        x = -0.95 + k * 0.19
        p.append(box("picket", (0.09, 0.025, 0.95), (x, 0, 0.475), M["picket"]))
        tip = cylinder("tip", 0.064, 0.025, (x, 0, 0.98), M["picket"], 4, rot=(math.radians(90), 0, math.radians(45))); tip.scale = (1, 1, 1); p.append(tip)
    p.append(box("post", (0.11, 0.11, 1.05), (1.0, 0, 0.52), M["picket"], 0.01))
    return p

def stop_sign(M):
    p = [box("pole", (0.06, 0.06, 2.4), (0, 0, 1.2), M["sign_back"])]
    face = cylinder("face", 0.38, 0.02, (0, -0.04, 2.25), M["stop"], 8, rot=(math.radians(90), 0, math.radians(22.5)))
    # planar UVs for the face
    bpy.context.view_layer.objects.active = face
    uv_cube(face, 0.76); p.append(face)
    p.append(cylinder("back", 0.38, 0.02, (0, -0.02, 2.25), M["sign_back"], 8, rot=(math.radians(90), 0, math.radians(22.5))))
    return p

def headstone_round(M):
    p = [box("slab", (0.7, 0.16, 0.8), (0, 0, 0.4), M["stone"], 0.02)]
    p.append(cylinder("top", 0.35, 0.16, (0, 0, 0.8), M["stone"], 24, rot=(math.radians(90), 0, 0)))
    p.append(box("base", (0.86, 0.3, 0.12), (0, 0, 0.06), M["stone"], 0.02))
    return p

def headstone_cross(M):
    return [box("base", (0.6, 0.4, 0.3), (0, 0, 0.15), M["stone"], 0.03),
            box("upright", (0.16, 0.14, 1.2), (0, 0, 0.9), M["stone"], 0.02),
            box("bar", (0.62, 0.14, 0.16), (0, 0, 1.15), M["stone"], 0.02)]

def utility_pole(M):
    p = []
    pole, _ = tapered("pole", 0.16, 0.11, 8.5, M["wood"], 10, 2); p.append(pole)
    for z, L in ((7.9, 2.4), (7.2, 1.8)):
        p.append(box("crossarm", (L, 0.12, 0.12), (0, 0, z), M["wood"]))
        for x in np.linspace(-L / 2 + 0.15, L / 2 - 0.15, 3):
            p.append(cylinder("insulator", 0.05, 0.16, (x, 0, z + 0.14), M["ceramic"], 8))
    p.append(cylinder("transformer", 0.26, 0.8, (0, -0.32, 6.3), M["bin"], 16, bevel=0.02))
    return p

reset()
T = textures(); M = materials(T)
builders = {"tree_oak": lambda: tree("oak", M), "tree_bare": lambda: tree("bare", M), "tree_pine": lambda: tree("pine", M),
            "hedge": lambda: hedge(M), "lamp": lambda: lamp(M), "hydrant": lambda: hydrant(M), "mailbox": lambda: mailbox(M),
            "trashcan": lambda: trashcan(M), "bench": lambda: bench(M), "fence": lambda: fence(M), "stop_sign": lambda: stop_sign(M),
            "headstone_round": lambda: headstone_round(M), "headstone_cross": lambda: headstone_cross(M), "utility_pole": lambda: utility_pole(M)}
only = sys.argv[sys.argv.index("--") + 2:] if len(sys.argv) > sys.argv.index("--") + 2 else None
objs = []
for k, fn in builders.items():
    if only and k not in only: continue
    ob = join(fn(), k); objs.append(ob)
    print(f"[props] {k}: {tri_count([ob])} tris")
path = os.path.join(OUT, "nature_props.glb")
export_glb(path, objs)
print(f"[props] total {tri_count(objs)} tris -> {os.path.getsize(path)//1024} KB")
