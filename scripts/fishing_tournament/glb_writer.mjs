// A tiny deterministic GLB writer for code-built Master Baiter Invitational props: vertex-
// coloured parts, each its own node (so a viewer or the game can animate a named part:
// a cog, a twinkle), each with its own material (metalness, roughness, emissive).
import fs from 'node:fs';
import * as THREE from 'three';

/** A non-indexed copy of `geo` with per-vertex colours from `color` (a hex or a function
 *  of the vertex position). */
export function painted(geo, color) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.deleteAttribute('uv');
  g.deleteAttribute('normal');
  const n = g.getAttribute('position').count;
  const c = new Float32Array(n * 3);
  const p = g.getAttribute('position');
  const fixed = typeof color === 'function' ? null : new THREE.Color(color);
  for (let i = 0; i < n; i++) {
    const cc = fixed ?? new THREE.Color(color(p.getX(i), p.getY(i), p.getZ(i)));
    c[i * 3] = cc.r;
    c[i * 3 + 1] = cc.g;
    c[i * 3 + 2] = cc.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
}

function merged(geoms) {
  const P = [];
  const C = [];
  for (const g of geoms) {
    const p = g.getAttribute('position');
    const c = g.getAttribute('color');
    for (let i = 0; i < p.count; i++) {
      P.push(p.getX(i), p.getY(i), p.getZ(i));
      C.push(c.getX(i), c.getY(i), c.getZ(i));
    }
  }
  const m = new THREE.BufferGeometry();
  m.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  m.computeVertexNormals();
  return {
    P: new Float32Array(P),
    N: new Float32Array(m.getAttribute('normal').array),
    C: new Float32Array(C),
  };
}

/**
 * parts: [{ name, geoms, material: { metallic?, roughness?, emissive?: [r,g,b] },
 *           pivot?: [x,y,z] }]
 * A part's geometry is authored in rod space; `pivot` moves its node origin there (the
 * point a cog spins about) and offsets the vertices to match.
 */
export function writeGlbParts(file, rootName, parts) {
  const chunks = [];
  let offset = 0;
  const bufferViews = [];
  const accessors = [];
  const meshes = [];
  const nodes = [{ name: rootName, children: [] }];
  const materials = [];
  const push = (arr) => {
    const buf = Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength);
    bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: buf.length, target: 34962 });
    chunks.push(buf);
    offset += buf.length;
    return bufferViews.length - 1;
  };
  for (const part of parts) {
    const { P, N, C } = merged(part.geoms);
    const pivot = part.pivot ?? [0, 0, 0];
    for (let i = 0; i < P.length; i += 3) for (let k = 0; k < 3; k++) P[i + k] -= pivot[k];
    const count = P.length / 3;
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < count; i++)
      for (let k = 0; k < 3; k++) {
        min[k] = Math.min(min[k], P[i * 3 + k]);
        max[k] = Math.max(max[k], P[i * 3 + k]);
      }
    const a = accessors.length;
    accessors.push(
      { bufferView: push(P), componentType: 5126, count, type: 'VEC3', min, max },
      { bufferView: push(N), componentType: 5126, count, type: 'VEC3' },
      { bufferView: push(C), componentType: 5126, count, type: 'VEC3' },
    );
    const m = part.material ?? {};
    materials.push({
      name: part.name,
      pbrMetallicRoughness: {
        baseColorFactor: [1, 1, 1, 1],
        metallicFactor: m.metallic ?? 0,
        roughnessFactor: m.roughness ?? 0.6,
      },
      ...(m.emissive ? { emissiveFactor: m.emissive } : {}),
    });
    meshes.push({
      name: part.name,
      primitives: [
        {
          attributes: { POSITION: a, NORMAL: a + 1, COLOR_0: a + 2 },
          material: materials.length - 1,
        },
      ],
    });
    nodes.push({ name: part.name, mesh: meshes.length - 1, translation: pivot });
    nodes[0].children.push(nodes.length - 1);
  }
  const bin = Buffer.concat(chunks);
  const gltf = {
    asset: { version: '2.0', generator: 'scripts/fishing_tournament/glb_writer.mjs' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes,
    meshes,
    materials,
    buffers: [{ byteLength: bin.length }],
    bufferViews,
    accessors,
  };
  let json = Buffer.from(JSON.stringify(gltf));
  json = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 0x20)]);
  const body = Buffer.concat([bin, Buffer.alloc((4 - (bin.length % 4)) % 4)]);
  const header = Buffer.alloc(12);
  header.writeUInt32LE(0x46546c67, 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(12 + 8 + json.length + 8 + body.length, 8);
  const chunk = (buf, type) => {
    const h = Buffer.alloc(8);
    h.writeUInt32LE(buf.length, 0);
    h.writeUInt32LE(type, 4);
    return Buffer.concat([h, buf]);
  };
  fs.writeFileSync(file, Buffer.concat([header, chunk(json, 0x4e4f534a), chunk(body, 0x004e4942)]));
  return fs.statSync(file).size;
}
