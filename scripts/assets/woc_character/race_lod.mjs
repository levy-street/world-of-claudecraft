// The geometry steps a race's own file ends on, shared by its body (build_woc_races.mjs) and
// its face (build_woc_race_faces.mjs): a file whose one mesh is ONE surface cut by material
// (a body's skin and clothes, a face's skin and its plain paint) takes its levels of detail
// as that one surface (addJointLodIndices), then meshopt with the levels following their
// vertices (finishGeometry), and is read back and held to the deviations it records
// (verifyLods). tests/woc_lod_extension.test.ts holds every shipped race file to it.
import path from 'node:path';
import { meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import {
  characterSpace,
  LOD_DEVIATION_STEPS_PER_UNIT,
  LOD_LADDER,
  LOD_LEVELS,
  LOD_MIN_SAVING,
  LOD_NORMAL_WEIGHT,
  LOD_UV_WEIGHT,
  LOD_VERIFY_TOLERANCE,
  measureDeviation,
} from './lod_indices.mjs';
import {
  indexFingerprint,
  keepLodIndices,
  lodIndexArrayFor,
  WOC_LOD,
  WocLodExtension,
} from './woc_lod_extension.mjs';

/**
 * WOC_lod levels for a mesh whose primitives are ONE surface cut by material (a body's skin
 * and its clothes, a head's skin and its hair): the primitives are simplified TOGETHER, then
 * each takes its own triangles of the result. lod_indices.mjs addLodIndices takes a file one
 * primitive at a time, which is right for pieces that are drawn alone; here it would treat
 * the cut between skin and cloth as an open edge on both sides, free to pull back on each by
 * itself. Measured on the first bodies: a far level stopped at nine tenths of the triangles
 * (the rim it had retreated stood centimetres from where it was) where the joint one reaches
 * four tenths inside the same bound, and the two sides can no longer part at the cut.
 *
 * The rules are that module's own: its ladder, its two levels and their bounds (the mid one
 * keeps open borders), a level kept only if it saves a tenth of the triangles, and a far
 * level never finer than the mid one, each measured on the surface as a whole (one primitive's
 * own share of a kept level may be over nine tenths while the surface's is well under).
 * Every primitive carries every kept level, so the runtime draws the whole surface at one
 * level, and each level records the SURFACE's measured deviation. Returns the report, in
 * addLodIndices' shape.
 */
export async function addJointLodIndices(doc, mesh, height, lock = null) {
  await MeshoptSimplifier.ready;
  const node = mesh.listParents().find((parent) => parent.propertyType === 'Node') ?? null;
  const parts = mesh.listPrimitives().map((prim) => {
    const space = characterSpace(prim, node);
    const count = space.pos.length / 3;
    const uvAcc = prim.getAttribute('TEXCOORD_0');
    const uv = new Float32Array(count * 2);
    const el = [0, 0];
    for (let i = 0; i < count; i++) {
      uvAcc.getElement(i, el);
      uv[i * 2] = el[0];
      uv[i * 2 + 1] = el[1];
    }
    const index = Uint32Array.from(prim.getIndices().getArray());
    return { prim, space, count, uv, index, offset: 0 };
  });
  const total = parts.reduce((sum, part) => sum + part.count, 0);
  const pos = new Float32Array(total * 3);
  const attrs = new Float32Array(total * 5);
  const joined = [];
  let offset = 0;
  for (const part of parts) {
    part.offset = offset;
    pos.set(part.space.pos, offset * 3);
    for (let i = 0; i < part.count; i++) {
      attrs.set(part.space.nrm.subarray(i * 3, i * 3 + 3), (offset + i) * 5);
      attrs[(offset + i) * 5 + 3] = part.uv[i * 2];
      attrs[(offset + i) * 5 + 4] = part.uv[i * 2 + 1];
    }
    for (const i of part.index) joined.push(i + offset);
    offset += part.count;
  }
  const base = Uint32Array.from(joined);
  const triangles = base.length / 3;
  const samples = [...new Set(base)];
  const weights = [
    LOD_NORMAL_WEIGHT,
    LOD_NORMAL_WEIGHT,
    LOD_NORMAL_WEIGHT,
    LOD_UV_WEIGHT,
    LOD_UV_WEIGHT,
  ];
  // vertices of a primitive whose material `lock` names are never collapsed: its triangles
  // stand at every level (a face's eyeballs, which the eye colour draws on)
  let vertexLock = null;
  if (lock) {
    vertexLock = new Uint8Array(total);
    for (const part of parts) {
      if (lock(part.prim.getMaterial()?.getName() ?? '')) {
        vertexLock.fill(1, part.offset, part.offset + part.count);
      }
    }
  }
  const partOf = (vertex) =>
    parts.findIndex((p) => vertex >= p.offset && vertex < p.offset + p.count);

  /** A joined index list as each primitive's own, or null when a triangle spans two
   *  primitives or a primitive is left with none (a level every primitive can draw). */
  const split = (ix) => {
    const own = parts.map(() => []);
    for (let t = 0; t < ix.length; t += 3) {
      const at = partOf(ix[t]);
      if (at !== partOf(ix[t + 1]) || at !== partOf(ix[t + 2])) return null;
      const from = parts[at].offset;
      own[at].push(ix[t] - from, ix[t + 1] - from, ix[t + 2] - from);
    }
    return own.every((list) => list.length > 0) ? own : null;
  };

  const bounded = (spec) => {
    const limit = spec.limit * height;
    const flags = spec.lockBorder ? ['LockBorder'] : [];
    let best = { indices: base, own: null, share: 1, deviation: 0 };
    for (const share of LOD_LADDER) {
      if (share < spec.floor - 1e-9) break;
      const target = 3 * Math.max(0, Math.floor(triangles * share));
      const [raw] = MeshoptSimplifier.simplifyWithAttributes(
        base,
        pos,
        3,
        attrs,
        5,
        weights,
        vertexLock,
        target,
        1.0,
        flags,
      );
      const kept = [];
      for (let t = 0; t < raw.length; t += 3) {
        if (raw[t] !== raw[t + 1] && raw[t + 1] !== raw[t + 2] && raw[t] !== raw[t + 2]) {
          kept.push(raw[t], raw[t + 1], raw[t + 2]);
        }
      }
      const ix = Uint32Array.from(kept);
      if (!ix.length || ix.length >= best.indices.length) continue;
      const own = split(ix);
      if (!own) continue;
      const d = measureDeviation(pos, samples, ix, limit);
      if (!d.exceeded && d.max <= limit) best = { indices: ix, own, share, deviation: d.max };
    }
    return best;
  };

  const [midSpec, farSpec] = LOD_LEVELS;
  const mid = bounded(midSpec);
  let far = bounded(farSpec);
  if (far.indices.length >= mid.indices.length) far = mid;
  const keep = (level) =>
    level.own !== null && level.indices.length / 3 <= (1 - LOD_MIN_SAVING) * triangles + 1e-9;
  const kept = [];
  if (keep(mid)) kept.push(['mid', mid]);
  if (keep(far)) kept.push(['far', far]);
  const rows = parts.map((part) => ({
    mesh: mesh.getName(),
    material: part.prim.getMaterial()?.getName() ?? null,
    vertices: part.count,
    triangles: part.index.length / 3,
    mid: null,
    far: null,
  }));
  const report = { height, primitives: rows };
  if (!kept.length) return report;
  const ext = doc.createExtension(WocLodExtension);
  const roundUp = (x) => Math.ceil(x * LOD_DEVIATION_STEPS_PER_UNIT) / LOD_DEVIATION_STEPS_PER_UNIT;
  parts.forEach((part, at) => {
    const lod = ext.createLod();
    const buffer = part.prim.getIndices().getBuffer() ?? doc.getRoot().listBuffers()[0];
    const made = new Map();
    for (const [name, level] of kept) {
      const own = level.own[at];
      let entry = made.get(level);
      if (!entry) {
        entry = {
          accessor: doc
            .createAccessor('', buffer)
            .setType('SCALAR')
            .setArray(lodIndexArrayFor(part.count, own)),
          // the deviation of the SURFACE (every primitive's level together): a vertex beside
          // the cut stands on the other primitive's triangles as rightly as on its own
          deviation: roundUp(level.deviation),
        };
        made.set(level, entry);
      }
      lod.addLevel(ext.createLevel().setIndices(entry.accessor).setMaxDeviation(entry.deviation));
      rows[at][name] = {
        triangles: own.length / 3,
        share: +(own.length / part.index.length).toFixed(4),
        ladder: level.share,
        maxDeviation: entry.deviation,
      };
    }
    lod.setBaseIndexHash(indexFingerprint(part.prim.getIndices()));
    part.prim.setExtension(WOC_LOD, lod);
  });
  return report;
}

/** The geometry steps every written file ends on: the level lists (the file's one mesh as
 *  one surface, addJointLodIndices; `lock` names materials whose triangles every level keeps),
 *  then meshopt (vertex order, quantization, compression) with the levels following their
 *  vertices. */
export async function finishGeometry(doc, { height, lod, lock = null }) {
  const report = lod
    ? await addJointLodIndices(doc, doc.getRoot().listMeshes()[0], height, lock)
    : null;
  const step = meshopt({ encoder: MeshoptEncoder, level: 'high' });
  await doc.transform(lod ? keepLodIndices([step], { encoder: MeshoptEncoder }) : step);
  return report;
}

/** A written file read back: every level of its one surface re-measured over the quantized
 *  vertices, all primitives together (as addJointLodIndices measured it), and held to the
 *  deviation it records plus lod_indices.mjs' own tolerance. */
export async function verifyLods(io, file, report) {
  if (!report) return null;
  const tolerance = LOD_VERIFY_TOLERANCE * report.height;
  const doc = await io.read(file);
  const mesh = doc.getRoot().listMeshes()[0];
  const node = mesh.listParents().find((parent) => parent.propertyType === 'Node') ?? null;
  const prims = mesh.listPrimitives();
  const spaces = prims.map((prim) => characterSpace(prim, node));
  const total = spaces.reduce((sum, space) => sum + space.pos.length / 3, 0);
  const pos = new Float32Array(total * 3);
  const offsets = [];
  let offset = 0;
  for (const space of spaces) {
    offsets.push(offset);
    pos.set(space.pos, offset * 3);
    offset += space.pos.length / 3;
  }
  const joined = (lists) => {
    const out = [];
    lists.forEach((list, at) => {
      for (const i of list) out.push(i + offsets[at]);
    });
    return Uint32Array.from(out);
  };
  const samples = [...new Set(joined(prims.map((prim) => prim.getIndices().getArray())))];
  const lods = prims.map((prim) => prim.getExtension(WOC_LOD));
  const count = lods[0]?.listLevels().length ?? 0;
  if (lods.some((lod) => (lod?.listLevels().length ?? 0) !== count)) {
    throw new Error(`${path.basename(file)}: its primitives carry different levels`);
  }
  for (let level = 0; level < count; level++) {
    const levels = lods.map((lod) => lod.listLevels()[level]);
    const recorded = levels[0].getMaxDeviation();
    const ix = joined(levels.map((l) => l.getIndices().getArray()));
    const measured = measureDeviation(pos, samples, ix).max;
    if (measured > recorded + tolerance) {
      throw new Error(
        `${path.basename(file)}: level ${level} deviates ${measured.toFixed(6)}, over the ${recorded} it records`,
      );
    }
  }
  return {
    levels: count * prims.length,
    // per primitive: the triangles each level draws
    primitives: report.primitives.map((row) => ({
      material: row.material,
      triangles: row.triangles ?? null,
      mid: row.mid?.triangles ?? null,
      far: row.far?.triangles ?? null,
    })),
  };
}
