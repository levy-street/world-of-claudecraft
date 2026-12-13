import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// 155 design units span 1.5 game units. The hand sits at the origin.
const head = 76;
const tau = 2 * Math.PI;
const { sin, cos } = Math;
const bronze = 0x843509,
  honey = 0xff8c09,
  gold = 0xffbb42,
  light = 0xffed93;
const wine = 0x2a0937,
  plum = 0x9c2d86;
export function createVoidsong() {
  const root = new THREE.Group();
  root.name = 'Voidsong';
  root.userData.sculptRuntime = { front: '+Z', grip: 'Socket_Grip', flanges: 7 };
  const grip = new THREE.Object3D();
  grip.name = 'Socket_Grip';
  grip.userData.role = 'grip';
  root.add(grip);
  const metal = [],
    leather = [],
    crystal = [];
  function face(bucket, a, b, c, shade) {
    for (const p of [a, b, c])
      bucket.push(...p.slice(0, 3), ...new THREE.Color(shade ?? p[3]).toArray());
  }
  // Connect successive cross sections. Single points close either end.
  function loft(bucket, sections) {
    for (let i = 1; i < sections.length; i++) {
      const a = sections[i - 1],
        b = sections[i];
      const n = Math.max(a.length, b.length);
      for (let j = 0; j < n; j++) {
        const k = (j + 1) % n;
        if (a.length > 1) face(bucket, a[j], a[k], b[j % b.length]);
        if (b.length > 1) face(bucket, a[k % a.length], b[k], b[j]);
      }
    }
  }
  function turned(bucket, profile, disc = false, n = 12) {
    loft(
      bucket,
      profile.map(([h, r, color]) =>
        Array.from({ length: r ? n : 1 }, (_, i) => {
          const a = (tau * i) / n;
          return disc
            ? [r * cos(a), head + r * sin(a), h, color]
            : [r * cos(a), h, -r * sin(a), color];
        }),
      ),
    );
  }
  turned(
    leather,
    [
      [-10, 0, wine],
      [-10, 22, wine],
      [-8, 26, plum],
      [-4, 28, wine],
      [0, 28, plum],
      [4, 28, wine],
      [8, 26, plum],
      [10, 22, wine],
      [10, 0, wine],
    ],
    true,
    24,
  );
  turned(leather, [
    [-15, 4.9, wine],
    [-11, 4.8, plum],
    [0, 4.45, 0x611768],
    [12, 4.9, plum],
    [16, 5, wine],
  ]);
  turned(metal, [
    [-34, 0, light],
    [-31, 2, honey],
    [-30, 3.4, gold],
    [-29, 3.4, bronze],
    [-25, 6, honey],
    [-21, 6.5, gold],
    [-18, 5, bronze],
    [-16, 5.4, honey],
    [-15, 6.1, light],
    [-14, 6, bronze],
    [-13, 5.6, gold],
    [-13, 4, wine],
  ]);
  turned(metal, [
    [14, 4, wine],
    [14, 5.6, gold],
    [15, 6, bronze],
    [16, 6, light],
    [17, 5, honey],
    [20, 4.6, bronze],
    [24, 6, gold],
    [25, 8, light],
    [26, 8, bronze],
    [27, 7, gold],
    [31, 6, bronze],
    [39, 8, honey],
    [52, 6, gold],
    [55, 0, bronze],
  ]);

  // Scrolls around the neck and the foot.
  for (const s of [-1, 1]) {
    leaf(
      [
        [s * 4, 25, 0, 0],
        [s * 5, 28, 2, 5],
        [s * 6, 33, 2.6, 5],
        [s * 9, 37, 3, 4],
        [s * 12, 38, 2, 2],
        [s * 15, 36, 0, 0],
      ],
      0,
      0,
    );
    leaf(
      [
        [s * 3, 34, 0, 0],
        [s * 5, 39, 3, 6],
        [s * 6, 44, 5, 7],
        [s * 10, 48, 5, 6],
        [s * 15, 50, 4, 4],
        [s * 19, 49, 0, 0],
      ],
      0,
      0,
    );
    leaf(
      [
        [s * 2, -30, 0, 0],
        [s * 4, -26, 2, 3],
        [s * 5, -23, 3, 4],
        [s * 5, -21, 3.5, 3],
        [s * 6, -19, 2, 2],
        [s * 8, -20, 0, 0],
      ],
      0,
      0,
    );
    // Wing spines and graduated rows of flight feathers, set into the rear enamel.
    leaf([
      [s * 4, -14, 0, 0, -10],
      [s * 6, -10, 1.1, 1.5, -11],
      [s * 4, -4, 1.4, 2, -11],
      [s * 5, 0, 1.6, 2, -11],
      [s * 9, 4, 1.5, 2, -11],
      [s * 11, 8, 0.9, 1.4, -11],
      [s * 10, 12, 0, 0, -10],
    ]);
    for (let i = 0; i < 5; i++) {
      const y = -9 + i * 3,
        x = 11 + i * 0.9;
      leaf([
        [s * 3, y - 1, 0, 0, -10],
        [s * 7, y + 1, 3.1, 2.1, -10],
        [s * (x - 2), y + 2 + i * 0.6, 3, 2.1, -10],
        [s * x, y + 4 + i, 0, 0, -10],
      ]);
    }
    for (const [y, w, h, z] of [
      [36, 5.4, 9, 8],
      [-23, 3.5, 6, 6.2],
    ]) {
      function kite(scale, d, color) {
        return [
          [w, 0],
          [0, s * h],
          [-w, 0],
          [0, -s * h],
        ].map(([x, v]) => [x * scale, y + v * scale, s * (z + d), color]);
      }
      loft(metal, [
        kite(1.36, -3, bronze),
        kite(1.23, 1, gold),
        kite(1.1, 1.6, light),
        kite(0.86, 1, bronze),
      ]);
      loft(crystal, [
        kite(0.92, 0.9, 0x5c056e),
        kite(0.54, 2.3, 0xad07df),
        [[0, y, s * (z + 3), 0xffdcff]],
      ]);
    }
  }
  leaf(
    [
      [0, 38, 0, 0],
      [0, 43, 6, 10],
      [0, 48, 7, 12],
      [0, 52, 5, 13],
      [0, 58, 0, 0, 11],
    ],
    0,
    0,
  );
  leaf([
    [0, -11, 0, 0, -10],
    [0, -10, 2, 2, -11],
    [0, -8, 2.5, 3, -11],
    [0, -6, 2, 2, -11],
    [0, 0, 0, 0, -10],
  ]);
  function star(y, z, r, s) {
    const tips = Array.from({ length: 16 }, (_, i) => {
      const a = (s * i * tau) / 16,
        l = r * (i % 2 ? 0.16 : i % 4 ? 0.58 : 1);
      return [
        l * cos(a),
        y + l * sin(a),
        z - (s > 0 ? 0.95 * (l / r) ** 2 : 0),
        i % 2 ? 0xfffcde : 0xffc456,
      ];
    });
    for (let i = 0; i < 16; i++)
      face(s === 1 ? crystal : metal, tips[i], tips[(i + 1) % 16], [0, y, z + s * 0.4, 0xffffff]);
  }
  star(head, 18.25, 13, 1);
  star(head + 9, -10.3, 7, -1);
  // Triangular gold wire wound around the leather.
  loft(
    metal,
    Array.from({ length: 65 }, (_, i) => {
      const a = (i * tau * 3) / 64,
        y = -14 + (i * 29) / 64,
        r = 4.5 + Math.abs(y) * 0.036;
      return [
        [-0.74, -0.24, bronze],
        [0, 0.46, light],
        [0.74, -0.24, honey],
      ].map(([h, d, c]) => [(r + d) * cos(a), y + h, (r + d) * sin(a), c]);
    }),
  );
  for (const side of [-1, 1]) {
    const rim = [
      [8, 24, bronze],
      [9.7, 23, gold],
      [10, 22, bronze],
      [11, 21.6, light],
      [11, 20, honey],
      [10, 19.6, light],
      [9, 19, bronze],
      [8, 24, bronze],
    ];
    turned(metal, side === 1 ? rim : rim.reverse().map(([h, r, c]) => [-h, r, c]), true, 24);
  }
  // Swept cross sections taper from a hollow waist to a curled tip.
  function leaf(path, angle = 0, base = head) {
    loft(
      metal,
      path.map(([x, y, w, d, z = 0]) => {
        const ring = w
          ? [
              [0, d, light],
              [w * 0.72, d * 0.52, bronze],
              [w, 0, gold],
              [w * 0.72, -d * 0.52, honey],
              [0, -d, light],
              [-w * 0.72, -d * 0.52, bronze],
              [-w, 0, gold],
              [-w * 0.72, d * 0.52, honey],
            ]
          : [[0, 0, light]];
        return ring.map(([u, v, c]) => [
          (x + u) * cos(angle) - y * sin(angle),
          base + y * cos(angle) + (x + u) * sin(angle),
          z + v,
          c,
        ]);
      }),
    );
  }
  for (let i = -3; i <= 3; i++)
    leaf(
      [
        [0, 18, 0, 0],
        [0, 21, 4.8, 15],
        [0, 24, 5.8, 14],
        [0, 26, 7, 13],
        [0, 27, 10, 11],
        [-1.6, 31, 9, 10],
        [-2, 35, 7.8, 7],
        [-0.7, 39, 5.4, 4.9],
        [2, 42, 3, 2.7],
        [7, 45, 0, 0],
      ],
      (i * tau) / 8,
    );
  const palette = [0x68099b, 0xe447ff, 0x670ca7, 0xa73adc, 0x4f0577, 0xcd50ff, 0x8e1cd8];
  let prev;
  for (const [r, z, phase] of [
    [20, 9, 0],
    [18, 13, 0.5],
    [13, 16, 0],
    [7, 17.5, 0.5],
    [0, 18, 0],
  ]) {
    const ring = Array.from({ length: 16 }, (_, i) => [
      r * cos(((i + phase) * tau) / 16),
      head + r * sin(((i + phase) * tau) / 16),
      z,
    ]);
    if (prev)
      for (let i = 0; i < 16; i++) {
        const j = (i + 1) % 16;
        face(crystal, prev[i], prev[j], ring[i], palette[(i * 3 + z * 2) % 7]);
        if (r) face(crystal, prev[j], ring[j], ring[i], palette[(i + z * 4) % 7]);
      }
    prev = ring;
  }
  for (const [data, name, metalness, roughness, emissive] of [
    [metal, 'Gilt', 0.42, 0.32, 0x572000],
    [leather, 'Aubergine', 0.08, 0.53, 0],
    [crystal, 'Amethyst', 0.08, 0.24, 0x450070],
  ]) {
    if (!data.length) continue;
    const geometry = new THREE.BufferGeometry();
    const points = [],
      colors = [];
    for (let i = 0; i < data.length; i += 6) {
      points.push(...data.slice(i, i + 3).map((v) => v * (1.5 / 155)));
      // Opaque RGBA matches the vertex layout prewarmed for weapon auras.
      colors.push(...data.slice(i + 3, i + 6), 1);
    }
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4));
    geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(
      mergeVertices(geometry, 0.001),
      new THREE.MeshStandardMaterial({ name, vertexColors: true, metalness, roughness, emissive }),
    );
    mesh.name = name;
    root.add(mesh);
  }
  return root;
}
