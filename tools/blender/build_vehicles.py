# Vehicles for Chase's Halloween Heat: sedan, SUV and taxi.
# Lofted bodywork from cross-sections (tapered greenhouse, sloped glass), real wheel arches,
# treaded tyres on separate wheel nodes (so the game can spin and steer them), multi-spoke rims,
# brake discs, emissive head/tail lights, bumpers, grille, mirrors, plates and trim.
# Nose points to glTF +Z (Blender -Y). Paint material is white so the game tints per car.
import bpy, bmesh, math, os, sys
sys.path.insert(0, os.path.dirname(__file__))
from common import *
import numpy as np
from mathutils import Vector

OUT = out_dir()

def textures():
    T = {}
    # Tyre: sidewall lettering-free rubber with tread grooves (used via cube UVs on the tyre).
    h = w = 256
    n = fbm(w, h, 4, 16, 3)
    grooves = ((np.arange(w)[None, :] % 32) < 5).astype(np.float32) * np.ones((h, 1))
    zig = ((np.arange(h)[:, None] + (np.arange(w)[None, :] // 32) * 9) % 24 < 3).astype(np.float32)
    t = 0.09 + n * 0.05 - np.maximum(grooves, zig) * 0.05
    T["tyre"] = make_image("tyre", to_rgba(np.repeat(t[..., None], 3, 2)))
    T["tyre_n"] = make_image("tyre_n", height_to_normal(1 - np.maximum(grooves, zig), 3), srgb=False)
    # Plate: off-white with border and embossed dark glyph blocks (no real registration).
    ph, pw = 64, 128
    p = np.ones((ph, pw, 3), np.float32) * rgb(0xe9e4d6)
    p[:4] = p[-4:] = p[:, :4] = p[:, -4:] = rgb(0x1d3557)
    for i, x0 in enumerate(range(14, 118, 15)):
        if i == 3: continue
        p[20:46, x0:x0 + 10] = rgb(0x1d2733)
    p[6:14, 40:88] = rgb(0xb0413e)
    T["plate"] = make_image("plate", to_rgba(p))
    # Grille: honeycomb mesh.
    gh, gw = 64, 256
    yy, xx = np.mgrid[0:gh, 0:gw]
    hexm = ((xx + (yy // 8 % 2) * 8) % 16 < 12) & (yy % 8 < 6)
    g = np.where(hexm[..., None], rgb(0x0b0c0e), rgb(0x3a3d42))
    T["grille"] = make_image("grille", to_rgba(g.astype(np.float32)))
    # Head/tail light lenses: reflector rings.
    lh = lw = 128
    yy, xx = np.mgrid[0:lh, 0:lw] / lh
    rings = 0.75 + 0.25 * np.cos(np.hypot(xx - 0.5, (yy - 0.5) * 2) * 40)
    T["head"] = make_image("head", to_rgba(np.stack([rings, rings * 0.97, rings * 0.88], 2).astype(np.float32)))
    T["tail"] = make_image("tail", to_rgba(np.stack([rings, rings * 0.08, rings * 0.06], 2).astype(np.float32)))
    # Taxi checker strip.
    ch = np.indices((32, 256)).sum(0) // 16 % 2
    T["checker"] = make_image("checker", to_rgba(np.where(ch[..., None] == 1, rgb(0x111111), rgb(0xf2c230)).astype(np.float32)))
    return T

def materials(T):
    M = {}
    M["paint"] = mat("Paint", (1, 1, 1), 0.28, 0.55)            # tinted in-game; clearcoat look
    M["glass"] = mat("Glass", (0.02, 0.03, 0.04), 0.06, 0.2)
    M["trim"] = mat("Trim", (0.035, 0.035, 0.04), 0.6, 0.0)      # black plastic
    M["chrome"] = mat("Chrome", (0.85, 0.86, 0.88), 0.12, 1.0)
    M["rim"] = mat("Rim", (0.62, 0.64, 0.67), 0.25, 1.0)
    M["disc"] = mat("BrakeDisc", (0.3, 0.3, 0.32), 0.45, 0.9)
    M["tyre"] = mat("Tyre", (1, 1, 1), 0.92, 0.0, image=T["tyre"], normal_image=T["tyre_n"])
    M["head"] = mat("Headlight", (1, 1, 1), 0.1, 0.0, image=T["head"], emissive=(1.0, 0.93, 0.78), emit_strength=3.0)
    M["tail"] = mat("Taillight", (1, 1, 1), 0.15, 0.0, image=T["tail"], emissive=(0.9, 0.05, 0.03), emit_strength=2.0)
    M["amber"] = mat("Indicator", (1.0, 0.55, 0.1), 0.2, 0.0, emissive=(1.0, 0.45, 0.05), emit_strength=0.6)
    M["plate"] = mat("Plate", (1, 1, 1), 0.5, 0.0, image=T["plate"])
    M["grille"] = mat("Grille", (1, 1, 1), 0.5, 0.3, image=T["grille"])
    M["under"] = mat("Underbody", (0.02, 0.02, 0.02), 1.0, 0.0)
    M["checker"] = mat("TaxiChecker", (1, 1, 1), 0.4, 0.1, image=T["checker"])
    M["sign"] = mat("TaxiSign", (1.0, 0.85, 0.4), 0.3, 0.0, emissive=(1.0, 0.8, 0.35), emit_strength=1.5)
    return M

# Each station: (y, half_width_body, z_sill, z_belt, z_top, half_width_roof or None, z_roof or None)
SEDAN = dict(len=4.55, wheel_r=0.34, wheel_w=0.23, track=0.79, axle_f=-1.38, axle_r=1.42, stations=[
    (-2.27, 0.74, 0.36, 0.60, 0.64, None, None),
    (-2.17, 0.84, 0.30, 0.72, 0.76, None, None),
    (-1.80, 0.89, 0.28, 0.80, 0.84, None, None),
    (-1.10, 0.905, 0.28, 0.86, 0.90, None, None),
    (-0.90, 0.91, 0.28, 0.89, 0.93, 0.80, 0.97),
    (-0.30, 0.91, 0.28, 0.91, 0.95, 0.69, 1.41),
    (0.70, 0.91, 0.28, 0.91, 0.95, 0.69, 1.42),
    (1.30, 0.905, 0.28, 0.90, 0.94, 0.78, 1.04),
    (1.42, 0.90, 0.28, 0.90, 0.98, None, None),
    (2.05, 0.88, 0.30, 0.88, 0.97, None, None),
    (2.25, 0.80, 0.36, 0.84, 0.88, None, None),
])
SUV = dict(len=4.75, wheel_r=0.40, wheel_w=0.26, track=0.83, axle_f=-1.45, axle_r=1.50, stations=[
    (-2.37, 0.80, 0.45, 0.78, 0.84, None, None),
    (-2.25, 0.88, 0.40, 0.92, 0.98, None, None),
    (-1.85, 0.93, 0.38, 1.02, 1.07, None, None),
    (-1.15, 0.95, 0.38, 1.08, 1.12, None, None),
    (-0.95, 0.955, 0.38, 1.10, 1.14, 0.84, 1.18),
    (-0.35, 0.955, 0.38, 1.12, 1.16, 0.80, 1.76),
    (1.95, 0.955, 0.38, 1.12, 1.16, 0.80, 1.78),
    (2.25, 0.95, 0.40, 1.12, 1.16, 0.82, 1.70),
    (2.37, 0.90, 0.45, 1.10, 1.14, 0.80, 1.55),
])

def section(st):
    """Half cross-section as a list of (x, z) from bottom-centre round to top-centre; constant length."""
    y, w, zs, zb, zt, wr, zr = st
    pts = [(0.0, zs), (w - 0.10, zs), (w, zs + 0.12), (w, zb - 0.10), (w - 0.015, zb)]
    if wr is None:
        pts += [(w - 0.06, zt), (w - 0.07, zt + 0.001), (w * 0.55, zt + 0.015), (0.0, zt + 0.02)]
    else:
        pts += [(w - 0.06, zt), (wr, zr - 0.05), (wr - 0.10, zr), (0.0, zr + 0.01)]
    return pts

GLASS_SEG = 5  # segment index (w-0.06,zt)->(wr,zr-0.05) is the side window band

def loft(spec, M, name):
    sts = spec["stations"]
    bm = bmesh.new()
    rings = []
    for st in sts:
        half = section(st)
        full = [(-x, z) for (x, z) in reversed(half[1:])] + half  # mirror: left top .. bottom .. right top
        # remove duplicate top-centre: keep closed loop from left-top-centre to right-top-centre
        rings.append([bm.verts.new((x, st[0], z)) for (x, z) in full])
    n = len(rings[0]); seg_half = len(section(sts[0])) - 1
    bm.verts.ensure_lookup_table()
    cabin = [st[5] is not None for st in sts]
    for i in range(len(rings) - 1):
        for j in range(n - 1):
            f = bm.faces.new((rings[i][j], rings[i][j + 1], rings[i + 1][j + 1], rings[i + 1][j]))
            # Which half-segment is this? index from centre-bottom outwards.
            k = (seg_half - 1 - j) if j < seg_half else (j - seg_half)
            both_cabin = cabin[i] and cabin[i + 1]
            starting = cabin[i + 1] and not cabin[i]
            ending = cabin[i] and not cabin[i + 1]
            f.material_index = 0
            if both_cabin and k == GLASS_SEG:
                f.material_index = 1  # side windows
            if both_cabin and k >= GLASS_SEG + 1:
                y0, y1 = sts[i][0], sts[i + 1][0]
                # windscreen (rising) and rear glass (falling) are glass; flat roof is paint
                if sts[i + 1][6] - sts[i][6] > 0.2 or sts[i][6] - sts[i + 1][6] > 0.2:
                    f.material_index = 1
    # Close the loop top seam and both ends.
    for i in range(len(rings) - 1):
        f = bm.faces.new((rings[i][n - 1], rings[i][0], rings[i + 1][0], rings[i + 1][n - 1]))
        if cabin[i] and cabin[i + 1] and abs(sts[i + 1][6] - sts[i][6]) > 0.2: f.material_index = 1
    bm.faces.new(list(reversed(rings[0]))); bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = obj_from_bm(name, bm)
    ob.data.materials.append(M["paint"]); ob.data.materials.append(M["glass"])
    # Crease the sill, beltline and roof edges so subdivision rounds panels but keeps lines.
    bm2 = bmesh.new(); bm2.from_mesh(ob.data)
    cl = bm2.edges.layers.float.get("crease_edge") or bm2.edges.layers.float.new("crease_edge")
    for e in bm2.edges:
        if all(abs(v.co.z - e.verts[0].co.z) < 1e-4 for v in e.verts) or len(e.link_faces) < 2: e[cl] = 0.7
        if len({f.material_index for f in e.link_faces}) > 1: e[cl] = 1.0
    bm2.to_mesh(ob.data); bm2.free()
    sd = ob.modifiers.new("sub", "SUBSURF"); sd.levels = 1; sd.render_levels = 1
    apply_all(ob)
    # Wheel arches.
    for ay in (spec["axle_f"], spec["axle_r"]):
        cut = cylinder("arch", spec["wheel_r"] + 0.07, 2.6, (0, ay, spec["wheel_r"] + 0.02), None, 40, rot=(0, math.radians(90), 0))
        b = ob.modifiers.new("arch", "BOOLEAN"); b.object = cut; b.operation = "DIFFERENCE"; b.solver = "EXACT"
        apply_all(ob); bpy.data.objects.remove(cut)
    sub = ob.modifiers.new("bevel", "BEVEL"); sub.width = 0.025; sub.segments = 2; sub.limit_method = "ANGLE"; sub.angle_limit = math.radians(35)
    apply_all(ob)
    smooth(ob, 50)
    # Arch liners (dark) so the cut-outs read as wheel wells.
    parts = [ob]
    for ay in (spec["axle_f"], spec["axle_r"]):
        bm = bmesh.new()
        bmesh.ops.create_cone(bm, cap_ends=False, segments=32, radius1=spec["wheel_r"] + 0.065, radius2=spec["wheel_r"] + 0.065, depth=spec["track"] * 2 - 0.05)
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.y < -0.02 * 0 and v.co.x < -0.12 * 0 and False], context="VERTS")
        lin = obj_from_bm("liner", bm, M["under"]); lin.rotation_euler = (0, math.radians(90), 0)
        lin.location = (0, ay, spec["wheel_r"] + 0.02)
        for p in lin.data.polygons: p.flip()
        parts.append(lin)
    # Underbody tray.
    parts.append(box("under", (1.7, spec["len"] - 0.4, 0.06), (0, 0, sts[2][2] + 0.03), M["under"]))
    return parts

def details(spec, M, kind):
    sts = spec["stations"]; parts = []
    front_y, rear_y = sts[0][0], sts[-1][0]
    w_front = sts[1][1]; zb_front = sts[1][3]
    # Bumpers (wrap-around plastic) and grille.
    parts.append(box("bumper_f", (w_front * 2 + 0.04, 0.22, 0.20), (0, front_y + 0.05, sts[0][2] + 0.02), M["trim"], 0.05))
    parts.append(box("bumper_r", (sts[-2][1] * 2 + 0.02, 0.22, 0.20), (0, rear_y - 0.05, sts[-1][2] + 0.02), M["trim"], 0.05))
    gz = (sts[0][2] + sts[0][3]) / 2 + 0.06
    g = box("grille", (0.9, 0.04, 0.16 if kind != "suv" else 0.26), (0, front_y - 0.005, gz), M["grille"], 0.01)
    uv_cube(g, 1.0); parts.append(g)
    # Headlights (front corners, following the nose) and indicators.
    hz = (sts[0][3] + sts[1][3]) / 2 - 0.03
    for s in (-1, 1):
        hl = box("headlight", (0.38, 0.10, 0.12 if kind != "suv" else 0.15), (s * (w_front - 0.27), front_y + 0.03, hz), M["head"], 0.025)
        hl.rotation_euler = (0, 0, s * math.radians(-10)); uv_cube(hl, 0.4); parts.append(hl)
        parts.append(box("indicator", (0.08, 0.10, 0.05), (s * (w_front - 0.04), front_y + 0.10, hz - 0.03), M["amber"], 0.01))
        tz = sts[-2][3] - 0.08
        tl = box("taillight", (0.36, 0.06, 0.12), (s * (sts[-2][1] - 0.22), rear_y + 0.015, tz), M["tail"], 0.02)
        uv_cube(tl, 0.4); parts.append(tl)
        # Mirrors on the A-pillar base.
        cab0 = next(st for st in sts if st[5] is not None)
        parts.append(box("mirror_arm", (0.10, 0.05, 0.04), (s * (cab0[1] + 0.03), cab0[0] + 0.12, cab0[4] + 0.05), M["trim"]))
        parts.append(box("mirror", (0.08, 0.14, 0.11), (s * (cab0[1] + 0.10), cab0[0] + 0.12, cab0[4] + 0.08), M["paint"], 0.025))
        # Door handles and chrome beltline.
        for dy in (-0.2, 0.75):
            parts.append(box("handle", (0.03, 0.16, 0.035), (s * (sts[5][1] + 0.005), dy, sts[5][3] - 0.12), M["chrome"], 0.01))
        parts.append(box("belt_trim", (0.012, 1.95 if kind != "suv" else 2.5, 0.025), (s * (sts[5][1] - 0.005), 0.25 if kind != "suv" else 0.55, sts[5][3] + 0.01), M["chrome"]))
        # Side skirt and door seams (thin recessed dark lines).
        parts.append(box("skirt", (0.04, spec["axle_r"] - spec["axle_f"] - spec["wheel_r"] * 2 - 0.2, 0.08), (s * (sts[5][1] - 0.01), (spec["axle_f"] + spec["axle_r"]) / 2, sts[5][2] + 0.06), M["trim"], 0.015))
        for sy in (-0.85, 0.30, 1.25 if kind != "suv" else 1.9):
            parts.append(box("seam", (0.008, 0.012, sts[5][3] - sts[5][2] - 0.15), (s * (sts[5][1] + 0.002), sy, (sts[5][3] + sts[5][2]) / 2 + 0.04), M["trim"]))
    # Plates.
    p = box("plate_r", (0.52, 0.02, 0.12), (0, rear_y + 0.004, sts[-1][2] + 0.25), M["plate"]); uv_cube(p, 0.52); parts.append(p)
    p = box("plate_f", (0.52, 0.02, 0.12), (0, front_y + 0.05 - 0.115, sts[0][2] + 0.02), M["plate"]); uv_cube(p, 0.52); parts.append(p)
    if kind == "suv":
        for s in (-1, 1):
            parts.append(box("rail", (0.04, 1.9, 0.04), (s * 0.62, 0.8, sts[5][6] + 0.04), M["trim"]))
        parts.append(box("spoiler", (1.5, 0.18, 0.05), (0, sts[-1][0] - 0.12, sts[-2][6] + 0.02), M["paint"], 0.02))
    if kind == "taxi":
        parts.append(box("taxi_sign", (0.72, 0.26, 0.20), (0, 0.25, sts[6][6] + 0.10), M["sign"], 0.05))
        for s in (-1, 1):
            c = box("checker", (0.01, 1.7, 0.08), (s * (sts[5][1] + 0.006), 0.15, sts[5][3] - 0.26), M["checker"]); uv_cube(c, 1.7); parts.append(c)
    return parts

def wheel(spec, M, name, x, y):
    r, w = spec["wheel_r"], spec["wheel_w"]; side = 1 if x > 0 else -1
    parts = []
    tyre = cylinder(name + "_tyre", r, w, (0, 0, 0), M["tyre"], 36, rot=(0, math.radians(90), 0))
    bv = tyre.modifiers.new("b", "BEVEL"); bv.width = 0.07; bv.segments = 4; bv.limit_method = "ANGLE"
    apply_all(tyre); uv_cube(tyre, 0.5); smooth(tyre, 60); parts.append(tyre)
    rim = cylinder(name + "_rim", r * 0.68, w + 0.01, (0, 0, 0), M["rim"], 32, rot=(0, math.radians(90), 0)); parts.append(rim)
    face = cylinder(name + "_face", r * 0.62, 0.02, (side * (w / 2 + 0.002), 0, 0), mat("RimShadow", (0.08, 0.08, 0.09), 0.5, 0.6), 32, rot=(0, math.radians(90), 0)); parts.append(face)
    lip = cylinder(name + "_lip", r * 0.69, 0.03, (side * (w / 2 + 0.008), 0, 0), M["chrome"], 32, rot=(0, math.radians(90), 0)); parts.append(lip)
    lipc = cylinder(name + "_lipc", r * 0.63, 0.04, (side * (w / 2 + 0.01), 0, 0), mat("RimShadow", (0.08, 0.08, 0.09), 0.5, 0.6), 32, rot=(0, math.radians(90), 0)); parts.append(lipc)
    for k in range(5):  # spokes
        a = k * 2 * math.pi / 5
        sp = box(name + "_spoke", (0.035, 0.045, r * 0.62), (side * (w / 2 + 0.03), math.sin(a) * r * 0.31, math.cos(a) * r * 0.31), M["rim"], 0.012)
        sp.rotation_euler = (a, 0, 0); parts.append(sp)
    hub = cylinder(name + "_hub", r * 0.16, 0.05, (side * (w / 2 + 0.03), 0, 0), M["chrome"], 16, rot=(0, math.radians(90), 0)); parts.append(hub)
    for k in range(5):
        a = k * 2 * math.pi / 5
        parts.append(cylinder(name + "_nut", 0.012, 0.03, (side * (w / 2 + 0.05), math.sin(a) * r * 0.1, math.cos(a) * r * 0.1), M["chrome"], 6, rot=(0, math.radians(90), 0)))
    disc = cylinder(name + "_disc", r * 0.55, 0.02, (-side * 0.02, 0, 0), M["disc"], 28, rot=(0, math.radians(90), 0)); parts.append(disc)
    cal = box(name + "_caliper", (0.06, 0.09, 0.12), (-side * 0.0, -r * 0.35, r * 0.25), mat("Caliper", (0.55, 0.06, 0.05), 0.4, 0.3), 0.01); parts.append(cal)
    wh = join(parts, name)
    wh.location = (x, y, r)
    return wh

def build(kind):
    reset()
    T = textures(); M = materials(T)
    spec = SUV if kind == "suv" else SEDAN
    body_parts = loft(spec, M, "body") + details(spec, M, kind)
    body = join(body_parts, "Body")
    wheels = []
    for nm, x, y in (("wheel_fl", spec["track"], spec["axle_f"]), ("wheel_fr", -spec["track"], spec["axle_f"]),
                     ("wheel_rl", spec["track"], spec["axle_r"]), ("wheel_rr", -spec["track"], spec["axle_r"])):
        wheels.append(wheel(spec, M, nm, x, y))
    root = bpy.data.objects.new("Vehicle_" + kind, None); bpy.context.collection.objects.link(root)
    for o in [body] + wheels: o.parent = root
    objs = [root, body] + wheels
    tris = tri_count(objs)
    path = os.path.join(OUT, f"car_{kind}.glb")
    export_glb(path, objs)
    print(f"[vehicles] {kind}: {tris} tris -> {path} ({os.path.getsize(path)//1024} KB)")

for k in ("sedan", "suv", "taxi"):
    build(k)
