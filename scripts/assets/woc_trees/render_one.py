# Renders each named tree on its own, framed to fit, from two sides, with a 2 yard figure.
#   blender -b --python render_one.py -- <dir with glbs> <out dir> name[:figure[:r,g,b]],name...
# figure: the height of a 2 yard figure in the model's own units (a palm is authored small).
import bpy, sys, math, os
from mathutils import Vector
args = sys.argv[sys.argv.index('--') + 1:]
src, out = os.path.abspath(args[0]), os.path.abspath(args[1])
os.makedirs(out, exist_ok=True)
for item in args[2].split(','):
    bits = item.split(':')
    name = bits[0]; fig = float(bits[1]) if len(bits) > 1 and bits[1] else 2.0
    tint = tuple(float(v) for v in bits[2].split('/')) if len(bits) > 2 else None
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    bpy.ops.import_scene.gltf(filepath=os.path.join(src, name + '.glb'))
    obs = [o for o in bpy.data.objects if o.type == 'MESH']
    lo = Vector((1e9, 1e9, 1e9)); hi = Vector((-1e9, -1e9, -1e9))
    for o in obs:
        for c in o.bound_box:
            w = o.matrix_world @ Vector(c)
            lo = Vector(map(min, lo, w)); hi = Vector(map(max, hi, w))
    for m in bpy.data.materials:
        if not m.node_tree:
            continue
        if hasattr(m, 'surface_render_method'):
            m.surface_render_method = 'DITHERED'
        if m.name.split('.')[0].startswith('Leaves_WocBroad'):
            # the game's cut: texture alpha times vertex alpha, kept above 0.4
            nt = m.node_tree
            bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
            tex = next((n for n in nt.nodes if n.type == 'TEX_IMAGE'), None)
            if tex:
                vc = nt.nodes.new('ShaderNodeVertexColor')
                mul = nt.nodes.new('ShaderNodeMath'); mul.operation = 'MULTIPLY'
                cut = nt.nodes.new('ShaderNodeMath'); cut.operation = 'GREATER_THAN'; cut.inputs[1].default_value = 0.4
                nt.links.new(tex.outputs['Alpha'], mul.inputs[0]); nt.links.new(vc.outputs['Alpha'], mul.inputs[1])
                nt.links.new(mul.outputs[0], cut.inputs[0]); nt.links.new(cut.outputs[0], bsdf.inputs['Alpha'])
        if tint and m.name.split('.')[0] in ('Leaves_WocBroad', 'Leaves_WocStrand', 'Leaves_WocNeedle'):
            bsdf = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
            src_socket = bsdf.inputs['Base Color'].links[0].from_socket
            mix = m.node_tree.nodes.new('ShaderNodeMix'); mix.data_type = 'RGBA'; mix.blend_type = 'MULTIPLY'
            mix.inputs[0].default_value = 1.0
            mix.inputs[7].default_value = tuple(c * 1.9 for c in tint) + (1,)
            m.node_tree.links.new(src_socket, mix.inputs[6])
            m.node_tree.links.new(mix.outputs[2], bsdf.inputs['Base Color'])
    size = hi - lo
    reach = max(size.x, size.y)
    bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=fig * 0.15, depth=fig, location=(reach * 0.32, -reach * 0.32, fig / 2))
    bpy.ops.mesh.primitive_plane_add(size=reach * 6, location=(0, 0, 0))
    gm = bpy.data.materials.new('ground'); gm.use_nodes = True
    next(n for n in gm.node_tree.nodes if n.type == 'BSDF_PRINCIPLED').inputs['Base Color'].default_value = (0.2, 0.26, 0.14, 1)
    bpy.context.object.data.materials.append(gm)
    try:
        scene.render.engine = 'BLENDER_EEVEE_NEXT'
    except TypeError:
        scene.render.engine = 'BLENDER_EEVEE'
    scene.view_settings.view_transform = 'Standard'
    world = bpy.data.worlds.new('w'); world.use_nodes = True
    bg = world.node_tree.nodes['Background']; bg.inputs[0].default_value = (0.62, 0.7, 0.8, 1); bg.inputs[1].default_value = 0.9
    scene.world = world
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); sun.data.energy = 3.2
    sun.rotation_euler = (math.radians(52), 0, math.radians(35)); scene.collection.objects.link(sun)
    cam_data = bpy.data.cameras.new('cam'); cam_data.lens = 50
    cam = bpy.data.objects.new('cam', cam_data); scene.collection.objects.link(cam); scene.camera = cam
    scene.render.resolution_x = 900; scene.render.resolution_y = 1100
    centre = Vector((0, 0, hi.z * 0.5))
    dist = max(hi.z * 1.05, reach * 1.25) * 1.9
    for k, (yaw, pitch) in enumerate(((25, 6), (200, 6), (70, -14))):
        a = math.radians(yaw); p = math.radians(pitch)
        d = dist * (0.62 if k == 2 else 1.0)
        tgt = centre if k < 2 else Vector((0, 0, hi.z * 0.42))
        cam.location = tgt + Vector((math.sin(a) * math.cos(p), -math.cos(a) * math.cos(p), math.sin(p))) * d
        if k == 2:
            cam.location.z = max(cam.location.z, fig * 0.8)
        cam.rotation_euler = (tgt - cam.location).to_track_quat('-Z', 'Y').to_euler()
        scene.render.filepath = os.path.join(out, f'{name}_{k}.png')
        bpy.ops.render.render(write_still=True)
    print('RENDERED', name, [round(v, 2) for v in size])
