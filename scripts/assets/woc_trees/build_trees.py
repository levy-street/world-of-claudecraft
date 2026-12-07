# Builds the tree family from the two Tripo trunks and the ChatGPT paint.
#   blender -b --python build_trees.py -- <out dir> [--only name,name] [--blend]
#
# Every tree is ONE object with two materials (bark, leaves), the layout the game's foliage kit
# already uses, standing on the origin, Z up here and Y up in the GLB, at its true size in yards.
#   elder / spire / bare  the Tripo trunk bent, twisted, tapered, mirrored and rescaled, with
#                         low-poly leaf domes grown on its limb ends (read off the raw trunk's
#                         convex hull) and laid out to the painted canopy sheets;
#   fir                   lathed from the SILHOUETTE of the painted pine sheet's front view;
#   kapok / colossus      trunks MODELLED from their three painted views (rings of ridges inside
#                         the painted silhouettes, limbs as tubes) and painted from those views;
#   palm                  the painted palm's own trunk curve, with folded cutout fronds.
# One bark atlas serves every trunk (elder, spire, a tileable strip for the modelled ones), so
# the game holds one bark texture. Leaf paint is kept near neutral so the game's per-zone leaf
# colour decides the hue.
import bpy, bmesh, sys, math, os, random, json
import numpy as np
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
# sources sit in ./source in the game repo; anywhere else they are looked for one folder up
SOURCE = os.path.join(HERE, 'source')
KINDS = SOURCE if os.path.isdir(SOURCE) else os.path.dirname(HERE)
PAINT = SOURCE if os.path.isdir(SOURCE) else HERE
args = sys.argv[sys.argv.index('--') + 1:]
OUT = os.path.abspath(args[0])
ONLY = set(args[args.index('--only') + 1].split(',')) if '--only' in args else None
SAVE_BLEND = '--blend' in args
os.makedirs(OUT, exist_ok=True)

TRUNK_TRIS = {'elder': 540, 'spire': 500}
# where each trunk's sheet sits in the 1024 square bark atlas: (u offset, v offset), half as wide
# and the whole height. A sheet is the trunk UNWRAPPED round its axis (cyl_uv): bark running up
# it, roots along the foot, the limbs at the top, which is a layout a painter can paint over.
ATLAS_CELL = {'elder': (0.0, 0.0), 'spire': (0.5, 0.0)}
# the share of a sheet's width that repeats its own left edge, so a triangle that crosses the
# unwrap's seam still finds its bark (a sheet inside an atlas cannot wrap)
SEAM = 0.2


# ---------------------------------------------------------------- images

def pixels_of(img):
    w, h = img.size
    return np.array(img.pixels[:], dtype=np.float32).reshape(h, w, 4)


def downsample(px, size):
    h, w, _ = px.shape
    f = h // size
    return px[: size * f, : size * f].reshape(size, f, size, f, 4).mean(axis=(1, 3))


def square_tile(path, size):
    px = pixels_of(bpy.data.images.load(path))
    side = min(px.shape[0], px.shape[1])
    return downsample(px[:side, :side], size)


def write_image(name, px, path, alpha=False):
    h, w, _ = px.shape
    img = bpy.data.images.new(name, w, h, alpha=alpha)
    img.alpha_mode = 'STRAIGHT'
    px = px.copy()
    if not alpha:
        px[:, :, 3] = 1.0
    img.pixels = px.astype(np.float32).ravel()
    img.filepath_raw = path
    img.file_format = 'PNG'
    img.save()
    return img


# the game's leaf alpha cut (foliage.ts LEAF_ALPHA_TEST)
LEAF_CUT = 0.4


def wrap_blur(x, r):
    """Box blur twice over, wrapping at the edges (the tile is seamless)."""
    for _ in range(2):
        for ax in (0, 1):
            acc = np.zeros_like(x)
            for d in range(-r, r + 1):
                acc += np.roll(x, d, ax)
            x = acc / (2 * r + 1)
    return x


def lace_alpha(px, holes, seed=7):
    """The gaps of a leaf LACE, cut from a solid leaf tile: the darkest parts of the paint (the
    shade between its leaf clusters) go, steered by a slow tiling noise so the gaps gather into
    openings instead of peppering the sheet. `holes` is the share of the tile left open. The
    edge of every gap follows the painted leaves, so a cut edge is leaf shaped."""
    h, w, _ = px.shape
    lum = wrap_blur(px[:, :, :3] @ np.array([0.2126, 0.7152, 0.0722], dtype=np.float32), max(1, w // 256))
    rng = np.random.default_rng(seed)
    yy, xx = np.meshgrid(np.arange(h) / h, np.arange(w) / w, indexing='ij')
    noise = np.zeros((h, w), dtype=np.float32)
    for f in (2, 3, 4, 5):
        for _ in range(3):
            fx, fy = int(rng.integers(-f, f + 1)), int(rng.integers(-f, f + 1))
            if fx == 0 and fy == 0:
                fx = f
            noise += np.cos(2 * np.pi * (fx * xx + fy * yy) + rng.uniform(0, 6.28)).astype(np.float32) / f
    noise /= np.abs(noise).max()
    score = (lum - lum.mean()) / max(1e-5, float(lum.std())) + 0.55 * noise
    # ALPHA IS A RAMP, not a mask. The game cuts leaves at LEAF_CUT of (this alpha times the
    # vertex's own alpha): at vertex alpha 1 the cut lands on `holes`; as a dome's rim fades its
    # vertex alpha the cut climbs through the ranks, the leaf clusters shrink to their brightest
    # leaves and then to nothing, so an edge is ragged leaves and never the straight side of a
    # triangle.
    rank = np.argsort(np.argsort(score.ravel())).reshape(score.shape).astype(np.float32) / (score.size - 1)
    alpha = np.where(rank >= holes, LEAF_CUT + (1.0 - LEAF_CUT) * (rank - holes) / (1.0 - holes), LEAF_CUT * rank / holes).astype(np.float32)
    # how far a pixel stands above the cut, 0 at the edge of a gap: the paint is shaded by it, so
    # every cluster of leaves is dark where it dives under its neighbours and light at its tips
    return alpha, np.clip((rank - holes) / (1.0 - holes), 0.0, 1.0)


def painted_lace(path, size, cfg):
    """The leaf lace from a PAINTING of leaf clusters on flat magenta (ChatGPT, in the painted
    style of the rest of the game): the painting is the top layer, and the same painting, slid
    across and a little darker, lies under it twice over as the leaves behind. So a gap between
    two clusters shows more LEAVES, in the leaf's own colour, and never the dark inside of the
    crown (black between the leaves was the first thing seen wrong with a sheet that had one
    dark layer and open gaps). Returns the paint, the mask of what is leaf, and the alpha ramp
    (see lace_alpha: as a rim fades, the deepest layer goes first, then the one over it, then
    each top cluster's skirts, its bright heart last)."""
    src = pixels_of(bpy.data.images.load(path))
    px = downsample(resize(src, size * 2, size * 2), size)
    r, g, b = px[:, :, 0], px[:, :, 1], px[:, :, 2]
    top = ~((r > 0.5) & (b > 0.5) & (g < 0.5) & (np.abs(r - b) < 0.4))
    top = erode(top, 1)
    lum = px[:, :, :3] @ np.array([0.2126, 0.7152, 0.0722], dtype=np.float32)
    ln = (lum - lum[top].min()) / max(1e-5, float(lum[top].max() - lum[top].min()))
    rgb = np.zeros_like(px[:, :, :3]); solid = np.zeros_like(top); score = np.full(top.shape, -1.0, dtype=np.float32)
    layers = [((0.0, 0.0), 1.0, 2.0)] + [(tuple(sh), dk, base) for sh, dk, base in cfg.get('under', [((0.5, 0.37), 0.72, 1.0), ((0.23, 0.71), 0.56, 0.0)])]
    for (fy, fx), dark, base in layers:
        dy, dx = int(size * fy), int(size * fx)
        m = np.roll(top, (dy, dx), (0, 1)) & ~solid
        rgb = np.where(m[:, :, None], np.roll(px[:, :, :3], (dy, dx), (0, 1)) * dark, rgb)
        score = np.where(m, base + 0.9 * np.roll(ln, (dy, dx), (0, 1)), score)
        solid |= m
    rgb = bleed(rgb, solid, steps=12)
    holes = max(1e-4, float((~solid).mean()))
    rank = np.argsort(np.argsort(score.ravel())).reshape(score.shape).astype(np.float32) / (score.size - 1)
    alpha = np.where(rank >= holes, LEAF_CUT + (1.0 - LEAF_CUT) * (rank - holes) / (1.0 - holes), LEAF_CUT * 0.5 * rank / holes).astype(np.float32)
    out = np.ones((size, size, 4), dtype=np.float32)
    out[:, :, :3] = rgb
    return out, solid, alpha, holes


def neutralise(px, keep=0.3, level=0.62, mask=None, contrast=1.5, lift=0.0):
    """Paint to a near-neutral value map: the brushwork stays, most of the hue goes, and the
    mean (over `mask` when the paint is a cutout) sits at `level`, so a leaf colour multiplied
    over it lands near that colour."""
    rgb = px[:, :, :3]
    lum = rgb @ np.array([0.2126, 0.7152, 0.0722], dtype=np.float32)
    grey = np.repeat(lum[:, :, None], 3, axis=2)
    out = grey * (1 - keep) + rgb * keep
    mean = float(out[mask].mean()) if mask is not None and mask.any() else float(out.mean())
    out = (out - mean) * contrast + mean  # keep the light tips and dark creases reading under a tint
    if lift:
        # the darks come up toward the mean: a crown's shade is deep leaf colour, not black
        out = np.where(out < mean, mean - (mean - out) * (1.0 - lift), out)
    # the painter's split: lights lean warm, shadows lean cool. Multiplied under a zone colour it
    # still reads, so a violet crown has pink lights and blue shade instead of one flat violet.
    sel = out[mask] if mask is not None and mask.any() else out.reshape(-1, 3)
    spread = max(1e-4, float(sel.std()))
    t = np.clip((out.mean(axis=2) - mean) / (2.0 * spread), -1.0, 1.0)[:, :, None]
    out = out * (1.0 + t * np.array([0.13, 0.05, -0.16], dtype=np.float32))
    out *= level / max(1e-4, mean)
    res = px.copy(); res[:, :, :3] = np.clip(out, 0, 1)
    return res


# ---------------------------------------------------------------- trunks

def limb_tips(verts):
    """Limb ends: the high points of the convex hull, clustered. Highest first."""
    bm = bmesh.new()
    for v in verts:
        bm.verts.new(v)
    hull = bmesh.ops.convex_hull(bm, input=bm.verts)
    pts = sorted({tuple(round(c, 3) for c in g.co) for g in hull['geom'] if isinstance(g, bmesh.types.BMVert)}, key=lambda p: -p[2])
    bm.free()
    clusters = []
    for p in pts:
        if p[2] < 0.3:
            continue
        for c in clusters:
            if (Vector(c['sum']) / c['n'] - Vector(p)).length < 0.1:
                c['sum'] = tuple(a + b for a, b in zip(c['sum'], p)); c['n'] += 1
                break
        else:
            clusters.append({'sum': p, 'n': 1})
    return [np.array(Vector(c['sum']) / c['n']) for c in clusters if c['n'] >= 3]


def cyl_uv(verts, tris):
    """A trunk unwrapped round its own axis: u is the way round (the sheet is 1 - SEAM of a turn
    wide, and a triangle that crosses the seam runs on into the repeat past it), v is the height.
    Limbs and roots share the bole's bark where they stand in front of it, which is bark all
    the same."""
    ang = np.arctan2(verts[:, 1], verts[:, 0]) / math.tau % 1.0
    out = np.zeros((len(tris), 3, 2), dtype=np.float64)
    for i, tri in enumerate(tris):
        a = ang[tri].copy()
        if a.max() - a.min() > 0.5:
            a[a < 0.5] += 1.0
        if a.max() > 1.0 + SEAM / (1.0 - SEAM) * 0.98:
            # wider than the repeat (a cap over the axis): fold it back inside
            a = np.clip(a, 0.0, 1.0 + SEAM / (1.0 - SEAM) * 0.98)
        out[i, :, 0] = a * (1.0 - SEAM)
        out[i, :, 1] = np.clip(verts[tri, 2], 0.0, 1.0)
    return out


def sheet_wrap(px):
    """Make a painted unwrap close on itself: its first SEAM of width is cross-faded out of the
    strip that leads into it, then repeated past the seam (see SEAM)."""
    h, w = px.shape[:2]
    period = int(round(w * (1.0 - SEAM))); lead = w - period
    out = px.copy()
    t = (np.arange(lead) / max(1, lead - 1))[None, :, None]
    out[:, :lead] = px[:, period:period + lead] * (1.0 - t) + px[:, :lead] * t
    out[:, period:] = out[:, :lead]
    return out


def seam_close(px, share=0.05):
    """Make a painted sheet whose width is one whole turn meet itself: the last `share` of its
    width fades into the mirror of its first, so the two edges show the same bark."""
    h, w = px.shape[:2]
    n = max(2, int(w * share))
    out = px.copy()
    t = (np.arange(n) / (n - 1))[None, :, None]
    out[:, w - n:] = px[:, w - n:] * (1.0 - t) + px[:, :n][:, ::-1] * t
    return out


def painted(name, fallback, size):
    """A sheet as the painter left it (paint/<name>.png, any size), else the builder's own."""
    path = next((q for q in (os.path.join(PAINT, 'paint', f'{name}{ext}') for ext in ('.png', '.jpg')) if os.path.exists(q)), None)
    if path is None:
        return fallback, False
    px = pixels_of(bpy.data.images.load(path))
    return resize(px, size[0], size[1]), True


def bark_grain(px, around, up, strength):
    """The painted bark tile laid over a sheet as fine grooves, `around` repeats across and `up`
    repeats up: a sheet is a few dozen pixels a yard and a player stands against the trunk."""
    tile = square_tile(os.path.join(PAINT, 'bark_tile.png'), 512)[:, :, :3] @ np.array([0.2126, 0.7152, 0.0722], dtype=np.float32)
    tile = tile / tile.mean()
    h, w = px.shape[:2]
    uu = ((np.arange(w) + 0.5) / w * around % 1.0)[None, :] * (tile.shape[1] - 1)
    vv = ((np.arange(h) + 0.5) / h * up % 1.0)[:, None] * (tile.shape[0] - 1)
    g = sample(tile[:, :, None], np.broadcast_to(uu, (h, w)), np.broadcast_to(vv, (h, w)))[:, :, 0]
    out = px.copy()
    out[:, :, :3] = np.clip(px[:, :, :3] * np.clip(1.0 + (g - 1.0) * strength, 0.55, 1.45)[:, :, None], 0, 1)
    return out


def import_trunk(name):
    """The Tripo trunk cut to its budget: unit height, base on the origin, with its limb ends."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=os.path.join(KINDS, f'tree_{name}', 'raw.glb'))
    ob = next(o for o in bpy.data.objects if o.type == 'MESH')
    bpy.context.view_layer.objects.active = ob
    ob.select_set(True)
    bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    raw = np.array([v.co[:] for v in ob.data.vertices], dtype=np.float64)
    # WELD FIRST. The import leaves every UV seam as two rows of vertices at one place, so the
    # cut saw a hundred loose scraps and pulled their edges apart: slivers of daylight through the
    # bark (and why the elder "cracked" below 620 triangles). Welded, it is one closed skin and
    # stays one.
    def tidy(weld):
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.mesh.select_all(action='SELECT')
        if weld:
            bpy.ops.mesh.remove_doubles(threshold=1e-5)
        else:
            bpy.ops.mesh.fill_holes(sides=0)
            bpy.ops.mesh.select_all(action='SELECT')
            bpy.ops.mesh.quads_convert_to_tris()
            bpy.ops.mesh.select_all(action='SELECT')
            bpy.ops.mesh.normals_make_consistent(inside=False)
        bpy.ops.object.mode_set(mode='OBJECT')

    tidy(True)
    tris = sum(len(p.vertices) - 2 for p in ob.data.polygons)
    mod = ob.modifiers.new('dec', 'DECIMATE')
    mod.ratio = TRUNK_TRIS[name] / tris
    mod.use_collapse_triangulate = True
    bpy.ops.object.modifier_apply(modifier='dec')
    tidy(False)
    me = ob.data
    edges = {}
    for poly in me.polygons:
        for a_, b_ in poly.edge_keys:
            edges[(a_, b_)] = edges.get((a_, b_), 0) + 1
    print('TRUNK', name, 'triangles', len(me.polygons), 'open edges', sum(1 for n_ in edges.values() if n_ == 1))
    me.calc_loop_triangles()
    verts = np.array([v.co[:] for v in me.vertices], dtype=np.float64)
    lo = verts[:, 2].min()
    h = verts[:, 2].max() - lo
    low = verts[verts[:, 2] < lo + 0.08 * h]
    ox, oy = low[:, 0].mean(), low[:, 1].mean()
    for a in (verts, raw):
        a[:, 0] -= ox; a[:, 1] -= oy; a[:, 2] -= lo
        a /= h
    uv = me.uv_layers.active.data
    tri_idx = np.array([t.vertices[:] for t in me.loop_triangles], dtype=np.int64)
    tri_uv = np.array([[uv[l].uv[:] for l in t.loops] for t in me.loop_triangles], dtype=np.float64)
    img = next(i for i in bpy.data.images if i.name.startswith('Color_'))
    # the bole: how wide the trunk stands between a third and half way up
    band = verts[(verts[:, 2] > 0.3) & (verts[:, 2] < 0.5)]
    bole = float(np.hypot(band[:, 0] - band[:, 0].mean(), band[:, 1] - band[:, 1].mean()).max())
    # Tripo's own UVs are hundreds of scattered scraps: nothing a painter can read. The trunk is
    # unwrapped round its axis instead, and Tripo's colour carried across as the GUIDE the bark
    # is painted over (paint/bark_<name>.png, used in its place once it exists).
    vn = np.array([v.normal[:] for v in me.vertices], dtype=np.float64)
    new_uv = cyl_uv(verts, tri_idx)
    old3 = np.concatenate([tri_uv, np.zeros(tri_uv.shape[:2] + (1,))], axis=2)
    was, nrm, hit = raster(1024, new_uv, old3, vn[tri_idx])
    old_px = pixels_of(img)
    oh, ow = old_px.shape[:2]
    rgb = sample(old_px[:, :, :3], was[:, :, 0] * (ow - 1), was[:, :, 1] * (oh - 1)).astype(np.float32)
    # a little form light, so roots, grooves and limbs show in the guide
    lit = np.clip(0.72 + 0.34 * (nrm @ np.array([0.5, -0.6, 0.62], dtype=np.float32)), 0.5, 1.15)
    guide = np.ones((1024, 1024, 4), dtype=np.float32)
    guide[:, :, :3] = bleed(np.clip(rgb * lit[:, :, None], 0, 1), hit, steps=48)
    return {'verts': verts, 'tris': tri_idx, 'uvs': new_uv, 'pixels': guide, 'tips': limb_tips(raw), 'bole': bole}


def shaper(spec):
    """Bend, twist, taper, mirror and rescale points of a unit trunk."""
    twist = math.radians(spec.get('twist', 0))
    bend = spec.get('bend', (0.0, 0.0))
    taper = spec.get('taper', 0.0)
    sx, sy, sz = spec.get('scale', (1, 1, 1))
    mirror = -1.0 if spec.get('mirror') else 1.0
    yaw = math.radians(spec.get('yaw', 0))

    def fn(p):
        p = np.atleast_2d(np.array(p, dtype=np.float64)).copy()
        z = p[:, 2].copy()
        t = np.clip(z, 0, 1.4)
        a = twist * t
        x = p[:, 0] * np.cos(a) - p[:, 1] * np.sin(a)
        y = p[:, 0] * np.sin(a) + p[:, 1] * np.cos(a)
        k = 1.0 + taper * t
        x *= k; y *= k
        x += bend[0] * t * t
        y += bend[1] * t * t
        x *= mirror
        cx, sn = math.cos(yaw), math.sin(yaw)
        x, y = x * cx - y * sn, x * sn + y * cx
        return np.stack([x * sx, y * sy, z * sz], axis=1)

    return fn, mirror < 0


# ---------------------------------------------------------------- pieces

class Mesh:
    def __init__(self):
        self.v = []; self.t = []; self.uv = []; self.col = []; self.nrm = []; self.box = {}

    def add(self, verts, tris, uvs, cols, nrms=None, box=None):
        base = len(self.v)
        self.v.extend(verts)
        for k, (tri, tuv, tcol) in enumerate(zip(tris, uvs, cols)):
            self.t.append(tuple(base + i for i in tri)); self.uv.append(tuv); self.col.append(tcol)
            self.nrm.append(nrms[k] if nrms else None)
            self.box[len(self.t) - 1] = box
        if box is None:
            for k in range(len(tris)):
                self.box.pop(len(self.t) - 1 - k, None)

    def box_map(self, scale, tile):
        """Leaf shells take the leaf tile at one size in YARDS wherever they are, on any tree: each
        triangle is laid flat along the axis it faces most (so the tile never stretches far), at
        `tile` yards a repeat once the tree stands at `scale`. Small leaves on a big tree are
        what makes it big."""
        for i, off in self.box.items():
            p = [np.array(self.v[q], dtype=np.float64) * scale for q in self.t[i]]
            n = np.abs(np.cross(p[1] - p[0], p[2] - p[0]))
            ax = int(np.argmax(n))
            a, b = ((1, 2), (0, 2), (0, 1))[ax]
            tall = tile * (off[2] if len(off) > 2 and b == 2 else 1.0)
            turn = off[3] if len(off) > 3 else 0.0
            ct, st = math.cos(turn), math.sin(turn)
            self.uv[i] = tuple(((q[a] * ct - q[b] * st) / tile + off[0], (q[a] * st + q[b] * ct) / tall + off[1]) for q in p)

    def count(self):
        return len(self.t)


def leaf_dome(mesh, centre, radius, height, rng, sides=6, tile=1.0, shade=1.0, droop=0.1, tilt=(0.0, 0.0)):
    """One leaf clump: a rounded dome with a scalloped rim and a dark underside. 8 * sides triangles."""
    cx, cy, cz = centre
    rot = rng.uniform(0, math.tau)
    off = (rng.uniform(0, 1), rng.uniform(0, 1))
    pts = []; cols = []; pol = []

    def put(r, z, ang, c):
        x = math.cos(ang) * r; y = math.sin(ang) * r
        z2 = z + x * tilt[0] + y * tilt[1]  # lean each clump a little so no two sit level
        pts.append((cx + x * radius, cy + y * radius, cz + z2 * height))
        cols.append(c * shade)
        # azimuthal projection from the crown: the top is the middle of the leaf tile
        rr = 0.5 * min(1.0, (r + max(0.0, 1.0 - z) * 0.55) / 1.55)
        pol.append((0.5 + rr * math.cos(ang), 0.5 + rr * math.sin(ang)))
        return len(pts) - 1

    top = put(0.0, 1.0, 0.0, 1.0)
    hi = [put(0.52 * rng.uniform(0.9, 1.1), 0.86 * rng.uniform(0.96, 1.04), rot + math.tau * i / sides, 0.97) for i in range(sides)]
    mid = [put(0.93 * rng.uniform(0.93, 1.07), 0.52 * rng.uniform(0.9, 1.1), rot + math.tau * (i + 0.5) / sides, 0.86) for i in range(sides)]
    n2 = sides * 2
    rim = []
    for i in range(n2):
        tip = i % 2 == 1
        r = (1.0 if tip else 0.86) * rng.uniform(0.95, 1.05)
        z = (-droop if tip else 0.2) * rng.uniform(0.85, 1.15)
        rim.append(put(r, z, rot + math.tau * (i + 0.5) / n2, 0.72 if tip else 0.6))
    under = put(0.0, 0.2, 0.0, 0.38)
    tris = []
    for i in range(sides):
        j = (i + 1) % sides
        tris.append((top, hi[i], hi[j]))
        tris.append((hi[i], mid[i], hi[j]))
        tris.append((hi[j], mid[i], mid[j]))
        a = rim[(2 * i - 1) % n2]; b = rim[2 * i]; c = rim[(2 * i + 1) % n2]
        tris.append((mid[i], a, b)); tris.append((mid[i], b, c)); tris.append((mid[i], c, mid[j]))
        # the underside closes on every rim vertex, so no light shows through a scallop
        tris.append((under, b, a)); tris.append((under, c, b))
    uvs = [tuple(((pol[k][0] - 0.5) * tile + 0.5 + off[0], (pol[k][1] - 0.5) * tile + 0.5 + off[1]) for k in tri) for tri in tris]
    tcols = [tuple(cols[k] for k in tri) for tri in tris]
    mesh.add(pts, tris, uvs, tcols)


# where the four painted leaf sprays (and pine boughs) sit in their 1024 square sheet
CUT_CELLS = [(0.0, 0.5), (0.5, 0.5), (0.0, 0.0), (0.5, 0.0)]
# which way each spray grows in its cell, as (base u, base v, tip u, tip v) in cell units: the
# card's long axis runs from the twig to the leaf tips
LEAF_GROW = [(0.3, 0.14, 0.53, 0.9), (0.17, 0.17, 0.6, 0.86), (0.5, 0.12, 0.5, 0.93), (0.16, 0.82, 0.72, 0.2)]


BOUGH_GROW = [(0.14, 0.81, 0.55, 0.2), (0.17, 0.86, 0.75, 0.1), (0.64, 0.89, 0.42, 0.1), (0.89, 0.81, 0.1, 0.25)]


def _unit(v):
    v = np.array(v, dtype=np.float64)
    n = np.linalg.norm(v)
    return v / n if n > 1e-9 else v


def card(mesh, base, along, across, length, width, cell, grow, centre, shade=(0.62, 1.0)):
    """One alpha cutout card: a quad from `base` along `along`, `width` wide, showing one spray
    of the sheet with its twig at the base. Shaded as part of the clump round `centre`."""
    base = np.array(base, dtype=np.float64)
    along = _unit(along); across = _unit(across)
    u0, v0 = cell
    bu, bv, tu, tv = grow
    g = np.array([tu - bu, tv - bv]); gl = np.linalg.norm(g); g /= gl
    side = np.array([g[1], -g[0]])
    half = 0.5 * width / length * gl  # the card's half width in cell units, keeping the paint square
    pts = []; uvs = []; cols = []; nrm = []
    for t, s_ in ((0.0, -1.0), (0.0, 1.0), (1.0, 1.0), (1.0, -1.0)):
        p = base + along * (length * t) + across * (0.5 * width * s_)
        pts.append(tuple(p))
        cu = bu + g[0] * gl * t + side[0] * half * s_
        cv = bv + g[1] * gl * t + side[1] * half * s_
        uvs.append((u0 + 0.5 * min(0.995, max(0.005, cu)), v0 + 0.5 * min(0.995, max(0.005, cv))))
        cols.append(shade[0] + (shade[1] - shade[0]) * t)
        nrm.append(tuple(_unit(p - np.array(centre) + np.array([0, 0, 0.35 * length]))))
    tris = [(0, 1, 2), (0, 2, 3)]
    mesh.add(pts, tris, [tuple(uvs[k] for k in tri) for tri in tris], [tuple(cols[k] for k in tri) for tri in tris],
             [tuple(nrm[k] for k in tri) for tri in tris])


def leaf_clump(mesh, centre, radius, height, rng, cards=6, crown=2, shade=1.0):
    """One leaf clump as cutouts: a small solid heart, a ring of sprays fanning out and down
    over it, and crossed sprays standing through the top. 10 + 2 * (cards + crown) triangles."""
    cx, cy, cz = centre
    c = np.array(centre, dtype=np.float64) + np.array([0, 0, height * 0.42])
    # the heart: a squashed low blob, painted from the dense middle of a spray
    cell = CUT_CELLS[rng.randrange(3)]
    hu, hv = cell[0] + 0.25, cell[1] + 0.27
    pts = [(cx, cy, cz + height * 0.92)]
    huv = [(hu, hv)]; hcol = [0.8 * shade]
    rot = rng.uniform(0, math.tau)
    for i in range(5):
        a = rot + math.tau * i / 5
        pts.append((cx + math.cos(a) * radius * 0.62, cy + math.sin(a) * radius * 0.62, cz + height * 0.42))
        huv.append((hu + math.cos(a) * 0.075, hv + math.sin(a) * 0.075)); hcol.append(0.62 * shade)
    pts.append((cx, cy, cz + height * 0.1)); huv.append((hu + 0.01, hv - 0.01)); hcol.append(0.4 * shade)
    tris = []
    for i in range(5):
        j = (i + 1) % 5
        tris.append((0, 1 + i, 1 + j)); tris.append((6, 1 + j, 1 + i))
    mesh.add(pts, tris, [tuple(huv[k] for k in t) for t in tris], [tuple(hcol[k] for k in t) for t in tris],
             [tuple(tuple(_unit(np.array(pts[k]) - c + np.array([0, 0, 0.2 * height]))) for k in t) for t in tris])
    # the ring: sprays leaving the heart, alternating a little up and a little down
    for i in range(cards):
        a = rot + math.tau * (i + rng.uniform(-0.18, 0.18)) / cards
        er = np.array([math.cos(a), math.sin(a), 0.0]); et = np.array([-math.sin(a), math.cos(a), 0.0])
        pitch = math.radians(rng.uniform(8, 30) if i % 2 == 0 else rng.uniform(-28, -6))
        along = er * math.cos(pitch) + np.array([0, 0, math.sin(pitch)])
        roll = math.radians(rng.uniform(-22, 22))
        across = et * math.cos(roll) + np.cross(along, et) * math.sin(roll)
        base = np.array([cx, cy, cz + height * (0.5 if i % 2 == 0 else 0.36)]) + er * radius * 0.12
        k = rng.randrange(4)
        card(mesh, base, along, across, radius * rng.uniform(1.0, 1.18), radius * rng.uniform(0.95, 1.15), CUT_CELLS[k], LEAF_GROW[k], c,
             shade=(0.6 * shade, (1.0 if i % 2 == 0 else 0.86) * shade))
    # the crown: sprays standing up through the top, crossed
    for i in range(crown):
        a = rot + math.pi * i / max(1, crown) + rng.uniform(-0.3, 0.3)
        e = np.array([math.cos(a), math.sin(a), 0.0])
        lean = np.array([rng.uniform(-0.25, 0.25), rng.uniform(-0.25, 0.25), 1.0])
        k = rng.randrange(3)
        card(mesh, np.array([cx, cy, cz + height * 0.34]), lean, e, height * rng.uniform(0.95, 1.12), radius * rng.uniform(1.25, 1.5), CUT_CELLS[k], LEAF_GROW[k], c,
             shade=(0.66 * shade, 1.0 * shade))


def bough_tier(mesh, centre, radius, height, rng, sides=6, shade=1.0, sag=0.3):
    """One pine skirt as cutouts: a small solid cone and a ring of boughs drooping out past it."""
    cx, cy, cz = centre
    c = np.array([cx, cy, cz + height * 0.5])
    rot = rng.uniform(0, math.tau)
    cell = CUT_CELLS[rng.randrange(4)]
    hu, hv = cell[0] + 0.25, cell[1] + 0.3
    pts = [(cx, cy, cz + height)]; huv = [(hu, hv + 0.06)]; hcol = [0.9 * shade]
    for i in range(5):
        a = rot + math.tau * i / 5
        pts.append((cx + math.cos(a) * radius * 0.5, cy + math.sin(a) * radius * 0.5, cz + height * 0.12))
        huv.append((hu + math.cos(a) * 0.07, hv - 0.05 + math.sin(a) * 0.03)); hcol.append(0.5 * shade)
    tris = [(0, 1 + i, 1 + (i + 1) % 5) for i in range(5)]
    mesh.add(pts, tris, [tuple(huv[k] for k in t) for t in tris], [tuple(hcol[k] for k in t) for t in tris],
             [tuple(tuple(_unit(np.array(pts[k]) - c + np.array([0, 0, 0.5 * height]))) for k in t) for t in tris])
    for i in range(sides):
        a = rot + math.tau * (i + rng.uniform(-0.15, 0.15)) / sides
        er = np.array([math.cos(a), math.sin(a), 0.0]); et = np.array([-math.sin(a), math.cos(a), 0.0])
        pitch = math.radians(-rng.uniform(20, 38) - 40 * (sag - 0.3))
        along = er * math.cos(pitch) + np.array([0, 0, math.sin(pitch)])
        base = np.array([cx, cy, cz + height * 0.72]) + er * radius * 0.04
        k = rng.randrange(4)
        card(mesh, base, along, et, radius * rng.uniform(1.05, 1.2), radius * rng.uniform(0.9, 1.1), CUT_CELLS[k], BOUGH_GROW[k], c,
             shade=(0.95 * shade, 0.7 * shade))


GOLDEN = math.pi * (3.0 - math.sqrt(5.0))
# how many yards one repeat of the leaf tile covers on a crown: five painted clusters across,
# so a cluster is a hand span and a crown is hundreds of them (his word: the leaves of the old
# painted worlds are SMALL; 2.1 was tried and the vale oaks read worse side by side as well)
LEAF_TILE = 1.3
CROWN_GROW = 1.16
CROWN_DROP = 0.2
# the hem of leaves every broadleaf lobe hangs from its waist (a share of the lobe's radius)
HEM = {'drop': 0.62, 'pull': 0.2, 'stretch': 1.25, 'shade': 0.84}


def spray(mesh, base, grow, across, length, width, k, grows, crown, lobe_n, tone):
    """One small leaf card showing the WHOLE of spray `k` of the sheet, turned in its own plane so
    the painted twig sits at `base` and the leaves run along `grow` for `length`. It is SHADED as a
    patch of the whole crown: its normals come from the crown's rounded shape (blended with its
    own lobe), and it is darker low in the crown and at its own base, so the crown lights as one
    soft volume with depth."""
    cc, crad, z0, z1 = crown
    u0, v0 = CUT_CELLS[k]
    bu, bv, tu, tv = grows[k]
    g = np.array([tu - bu, tv - bv]); gl = np.linalg.norm(g); g /= gl
    side = np.array([g[1], -g[0]])
    scale = length / gl  # yards per cell unit
    wide = width / length
    pts = []; uvs = []; cols = []; nrm = []
    inset = 0.004
    for cu, cv in ((0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0)):
        q = np.array([cu - bu, cv - bv])
        a = float(q @ g); c = float(q @ side)
        p = base + grow * (a * scale) + across * (c * scale * wide)
        pts.append(tuple(p))
        uvs.append((u0 + 0.5 * min(1 - inset, max(inset, cu)), v0 + 0.5 * min(1 - inset, max(inset, cv))))
        t = min(1.0, max(0.0, a / gl))
        height = min(1.0, max(0.0, (p[2] - z0) / max(1e-6, z1 - z0)))
        cols.append(tone * (0.44 + 0.56 * height) * (0.78 + 0.22 * t))
        round_n = _unit((p - cc) / crad + np.array([0.0, 0.0, 0.25]))
        nrm.append(tuple(_unit(round_n * 0.65 + lobe_n * 0.35)))
    tris = [(0, 1, 2), (0, 2, 3)]
    mesh.add(pts, tris, [tuple(uvs[q] for q in tri) for tri in tris], [tuple(cols[q] for q in tri) for tri in tris],
             [tuple(nrm[q] for q in tri) for tri in tris])


def leaf_shell(mesh, c, axis, radius, height, rng, crown, tone, segs=8, end=2.0, k=1.0, lump=0.1, dark=1.0, rings=3, fade=0.5, skirt=None, thin=(0.55, 0.92)):
    """One layer of leaves: a dome from the top of a lobe down past its waist, lumpy, with a ragged
    rim that scallops and droops. It carries the leaf tile at its true size (Mesh.box_map), and
    the tile is a LACE (leaves with gaps between them), so the dome reads as a mass of small
    leaves with a broken edge and never as a card. Its normals are the crown's rounded shape, so
    the whole crown lights as one soft volume; it is light on its top and dark at its rim, so
    each lobe sits over the one below. segs * (2 * rings - 1) triangles."""
    cc, crad, z0, z1 = crown
    ax = _unit(axis)
    e1 = _unit(np.cross(ax, np.array([0.0, 1.0, 0.0]) if abs(ax[1]) < 0.9 else np.array([1.0, 0.0, 0.0])))
    e2 = np.cross(ax, e1)
    rot = rng.uniform(0, math.tau)
    off = (rng.uniform(0, 1), rng.uniform(0, 1))
    pts = []; cols = []; nrm = []

    def put(th, ph, kk):
        st, ct = math.sin(th), math.cos(th)
        p = c + e1 * (radius * kk * st * math.cos(ph)) + e2 * (radius * kk * st * math.sin(ph)) + ax * (height * kk * ct)
        pts.append(tuple(p))
        local = min(1.0, max(0.0, (ct + 0.5) / 1.5))
        hgt = min(1.0, max(0.0, (p[2] - z0) / max(1e-6, z1 - z0)))
        v = tone * dark * (SHADE['floor'] + (1.0 - SHADE['floor']) * local ** 0.9) * (SHADE['low'] + (1.0 - SHADE['low']) * hgt)
        cols.append((v, v, v, 1.0))
        own = _unit(e1 * (st * math.cos(ph)) + e2 * (st * math.sin(ph)) + ax * (ct * radius / max(1e-6, height)))
        nrm.append(tuple(_unit(_unit((p - cc) / crad) * 0.32 + own * 0.68 + np.array([0.0, 0.0, 0.22]))))
        return len(pts) - 1

    top = put(0.0, 0.0, k * rng.uniform(0.96, 1.04))
    loops = []
    for ri in range(rings):
        th = end * (ri + 1) / rings
        last = ri == rings - 1
        loop = []
        for i in range(segs):
            ph = rot + math.tau * (i + 0.5 * ri + rng.uniform(-0.12, 0.12)) / segs
            kk = k * rng.uniform(1.0 - lump, 1.0 + lump)
            t2 = th
            if last:
                # the ragged rim: long and short by turns, the long ones hanging lower
                long = i % 2 == 0
                kk *= 1.1 if long else 0.9
                t2 = th * (rng.uniform(1.0, 1.1) if long else rng.uniform(0.84, 0.94))
            loop.append(put(t2, ph, kk))
            # the lace thins in patches (lace_alpha), so a dome is never one even sheet and its
            # outline breaks into leaves. What shows through a thinned patch is the dome inside
            # it, which is whole and leaf coloured: depth, and never the black inside of a crown.
            if thin:
                cols[-1] = cols[-1][:3] + (rng.uniform(thin[0], thin[1]),)
            if last and not skirt:
                # the rim's leaves thin away to nothing (lace_alpha): long tongues keep a few more
                cols[-1] = cols[-1][:3] + (fade * (1.08 if i % 2 == 0 else 0.96),)
        loops.append(loop)
    waist = list(loops[-1])
    if skirt:
        # a CURTAIN hanging from the rim (a willow): the rim keeps its leaves and a band of lace
        # falls from it, drawn in a little as it drops, thinning to nothing at a ragged hem
        hem = []
        for i, q in enumerate(loops[-1]):
            p = np.array(pts[q])
            fall = radius * skirt['drop'] * (rng.uniform(0.85, 1.12) if i % 2 == 0 else rng.uniform(0.5, 0.75))
            fall = min(fall, max(0.0, p[2] - skirt.get('floor', 0.0)))
            inward = np.array([c[0] - p[0], c[1] - p[1], 0.0]) * skirt.get('pull', 0.12)
            pts.append(tuple(p + inward - np.array([0.0, 0.0, fall])))
            v = cols[q][0] * skirt.get('shade', 0.78)
            cols.append((v, v, v, fade))
            nrm.append(nrm[q])
            hem.append(len(pts) - 1)
        loops.append(hem)
        rings += 1
    tris = [(top, loops[0][i], loops[0][(i + 1) % segs]) for i in range(segs)]
    for ri in range(rings - 1):
        up, dn = loops[ri], loops[ri + 1]
        for i in range(segs):
            j = (i + 1) % segs
            if ri % 2 == 0:
                tris.append((up[i], dn[i], up[j])); tris.append((up[j], dn[i], dn[j]))
            else:
                tris.append((up[i], dn[(i - 1) % segs], dn[i])); tris.append((up[i], dn[i], up[j]))
    # (ou, ov, stretch down the tree, turn): a hanging hem keeps the tile upright, a plain dome
    # turns it
    off = off + ((skirt.get('stretch', 1.0), 0.0) if skirt else (1.0, rng.uniform(0, math.tau)))
    mesh.add(pts, tris, [((0.0, 0.0),) * 3 for _ in tris], [tuple(cols[q] for q in t) for t in tris],
             [tuple(nrm[q] for q in t) for t in tris], box=off)
    return [np.array(pts[q]) for q in waist]


def curtain_ring(mesh, rim, c, radius, rng, crown, tone, cfg):
    """A willow's curtain: painted strands hanging from a lobe's waist all the way round, each
    strip following the rim (never a card standing out from it), every strip its own length so
    the hem is ragged and the trunk shows between them."""
    cc, crad, z0, z1 = crown
    kind = cfg.get('kind', 'willow')
    per = cfg.get('per', 2)
    aspect = None
    pts = []; uvs = []; cols = []; nrm = []; tris = []
    n = len(rim)
    for i in range(n):
        a, b = rim[i], rim[(i + 1) % n]
        for j in range(per):
            if rng.random() < cfg.get('gap', 0.18):
                continue  # a gap in the curtain
            p0 = a + (b - a) * (j / per); p1 = a + (b - a) * ((j + 1) / per)
            mid = (p0 + p1) * 0.5
            fall = radius * cfg.get('drop', 1.2) * rng.uniform(0.5, 1.1)
            fall = min(fall, max(0.0, mid[2] - cfg.get('floor', 0.12)))
            if fall < radius * 0.15:
                continue
            u0, u1 = STRANDS[kind][rng.randrange(len(STRANDS[kind]))]
            if rng.random() < 0.5:
                u0, u1 = u1, u0
            inward = np.array([c[0] - mid[0], c[1] - mid[1], 0.0]) * cfg.get('pull', 0.08)
            outn = _unit(np.array([mid[0] - c[0], mid[1] - c[1], 0.0]) + np.array([0.0, 0.0, 0.5]))
            base = len(pts)
            for q, uu in ((p0, u0), (p1, u1)):
                pts.append(tuple(q + np.array([0.0, 0.0, radius * 0.04]))); uvs.append((uu, STRAND_V[1])); cols.append(tone)
                pts.append(tuple(q + inward - np.array([0.0, 0.0, fall]))); uvs.append((uu, STRAND_V[0])); cols.append(tone * 0.72)
                nrm.extend([tuple(outn), tuple(outn)])
            tris.extend([(base, base + 1, base + 3), (base, base + 3, base + 2)])
    if tris:
        mesh.add(pts, tris, [tuple(uvs[q] for q in t) for t in tris], [tuple(cols[q] for q in t) for t in tris], [tuple(nrm[q] for q in t) for t in tris])


def snow_bake(mesh, cfg):
    """A snow-capped tree for a snowy zone. The game gives a tree ONE leaf colour, so snow cannot
    be a tint: a snowy variant is its own model, drawn under a white leaf colour, with the leaf's
    own colour baked into its vertex colour wherever no snow lies. Snow lies on what faces up (by
    the crown's rounded normals: the tops of the domes and tiers), thins down their shoulders, and
    leaves the hanging hems bare, so every tier is a white cap over dark boughs."""
    leaf = np.array(cfg['leaf'], dtype=np.float64)
    white = np.array(cfg.get('white', (0.9, 0.94, 1.0)), dtype=np.float64)
    lo, hi = cfg.get('from', 0.34), cfg.get('to', 0.74)
    for i in range(len(mesh.t)):
        n = mesh.nrm[i]
        out = []
        for k in range(3):
            c = mesh.col[i][k]
            c = c if isinstance(c, tuple) else (c, c, c)
            v = c[0]; a = c[3] if len(c) > 3 else 1.0
            t = min(1.0, max(0.0, ((n[k][2] if n else 0.0) - lo) / (hi - lo)))
            t = t * t * (3.0 - 2.0 * t)
            rgb = leaf * v * (1.0 - t) + white * (0.82 + 0.18 * min(1.0, v)) * t
            out.append((float(rgb[0]), float(rgb[1]), float(rgb[2]), a))
        mesh.col[i] = tuple(out)


def leaf_lobe(mesh, centre, radius, height, rng, crown, reach=2.0, tone=1.0, tufts=1, lean=0.3, skirt=None, hang=None, segs=7):
    """One lobe of a crown, the way the old painted worlds build a tree: LAYERS of leaf domes and no
    loose cards. An outer dome of leaf lace leaning out from the crown's middle, a darker dome
    inside it (seen through the lace's gaps, which is the depth of a real canopy and the dapple
    of its surface), and a few small domes budding off its shoulder so the outline is lumps of
    leaves and never one smooth ball."""
    c = np.array(centre, dtype=np.float64)
    cc, crad, z0, z1 = crown
    out = np.array([c[0] - cc[0], c[1] - cc[1], 0.0])
    on = np.linalg.norm(out)
    out = out / on if on > 1e-4 else np.zeros(3)
    axis = _unit(np.array([0.0, 0.0, 1.0]) + out * lean * min(1.0, on / max(1e-6, float(crad[0]))) * 2.0)
    # the outer dome stops at its waist and a HEM of leaves hangs from there (short on an oak,
    # a curtain on a willow): the limbs go up into hanging leaves, and no crown is a cap with a
    # flat underside perched on a fork
    strands = skirt.get('strands') if skirt else None
    if strands:
        skirt = None
    hem = skirt or HEM
    rim = leaf_shell(mesh, c, axis, radius, height, rng, crown, tone, segs=segs, end=min(reach, 1.62), k=1.0, lump=0.14, rings=2, skirt=hem)
    if strands and hang is not None:
        curtain_ring(hang, rim, c, radius, rng, crown, tone, strands)
    inner = dict(skirt, drop=skirt['drop'] * 0.8, shade=0.9) if skirt else None
    leaf_shell(mesh, c - axis * height * 0.04, axis, radius, height, rng, crown, tone, segs=5, end=min(reach, 1.9), k=0.76, lump=0.06, dark=SHADE['inner'], rings=2,
               fade=0.5 if skirt else 0.7, skirt=inner, thin=None)
    start = rng.uniform(0, math.tau)
    for j in range(tufts):
        # a small dome budding off the shoulder, leaning the way it grows
        ph = start + math.tau * (j + rng.uniform(-0.25, 0.25)) / max(1, tufts)
        th = rng.uniform(0.7, 1.35)
        d = _unit(np.array([math.sin(th) * math.cos(ph), math.sin(th) * math.sin(ph), math.cos(th) * radius / max(1e-6, height)]))
        at = c + np.array([radius * math.sin(th) * math.cos(ph), radius * math.sin(th) * math.sin(ph), height * math.cos(th)]) * 0.86
        r2 = radius * rng.uniform(0.4, 0.56)
        leaf_shell(mesh, at, _unit(d * 0.7 + np.array([0.0, 0.0, 0.7])), r2, r2 * (height / radius) * rng.uniform(0.9, 1.1), rng, crown,
                   tone * rng.uniform(0.96, 1.08), segs=5, end=2.1, k=1.0, lump=0.1, rings=2)


# How dark a crown's shade runs (trees.json crown_shade): `floor` is the underside of a lobe
# against its top, `low` the foot of the crown against its head, `inner` the dome inside a lobe.
SHADE = {'floor': 0.52, 'low': 0.8, 'inner': 0.7}

# how many yards one repeat of the needle tile covers on a fir
NEEDLE_TILE = 1.7


def fir_tier(mesh, centre, radius, height, rng, crown, tone=1.0, sag=0.3, inner=True):
    """One skirt of a fir, built like a broadleaf lobe: a low wide dome of needles with a ragged
    hem flaring out and down as the bough tips, and a darker dome inside it. No bough cards: a
    card's painted cell carried loose scraps of its neighbours, which hung in the air beside the
    tree as floating polygons."""
    c = np.array(centre, dtype=np.float64)
    up = np.array([0.0, 0.0, 1.0])
    hem = {'drop': 0.34 + sag * 0.55, 'pull': -0.14, 'stretch': 1.0, 'shade': 0.8}
    leaf_shell(mesh, c, up, radius * 0.9, height * 1.05, rng, crown, tone, segs=6, end=1.38, k=1.0, lump=0.1, rings=2, skirt=hem, thin=(0.68, 0.96))
    if inner:
        leaf_shell(mesh, c - up * height * 0.05, up, radius * 0.9, height * 1.05, rng, crown, tone, segs=4, end=1.45, k=0.72, lump=0.05, dark=0.66, rings=2, fade=0.7, thin=None)


def bough_ring(mesh, centre, radius, height, rng, crown, boughs=9, tone=1.0, sag=0.3):
    """One pine skirt: a small dark cone and two staggered rows of drooping boughs round it."""
    c = np.array(centre, dtype=np.float64)
    cc, crad, z0, z1 = crown
    rot = rng.uniform(0, math.tau)
    mu, mv = CUT_CELLS[3][0] + 0.25, CUT_CELLS[3][1] + 0.25
    pts = [tuple(c + np.array([0, 0, height * 1.02]))]; huv = [(mu, mv + 0.2)]
    for i in range(6):
        a = rot + math.tau * i / 6
        pts.append(tuple(c + np.array([math.cos(a) * radius * 0.74, math.sin(a) * radius * 0.74, -height * 0.02])))
        huv.append((mu + 0.22 * math.cos(a), mv - 0.12 + 0.08 * math.sin(a)))
    tris = [(0, 1 + i, 1 + (i + 1) % 6) for i in range(6)]

    def mass_tone(p):
        hgt = min(1.0, max(0.0, (p[2] - z0) / max(1e-6, z1 - z0)))
        return tone * (0.36 + 0.5 * hgt)

    mesh.add(pts, tris, [tuple(huv[q] for q in t) for t in tris], [tuple(mass_tone(pts[q]) for q in t) for t in tris],
             [tuple(tuple(_unit((np.array(pts[q]) - cc) / crad + np.array([0, 0, 0.3]))) for q in t) for t in tris])
    for i in range(boughs):
        upper = i % 2 == 1
        a = rot + math.tau * (i + rng.uniform(-0.2, 0.2)) / boughs
        er = np.array([math.cos(a), math.sin(a), 0.0]); et = np.array([-math.sin(a), math.cos(a), 0.0])
        pitch = math.radians(-(rng.uniform(16, 30) if upper else rng.uniform(30, 46)) - 40 * (sag - 0.3))
        grow = _unit(er * math.cos(pitch) + np.array([0, 0, math.sin(pitch)]))
        roll = math.radians(rng.uniform(-14, 14))
        lobe_n = _unit(er * 0.6 + np.array([0, 0, 0.8]))
        across = _unit(et * math.cos(roll) + lobe_n * math.sin(roll))
        L = radius * (0.86 if upper else 1.12) * rng.uniform(0.92, 1.1)
        base = c + np.array([0, 0, height * (0.86 if upper else 0.6)]) + er * radius * 0.03
        spray(mesh, base, grow, across, L, L * rng.uniform(0.8, 1.0), rng.randrange(3), BOUGH_GROW, crown, lobe_n, tone * rng.uniform(0.92, 1.06))


def needle_tier(mesh, centre, radius, height, rng, sides=7, shade=1.0, sag=0.3):
    """One pine skirt: a cone with a ragged drooping rim. 2 * sides triangles."""
    cx, cy, cz = centre
    rot = rng.uniform(0, math.tau)
    u0 = rng.uniform(0, 1)
    n = sides * 2
    pts = [(cx, cy, cz + height)]
    cols = [1.0 * shade]
    rimuv = []
    for i in range(n):
        tip = i % 2 == 0
        r = radius * (1.0 if tip else 0.72) * rng.uniform(0.92, 1.08)
        z = cz - (height * sag if tip else 0.0) * rng.uniform(0.8, 1.2)
        ang = rot + math.tau * i / n
        pts.append((cx + math.cos(ang) * r, cy + math.sin(ang) * r, z))
        cols.append((0.76 if tip else 0.58) * shade)
        rimuv.append((u0 + 2.0 * i / n, 0.04 if tip else 0.22))
    tris = []; uvs = []
    for i in range(n):
        j = (i + 1) % n
        tris.append((0, 1 + i, 1 + j))
        ub = rimuv[i][0]; uc = rimuv[j][0] + (2.0 if j == 0 else 0.0)
        uvs.append(((0.5 * (ub + uc), 0.96), (ub, rimuv[i][1]), (uc, rimuv[j][1])))
    tcols = [tuple(cols[k] for k in tri) for tri in tris]
    mesh.add(pts, tris, uvs, tcols)


def tube(mesh, rings, sides, shade=(0.8, 1.0)):
    """A modelled trunk through (z, radius, dx, dy) rings, wearing the elder's bole bark."""
    u0, v0 = ATLAS_CELL['elder']
    pts = []; uvrow = []; cols = []
    for k, (z, r, dx, dy) in enumerate(rings):
        v = k / (len(rings) - 1)
        for i in range(sides + 1):
            ang = math.tau * i / sides
            pts.append((dx + math.cos(ang) * r, dy + math.sin(ang) * r, z))
            # one turn of the elder's bole, between its roots and its fork
            uvrow.append((u0 + 0.5 * (1.0 - SEAM) * i / sides, v0 + 0.14 + 0.36 * v))
            cols.append(shade[0] + (shade[1] - shade[0]) * v)
    tris = []; uvs = []; tcols = []
    w = sides + 1
    for k in range(len(rings) - 1):
        for i in range(sides):
            a = k * w + i; b = a + 1; c = a + w; d = c + 1
            for tri in ((a, b, d), (a, d, c)):
                tris.append(tri); uvs.append(tuple(uvrow[q] for q in tri)); tcols.append(tuple(cols[q] for q in tri))
    mesh.add(pts, tris, uvs, tcols)


def trunk_mesh(trunk, kind, spec, xy):
    """The shaped trunk as a Mesh, on its cell of the bark atlas, and the point shaper."""
    spec = dict(spec)
    sx, sy, sz = spec.get('scale', (1, 1, 1))
    spec['scale'] = (sx * xy, sy * xy, sz)
    fn, flipped = shaper(spec)
    base = trunk['verts']
    if 'slim' in trunk:
        # how far the ridges stand off the trunk: a scattered tree keeps its roots near its collider
        base = trunk['slim'] + (base - trunk['slim']) * spec.get('flare', 1.0)
    if 'grid' in trunk:
        # THE FOOT IS THE WIDEST PART. The paintings tuck the root flare in where it meets the
        # ground, and modelled true that left a bulb whose narrow base sat ON the ground like an
        # onion (seen at once on Low, with no grass to hide it). Below the height where the
        # flare is widest, every ring is carried out to at least the ring above it, a little
        # more each ring down, so the trunk spreads INTO the ground.
        base = base.copy()
        n_rings, w, heights = trunk['grid']
        foot = spec.get('foot', 0.34) * heights[-1]
        for ri in range(n_rings - 2, -1, -1):
            if heights[ri] > foot:
                continue
            lo = base[ri * w:(ri + 1) * w]; hi = base[(ri + 1) * w:(ri + 2) * w]
            rl = np.hypot(lo[:, 0], lo[:, 1]); rh = np.hypot(hi[:, 0], hi[:, 1]) * 1.03
            k = np.where(rl < rh, rh / np.maximum(rl, 1e-9), 1.0)
            lo[:, 0] *= k; lo[:, 1] *= k
    verts = fn(base)
    uvs = trunk['uvs'].copy()
    if kind in ATLAS_CELL:
        u0, v0 = ATLAS_CELL[kind]
        uvs[:, :, 0] = uvs[:, :, 0] * 0.5 + u0
        uvs[:, :, 1] = uvs[:, :, 1] + v0
    tint = spec.get('bark_tint', (1.0, 1.0, 1.0))
    zmax = verts[:, 2].max()
    m = Mesh()
    out_t = []; out_uv = []; out_c = []
    order = (0, 2, 1) if flipped else (0, 1, 2)
    for tri, tuv in zip(trunk['tris'], uvs):
        out_t.append(tuple(int(tri[k]) for k in order))
        out_uv.append(tuple(tuple(tuv[k]) for k in order))
        cs = []
        for k in order:
            z = verts[tri[k], 2] / zmax
            # a soft baked shade: darker in the roots and up under the crown
            s = 0.8 + 0.2 * min(1.0, z * 2.4) - 0.12 * max(0.0, z - 0.72) * 3.5
            cs.append((s * tint[0], s * tint[1], s * tint[2]))
        out_c.append(tuple(cs))
    m.add([tuple(v) for v in verts], out_t, out_uv, out_c)
    return m, fn


def pine_profile(path):
    """Half width of the painted pine at each height, 0 (ground) to 1 (tip), from its front view,
    and how far up the bare trunk shows."""
    px = pixels_of(bpy.data.images.load(path))
    rgb = px[:, :, :3]
    bg = np.median(np.concatenate([rgb[:20, :20].reshape(-1, 3), rgb[-20:, -20:].reshape(-1, 3)]), axis=0)
    mask = np.abs(rgb - bg).sum(axis=2) > 0.16
    rows = np.where(mask.sum(axis=1) > 3)[0]
    y0, y1 = rows[0], rows[-1]  # image rows run bottom to top
    green = (rgb[:, :, 1] > rgb[:, :, 0] * 1.08) & mask
    widths = []; needle = []
    for y in range(y0, y1 + 1):
        xs = np.where(mask[y])[0]
        widths.append((xs[-1] - xs[0]) if len(xs) else 0)
        needle.append(green[y].sum() > 0.5 * max(1, mask[y].sum()))
    widths = np.array(widths, dtype=np.float64) / (y1 - y0) * 0.5
    first = next((i for i, g in enumerate(needle) if g), 0)
    return widths, first / len(widths)


def pine_tiers(widths, start, count):
    """Split the painted silhouette above the bare trunk into `count` skirts: each skirt's rim
    is the widest row in its band and its tip reaches a little into the band above."""
    n = len(widths)
    lo = int(start * n)
    edges = np.linspace(lo, n - 1, count + 1).astype(int)
    tiers = []
    for k in range(count):
        a, b = edges[k], edges[k + 1]
        band = widths[a:b]
        peak = a + int(np.argmax(band[: max(1, int(len(band) * 0.6))]))
        rim_z = peak / n
        top_z = min(1.0, (b + (edges[k + 2] - b) * 0.45) / n) if k + 2 <= count else 1.0
        tiers.append((rim_z, float(widths[peak]), top_z - rim_z))
    return tiers


# ---------------------------------------------------------------- painted views

def erode(mask, steps=1):
    m = mask.copy()
    for _ in range(steps):
        m = m & np.roll(m, 1, 0) & np.roll(m, -1, 0) & np.roll(m, 1, 1) & np.roll(m, -1, 1)
    return m


def bleed(rgb, mask, steps=64):
    """Carry the paint out past its own edge (each empty pixel takes its painted neighbours'
    mean), so a lookup that lands just off the painting reads bark and never the backdrop."""
    out = rgb.copy(); m = mask.copy()
    for _ in range(steps):
        if m.all():
            break
        acc = np.zeros_like(out); cnt = np.zeros(m.shape, dtype=np.float32)
        for ax, sh in ((0, 1), (0, -1), (1, 1), (1, -1)):
            sm = np.roll(m, sh, axis=ax)
            acc += np.roll(out, sh, axis=ax) * sm[:, :, None]; cnt += sm
        new = (~m) & (cnt > 0)
        out[new] = acc[new] / cnt[new][:, None]
        m = m | new
    if mask.any():
        out[~m] = rgb[mask].mean(axis=0)
    return out


def sample(img, x, y):
    """Bilinear lookup at pixel (x right, y up), clamped to the image."""
    h, w = img.shape[:2]
    x = np.clip(np.asarray(x, dtype=np.float64), 0, w - 1.001); y = np.clip(np.asarray(y, dtype=np.float64), 0, h - 1.001)
    x0 = np.floor(x).astype(int); y0 = np.floor(y).astype(int)
    fx = (x - x0)[..., None]; fy = (y - y0)[..., None]
    return (img[y0, x0] * (1 - fx) + img[y0, x0 + 1] * fx) * (1 - fy) + (img[y0 + 1, x0] * (1 - fx) + img[y0 + 1, x0 + 1] * fx) * fy


def resize(px, w, h):
    """Resample an image to w by h (bilinear)."""
    sh, sw = px.shape[:2]
    gx, gy = np.meshgrid((np.arange(w) + 0.5) * sw / w - 0.5, (np.arange(h) + 0.5) * sh / h - 0.5)
    return sample(px, gx, gy).astype(np.float32)


def load_view(kind, view):
    """One painted view: its paint carried past its edge, its mask, and the rows of its foot and
    top (image rows run bottom to top here)."""
    px = pixels_of(bpy.data.images.load(os.path.join(KINDS, f'tree_{kind}', f'view_{view}.png')))
    rgb = px[:, :, :3].copy()
    bg = np.median(np.concatenate([rgb[:24, :24].reshape(-1, 3), rgb[-24:, -24:].reshape(-1, 3), rgb[-24:, :24].reshape(-1, 3)]), axis=0)
    mask = np.abs(rgb - bg).sum(axis=2) > 0.13
    rows = np.where(mask.sum(axis=1) > 3)[0]
    y0, y1 = int(rows[0]), int(rows[-1])
    return {'paint': bleed(rgb, erode(mask, 2)), 'mask': mask, 'y0': y0, 'hp': float(y1 - y0)}


def view_extents(view, n=240):
    """The painting's left and right edge at `n` heights from foot (0) to top (1), in pixels."""
    mask = view['mask']; y0 = view['y0']; hp = view['hp']
    hs = np.linspace(0.0, 1.0, n)
    xl = np.zeros(n); xr = np.zeros(n)
    for i, h in enumerate(hs):
        y = int(round(y0 + h * hp))
        band = mask[max(y0, y - 2): int(min(y0 + hp, y + 2)) + 1].any(axis=0)
        xs = np.where(band)[0]
        xl[i], xr[i] = (xs[0], xs[-1]) if len(xs) else (np.nan, np.nan)
    for a in (xl, xr):
        bad = np.isnan(a)
        if bad.any():
            a[bad] = np.interp(hs[bad], hs[~bad], a[~bad])
    return hs, xl, xr


def smooth(a, k=5):
    pad = np.pad(a, k, mode='edge')
    return np.convolve(pad, np.ones(2 * k + 1) / (2 * k + 1), mode='same')[k:-k]


# ---------------------------------------------------------------- the modelled giants

def read_giant(kind):
    """The painted trunk measured: how far it reaches at each height toward +x, -x, +y, -y (in
    trunk heights, off its own axis), where its limbs leave it, and the three views to paint it
    from. The front view looks along +y (image right is +x), the left view along +x (image right
    is -y), the back view along -y (image right is -x)."""
    views = {v: load_view(kind, v) for v in ('front', 'left', 'back')}
    ext = {}
    for v, view in views.items():
        hs, xl, xr = view_extents(view)
        w = smooth(xr - xl)
        k = np.where((hs > 0.2) & (hs < 0.85))[0]
        waist = k[int(np.argmin(w[k]))]
        win = (hs > hs[waist] - 0.05) & (hs < hs[waist] + 0.05)
        xc = float(((xl + xr) * 0.5)[win].mean())
        view['xc'] = xc
        ext[v] = {'neg': smooth((xc - xl) / view['hp'], 2), 'pos': smooth((xr - xc) / view['hp'], 2), 'waist': float(hs[waist]), 'waist_w': float(w[waist] / view['hp'])}
    hs = np.linspace(0.0, 1.0, 240)
    reach = {'+x': 0.5 * (ext['front']['pos'] + ext['back']['neg']), '-x': 0.5 * (ext['front']['neg'] + ext['back']['pos']),
             '+y': ext['left']['neg'], '-y': ext['left']['pos']}
    waist = ext['front']['waist']
    waist_r = 0.25 * (ext['front']['waist_w'] + ext['left']['waist_w'])
    width = reach['+x'] + reach['-x']
    above = np.where((hs > waist) & (width > 2.0 * waist_r * 1.3))[0]
    fork = float(hs[above[0]]) if len(above) else 0.85
    return {'views': views, 'hs': hs, 'reach': reach, 'waist': waist, 'waist_r': waist_r, 'fork': fork}


def giant_reach(g, h, c, s):
    """How far the painted trunk reaches at height h in the direction (c, s): the farthest a
    ridge can stand there and still sit inside both silhouettes."""
    ax = float(np.interp(h, g['hs'], g['reach']['+x' if c >= 0 else '-x']))
    by = float(np.interp(h, g['hs'], g['reach']['+y' if s >= 0 else '-y']))
    return min(ax / max(abs(c), 0.2), by / max(abs(s), 0.2))


def raster(size, tri_uv, tri_p, tri_n):
    """Which surface point (and normal) each texel of a size by size sheet shows."""
    pos = np.zeros((size, size, 3), dtype=np.float32); nrm = np.zeros((size, size, 3), dtype=np.float32)
    hit = np.zeros((size, size), dtype=bool)
    for uv, p, n in zip(tri_uv, tri_p, tri_n):
        x = uv[:, 0] * size - 0.5; y = uv[:, 1] * size - 0.5
        x0 = max(0, int(math.floor(x.min())) - 1); x1 = min(size - 1, int(math.ceil(x.max())) + 1)
        y0 = max(0, int(math.floor(y.min())) - 1); y1 = min(size - 1, int(math.ceil(y.max())) + 1)
        d = (y[1] - y[2]) * (x[0] - x[2]) + (x[2] - x[1]) * (y[0] - y[2])
        if x1 < x0 or y1 < y0 or abs(d) < 1e-9:
            continue
        gx, gy = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1))
        a = ((y[1] - y[2]) * (gx - x[2]) + (x[2] - x[1]) * (gy - y[2])) / d
        b = ((y[2] - y[0]) * (gx - x[2]) + (x[0] - x[2]) * (gy - y[2])) / d
        c = 1.0 - a - b
        inside = (a >= -0.03) & (b >= -0.03) & (c >= -0.03)
        if not inside.any():
            continue
        a = a[inside][:, None]; b = b[inside][:, None]; c = c[inside][:, None]
        pos[gy[inside], gx[inside]] = a * p[0] + b * p[1] + c * p[2]
        nrm[gy[inside], gx[inside]] = a * n[0] + b * n[1] + c * n[2]
        hit[gy[inside], gx[inside]] = True
    return pos, nrm, hit


def paint_from_views(g, size, tri_uv, tri_p, tri_n, grain=None):
    """The trunk's own sheet: every texel takes the painted views it faces, front and back and
    both sides (the right side is the left view mirrored), weighted by how squarely it faces."""
    pos, nrm, hit = raster(size, tri_uv, tri_p, tri_n)
    ln = np.linalg.norm(nrm, axis=2, keepdims=True); nrm = nrm / np.maximum(ln, 1e-6)
    v = g['views']
    looks = [('front', -nrm[:, :, 1], pos[:, :, 0], 1.0), ('back', nrm[:, :, 1], pos[:, :, 0], -1.0),
             ('left', -nrm[:, :, 0], pos[:, :, 1], -1.0), ('left', nrm[:, :, 0], pos[:, :, 1], 1.0)]
    acc = np.zeros((size, size, 3), dtype=np.float64); tot = np.zeros((size, size, 1), dtype=np.float64)
    for name, facing, across, sign in looks:
        view = v[name]
        w = (np.maximum(facing, 0.0) ** 2 + 1e-4)[:, :, None]
        acc += w * sample(view['paint'], view['xc'] + sign * across * view['hp'], view['y0'] + pos[:, :, 2] * view['hp'])
        tot += w
    rgb = (acc / tot).astype(np.float32)
    if grain is not None:
        # The paintings carry the trunk's big forms (its twist, its moss, its hollows) at a few
        # dozen pixels a yard. A player stands against this bark, so the painted bark TILE is laid
        # over them as fine grooves: `round` repeats round the trunk and `up` up its height.
        tile, around, up, strength = grain
        th, tw = tile.shape[:2]
        uu = ((np.arange(size) + 0.5) / size)[None, :] * around % 1.0
        vv = pos[:, :, 2] * up % 1.0
        g_ = sample(tile, np.broadcast_to(uu, vv.shape) * (tw - 1), vv * (th - 1))[:, :, 0]
        rgb = rgb * np.clip(1.0 + (g_ - 1.0) * strength, 0.5, 1.5)[:, :, None]
    out = np.ones((size, size, 4), dtype=np.float32)
    out[:, :, :3] = bleed(np.clip(rgb, 0, 1), hit, steps=16)
    return out


def build_giant(kind, cfg):  # noqa: C901
    """A trunk MODELLED from its three painted views: rings of ridges and valleys standing inside
    the painted silhouettes (thin blades for a kapok's buttress roots, round flutes for a
    colossus), its limbs as tapered tubes, and its bark the paintings laid back onto it. Unit
    height, foot on the origin, in the shape import_trunk hands back."""
    g = read_giant(cfg.get('views', kind))
    rng = random.Random(cfg.get('seed', 7))
    nf = cfg['ridges']
    blade = cfg.get('blade')  # the half angle of a thin buttress blade, radians; None for round flutes
    flute = cfg.get('flute', 0.0)
    twist = math.radians(cfg.get('twist', 0.0))
    fork = cfg.get('fork', g['fork'])
    swell = cfg.get('swell', 0.6)
    gains = [rng.uniform(0.84, 1.0) for _ in range(nf)]
    phase = [math.tau * (k + rng.uniform(-0.1, 0.1)) / nf for k in range(nf)]
    m = 3 if blade else 2
    heights = [min(h, 1.0) * fork for h in cfg['rings']]
    verts = []; slim = []; tris = []; uvs = []
    vmap = lambda h: 0.01 + 0.78 * (h / fork) ** 0.8
    rows = []
    for ri, h in enumerate(heights):
        hh = max(h, 0.012)
        core = min(g['waist_r'] * (1.0 + swell * max(0.0, (g['waist'] - hh) / g['waist']) ** 2),
                   min(giant_reach(g, hh, 1, 0), giant_reach(g, hh, -1, 0), giant_reach(g, hh, 0, 1), giant_reach(g, hh, 0, -1)))
        if hh > g['waist']:
            core = 0.25 * (giant_reach(g, hh, 1, 0) + giant_reach(g, hh, -1, 0) + giant_reach(g, hh, 0, 1) + giant_reach(g, hh, 0, -1))
        ring = []; thin = []
        for k in range(nf):
            ang = phase[k] + twist * h
            ridge = max(core, giant_reach(g, hh, math.cos(ang), math.sin(ang)) * gains[k])
            valley = core * (1.0 - flute)
            if blade:
                d = blade * (1.0 + 0.6 * (1.0 - min(1.0, (ridge - core) / max(1e-6, 2.0 * core))))
                pts = [(ang - d, valley, valley), (ang, ridge, core), (ang + d, valley, valley)]
            else:
                pts = [(ang, ridge, core), (ang + math.pi / nf, valley, valley)]
            for a, r, rs in pts:
                z = h if ri else -0.03
                ring.append((math.cos(a) * r, math.sin(a) * r, z))
                thin.append((math.cos(a) * rs, math.sin(a) * rs, z))
        # arc length round the ring is the texture's u, so a blade's long flanks get their share
        ring.append(ring[0]); thin.append(thin[0])
        slim.extend(thin)
        steps = [0.0]
        for i in range(1, len(ring)):
            steps.append(steps[-1] + math.dist(ring[i - 1], ring[i]))
        rows.append([(p, (steps[i] / steps[-1], vmap(h))) for i, p in enumerate(ring)])
    for row in rows:
        for p, _ in row:
            verts.append(p)
    w = nf * m + 1
    for ri in range(len(rows) - 1):
        for i in range(w - 1):
            a = ri * w + i; b = a + 1; c = a + w; d = c + 1
            for tri, (ra, ia, rb, ib, rc, ic) in (((a, b, d), (ri, i, ri, i + 1, ri + 1, i + 1)), ((a, d, c), (ri, i, ri + 1, i + 1, ri + 1, i))):
                tris.append(tri); uvs.append((rows[ra][ia][1], rows[rb][ib][1], rows[rc][ic][1]))
    # the crown of the trunk, where the limbs leave it
    top = len(rows) - 1
    apex = len(verts); verts.append((0.0, 0.0, fork + 0.5 * g['waist_r']))
    slim.append(verts[-1])
    for i in range(w - 1):
        a = top * w + i; b = a + 1
        ua = rows[top][i][1]; ub = rows[top][i + 1][1]
        tris.append((a, b, apex)); uvs.append((ua, ub, (0.5 * (ua[0] + ub[0]), 0.815)))
    # the limbs: tapered tubes swept out and up, each on its own strip along the top of the sheet
    tips = []
    limbs = cfg['limbs']
    for li, limb in enumerate(limbs):
        az = math.radians(limb['az']); el = math.radians(limb['el']); L = limb['len']
        r0 = limb.get('r', 0.5) * g['waist_r']
        out = np.array([math.cos(az), math.sin(az), 0.0]); up = np.array([0.0, 0.0, 1.0])
        start = np.array([0.0, 0.0, fork - 0.04]) + out * g['waist_r'] * 0.35
        sides = limb.get('sides', 4); segs = limb.get('segs', 2)
        ring_idx = []
        for s in range(segs + 1):
            t = s / segs
            lift = el + math.radians(limb.get('curl', 18)) * t
            ctr = start + (out * math.cos(el) + up * math.sin(el)) * L * t + up * math.sin(math.radians(limb.get('curl', 18))) * L * 0.25 * t * t
            fwd = _unit(out * math.cos(lift) + up * math.sin(lift))
            side = _unit(np.cross(up, fwd)); nor = np.cross(fwd, side)
            r = r0 * (1.0 - 0.42 * t)
            idx = []
            for i in range(sides + 1):
                a = math.tau * i / sides
                verts.append(tuple(ctr + (side * math.cos(a) + nor * math.sin(a)) * r))
                idx.append((len(verts) - 1, ((li + i / sides * 0.94 + 0.03) / len(limbs), 0.835 + 0.155 * t)))
            ring_idx.append(idx)
        for s in range(segs):
            for i in range(sides):
                a, ua = ring_idx[s][i]; b, ub = ring_idx[s][i + 1]; c, uc = ring_idx[s + 1][i]; d, ud = ring_idx[s + 1][i + 1]
                tris.append((a, b, d)); uvs.append((ua, ub, ud))
                tris.append((a, d, c)); uvs.append((ua, ud, uc))
        end = len(verts); tipc = start + (out * math.cos(el) + up * math.sin(el)) * L + up * math.sin(math.radians(limb.get('curl', 18))) * L * 0.25
        verts.append(tuple(tipc + _unit(out * math.cos(el) + up * math.sin(el)) * r0 * 0.3))
        for i in range(sides):
            a, ua = ring_idx[segs][i]; b, ub = ring_idx[segs][i + 1]
            tris.append((a, b, end)); uvs.append((ua, ub, (0.5 * (ua[0] + ub[0]), 0.995)))
        tips.append(np.array(tipc))
    slim = np.array(slim + verts[len(slim):], dtype=np.float64)  # limbs stand where they are
    verts = np.array(verts, dtype=np.float64)
    tri_idx = np.array(tris, dtype=np.int64); tri_uv = np.array(uvs, dtype=np.float64)
    # smooth normals for the paint's weighting (welded by place, so the u seam does not show)
    fn = np.cross(verts[tri_idx[:, 1]] - verts[tri_idx[:, 0]], verts[tri_idx[:, 2]] - verts[tri_idx[:, 0]])
    keys = {}
    vid = np.array([keys.setdefault(tuple(np.round(p, 5)), len(keys)) for p in verts])
    acc = np.zeros((len(keys), 3))
    for t, n in zip(tri_idx, fn):
        for q in t:
            acc[vid[q]] += n
    vn = acc[vid]; vn /= np.maximum(np.linalg.norm(vn, axis=1, keepdims=True), 1e-9)
    # outward check: a ring wound the wrong way would paint from the far side
    if float((vn[: w] * verts[: w] * np.array([1, 1, 0])).sum()) < 0:
        tri_idx = tri_idx[:, ::-1].copy(); tri_uv = tri_uv[:, ::-1].copy(); vn = -vn
    size = cfg.get('size', 1024)
    grain = None
    if cfg.get('grain'):
        tile = square_tile(os.path.join(PAINT, 'bark_tile.png'), 512)[:, :, :3]
        lum = tile @ np.array([0.2126, 0.7152, 0.0722], dtype=np.float32)
        grain = (np.repeat((lum / lum.mean())[:, :, None], 3, axis=2), cfg['grain'][0], cfg['grain'][1], cfg['grain'][2])
    pixels = paint_from_views(g, size, tri_uv, verts[tri_idx], vn[tri_idx], grain)
    # The views laid back on the model are the GUIDE. The sheet the game wears is that guide
    # painted over by hand (paint/bark_<kind>.png), closed across its seam, with the fine grain.
    sheet, done = painted(f'bark_{kind}', pixels, (size, size))
    if done:
        pixels = bark_grain(seam_close(sheet), cfg['grain'][0], cfg['grain'][1], cfg.get('paint_grain', 0.4)) if cfg.get('grain') else seam_close(sheet)
    # the bole: how wide the trunk itself (ridges aside) stands between a third and half way up
    ringed = slim[: len(rows) * w]
    band = ringed[(ringed[:, 2] > 0.3) & (ringed[:, 2] < 0.5)]
    bole = float(np.hypot(band[:, 0], band[:, 1]).max()) if len(band) else g['waist_r']
    return {'verts': verts, 'slim': slim, 'tris': tri_idx, 'uvs': tri_uv, 'pixels': pixels, 'tips': tips, 'bole': bole, 'fork': fork,
            'grid': (len(rows), w, heights)}


# ---------------------------------------------------------------- strands and fronds

# hanging strands on the lower half of the frond sheet: (u0, u1) of each group, as shares of the
# sheet's width, v running the sheet's height. Willow curtains on the left, vines on the right.
STRANDS = {'willow': [(0.03, 0.178), (0.183, 0.31), (0.311, 0.453)],
           'vine': [(0.549, 0.631), (0.662, 0.743), (0.772, 0.861), (0.888, 0.965), (0.549, 0.743), (0.772, 0.965)]}
STRAND_V = (0.03, 0.982)


def strand(mesh, top, out, length, rng, kind, crown, tone=1.0, bow=0.12):
    """One hanging strand card: it leaves `top` leaning out along `out`, then falls straight. Two
    quads, the paint's top at the top. Lit as part of the crown it hangs from."""
    cc, crad, z0, z1 = crown
    u0, u1 = STRANDS[kind][rng.randrange(len(STRANDS[kind]))]
    width = length * 2.0 * (u1 - u0) / (STRAND_V[1] - STRAND_V[0])  # the sheet is twice as wide as tall
    out = _unit(out); side = _unit(np.cross(np.array([0.0, 0.0, 1.0]), out))
    yaw = rng.uniform(-0.5, 0.5)
    side = _unit(side * math.cos(yaw) + out * math.sin(yaw))
    top = np.array(top, dtype=np.float64)
    spine = [top, top + out * (bow * length) + np.array([0, 0, -0.3 * length]), top + out * (bow * length * 1.15) + np.array([0, 0, -length])]
    pts = []; puv = []; cols = []; nrm = []
    for k, p in enumerate(spine):
        t = (0.0, 0.3, 1.0)[k]
        for s_, uu in ((-0.5, u0), (0.5, u1)):
            q = p + side * (width * s_)
            pts.append(tuple(q)); puv.append((uu, STRAND_V[1] - (STRAND_V[1] - STRAND_V[0]) * t))
            cols.append(tone * (0.6 + 0.4 * t))
            nrm.append(tuple(_unit(out * 0.8 + np.array([0, 0, 0.6]))))
    tris = [(0, 1, 3), (0, 3, 2), (2, 3, 5), (2, 5, 4)]
    mesh.add(pts, tris, [tuple(puv[q] for q in t) for t in tris], [tuple(cols[q] for q in t) for t in tris], [tuple(nrm[q] for q in t) for t in tris])


# the two painted fronds, in units of their own square cell: stem (u, v), tip (u, v), and half the
# painted width across the midrib. The palm sheet holds them green on its top half and dead
# (brown) on its bottom half, frond A on the left and B on the right.
FRONDS = [((0.027, 0.043), (0.904, 0.970), 0.305), ((0.030, 0.125), (0.905, 0.878), 0.32)]
FROND_TAPER = [0.14, 1.0, 1.0, 0.86, 0.3]


def frond(mesh, base, heading, elev, length, rng, crown, k, droop=0.5, fold=24.0, dead=False, segs=4):
    """One palm frond: a strip along an arching midrib, folded down the midrib like a shallow
    roof so it has a face from every side, narrow at the stem and the tip so the card hugs the
    painted leaf. 4 * segs triangles. Its shading is in the paint (a palm carries no vertex
    colour: the game's palm bake keeps position, normal and uv only)."""
    cc, crad, z0, z1 = crown
    (bu, bv), (tu, tv), half = FRONDS[k]
    g = np.array([tu - bu, tv - bv]); gl = np.linalg.norm(g); g /= gl
    sd = np.array([g[1], -g[0]])
    width = length * half / gl
    up = np.array([0.0, 0.0, 1.0])
    out = np.array([math.cos(heading), math.sin(heading), 0.0])
    d0 = out * math.cos(elev) + up * math.sin(elev)
    pts = []; puv = []; nrm = []
    fold_r = math.radians(fold)
    for s in range(segs + 1):
        t = s / segs
        wide = float(np.interp(t, np.linspace(0, 1, len(FROND_TAPER)), FROND_TAPER))
        p = np.array(base) + d0 * (length * t) - up * (droop * length * t * t)
        tan = _unit(d0 - up * (2.0 * droop * t))
        side = _unit(np.cross(tan, up)); nor = np.cross(side, tan)
        for e in (-1.0, 0.0, 1.0):
            q = p + (side * math.cos(fold_r) * e - nor * math.sin(fold_r) * abs(e)) * (width * wide)
            pts.append(tuple(q))
            c = np.array([bu, bv]) + g * (gl * t) + sd * (half * wide * e)
            cu = min(0.996, max(0.004, c[0])); cv = min(0.996, max(0.004, c[1]))
            puv.append(((k + cu) * 0.5, (0.0 if dead else 0.5) + cv * 0.5))
            nrm.append(tuple(_unit((q - cc) / crad * 0.5 + nor * 0.5 + up * 0.35)))
    tris = []
    for s in range(segs):
        a = s * 3
        tris += [(a, a + 1, a + 4), (a, a + 4, a + 3), (a + 1, a + 2, a + 5), (a + 1, a + 5, a + 4)]
    mesh.add(pts, tris, [tuple(puv[q] for q in t) for t in tris], [(1.0, 1.0, 1.0)] * len(tris), [tuple(nrm[q] for q in t) for t in tris])


PALM_BARK_V = 0.88  # the share of the palm bark sheet's height the trunk takes


def read_palm():
    """The painted palm's trunk: its midline and radius from foot to the crown, in trunk heights,
    and its bark straightened off the front and back views into one wrap."""
    views = {v: load_view('palm', v) for v in ('front', 'left', 'back')}
    line = {}
    for v, view in views.items():
        hs, xl, xr = view_extents(view, 400)
        w = xr - xl
        trunk_w = float(np.median(w[(hs > 0.15) & (hs < 0.5)]))
        over = np.where((hs > 0.4) & (w > 2.2 * trunk_w))[0]
        top = float(hs[over[0]]) - 0.012 if len(over) else 0.7
        line[v] = {'hs': hs, 'xl': xl, 'xr': xr, 'top': top}
    top = min(l['top'] for l in line.values())
    ts = np.linspace(0.0, 1.0, 64)

    def mid(v):
        l = line[v]; view = views[v]
        c = np.interp(ts * top, l['hs'], smooth((l['xl'] + l['xr']) * 0.5, 4)); r = np.interp(ts * top, l['hs'], smooth((l['xr'] - l['xl']) * 0.5, 4))
        return c, r, view['hp'] * top

    cf, rf, sf = mid('front'); cl, rl, sl = mid('left'); cb, rb, sb = mid('back')
    def tidy(a, level=False):
        # the painted crown hides the top of the trunk: carry the line on from just below it
        a = smooth(a, 3)
        i0 = int(0.7 * len(a)); i1 = int(0.86 * len(a))
        slope = 0.0 if level else (a[i1] - a[i0]) / (i1 - i0)
        a[i1:] = a[i1] + slope * np.arange(len(a) - i1)
        return a

    x = tidy((cf - cf[0]) / sf)
    y = tidy(-(cl - cl[0]) / sl)
    radius = tidy(0.5 * (rf / sf + rl / sl), level=True)
    # the bark: 128 columns a view, linear in angle round the trunk, front then back
    rows = 1024; cols = 256
    tex = np.ones((rows, cols * 2, 4), dtype=np.float32)
    body = int(rows * PALM_BARK_V)
    tt = np.linspace(0.0, 0.9, body)
    al = (np.arange(cols) + 0.5) / cols * math.pi - math.pi / 2
    for k, (v, c, r, s) in enumerate((('front', cf, rf, sf), ('back', cb, rb, sb))):
        view = views[v]
        cc = np.interp(tt, ts, c)[:, None]; rr = np.interp(tt, ts, r)[:, None]
        px = cc + rr * 0.93 * np.sin(al)[None, :]
        py = view['y0'] + (tt * s)[:, None] + np.zeros_like(px)
        strip = sample(view['paint'], px, py)
        # take most of the painted side shading back out: the game lights the trunk itself
        lum = strip.mean(axis=2).mean(axis=0)
        strip = strip / ((lum / lum.mean()) ** 0.7)[None, :, None]
        tex[:body, k * cols:(k + 1) * cols, :3] = np.clip(strip, 0, 1)
    # The painting gives the trunk its rings at a few dozen pixels a yard, and a player stands
    # against a palm: the painted bark tile is laid over it as fine grain (as on the giants).
    gt = pixels_of(bpy.data.images.load(os.path.join(PAINT, 'bark_tile.png')))[:, :, :3].mean(axis=2)
    gt = gt / gt.mean()
    gh, gw = gt.shape
    uu = ((np.arange(cols * 2) + 0.5) / (cols * 2))[None, :] * 3.0 % 1.0
    vv = ((np.arange(body) + 0.5) / body)[:, None] * 9.0 % 1.0
    g_ = sample(gt[:, :, None], np.broadcast_to(uu, (body, cols * 2)) * (gw - 1), np.broadcast_to(vv, (body, cols * 2)) * (gh - 1))[:, :, 0]
    tex[:body, :, :3] = np.clip(tex[:body, :, :3] * np.clip(1.0 + (g_ - 1.0) * 0.6, 0.55, 1.45)[:, :, None], 0, 1)
    # the same sheet painted over by hand, when it is back from the painter (its body only:
    # the coconut swatch above it is the builder's)
    sheet, done = painted('bark_palm', tex, (cols * 2, rows))
    if done:
        g2 = sample(gt[:, :, None], np.broadcast_to(uu, (body, cols * 2)) * (gw - 1), np.broadcast_to(vv, (body, cols * 2)) * (gh - 1))[:, :, 0]
        tex[:body, :, :3] = np.clip(sheet[:body, :, :3] * np.clip(1.0 + (g2 - 1.0) * 0.3, 0.7, 1.3)[:, :, None], 0, 1)
    # the coconut swatch: the painted nuts' own olive, a little darker toward its foot
    nut = np.array([0.42, 0.40, 0.16], dtype=np.float32)
    for r_ in range(body, rows):
        tex[r_, :, :3] = nut * (0.8 + 0.4 * (r_ - body) / max(1, rows - body))
    return {'x': x, 'y': y, 'r': radius, 'ts': ts, 'pixels': tex}


def build_palm(name, spec, palm, mats):
    """A palm: the painted trunk's own curve (bent, mirrored and leaned per variant), a crown of
    arching folded fronds in three tiers, dead fronds hanging under it and a clutch of coconuts.
    Built so the TRUNK stands `trunk` tall: that is the height the game sizes a palm by."""
    rng = random.Random(spec.get('seed', 1))
    lean = spec.get('lean', 1.0); mirror = -1.0 if spec.get('mirror') else 1.0
    yaw = math.radians(spec.get('yaw', 0)); cy, sy = math.cos(yaw), math.sin(yaw)
    fat = spec.get('fat', 1.0)
    bark = Mesh(); leaves = Mesh()
    ring_t = [0.0, 0.03, 0.08, 0.16, 0.27, 0.38, 0.49, 0.6, 0.71, 0.82, 0.92, 1.0]
    sides = 6
    pts = []; puv = []

    def centre(t):
        x = float(np.interp(t, palm['ts'], palm['x'])) * lean * mirror + spec.get('tip', (0.0, 0.0))[0] * t * t
        y = float(np.interp(t, palm['ts'], palm['y'])) * lean + spec.get('tip', (0.0, 0.0))[1] * t * t
        return np.array([x * cy - y * sy, x * sy + y * cy, t])

    w = sides + 1
    for t in ring_t:
        c = centre(t)
        r = float(np.interp(t, palm['ts'], palm['r'])) * fat * (1.12 if t >= 0.92 else 1.0)
        v = t / 0.9 if t <= 0.9 else 2.0 - t / 0.9
        for i in range(w):
            a = math.tau * i / sides
            pts.append((c[0] + math.cos(a) * r, c[1] + math.sin(a) * r, c[2]))
            # u runs once round the trunk: angle 180 is the left edge of the front strip
            puv.append((0.5 + i / sides, 0.012 + (PALM_BARK_V - 0.024) * min(1.0, max(0.0, v))))
    tris = []
    for k in range(len(ring_t) - 1):
        for i in range(sides):
            a = k * w + i; b = a + 1; c = a + w; d = c + 1
            tris += [(a, b, d), (a, d, c)]
    bark.add(pts, tris, [tuple(puv[q] for q in t) for t in tris], [(1.0, 1.0, 1.0)] * len(tris))
    head = centre(1.0)
    L = spec.get('frond', 0.37)
    crown = (head + np.array([0, 0, 0.02]), np.array([L, L, L * 0.8]), head[2] - L * 0.7, head[2] + L * 0.8)
    # coconuts: small eight-sided nuts tucked under the crown, on a dark patch of the bark
    for i in range(spec.get('nuts', 3)):
        a = rng.uniform(0, math.tau); nr = 0.042 * fat * rng.uniform(0.9, 1.15)
        c = head + np.array([math.cos(a) * 0.06, math.sin(a) * 0.06, -0.05 - 0.022 * i])
        np_ = [tuple(c + np.array(o) * nr) for o in ((1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0), (0, 0, 1.15), (0, 0, -1.15))]
        nt = [(0, 2, 4), (2, 1, 4), (1, 3, 4), (3, 0, 4), (2, 0, 5), (1, 2, 5), (3, 1, 5), (0, 3, 5)]
        bark.add(np_, nt, [((0.3, 0.9), (0.4, 0.9), (0.35, 0.985)), ((0.4, 0.9), (0.5, 0.9), (0.45, 0.985)), ((0.5, 0.9), (0.6, 0.9), (0.55, 0.985)), ((0.6, 0.9), (0.7, 0.9), (0.65, 0.985)),
                              ((0.3, 0.93), (0.4, 0.93), (0.35, 0.9)), ((0.4, 0.93), (0.5, 0.93), (0.45, 0.9)), ((0.5, 0.93), (0.6, 0.93), (0.55, 0.9)), ((0.6, 0.93), (0.7, 0.93), (0.65, 0.9))], [(1.0, 1.0, 1.0)] * 8)
    # the crown: three tiers on a golden-angle spiral, the top standing, the lowest drooping
    tiers = spec.get('tiers', [(5, 62, 0.8, 0.5), (6, 30, 1.0, 0.8), (5, 0, 1.05, 0.95)])
    n = 0
    spin = rng.uniform(0, math.tau)
    for count, el, scale, droop in tiers:
        for i in range(count):
            heading = spin + n * GOLDEN + rng.uniform(-0.15, 0.15); n += 1
            out = np.array([math.cos(heading), math.sin(heading), 0.0])
            frond(leaves, head + out * 0.018 + np.array([0, 0, 0.01]), heading, math.radians(el + rng.uniform(-9, 9)), L * scale * rng.uniform(0.9, 1.1), rng, crown,
                  rng.randrange(2), droop=droop * rng.uniform(0.85, 1.15), fold=rng.uniform(30, 42))
    # the dead fronds: brown, hanging down the trunk under the crown
    for i in range(spec.get('dead', 3)):
        heading = spin + 1.3 + i * math.tau / max(1, spec.get('dead', 3)) + rng.uniform(-0.3, 0.3)
        frond(leaves, head + np.array([0, 0, -0.02]), heading, math.radians(-58 + rng.uniform(-8, 8)), L * 0.66 * rng.uniform(0.9, 1.1), rng, crown,
              rng.randrange(2), droop=0.25, fold=34, dead=True, segs=2)
    ob = make_object(name, [(bark, 0), (leaves, 1)], [mats[spec['bark']], mats[spec['leaves']]])
    # the game sizes a palm by its FULL height (fronds and all): stand it exactly that tall
    zs = [v.co.z for v in ob.data.vertices]
    k = spec['height'] / (max(zs) - min(zs)); z0 = min(zs)
    for v in ob.data.vertices:
        v.co = Vector((v.co.x * k, v.co.y * k, (v.co.z - z0) * k))
    ob.data.update()
    xs = [v.co.x for v in ob.data.vertices]; ys = [v.co.y for v in ob.data.vertices]
    return ob, bark.count(), leaves.count(), max(max(xs) - min(xs), max(ys) - min(ys))


# ---------------------------------------------------------------- assembly

def make_object(name, parts, mats):
    me = bpy.data.meshes.new(name)
    verts = []; faces = []; uvs = []; cols = []; midx = []; nrms = []
    for mesh, mi in parts:
        base = len(verts)
        verts.extend(mesh.v)
        for tri, tuv, tcol, tn in zip(mesh.t, mesh.uv, mesh.col, mesh.nrm):
            faces.append(tuple(base + i for i in tri)); uvs.append(tuv); cols.append(tcol); midx.append(mi); nrms.append(tn)
    me.from_pydata(verts, [], faces)
    uvl = me.uv_layers.new(name='UVMap')
    col = me.color_attributes.new(name='Col', type='BYTE_COLOR', domain='CORNER')
    for p in me.polygons:
        p.material_index = midx[p.index]
        p.use_smooth = True
        for k, li in enumerate(p.loop_indices):
            uvl.data[li].uv = uvs[p.index][k]
            c = cols[p.index][k]
            c = c if isinstance(c, tuple) else (c, c, c)
            col.data[li].color = (min(1, c[0]), min(1, c[1]), min(1, c[2]), c[3] if len(c) > 3 else 1.0)
    me.color_attributes.active_color = col
    for m in mats:
        me.materials.append(m)
    me.update()
    # leaf pieces are shaded as parts of their clump, not as flat cards
    if any(n is not None for n in nrms):
        me.calc_loop_triangles()
        loop_n = [tuple(l.normal) for l in me.loops] if hasattr(me.loops[0], 'normal') else None
        custom = []
        for p in me.polygons:
            for k, li in enumerate(p.loop_indices):
                n = nrms[p.index]
                custom.append(n[k] if n is not None else tuple(me.vertices[me.loops[li].vertex_index].normal))
        me.normals_split_custom_set(custom)
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def material(name, image, flat=False):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    tex = nt.nodes.new('ShaderNodeTexImage'); tex.image = image
    if flat:
        # no vertex colour: the paint alone (the palms, whose game bake drops vertex colour)
        nt.links.new(tex.outputs['Color'], b.inputs['Base Color'])
    else:
        vc = nt.nodes.new('ShaderNodeVertexColor'); vc.layer_name = 'Col'
        mix = nt.nodes.new('ShaderNodeMix'); mix.data_type = 'RGBA'; mix.blend_type = 'MULTIPLY'
        mix.inputs[0].default_value = 1.0
        nt.links.new(tex.outputs['Color'], mix.inputs[6]); nt.links.new(vc.outputs['Color'], mix.inputs[7])
        nt.links.new(mix.outputs[2], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = 0.92
    if image.depth == 32 and name.startswith(('Leaves', 'Flowers')):
        # alpha through a Round node: the exporter writes that as a MASK (cutout) material
        clip = nt.nodes.new('ShaderNodeMath'); clip.operation = 'ROUND'
        nt.links.new(tex.outputs['Alpha'], clip.inputs[0])
        nt.links.new(clip.outputs[0], b.inputs['Alpha'])
    return m


def bloom_sheet(size=64):
    """The blossom a flowering bush wears: one five-petalled flower, near white so a zone's bloom
    colour decides its hue, its heart a little deeper. Alpha is the petals' outline."""
    ys, xs = np.mgrid[0:size, 0:size]
    u = (xs + 0.5) / size * 2.0 - 1.0; v = (ys + 0.5) / size * 2.0 - 1.0
    r = np.sqrt(u * u + v * v); a = np.arctan2(v, u)
    edge = 0.58 + 0.36 * np.abs(np.cos(a * 2.5))       # five rounded petals
    alpha = np.clip((edge - r) / 0.07, 0.0, 1.0)
    px = np.ones((size, size, 4), dtype=np.float64)
    rim = np.clip(r / np.maximum(edge, 1e-6), 0.0, 1.0)
    shade = 0.8 + 0.2 * rim                             # petals lighten toward their tips
    heart = np.clip(1.0 - r / 0.2, 0.0, 1.0)
    px[:, :, 0] = shade * (1.0 - heart * 0.06); px[:, :, 1] = shade * (1.0 - heart * 0.22); px[:, :, 2] = shade * (1.0 - heart * 0.6)
    px[:, :, 3] = alpha
    return px


def build_bush(name, spec, mats):
    """A bush of the family: a few low leaf lobes on the trees' own leaf sheet, their hems on the
    ground, and (a flowering one) small blossoms set on its shoulders. No trunk: nothing of one
    shows. Built at the kit bush's size, so the game's dressing scales stand."""
    rng = random.Random(spec.get('seed', 1))
    leaves = Mesh(); blooms = Mesh()
    lobes = []
    for c in spec['lobes']:
        r = c['r'] * rng.uniform(0.95, 1.05)
        lobes.append((np.array(c['at'], dtype=np.float64), r, r * c.get('h', 0.85), c))
    lo = np.min([l[0] - np.array([l[1], l[1], l[2]]) for l in lobes], axis=0)
    hi = np.max([l[0] + np.array([l[1], l[1], l[2]]) for l in lobes], axis=0)
    crown = ((lo + hi) * 0.5, np.maximum((hi - lo) * 0.5, 1e-3), lo[2], hi[2])
    hem = spec.get('skirt', {'drop': 0.5, 'pull': 0.12, 'stretch': 1.15, 'shade': 0.86})
    for centre, r, hh, c in lobes:
        leaf_lobe(leaves, centre, r, hh, rng, crown, reach=c.get('reach', 2.0), tone=c.get('shade', 1.0) * rng.uniform(0.94, 1.06),
                  tufts=c.get('tufts', spec.get('tufts', 0)), lean=c.get('lean', 0.25), skirt=hem, segs=c.get('segs', spec.get('segs', 6)))
    bl = spec.get('blooms')
    if bl:
        size = bl.get('size', 0.2)
        for j in range(bl['n']):
            centre, r, hh, c = lobes[j % len(lobes)]
            # a point on the lobe's upper half, facing out
            ph = rng.uniform(0, math.tau); th = rng.uniform(0.2, 1.15)
            d = np.array([math.sin(th) * math.cos(ph), math.sin(th) * math.sin(ph), math.cos(th)])
            at = centre + np.array([d[0] * r, d[1] * r, d[2] * hh]) * bl.get('out', 1.04)
            # flat on the dome, like a flower on the leaves: a blossom tilted off the surface is a
            # loose card seen from the side
            n = _unit(np.array([d[0] / r, d[1] / r, d[2] / hh]))
            t1 = _unit(np.cross(n, np.array([0.3, 0.2, 1.0]))); t2 = np.cross(n, t1)
            turn = rng.uniform(0, math.tau); sz = size * rng.uniform(0.8, 1.2) * 0.5
            e1 = (t1 * math.cos(turn) + t2 * math.sin(turn)) * sz; e2 = (t2 * math.cos(turn) - t1 * math.sin(turn)) * sz
            q = [tuple(at - e1 - e2), tuple(at + e1 - e2), tuple(at + e1 + e2), tuple(at - e1 + e2)]
            tone = rng.uniform(0.92, 1.0)
            for tri, tuv in (((0, 1, 2), ((0, 0), (1, 0), (1, 1))), ((0, 2, 3), ((0, 0), (1, 1), (0, 1)))):
                blooms.add([q[i] for i in tri], [(0, 1, 2)], [tuv], [((tone, tone, tone, 1.0),) * 3], nrms=[(tuple(n),) * 3])
    parts = [(leaves, 0)]; slot = [mats[spec['leaves']]]
    if blooms.count():
        parts.append((blooms, 1)); slot.append(mats[spec.get('bloom_material', 'Flowers_Woc')])
    allz = [v[2] for v in leaves.v]
    H = spec['height']
    leaves.box_map(H / (max(allz) - min(allz)), spec.get('leaf_tile', LEAF_TILE))
    ob = make_object(name, parts, slot)
    zs = [v.co.z for v in ob.data.vertices]
    k = H / (max(zs) - min(zs)); z0 = min(zs); sink = spec.get('sink', 0.16)
    for v in ob.data.vertices:
        # stood a hand into the ground, so its hem never shows daylight on a slope
        v.co = Vector((v.co.x * k, v.co.y * k, (v.co.z - z0) * k - sink))
    ob.data.update()
    xs = [v.co.x for v in ob.data.vertices]; ys = [v.co.y for v in ob.data.vertices]
    return ob, 0, leaves.count() + blooms.count(), max(max(xs) - min(xs), max(ys) - min(ys))


def build(name, spec, trunks, pine, mats):
    rng = random.Random(spec.get('seed', 1))
    kind = spec['trunk']
    if kind == 'palm':
        return build_palm(name, spec, trunks['palm'], mats)
    if kind == 'bush':
        return build_bush(name, spec, mats)
    leaves = Mesh(); hang = Mesh()
    H = spec['height']
    if kind in trunks:
        trunk = trunks[kind]
        crown = spec.get('crown_top', 1.25)  # the crown's top, in trunk heights
        k = H / (crown * spec.get('scale', (1, 1, 1))[2])
        # slim the trunk so its bole stands inside the game's trunk collider (yards at scale 1)
        xy = spec.get('bole', 0.6) / (trunk['bole'] * k)
        if not spec.get('fatten'):
            xy = min(1.0, xy)
        bark, fn = trunk_mesh(trunk, kind, spec, xy)
        placed = [fn(t)[0] for t in trunk['tips']]
        widen = spec.get('spread', 1.0) / xy  # the crown keeps its width when the trunk slims
        lobes = []
        clumps = []
        for c in spec.get('clumps', []):
            if 'ring' not in c:
                clumps.append(c)
                continue
            # a ring of lobes round the trunk's axis, from one line of the spec
            rg = c['ring']; spin = rng.uniform(0, math.tau)
            for j in range(rg['n']):
                a = spin + math.tau * (j + rng.uniform(-0.2, 0.2)) / rg['n']
                rad = rg['radius'] * rng.uniform(0.9, 1.1)
                one = {k_: v_ for k_, v_ in c.items() if k_ != 'ring'}
                one['at'] = [math.cos(a) * rad, math.sin(a) * rad, rg['z'] + rng.uniform(-1, 1) * rg.get('dz', 0.03)]
                clumps.append(one)
        for c in clumps:
            if 'tip' in c:
                if c['tip'] >= len(placed):
                    continue
                p = placed[c['tip']].copy()
                d = np.array([p[0], p[1], 0.0]); n = np.linalg.norm(d)
                out = d / n if n > 1e-4 else np.zeros(3)
                centre = p + out * (c.get('out', 0.0) + n * (widen - 1.0) * 0.55) + np.array([0, 0, c.get('up', 0.0)])
            else:
                centre = np.array(c['at'], dtype=np.float64)
            # the lobes are grown and let down over the limb ends, so a crown is a wide mass the
            # limbs disappear into and never a cap perched on a fork
            r = c['r'] * rng.uniform(0.94, 1.06) * spec.get('crown_grow', CROWN_GROW)
            hh = r * c.get('h', 1.0) * 0.7
            lobes.append((centre + np.array([0, 0, hh * 0.35 - r * (c.get('sink', 0.3) + spec.get('crown_drop', CROWN_DROP))]), r, hh, c))
        if lobes:
            lo = np.min([l[0] - np.array([l[1], l[1], l[2]]) for l in lobes], axis=0)
            hi = np.max([l[0] + np.array([l[1], l[1], l[2]]) for l in lobes], axis=0)
            crown = ((lo + hi) * 0.5, np.maximum((hi - lo) * 0.5, 1e-3), lo[2], hi[2])
            for centre, r, hh, c in lobes:
                leaf_lobe(leaves, centre, r, hh, rng, crown, reach=c.get('reach', 2.0), tone=c.get('shade', 1.0) * rng.uniform(0.9, 1.08),
                          tufts=c.get('tufts', spec.get('tufts', 1)), lean=c.get('lean', spec.get('lobe_lean', 0.3)),
                          skirt=c.get('skirt', spec.get('skirt')), hang=hang, segs=c.get('segs', spec.get('segs', 7)))
                cur = c.get('curtain', spec.get('curtain'))
                if cur:
                    # strands hanging off the lobe's rim: a willow's curtain, a jungle giant's vines
                    spin = rng.uniform(0, math.tau)
                    for j in range(cur['n']):
                        a = spin + math.tau * (j + rng.uniform(-0.3, 0.3)) / cur['n']
                        er = np.array([math.cos(a), math.sin(a), 0.0])
                        top = centre + er * r * cur.get('at', 0.82) + np.array([0, 0, hh * cur.get('z', -0.1)])
                        ln = min(cur['len'] * rng.uniform(cur.get('short', 0.7), 1.15), top[2] - cur.get('floor', 0.04))
                        if ln > 0.05:
                            strand(hang, top, er, ln, rng, cur.get('kind', 'willow'), crown, tone=c.get('shade', 1.0), bow=cur.get('bow', 0.1))
    else:
        bark = Mesh()
        widths, start = pine
        tiers = pine_tiers(widths, start, spec['tiers'])
        lean = spec.get('lean', (0.0, 0.0))
        fat = spec.get('fat', 1.0)
        tr = spec.get('trunk_r', 0.45) / H
        rings = [(0.0, tr * 2.0, 0, 0), (0.035, tr * 1.25, 0, 0), (0.16, tr, lean[0] * 0.03, lean[1] * 0.03), (0.92, tr * 0.3, lean[0], lean[1])]
        tube(bark, rings, 5, shade=tuple(spec.get('trunk_shade', (0.5, 0.66))))
        zlo = tiers[0][0] - tiers[0][2] * 0.4
        crown = (np.array([lean[0] * 0.4, lean[1] * 0.4, (zlo + 1.0) * 0.5]), np.array([tiers[0][1] * fat, tiers[0][1] * fat, (1.0 - zlo) * 0.5]), zlo, 1.0)
        for i, (z, r, hgt) in enumerate(tiers):
            f = z * z
            fir_tier(leaves, (lean[0] * f, lean[1] * f, z), r * fat, hgt, rng, crown, tone=rng.uniform(0.93, 1.05), sag=spec.get('sag', 0.3), inner=i < len(tiers) - 1)
    parts = [(bark, 0)]
    slot = [mats[spec['bark']]]
    if leaves.count():
        parts.append((leaves, len(slot))); slot.append(mats[spec['leaves']])
    if hang.count():
        parts.append((hang, len(slot))); slot.append(mats[spec.get('strands', 'Leaves_WocStrand')])
    allz = [v[2] for m_, _ in parts for v in m_.v]
    leaves.box_map(H / (max(allz) - min(allz)), spec.get('leaf_tile', LEAF_TILE if kind in trunks else NEEDLE_TILE))
    if spec.get('snow'):
        snow_bake(leaves, spec['snow'])
    if spec.get('leaf_tint'):
        # A tree drawn outside the scatter has no zone leaf colour to take (a placed prop, the
        # fen's own willows): its leaf colour is baked into its vertex colour instead (linear).
        tr, tg, tb = spec['leaf_tint']
        for m_ in (leaves, hang):
            m_.col = [tuple((c[0] * tr, c[1] * tg, c[2] * tb) + tuple(c[3:]) if isinstance(c, tuple) else (c * tr, c * tg, c * tb) for c in tri) for tri in m_.col]
    if spec.get('centre_foot'):
        # Some draw paths stand a model by the middle of its bounding box, not by its origin
        # (fen_features.ts extractParts). Two zero-area triangles at mirrored corners make the
        # box symmetric about the trunk's foot, so the trunk stands on the placement.
        pts_all = np.array([v for m_, _ in parts for v in m_.v], dtype=np.float64)
        ex = float(np.abs(pts_all[:, 0]).max()); ey = float(np.abs(pts_all[:, 1]).max()); zlo = float(pts_all[:, 2].min())
        for sx_, sy_ in ((1.0, 1.0), (-1.0, -1.0)):
            q = (sx_ * ex, sy_ * ey, zlo)
            bark.add([q, q, q], [(0, 1, 2)], [((0.25, 0.3),) * 3], [(1.0, 1.0, 1.0)])
    ob = make_object(name, parts, slot)
    zs = [v.co.z for v in ob.data.vertices]
    k = H / (max(zs) - min(zs))
    z0 = min(zs)
    for v in ob.data.vertices:
        v.co = Vector((v.co.x * k, v.co.y * k, (v.co.z - z0) * k))
    ob.data.update()
    xs = [v.co.x for v in ob.data.vertices]; ys = [v.co.y for v in ob.data.vertices]
    return ob, bark.count(), leaves.count() + hang.count(), max(max(xs) - min(xs), max(ys) - min(ys))


def set_leaf_cut(path):
    """Write the leaf cut (LEAF_CUT) into a built file as its cutout materials' alphaCutoff. The
    scatter sets its own, but a landmark giant and a placed prop draw with the file's value, and
    the leaf lace is painted for this one."""
    import struct
    raw = open(path, 'rb').read()
    n = struct.unpack('<I', raw[12:16])[0]
    doc = json.loads(raw[20:20 + n])
    for m in doc.get('materials', []):
        if m.get('alphaMode') == 'MASK':
            m['alphaCutoff'] = LEAF_CUT
    body = json.dumps(doc, separators=(',', ':')).encode()
    body += b' ' * (-len(body) % 4)
    rest = raw[20 + n:]
    out = raw[:8] + struct.pack('<I', 12 + 8 + len(body) + len(rest)) + struct.pack('<I', len(body)) + raw[16:20] + body + rest
    open(path, 'wb').write(out)


def reference_planes():
    """The painted views as image planes in the scene, the way they were used to check the build."""
    col = bpy.data.collections.new('reference_views'); bpy.context.scene.collection.children.link(col)
    for kind, x0 in (('elder', -30), ('spire', -45), ('pine', -60), ('palm', -75), ('kapok', -90), ('colossus', -105)):
        for view, rot in (('front', 0), ('left', 90), ('back', 180)):
            path = os.path.join(KINDS, f'tree_{kind}', f'view_{view}.png')
            if not os.path.exists(path):
                continue
            e = bpy.data.objects.new(f'ref_{kind}_{view}', None)
            e.empty_display_type = 'IMAGE'
            e.data = bpy.data.images.load(path)
            e.empty_display_size = 10
            e.location = (x0, 0, 5)
            e.rotation_euler = (math.radians(90), 0, math.radians(rot))
            col.objects.link(e)


def frond_sheets(path):
    """The frond painting cut into the two sheets the game holds. The palm sheet (square): the two
    fronds green on its top half and dead brown below, each shaded stem to tip in the paint. The
    strand sheet (twice as wide as tall): willow curtains and vines, near neutral so a zone's leaf
    colour decides their hue."""
    cut = pixels_of(bpy.data.images.load(path))
    half = cut.shape[0] // 2
    solid = erode(cut[:, :, 3] > 0.5, 1)
    cut[:, :, :3] = bleed(cut[:, :, :3], solid, steps=24)
    cut[:, :, 3] = solid
    top = resize(cut[half:], 1024, 512); low = resize(cut[:half], 1024, 512)
    for px in (top, low):
        px[:, :, 3] = (px[:, :, 3] > 0.5).astype(np.float32)
    # the fronds: darker at the stem, lifting to the tip
    gu, gv = np.meshgrid((np.arange(512) + 0.5) / 512, (np.arange(512) + 0.5) / 512)
    for k, ((bu, bv), (tu, tv), _) in enumerate(FRONDS):
        g = np.array([tu - bu, tv - bv]); gl = np.linalg.norm(g); g /= gl
        t = np.clip(((gu - bu) * g[0] + (gv - bv) * g[1]) / gl, 0.0, 1.0)
        top[:, k * 512:(k + 1) * 512, :3] *= (0.6 + 0.4 * np.clip(t * 1.25, 0, 1))[:, :, None]
    lum = top[:, :, :3] @ np.array([0.2126, 0.7152, 0.0722], dtype=np.float32)
    dead = top.copy()
    dead[:, :, :3] = np.clip(lum[:, :, None] * np.array([1.2, 0.76, 0.4], dtype=np.float32), 0, 1)
    palm = np.concatenate([dead, top], axis=0)
    mask = low[:, :, 3] > 0.5
    low = neutralise(low, 0.0, 0.8, mask)
    low[:, :, 3] = mask
    return palm, low


def main():
    specs = json.load(open(os.path.join(HERE, 'trees.json')))
    SHADE.update(specs.get('crown_shade', {}))
    trunks = {n: import_trunk(n) for n in ('elder', 'spire')}
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for kind, cfg in specs.get('giants', {}).items():
        trunks[kind] = build_giant(kind, cfg)
        print('GIANT', kind, 'fork', round(trunks[kind]['fork'], 3), 'bole', round(trunks[kind]['bole'], 3), 'tris', len(trunks[kind]['tris']), 'tips', [[round(float(c), 2) for c in t_] for t_ in trunks[kind]['tips']])
    trunks['palm'] = read_palm()
    atlas = np.ones((1024, 1024, 4), dtype=np.float32)
    for kind, x0 in (('elder', 0), ('spire', 512)):
        # the guide the painter works over, and the painting once it is back
        write_image(f'guide_bark_{kind}', trunks[kind]['pixels'], os.path.join(OUT, f'guide_bark_{kind}.png'))
        sheet, done = painted(f'bark_{kind}', trunks[kind]['pixels'], (1024, 1024))
        sheet = sheet_wrap(sheet)
        cfg = specs.get('sheets', {}).get(kind, {})
        if done:
            # the painter's bark is richer than the worlds it stands in: eased toward brown, so it
            # sits in a grey wood and a violet one as well as a green one
            lum = (sheet[:, :, :3] @ np.array([0.2126, 0.7152, 0.0722], dtype=np.float32))[:, :, None]
            # and brought to a level: the painter's bark is dark, and in a crown's shade it went
            # near black in the game
            gain = cfg.get('level', 0.44) / max(1e-4, float(lum.mean()))
            sheet[:, :, :3] = np.clip((lum + (sheet[:, :, :3] - lum) * cfg.get('sat', 0.8)) * gain, 0, 1)
        sheet = bark_grain(sheet, cfg.get('grain_around', 4), cfg.get('grain_up', 5), cfg.get('grain', 0.5 if done else 0.7))
        atlas[:, x0:x0 + 512] = resize(sheet, 512, 1024)
    images = {'bark': write_image('tree_bark_atlas', atlas, os.path.join(OUT, 'tree_bark_atlas.png'))}
    for key, t in specs['textures'].items():
        if t.get('painted') and os.path.exists(os.path.join(PAINT, 'paint', t['painted'])):
            px, solid, ramp, holes = painted_lace(os.path.join(PAINT, 'paint', t['painted']), t.get('size', 512), t)
            if t.get('neutral'):
                px = neutralise(px, t.get('keep', 0.3), t.get('level', 0.62), solid, contrast=t.get('contrast', 1.5), lift=t.get('lift_darks', 0.0))
                px[:, :, :3] = bleed(px[:, :, :3], solid, steps=12)
            px[:, :, 3] = ramp
            print('LACE', key, 'open', round(holes, 3))
            images[key] = write_image(f'tree_{key}', px, os.path.join(OUT, f'tree_{key}.png'), alpha=True)
            continue
        if t.get('lace'):
            # the WHOLE painting, so its seamless edges stay seamless
            size = t.get('size', 512)
            px = downsample(resize(pixels_of(bpy.data.images.load(os.path.join(PAINT, t['file']))), size * 2, size * 2), size)
        else:
            px = square_tile(os.path.join(PAINT, t['file']), t.get('size', 512))
        alpha = px[:, :, 3].copy()
        if t.get('neutral'):
            px = neutralise(px, t.get('keep', 0.3), t.get('level', 0.62), (alpha > 0.5) if t.get('cutout') else None)
        if t.get('cutout'):
            # fill the matte with the paint's own mean so no dark fringe bleeds in at the cut
            solid = alpha > 0.5
            fill = px[:, :, :3][solid].mean(axis=0)
            px[:, :, :3][~solid] = fill
            px[:, :, 3] = alpha
        if t.get('lace'):
            px[:, :, 3], depth = lace_alpha(px, t['lace'])
            d = np.clip(depth / t.get('depth_reach', 0.5), 0.0, 1.0)
            d = d * d * (3.0 - 2.0 * d)
            lo = t.get('depth_dark', 0.5)
            px[:, :, :3] = np.clip(px[:, :, :3] * (lo + (1.0 - lo) * d)[:, :, None] * t.get('lift', 1.12), 0, 1)
        if t.get('mass'):
            # the canopy mass: a dense leaf tile in the sheet's last cell (bottom right), solid,
            # repeated so its leaves are small beside the sprays, the way a crown reads from afar
            n = t.get('mass_repeat', 2)
            half = px.shape[0] // 2
            edge = -(-half // n)  # the tile's edge, rounded up so the repeats cover the cell
            src = pixels_of(bpy.data.images.load(os.path.join(PAINT, t['mass'])))
            tile = downsample(resize(src, edge * 4, edge * 4), edge)
            if t.get('neutral'):
                tile = neutralise(tile, t.get('keep', 0.3), t.get('level', 0.62) * t.get('mass_level', 0.92))
            tile[:, :, 3] = 1.0
            px[:half, half:] = np.tile(tile, (n, n, 1))[:half, :half]
        images[key] = write_image(f'tree_{key}', px, os.path.join(OUT, f'tree_{key}.png'), alpha=bool(t.get('cutout') or t.get('lace')))
    for kind in specs.get('giants', {}):
        images[f'giant_{kind}'] = write_image(f'tree_bark_{kind}', trunks[kind]['pixels'], os.path.join(OUT, f'tree_bark_{kind}.png'))
    images['palm_bark'] = write_image('tree_palm_bark', trunks['palm']['pixels'], os.path.join(OUT, 'tree_palm_bark.png'))
    palm_leaf, strands = frond_sheets(os.path.join(PAINT, 'frond_cut.png'))
    images['palm_leaf'] = write_image('tree_palm_leaf', palm_leaf, os.path.join(OUT, 'tree_palm_leaf.png'), alpha=True)
    images['strand'] = write_image('tree_strand', strands, os.path.join(OUT, 'tree_strand.png'), alpha=True)
    images['bloom'] = write_image('tree_bloom', bloom_sheet(), os.path.join(OUT, 'tree_bloom.png'), alpha=True)
    flat = set(specs.get('flat_materials', []))
    mats = {mname: material(mname, images[key], flat=mname in flat) for mname, key in specs['materials'].items()}
    pine = pine_profile(os.path.join(KINDS, 'tree_pine', 'view_front.png'))
    report = {}
    built = []
    for name, spec in specs['trees'].items():
        if ONLY and name not in ONLY:
            continue
        ob, nb, nl, width = build(name, spec, trunks, pine, mats)
        report[name] = {'bark_tris': nb, 'leaf_tris': nl, 'tris': nb + nl, 'height': spec['height'], 'width': round(width, 2)}
        bpy.ops.object.select_all(action='DESELECT')
        ob.select_set(True)
        bpy.context.view_layer.objects.active = ob
        bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, f'{name}.glb'), use_selection=True, export_format='GLB',
                                  export_yup=True, export_apply=True, export_vertex_color='NONE' if spec['trunk'] == 'palm' else 'ACTIVE', export_all_vertex_colors=False,
                                  export_materials='EXPORT', export_image_format='AUTO')
        set_leaf_cut(os.path.join(OUT, f'{name}.glb'))
        built.append(ob)
        print('BUILT', name, report[name])
    woody = [n for n in trunks if n != 'palm']
    json.dump({'tips': {n: [list(map(float, t)) for t in trunks[n]['tips']] for n in woody}, 'bole': {n: trunks[n]['bole'] for n in woody},
               'pine_start': pine[1], 'trees': report}, open(os.path.join(OUT, 'report.json'), 'w'), indent=1)
    if SAVE_BLEND:
        for i, ob in enumerate(built):
            ob.location = ((i % 5) * 14, -(i // 5) * 16, 0)
        reference_planes()
        bpy.ops.file.pack_all()
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, 'trees.blend'))


main()
