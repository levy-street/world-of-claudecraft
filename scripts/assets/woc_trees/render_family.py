# Renders every built tree in one picture, in rows, at one scale, with a figure for size.
#   blender -b --python render_family.py -- <dir with glbs> <out png> [name,name,...] [--cols 5]
import bpy, sys, math, os
from mathutils import Vector
args = sys.argv[sys.argv.index('--') + 1:]
src, out = os.path.abspath(args[0]), os.path.abspath(args[1])
cols = int(args[args.index('--cols') + 1]) if '--cols' in args else 5
rest = [a for a in args[2:] if not a.startswith('--') and not a.isdigit()]
names = rest[0].split(',') if rest else sorted(f[:-4] for f in os.listdir(src) if f.endswith('.glb'))
tint = os.environ.get('TREE_TINT')
TINTS = {'Leaves_WocBroad': (0.36, 0.62, 0.16), 'Leaves_WocNeedle': (0.13, 0.42, 0.3)}
if tint:
    TINTS['Leaves_WocBroad'] = tuple(float(v) for v in tint.split(','))
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
SPX, SPY = 13.0, 16.0
rows = math.ceil(len(names) / cols)
for i, name in enumerate(names):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(src, name + '.glb'))
    for o in set(bpy.data.objects) - before:
        if o.parent is None:
            o.location.x += (i % cols) * SPX
            o.location.z += -(i // cols) * SPY
done = set()
for m in bpy.data.materials:
    base = m.name.split('.')[0]
    if base in TINTS and m.node_tree and m.name not in done:
        done.add(m.name)
        bsdf = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
        src_socket = bsdf.inputs['Base Color'].links[0].from_socket
        mix = m.node_tree.nodes.new('ShaderNodeMix'); mix.data_type = 'RGBA'; mix.blend_type = 'MULTIPLY'
        mix.inputs[0].default_value = 1.0
        mix.inputs[7].default_value = tuple(c * 1.9 for c in TINTS[base]) + (1,)
        m.node_tree.links.new(src_socket, mix.inputs[6])
        m.node_tree.links.new(mix.outputs[2], bsdf.inputs['Base Color'])
# a 2 yard figure beside each row for scale
for r in range(rows):
    bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=0.3, depth=2.0, location=(-5.5, 0, -r * SPY + 1.0))
try:
    scene.render.engine = 'BLENDER_EEVEE_NEXT'
except TypeError:
    scene.render.engine = 'BLENDER_EEVEE'
W = (cols - 1) * SPX + 16
Hh = rows * SPY
scene.render.resolution_x = 2000
scene.render.resolution_y = int(2000 * Hh / W)
scene.view_settings.view_transform = 'Standard'
world = bpy.data.worlds.new('w'); world.use_nodes = True
bg = world.node_tree.nodes['Background']; bg.inputs[0].default_value = (0.62, 0.7, 0.8, 1); bg.inputs[1].default_value = 0.95
scene.world = world
sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); sun.data.energy = 3.0
sun.rotation_euler = (math.radians(55), 0, math.radians(30)); scene.collection.objects.link(sun)
cam_data = bpy.data.cameras.new('cam'); cam_data.type = 'ORTHO'; cam_data.ortho_scale = W
cam = bpy.data.objects.new('cam', cam_data); scene.collection.objects.link(cam); scene.camera = cam
ang = math.radians(float(os.environ.get('TREE_YAW', '35')))
cx = (cols - 1) * SPX / 2 - 1.5
cz = -(rows - 1) * SPY / 2 + SPY / 2 - 1.2
# the rows are stacked in Z, so the camera only turns about each tree's own axis by shearing X
cam.location = (cx + math.sin(ang) * 0, -80, cz)
cam.rotation_euler = (math.radians(90), 0, 0)
if ang:
    for o in [o for o in bpy.data.objects if o.type == 'MESH' and o.parent is None]:
        o.rotation_euler.rotate_axis('Y', ang) if o.rotation_euler.x else None
scene.render.filepath = out
bpy.ops.render.render(write_still=True)
print('RENDERED', len(names), 'trees', scene.render.resolution_x, scene.render.resolution_y)
