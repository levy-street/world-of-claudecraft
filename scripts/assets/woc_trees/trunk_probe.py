# Opens a raw Tripo trunk, stands it on the origin, and renders front/left/back/three-quarter
# views plus a list of candidate limb ends (the highest points of its convex hull, clustered),
# so the canopy anchors can be chosen against the concept views.
#   blender -b --python trunk_probe.py -- <raw.glb> <out dir> [target tris]
import bpy, sys, math, bmesh
from mathutils import Vector
args = sys.argv[sys.argv.index('--') + 1:]
src, out = args[0], args[1]
target = int(args[2]) if len(args) > 2 else 0
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
ob = next(o for o in bpy.data.objects if o.type == 'MESH')
bpy.context.view_layer.objects.active = ob
ob.select_set(True)
bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
me = ob.data
zs = [v.co.z for v in me.vertices]
lo = min(zs)
base = [v.co for v in me.vertices if v.co.z < lo + 0.08 * (max(zs) - lo)]
cx = sum(c.x for c in base) / len(base)
cy = sum(c.y for c in base) / len(base)
for v in me.vertices:
    v.co.x -= cx; v.co.y -= cy; v.co.z -= lo
h = max(v.co.z for v in me.vertices)
if target:
    tris = sum(len(p.vertices) - 2 for p in me.polygons)
    mod = ob.modifiers.new('dec', 'DECIMATE')
    mod.ratio = target / tris
    mod.use_collapse_triangulate = True
    bpy.ops.object.modifier_apply(modifier='dec')
    me = ob.data
print('TRIS', sum(len(p.vertices) - 2 for p in me.polygons), 'HEIGHT', round(h, 3))
# candidate limb ends: hull vertices, clustered
bm = bmesh.new(); bm.from_mesh(me)
hull = bmesh.ops.convex_hull(bm, input=bm.verts)
pts = sorted({tuple(round(c, 3) for c in v.co) for v in hull['geom'] if isinstance(v, bmesh.types.BMVert)}, key=lambda p: -p[2])
bm.free()
clusters = []
for p in pts:
    if p[2] < 0.35 * h: continue
    for c in clusters:
        if (Vector(c['sum']) / c['n'] - Vector(p)).length < 0.09 * h:
            c['sum'] = tuple(a + b for a, b in zip(c['sum'], p)); c['n'] += 1; c['top'] = max(c['top'], p[2]); break
    else:
        clusters.append({'sum': p, 'n': 1, 'top': p[2]})
for c in clusters:
    m = Vector(c['sum']) / c['n']
    print('TIP', round(m.x, 3), round(m.y, 3), round(m.z, 3), 'n', c['n'], 'radial', round(math.hypot(m.x, m.y), 3))
# renders
scene = bpy.context.scene
scene.render.engine = 'BLENDER_WORKBENCH'
scene.display.shading.light = 'STUDIO'
scene.display.shading.color_type = 'TEXTURE'
scene.render.resolution_x = 520; scene.render.resolution_y = 640
scene.render.film_transparent = False
world = bpy.data.worlds.new('w'); scene.world = world
cam_data = bpy.data.cameras.new('cam'); cam_data.type = 'ORTHO'; cam_data.ortho_scale = h * 1.25
cam = bpy.data.objects.new('cam', cam_data); scene.collection.objects.link(cam); scene.camera = cam
for name, ang, elev in [('front', 0, 0), ('left', 90, 0), ('back', 180, 0), ('q', 35, 18), ('top', 0, 89)]:
    a = math.radians(ang); e = math.radians(elev)
    d = 6
    cam.location = (math.sin(a) * math.cos(e) * d, -math.cos(a) * math.cos(e) * d, h * 0.5 + math.sin(e) * d)
    direction = Vector((0, 0, h * 0.5)) - cam.location
    cam.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()
    scene.render.filepath = f'{out}/probe_{name}.png'
    bpy.ops.render.render(write_still=True)
