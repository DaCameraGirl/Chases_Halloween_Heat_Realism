# Shared helpers for the Halloween Heat Blender asset pipeline.
# Everything here is original: geometry is modelled procedurally and every
# texture is generated with numpy, so there are no third-party assets.
# Run scripts with:  blender -b -P tools/blender/<script>.py -- <out_dir>
import bpy, bmesh, math, os, sys
import numpy as np
from mathutils import Vector

def out_dir():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    d = argv[0] if argv else os.path.join(os.getcwd(), "assets", "models", "city")
    os.makedirs(d, exist_ok=True)
    return d

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)

# ------------------------------------------------------------------ textures
RNG = np.random.default_rng(1031)

def fbm(w, h, octaves=5, scale=8, seed=0):
    """Tileable fractal value noise in [0,1]."""
    rng = np.random.default_rng(seed)
    out = np.zeros((h, w), np.float32); amp = 1.0; tot = 0.0
    for o in range(octaves):
        n = int(scale * 2 ** o)
        grid = rng.random((n, n)).astype(np.float32)
        ys = (np.arange(h) / h * n); xs = (np.arange(w) / w * n)
        y0 = ys.astype(int) % n; x0 = xs.astype(int) % n
        fy = (ys - np.floor(ys))[:, None]; fx = (xs - np.floor(xs))[None, :]
        fy = fy * fy * (3 - 2 * fy); fx = fx * fx * (3 - 2 * fx)
        a = grid[y0][:, x0]; b = grid[y0][:, (x0 + 1) % n]
        c = grid[(y0 + 1) % n][:, x0]; d = grid[(y0 + 1) % n][:, (x0 + 1) % n]
        out += amp * ((a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy)
        tot += amp; amp *= 0.5
    return out / tot

def make_image(name, rgba, srgb=True):
    """rgba: float array (h, w, 4) in [0,1], row 0 = top."""
    h, w = rgba.shape[:2]
    img = bpy.data.images.new(name, w, h, alpha=True)
    img.colorspace_settings.name = "sRGB" if srgb else "Non-Color"
    img.pixels.foreach_set(np.flipud(np.clip(rgba, 0, 1)).astype(np.float32).ravel())
    img.pack()
    return img

def rgb(hexv):
    return np.array([((hexv >> 16) & 255) / 255, ((hexv >> 8) & 255) / 255, (hexv & 255) / 255], np.float32)

def colorize(mask, c0, c1):
    m = mask[..., None]
    return c0 * (1 - m) + c1 * m

def to_rgba(rgb3, a=None):
    h, w = rgb3.shape[:2]
    alpha = np.ones((h, w, 1), np.float32) if a is None else a[..., None]
    return np.concatenate([rgb3, alpha], axis=2)

# ------------------------------------------------------------------ materials
def mat(name, color=(0.8, 0.8, 0.8), rough=0.5, metal=0.0, image=None, emissive=None,
        emit_strength=1.0, alpha=None, rough_image=None, normal_image=None, normal_strength=0.6):
    m = bpy.data.materials.get(name)
    if m: return m
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; b = nt.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    if image is not None:
        t = nt.nodes.new("ShaderNodeTexImage"); t.image = image
        nt.links.new(t.outputs["Color"], b.inputs["Base Color"])
        if alpha == "image":
            nt.links.new(t.outputs["Alpha"], b.inputs["Alpha"])
            try: m.blend_method = "CLIP"
            except Exception: pass
    if rough_image is not None:
        t = nt.nodes.new("ShaderNodeTexImage"); t.image = rough_image
        sep = nt.nodes.new("ShaderNodeSeparateColor")
        nt.links.new(t.outputs["Color"], sep.inputs["Color"])
        nt.links.new(sep.outputs["Green"], b.inputs["Roughness"])
    if normal_image is not None:
        t = nt.nodes.new("ShaderNodeTexImage"); t.image = normal_image
        nm = nt.nodes.new("ShaderNodeNormalMap"); nm.inputs["Strength"].default_value = normal_strength
        nt.links.new(t.outputs["Color"], nm.inputs["Color"]); nt.links.new(nm.outputs["Normal"], b.inputs["Normal"])
    if emissive is not None:
        b.inputs["Emission Color"].default_value = (*emissive, 1)
        b.inputs["Emission Strength"].default_value = emit_strength
    if isinstance(alpha, float):
        b.inputs["Alpha"].default_value = alpha
        try: m.surface_render_method = "BLENDED"
        except Exception: pass
        try: m.blend_method = "BLEND"
        except Exception: pass
    return m

def height_to_normal(hmap, strength=2.0):
    gy, gx = np.gradient(hmap.astype(np.float32))
    nx = -gx * strength; ny = gy * strength; nz = np.ones_like(nx)
    l = np.sqrt(nx * nx + ny * ny + nz * nz)
    n = np.stack([nx / l, ny / l, nz / l], axis=2) * 0.5 + 0.5
    return to_rgba(n)

# ------------------------------------------------------------------ geometry helpers
def obj_from_bm(name, bm, material=None):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(ob)
    if material: me.materials.append(material)
    return ob

def box(name, size, loc, material, bevel=0.0, segments=2):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts: v.co = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2]))
    ob = obj_from_bm(name, bm, material); ob.location = loc
    if bevel > 0:
        md = ob.modifiers.new("bevel", "BEVEL"); md.width = bevel; md.segments = segments; md.limit_method = "ANGLE"
    return ob

def cylinder(name, r, depth, loc, material, verts=24, rot=(0, 0, 0), bevel=0.0):
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=verts, radius1=r, radius2=r, depth=depth)
    ob = obj_from_bm(name, bm, material); ob.location = loc; ob.rotation_euler = rot
    if bevel > 0:
        md = ob.modifiers.new("bevel", "BEVEL"); md.width = bevel; md.segments = 2; md.limit_method = "ANGLE"
    return ob

def smooth(ob, angle=40):
    for p in ob.data.polygons: p.use_smooth = True
    try:
        bpy.context.view_layer.objects.active = ob
        bpy.ops.object.shade_auto_smooth(angle=math.radians(angle))
    except Exception:
        pass

def uv_cube(ob, scale=1.0):
    bpy.context.view_layer.objects.active = ob
    for o in bpy.context.selected_objects: o.select_set(False)
    ob.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.cube_project(cube_size=scale)
    bpy.ops.object.mode_set(mode="OBJECT")

def apply_all(ob):
    bpy.context.view_layer.objects.active = ob
    for o in bpy.context.selected_objects: o.select_set(False)
    ob.select_set(True)
    for md in list(ob.modifiers):
        try: bpy.ops.object.modifier_apply(modifier=md.name)
        except Exception: ob.modifiers.remove(md)

def join(objs, name):
    for o in objs: apply_all(o)          # first pass: apply modifiers (changes selection)
    for o in bpy.context.selected_objects: o.select_set(False)
    for o in objs: o.select_set(True)    # second pass: select everything, then join
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join(); objs[0].name = name
    return objs[0]

def export_glb(path, objs, fmt="WEBP"):
    for o in bpy.context.selected_objects: o.select_set(False)
    for o in objs: o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True,
                              export_apply=True, export_yup=True, export_image_format=fmt)

def tri_count(objs):
    n = 0
    dg = bpy.context.evaluated_depsgraph_get()
    for o in objs:
        if o.type != "MESH": continue
        me = o.evaluated_get(dg).to_mesh()
        n += sum(len(p.vertices) - 2 for p in me.polygons)
        o.evaluated_get(dg).to_mesh_clear()
    return n
