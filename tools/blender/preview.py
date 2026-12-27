# Render review images of exported GLBs: blender -b -P preview.py -- <glb> <out.png> [tint hex] [dist] [height]
import bpy, sys, math
from mathutils import Vector
a = sys.argv[sys.argv.index("--") + 1:]
glb, out = a[0], a[1]
tint = int(a[2], 16) if len(a) > 2 and a[2] != "-" else 0x8a1c2b
dist = float(a[3]) if len(a) > 3 else 0
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=glb)
for m in bpy.data.materials:
    if m.name.startswith("Paint") and m.use_nodes:
        b = m.node_tree.nodes.get("Principled BSDF")
        if b: b.inputs["Base Color"].default_value = (((tint >> 16) & 255) / 255) ** 2.2, (((tint >> 8) & 255) / 255) ** 2.2, ((tint & 255) / 255) ** 2.2, 1
objs = [o for o in bpy.context.scene.objects if o.type == "MESH"]
if "--grid" in sys.argv:
    roots = [o for o in objs if o.parent is None]
    x = 0.0
    for o in roots:
        bb = [o.matrix_world @ Vector(c) for c in o.bound_box]; wdt = max(c.x for c in bb) - min(c.x for c in bb)
        o.location.x = x + wdt / 2 - (min(c.x for c in bb) + max(c.x for c in bb)) / 2 + o.location.x; x += wdt + 0.6
    bpy.context.view_layer.update()
mn = Vector((1e9,) * 3); mx = Vector((-1e9,) * 3)
for o in objs:
    for c in o.bound_box:
        w = o.matrix_world @ Vector(c); mn = Vector(map(min, mn, w)); mx = Vector(map(max, mx, w))
ctr = (mn + mx) / 2; size = (mx - mn).length
sc = bpy.context.scene
sc.render.engine = "BLENDER_EEVEE_NEXT" if "BLENDER_EEVEE_NEXT" in [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties["engine"].enum_items] else "BLENDER_EEVEE"
sc.render.resolution_x, sc.render.resolution_y = 1280, 720
sc.render.film_transparent = False
w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True
w.node_tree.nodes["Background"].inputs[0].default_value = (0.06, 0.07, 0.1, 1); w.node_tree.nodes["Background"].inputs[1].default_value = 0.6
bpy.ops.mesh.primitive_plane_add(size=200, location=(0, 0, mn.z))
fl = bpy.context.object; fm = bpy.data.materials.new("floor"); fm.use_nodes = True
fm.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.09, 0.09, 0.1, 1); fl.data.materials.append(fm)
for loc, e, col in (((6, -6, 7), 900, (1, 0.95, 0.9)), ((-7, -3, 4), 350, (0.6, 0.7, 1)), ((0, 8, 5), 500, (1, 0.8, 0.6))):
    L = bpy.data.lights.new("l", "AREA"); L.energy = e * max(1, size / 6) ** 2; L.size = 4; L.color = col
    lo = bpy.data.objects.new("l", L); sc.collection.objects.link(lo); lo.location = Vector(loc) * max(1, size / 6) + ctr
    lo.rotation_euler = (ctr - lo.location).to_track_quat("-Z", "Y").to_euler()
cam = bpy.data.cameras.new("c"); cam.lens = 50; co = bpy.data.objects.new("c", cam); sc.collection.objects.link(co); sc.camera = co
views = [(-0.75, -1.0, 0.42), (1.0, 0.8, 0.35)] if "--back" in sys.argv else [(-0.6, -1.0, 0.35), (0.9, -0.7, 0.3)]
d = dist or size * 1.6
import os
base, ext = os.path.splitext(out)
for i, v in enumerate(views):
    co.location = ctr + Vector(v).normalized() * d
    co.rotation_euler = (ctr - co.location).to_track_quat("-Z", "Y").to_euler()
    sc.render.filepath = f"{base}_{i}{ext}"
    bpy.ops.render.render(write_still=True)
print("[preview] done", size)
