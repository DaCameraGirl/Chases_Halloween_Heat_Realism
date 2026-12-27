# Buildings for Chase's Halloween Heat.
# One GLB per building in BUILDINGS (footprints match js/world.js so collision, interiors and
# mission zones are unchanged). Front faces glTF +Z (Blender -Y). Enterable shops keep an open
# storefront under a header and awning; houses get doors, porches, chimneys and lit windows.
# Materials named Siding/Brick are tinted per building in-game.
import bpy, bmesh, math, os, sys, json
sys.path.insert(0, os.path.dirname(__file__))
from common import *
import numpy as np

OUT = out_dir()
WALL = 0.32

BUILDINGS = [
    # id,           w,   d,   h,   style,    enterable, wall material
    ("safehouse",    8.0, 7.0, 4.2, "shop",   True,  "siding"),
    ("candy_forge",  8.0, 7.0, 4.4, "shop",   True,  "brick"),
    ("hearse_garage",8.4, 6.4, 4.2, "garage", True,  "brick"),
    ("hex_market",   7.6, 6.8, 4.3, "shop",   True,  "siding"),
    ("candy_mutation",8.2,7.2, 4.5, "shop",   True,  "siding"),
    ("house_a",      7.2, 6.1, 4.0, "house2", False, "siding"),
    ("house_b",      6.8, 6.0, 3.8, "ranch",  False, "siding"),
    ("house_c",      7.0, 6.4, 4.0, "house2", False, "brick"),
    ("house_d",      6.4, 5.8, 3.6, "ranch",  False, "siding"),
]

def textures():
    T = {}
    S = 512
    n = fbm(S, S, 5, 6, 11)
    # Clapboard siding: 8 boards per 2 m, with shadow lines, grain and weathering (white, tinted in-game).
    yy = np.arange(S)[:, None] / S * 8
    board = np.repeat(yy - np.floor(yy), S, axis=1)
    shade = 0.80 + 0.2 * board - (board < 0.08) * 0.35
    grain = fbm(S, S, 3, 32, 5) * 0.08
    v = np.clip(shade + grain - n * 0.12, 0, 1)
    T["siding"] = make_image("siding", to_rgba(np.repeat(v[..., None], 3, 2) * 0.92))
    T["siding_n"] = make_image("siding_n", height_to_normal(board + (board < 0.08) * -0.6, 6), srgb=False)
    # Brick: running bond, 2 m tile, per-brick colour variation, mortar.
    rows = 30; cols = 8
    yy, xx = np.mgrid[0:S, 0:S].astype(np.float32)
    ry = yy / S * rows; r = np.floor(ry)
    rx = xx / S * cols + (r % 2) * 0.5; c = np.floor(rx)
    fy = ry - r; fx = rx - c
    mortar = (fy < 0.12) | (fx < 0.04)
    rnd = np.random.default_rng(7).random((rows + 1, cols + 2))
    bv = rnd[r.astype(int) % (rows + 1), c.astype(int) % (cols + 2)]
    base = colorize(bv.astype(np.float32), rgb(0x8c3b2b), rgb(0x5e2a22)) * (0.85 + 0.3 * n[..., None])
    col = np.where(mortar[..., None], rgb(0x8d8a82) * (0.8 + 0.2 * n[..., None]), base)
    T["brick"] = make_image("brick", to_rgba(col.astype(np.float32)))
    T["brick_n"] = make_image("brick_n", height_to_normal((~mortar).astype(np.float32) + n * 0.3, 4), srgb=False)
    # Asphalt shingles: staggered tabs with granule noise.
    ry = yy / S * 12; r = np.floor(ry); fy = ry - r
    rx = xx / S * 6 + (r % 2) * 0.5; fx = rx - np.floor(rx)
    tab = (fx > 0.03) & (fy > 0.1)
    tone = np.random.default_rng(3).random((13, 8))[r.astype(int) % 13, np.floor(rx).astype(int) % 8]
    g = fbm(S, S, 2, 96, 9)
    shv = (0.13 + 0.06 * tone + 0.08 * g) * np.where(tab, 1.0, 0.45) * (0.75 + 0.5 * fy)
    T["shingle"] = make_image("shingle", to_rgba(np.stack([shv * 1.05, shv, shv * 1.08], 2).astype(np.float32)))
    T["shingle_n"] = make_image("shingle_n", height_to_normal(fy * tab, 5), srgb=False)
    # Painted wood trim.
    tv = 0.88 + fbm(256, 256, 3, 16, 2) * 0.1
    T["trim"] = make_image("trim", to_rgba(np.repeat(tv[..., None], 3, 2)))
    # Wood floor planks.
    ry = yy / S * 10; r = np.floor(ry)
    plank = np.random.default_rng(5).random(12)[r.astype(int) % 12]
    wood = colorize((fbm(S, S, 4, 12, 4) * 0.6 + plank[..., None][..., 0] * 0.4).astype(np.float32), rgb(0x5a3a22), rgb(0x8a5d36))
    wood = wood * np.where(((ry - r) < 0.04)[..., None], 0.5, 1.0)
    T["floor"] = make_image("floor", to_rgba(wood.astype(np.float32)))
    # Interior wallpaper: damask-ish stripes with wainscot.
    st = (np.sin(xx / S * 2 * np.pi * 10) * 0.5 + 0.5) ** 4
    wp = colorize(st.astype(np.float32), rgb(0x3a2b3b), rgb(0x5a3f52)) * (0.9 + 0.15 * n[..., None])
    T["wallpaper"] = make_image("wallpaper", to_rgba(wp.astype(np.float32)))
    # Concrete foundation.
    cv = 0.42 + n * 0.18 + fbm(S, S, 2, 64, 13) * 0.05
    T["concrete"] = make_image("concrete", to_rgba(np.repeat(cv[..., None], 3, 2)))
    # Lit window: warm interior glow with curtain silhouettes and gradient.
    wh, ww = 128, 128
    yy2, xx2 = np.mgrid[0:wh, 0:ww] / wh
    glow = 0.65 + 0.35 * (1 - yy2)
    curtain = ((xx2 < 0.18) | (xx2 > 0.82)) * (0.55 + 0.1 * np.sin(xx2 * 80))
    lit = np.stack([glow, glow * 0.72, glow * 0.38], 2) * (1 - curtain[..., None] * 0.6)
    T["win_lit"] = make_image("win_lit", to_rgba(lit.astype(np.float32)))
    dark = np.stack([0.05 + 0.05 * (1 - yy2), 0.06 + 0.06 * (1 - yy2), 0.09 + 0.08 * (1 - yy2)], 2)
    T["win_dark"] = make_image("win_dark", to_rgba(dark.astype(np.float32)))
    # Panelled door and garage door.
    dh, dw = 256, 128
    yy3, xx3 = np.mgrid[0:dh, 0:dw] / np.array([dh, dw])[:, None, None]
    panel = ((np.abs(xx3 - 0.3) < 0.14) | (np.abs(xx3 - 0.7) < 0.14)) & (((yy3 > 0.08) & (yy3 < 0.45)) | ((yy3 > 0.55) & (yy3 < 0.92)))
    door = colorize(panel.astype(np.float32), rgb(0x4a1f1a), rgb(0x3a1712)) * (0.9 + 0.1 * fbm(dw, dh, 3, 8, 1)[..., None][: dh, : dw] if False else 1)
    T["door"] = make_image("door", to_rgba(door.astype(np.float32)))
    gy = (np.arange(256)[:, None] / 256 * 4) % 1
    gd = np.ones((256, 256)) * 0.75 - (gy < 0.05) * 0.4 + (((np.arange(256)[None, :] / 256 * 4) % 1 < 0.04) & (gy > 0.1)) * -0.15
    T["garage"] = make_image("garage", to_rgba(np.repeat(gd[..., None], 3, 2).astype(np.float32)))
    st = ((np.arange(256)[None, :] // 32) % 2).astype(np.float32) * np.ones((128, 1))
    aw = colorize(st, rgb(0xe8dcc0), rgb(0x7a1d24)) * (0.85 + 0.15 * fbm(256, 128, 3, 8, 21)[..., None])
    aw[100:] *= 0.8
    T["awning"] = make_image("awning", to_rgba(aw.astype(np.float32)))
    return T

def materials(T):
    M = {}
    M["siding"] = mat("Siding", (1, 1, 1), 0.85, 0.0, image=T["siding"], normal_image=T["siding_n"], normal_strength=0.8)
    M["brick"] = mat("Brick", (1, 1, 1), 0.9, 0.0, image=T["brick"], normal_image=T["brick_n"], normal_strength=0.9)
    M["shingle"] = mat("Shingle", (1, 1, 1), 0.95, 0.0, image=T["shingle"], normal_image=T["shingle_n"])
    M["trim"] = mat("Trim", (1, 1, 1), 0.6, 0.0, image=T["trim"])
    M["floor"] = mat("WoodFloor", (1, 1, 1), 0.55, 0.0, image=T["floor"])
    M["wallpaper"] = mat("Wallpaper", (1, 1, 1), 0.85, 0.0, image=T["wallpaper"])
    M["concrete"] = mat("Concrete", (1, 1, 1), 0.95, 0.0, image=T["concrete"])
    M["win_lit"] = mat("WindowLit", (1, 1, 1), 0.1, 0.0, image=T["win_lit"], emissive=(1.0, 0.72, 0.38), emit_strength=1.6)
    M["win_dark"] = mat("WindowDark", (1, 1, 1), 0.08, 0.3, image=T["win_dark"])
    M["door"] = mat("Door", (1, 1, 1), 0.6, 0.0, image=T["door"])
    M["garage"] = mat("GarageDoor", (0.75, 0.76, 0.78), 0.5, 0.2, image=T["garage"])
    M["metal"] = mat("Gutter", (0.55, 0.56, 0.58), 0.4, 0.7)
    M["shutter"] = mat("Shutter", (0.08, 0.1, 0.12), 0.7, 0.0)
    M["awning"] = mat("Awning", (1, 1, 1), 0.85, 0.0, image=T["awning"])
    M["display"] = mat("Display", (1, 1, 1), 0.08, 0.2, image=T["win_lit"], emissive=(1.0, 0.7, 0.4), emit_strength=0.9)
    M["lamp"] = mat("PorchLamp", (1, 0.85, 0.5), 0.2, 0.0, emissive=(1.0, 0.75, 0.4), emit_strength=4.0)
    return M

def uvbox(ob, s=2.0):
    uv_cube(ob, s); return ob

def window(parts, M, cx, cz, face_y, w, h, lit, side_axis=False, outward=-1, shutters=True):
    """face_y: wall surface coordinate; side_axis True for walls normal to X."""
    def P(a, b, c):  # u along wall, v up, c = offset outward from the wall face
        off = c - d0
        return (d0 + off * outward, a, b) if side_axis else (a, d0 + off * outward, b)
    def S(a, b, c):
        return (c, a, b) if side_axis else (a, c, b)
    d0 = face_y
    parts.append(uvbox(box("win_frame", S(w + 0.16, h + 0.16, 0.08), P(cx, cz, d0 + 0.03), M["trim"], 0.01), 1))
    g = box("win_glass", S(w, h, 0.03), P(cx, cz, d0 + 0.06), M["win_lit"] if lit else M["win_dark"])
    uv_cube(g, max(w, h)); parts.append(g)
    parts.append(box("mullion_v", S(0.05, h, 0.03), P(cx, cz, d0 + 0.08), M["trim"]))
    parts.append(box("mullion_h", S(w, 0.05, 0.03), P(cx, cz + h * 0.1, d0 + 0.08), M["trim"]))
    parts.append(uvbox(box("sill", S(w + 0.3, 0.06, 0.16), P(cx, cz - h / 2 - 0.1, d0 + 0.07), M["trim"], 0.01), 1))
    parts.append(box("head", S(w + 0.3, 0.1, 0.1), P(cx, cz + h / 2 + 0.12, d0 + 0.05), M["trim"], 0.01))
    if shutters:
        for s in (-1, 1):
            parts.append(box("shutter", S(w * 0.42, h + 0.1, 0.04), P(cx + s * (w / 2 + w * 0.25 + 0.06), cz, d0 + 0.04), M["shutter"], 0.005))

def gable_roof(parts, M, w, d, h, pitch, over=0.45, along_x=True):
    """Two shingle slabs meeting at a ridge parallel to X, gable ends siding/brick-coloured."""
    run = d / 2 + over; rise = (d / 2) * pitch; L = math.hypot(run, rise * run / (d / 2))
    ang = math.atan2(rise, d / 2)
    for s in (-1, 1):
        slab = box("roof", (w + over * 2, math.hypot(d / 2 + over, (d / 2 + over) * math.tan(ang)), 0.12), (0, 0, 0), M["shingle"])
        slab.rotation_euler = (s * -ang, 0, 0)
        cy = s * (d / 2 + over) / 2; cz = h + rise - math.tan(ang) * (d / 2 + over) / 2 + 0.06
        slab.location = (0, cy, cz); uv_cube(slab, 2.0); parts.append(slab)
        fas = box("fascia", (w + over * 2 + 0.02, 0.05, 0.2), (0, s * (d / 2 + over - 0.01), h + rise - math.tan(ang) * (d / 2 + over) - 0.02), M["trim"])
        parts.append(fas)
        gut = cylinder("gutter", 0.06, w + over * 2, (0, s * (d / 2 + over + 0.04), h + rise - math.tan(ang) * (d / 2 + over) - 0.08), M["metal"], 10, rot=(0, math.radians(90), 0))
        parts.append(gut)
        for e in (-1, 1):
            parts.append(box("downspout", (0.07, 0.07, h), (e * (w / 2 + 0.05), s * (d / 2 + 0.06), h / 2), M["metal"]))
    parts.append(box("ridge", (w + over * 2 + 0.02, 0.24, 0.08), (0, 0, h + rise + 0.1), M["shingle"]))
    # Gable triangles.
    for e in (-1, 1):
        bm = bmesh.new()
        x = e * w / 2
        vs = [bm.verts.new((x, -d / 2, h)), bm.verts.new((x, d / 2, h)), bm.verts.new((x, 0, h + rise))]
        vs2 = [bm.verts.new((x - e * WALL, v.co.y, v.co.z)) for v in vs]
        bm.faces.new(vs if e > 0 else list(reversed(vs))); bm.faces.new(list(reversed(vs2)) if e > 0 else vs2)
        for i in range(3):
            a, b = i, (i + 1) % 3
            bm.faces.new((vs[a], vs[b], vs2[b], vs2[a]) if e > 0 else (vs[b], vs[a], vs2[a], vs2[b]))
        tri = obj_from_bm("gable", bm, M["wallmat"]); uv_cube(tri, 2.0); parts.append(tri)
        for s in (-1, 1):  # rake boards
            rb = box("rake", (0.06, math.hypot(d / 2 + over, rise * (d / 2 + over) / (d / 2)), 0.2), (e * (w / 2 + over), s * (d / 2 + over) / 2, h + rise - rise * (over / (d / 2)) / 2 - (rise / 2) + rise / 2 - math.tan(ang) * (d / 2 + over) / 2 + 0.02), M["trim"])
            rb.rotation_euler = (s * -ang, 0, 0); parts.append(rb)
    return rise

def build(spec, M, slot):
    bid, w, d, h, style, enterable, wallkind = spec
    if style == "house2": h = h * 1.4
    M = dict(M); M["wallmat"] = M[wallkind]
    parts = []
    rng = np.random.default_rng(abs(hash(bid)) % 2**32)
    # Foundation and walls.
    if enterable:  # walkable: floor nearly flush with the street so Chase's feet stay on it
        parts.append(uvbox(box("foundation", (w + 0.24, d + 0.24, 0.06), (0, 0, 0.0), M["concrete"], 0.01)))
    else:
        parts.append(uvbox(box("foundation", (w + 0.24, d + 0.24, 0.32), (0, 0, 0.1), M["concrete"], 0.02)))
    fy = -d / 2  # front face (Blender -Y)
    if enterable:
        for (sx, sy, lx, ly) in ((w, WALL, 0, d / 2 - WALL / 2), (WALL, d, -w / 2 + WALL / 2, 0), (WALL, d, w / 2 - WALL / 2, 0)):
            parts.append(uvbox(box("wall", (sx, sy, h), (lx, ly, h / 2), M["wallmat"])))
        # Interior finish and floor.
        parts.append(uvbox(box("wp_back", (w - WALL * 2, 0.02, h - 0.2), (0, d / 2 - WALL - 0.01, h / 2 + 0.1), M["wallpaper"])))
        for s in (-1, 1):
            parts.append(uvbox(box("wp_side", (0.02, d - WALL - 0.3, h - 0.2), (s * (w / 2 - WALL - 0.01), 0.15, h / 2 + 0.1), M["wallpaper"])))
            parts.append(uvbox(box("wainscot", (0.03, d - WALL - 0.3, 0.9), (s * (w / 2 - WALL - 0.02), 0.15, 0.6), M["trim"])))
        parts.append(uvbox(box("floor", (w - WALL * 2, d - WALL, 0.03), (0, 0.1, 0.035), M["floor"])))
        parts.append(uvbox(box("ceiling", (w - WALL * 2, d - WALL, 0.08), (0, 0.1, h - 0.04), M["wallpaper"])))
        # Storefront: pilasters, header, awning (opening kept clear for play).
        for s in (-1, 1):
            parts.append(uvbox(box("pilaster", (0.55, WALL + 0.1, h), (s * (w / 2 - 0.27), fy + WALL / 2, h / 2), M["wallmat"])))
            parts.append(uvbox(box("pil_trim", (0.62, WALL + 0.16, 0.3), (s * (w / 2 - 0.27), fy + WALL / 2, 0.15 + 0.12), M["trim"], 0.01), 1))
        parts.append(uvbox(box("header", (w, WALL + 0.1, h * 0.26), (0, fy + WALL / 2, h * 0.87), M["wallmat"])))
        parts.append(uvbox(box("cornice", (w + 0.2, WALL + 0.3, 0.14), (0, fy + WALL / 2, h * 0.74), M["trim"], 0.02), 1))
        if style == "garage":
            parts.append(uvbox(box("door_track", (w - 1.4, 0.12, 0.3), (0, fy + 0.1, h * 0.7), M["garage"]), 1.5))
        # Display windows either side of a 3.2 m entrance (front panel collision is added in-game).
        open_w = 3.2; pane = (w - 1.1 - open_w) / 2
        for s in (-1, 1):
            cx = s * (open_w / 2 + pane / 2)
            parts.append(uvbox(box("kick", (pane, WALL, 0.7), (cx, fy + WALL / 2, 0.55), M["wallmat"])))
            g = box("display", (pane - 0.1, 0.04, h * 0.74 - 1.0), (cx, fy + 0.1, 0.9 + (h * 0.74 - 1.0) / 2), M["display"]); uv_cube(g, pane); parts.append(g)
            for k in (-1, 0, 1):
                parts.append(box("display_mullion", (0.07, 0.1, h * 0.74 - 0.9), (cx + k * (pane / 2 - 0.04) * (1 if k else 0), fy + 0.06, 0.9 + (h * 0.74 - 0.9) / 2), M["trim"]))
            parts.append(box("display_sill", (pane, 0.2, 0.08), (cx, fy - 0.02, 0.92), M["trim"], 0.01))
            parts.append(box("door_jamb", (0.14, WALL + 0.12, h * 0.74), (s * (open_w / 2 + 0.07), fy + WALL / 2, h * 0.37), M["trim"], 0.01))
        # Canvas awning: sloped top and hanging valance.
        aw_d = 1.4; ang = math.radians(24)
        top = box("awning", (open_w + 1.4, aw_d, 0.05), (0, fy - aw_d / 2 * math.cos(ang), h * 0.72 - aw_d / 2 * math.sin(ang)), M["awning"])
        top.rotation_euler = (ang, 0, 0); uv_cube(top, 1.4); parts.append(top)
        val = box("valance", (open_w + 1.4, 0.03, 0.28), (0, fy - aw_d * math.cos(ang), h * 0.72 - aw_d * math.sin(ang) - 0.14), M["awning"]); uv_cube(val, 1.4); parts.append(val)
        for s in (-1, 1):
            parts.append(box("awning_arm", (0.03, aw_d, 0.03), (s * (open_w / 2 + 0.6), fy - aw_d / 2 * math.cos(ang), h * 0.72 - aw_d / 2 * math.sin(ang) - 0.04), M["metal"]))
        # Side and back windows (outside faces).
        for s in (-1, 1):
            for k, yy in enumerate(np.linspace(-d / 2 + 1.6, d / 2 - 1.6, 2)):
                window(parts, M, yy, h * 0.52, s * w / 2, 0.9, 1.2, rng.random() < 0.6, side_axis=True, outward=1 if s > 0 else -1)
        for xx in np.linspace(-w / 2 + 1.6, w / 2 - 1.6, 2):
            window(parts, M, xx, h * 0.52, d / 2, 0.9, 1.2, rng.random() < 0.5, outward=1)
        for s in (-1, 1):
            parts.append(box("sconce", (0.14, 0.12, 0.24), (s * (w / 2 - 0.27), fy - 0.08, h * 0.6), M["lamp"], 0.02))
    else:
        parts.append(uvbox(box("walls", (w, d, h), (0, 0, h / 2), M["wallmat"])))
        two = style == "house2"
        rows = [h * 0.3, h * 0.74] if two else [h * 0.5]
        for zc in rows:
            for xx in np.linspace(-w / 2 + 1.2, w / 2 - 1.2, 3 if w > 6.6 else 2):
                if zc == rows[0] and abs(xx) < 0.8: continue
                window(parts, M, xx, zc, fy, 0.85, 1.05 if two else 1.25, rng.random() < 0.55, outward=-1)
            for s in (-1, 1):
                window(parts, M, 0, zc, s * w / 2, 0.8, 1.0, rng.random() < 0.4, side_axis=True, outward=1 if s > 0 else -1, shutters=False)
        # Door with frame, porch, steps, columns and roof.
        dz = 1.05 + 0.3
        parts.append(uvbox(box("door", (0.95, 0.06, 2.05), (0, fy - 0.03, 0.26 + 1.02), M["door"]), 2.05))
        parts.append(uvbox(box("door_frame", (1.2, 0.08, 2.25), (0, fy - 0.005, 0.26 + 1.1), M["trim"], 0.01), 1))
        parts.append(box("knob", (0.06, 0.06, 0.06), (0.32, fy - 0.08, 1.25), M["metal"]))
        pw = min(3.2, w * 0.5)
        parts.append(uvbox(box("porch", (pw, 1.6, 0.3), (0, fy - 0.8, 0.15), M["trim"])))
        for i in range(2):
            parts.append(uvbox(box("step", (1.4, 0.32, 0.15), (0, fy - 1.6 - 0.16 - i * 0.32, 0.15 - i * 0.15 + 0.0), M["concrete"])))
        for s in (-1, 1):
            parts.append(cylinder("column", 0.08, 2.4, (s * (pw / 2 - 0.15), fy - 1.45, 1.5), M["trim"], 12))
            parts.append(box("rail", (pw / 2 - 0.9, 0.06, 0.06), (s * (pw / 4 + 0.35), fy - 1.45, 0.95), M["trim"]))
            for b in range(4):
                parts.append(box("baluster", (0.04, 0.04, 0.6), (s * (0.85 + b * (pw / 2 - 1.0) / 3), fy - 1.45, 0.62), M["trim"]))
        pr = box("porch_roof", (pw + 0.3, 1.9, 0.1), (0, fy - 0.85, 2.75), M["shingle"]); pr.rotation_euler = (math.radians(-12), 0, 0); uv_cube(pr, 2); parts.append(pr)
        parts.append(box("porch_lamp", (0.14, 0.1, 0.22), (0.75, fy - 0.07, 2.0), M["lamp"], 0.02))
        # Chimney.
        cx = w / 2 - 0.9
        top = h + (d / 2) * (0.62 if style != "ranch" else 0.42) + 0.7
        parts.append(uvbox(box("chimney", (0.7, 0.7, top - h * 0.6), (cx, d * 0.18, (top + h * 0.6) / 2), M["brick"])))
        parts.append(box("chimney_cap", (0.84, 0.84, 0.1), (cx, d * 0.18, top + 0.05), M["concrete"]))
    rise = gable_roof(parts, M, w, d, h, 0.62 if style != "ranch" else 0.42)
    ob = join(parts, "Building_" + bid)
    smooth(ob, 30)
    ob.location.x = slot * 20  # spread out in the file; the game re-positions by name
    print(f"[buildings] {bid}: {tri_count([ob])} tris")
    return ob

reset()
T = textures(); M = materials(T)
only = sys.argv[sys.argv.index("--") + 2:] if "--" in sys.argv and len(sys.argv) > sys.argv.index("--") + 2 else None
objs = [build(spec, M, i) for i, spec in enumerate(BUILDINGS) if not only or spec[0] in only]
for o in objs: o.location.x = 0
path = os.path.join(OUT, "buildings.glb")
export_glb(path, objs)
print(f"[buildings] total {tri_count(objs)} tris -> {path} ({os.path.getsize(path)//1024} KB)")
