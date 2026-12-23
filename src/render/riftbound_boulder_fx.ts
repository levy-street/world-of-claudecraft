// The Riftbound Boulder's look per summon: its stone and vein colours, the vein
// pulse that beats with each turn, sparks struck off the ground, a trace burned
// into the floor behind it, a pool of light under it, and the extras one form or
// another carries (rising embers, dust, orbiting shards, afterimages, rift arcs).
// The sim rolls the form on every summon (src/sim/mounts.ts rollMountForm) and the
// index rides the entity as `mountForm`; the values below were tuned in the
// Boulder lab.
//
// State lives in a WeakMap keyed by the rider's view group, so the renderer keeps
// only one update call per frame and the release hooks in mount_lifecycle.ts and
// mount_visual_lifecycle.ts. Sparks, embers and dust are drawn by the shared Vfx
// particle pool (quality-scaled there); the floor trace is a few instanced quads.

import * as THREE from 'three';
import {
  RIFTBOUND_BOULDER_FORMS,
  type RiftboundBoulderForm,
  riftboundBoulderForm,
} from '../sim/content/riftbound_boulder_forms';
import type { CharacterVisual } from './characters';
import type { Vfx } from './vfx';

type TraceKind = 'glow' | 'molten' | 'cracks' | 'runes';

interface FormLook {
  stoneTint: number;
  stoneRough: number;
  vein: number;
  veinGlow: number;
  veinPulse: number;
  sparkRate: number;
  sparkColor: number;
  sparkSize: number;
  sparkLife: number;
  sparkSpray: number;
  sparkGravity: number;
  trace: TraceKind;
  traceColor: number;
  traceWidth: number;
  traceFade: number;
  traceGlow: number;
  scorch: number;
  groundLight: number;
  embers: number;
  dust: number;
  arcs: number;
  shards: number;
  afterimages: number;
}

/** The Boulder lab's presets (size 1.7 is the mount's own scale, mount_visuals.ts). */
export const FORM_LOOKS: Record<RiftboundBoulderForm, FormLook> = {
  riftbound: {
    stoneTint: 0xffffff,
    stoneRough: 0.92,
    vein: 0xad80ff,
    veinGlow: 2.1,
    veinPulse: 0.35,
    sparkRate: 332,
    sparkColor: 0xc9a6ff,
    sparkSize: 0.23,
    sparkLife: 0.4,
    sparkSpray: 5.9,
    sparkGravity: 0,
    trace: 'glow',
    traceColor: 0x8a5cff,
    traceWidth: 1,
    traceFade: 3.5,
    traceGlow: 0.5,
    scorch: 0.1,
    groundLight: 2.5,
    embers: 10,
    dust: 0.3,
    arcs: 0.6,
    shards: 0,
    afterimages: 0,
  },
  riftfire: {
    stoneTint: 0xffd9c2,
    stoneRough: 0.92,
    vein: 0xff8a3d,
    veinGlow: 1.6,
    veinPulse: 0.4,
    sparkRate: 120,
    sparkColor: 0xffc069,
    sparkSize: 0.08,
    sparkLife: 0.6,
    sparkSpray: 4,
    sparkGravity: 9,
    trace: 'molten',
    traceColor: 0xff6a1f,
    traceWidth: 0.75,
    traceFade: 3,
    traceGlow: 1.2,
    scorch: 0.7,
    groundLight: 4,
    embers: 40,
    dust: 0.2,
    arcs: 0,
    shards: 0,
    afterimages: 0,
  },
  frostbound: {
    stoneTint: 0xcfe6ff,
    stoneRough: 0.55,
    vein: 0x7fe3ff,
    veinGlow: 1.3,
    veinPulse: 0.2,
    sparkRate: 60,
    sparkColor: 0xe6fbff,
    sparkSize: 0.08,
    sparkLife: 0.6,
    sparkSpray: 3,
    sparkGravity: 14,
    trace: 'cracks',
    traceColor: 0x59d6ff,
    traceWidth: 1.95,
    traceFade: 3.5,
    traceGlow: 0.8,
    scorch: 0.15,
    groundLight: 2,
    embers: 0,
    dust: 0,
    arcs: 0,
    shards: 3,
    afterimages: 0,
  },
  voidheart: {
    stoneTint: 0x6c5a8a,
    stoneRough: 0.92,
    vein: 0xb13bff,
    veinGlow: 2.2,
    veinPulse: 0.6,
    sparkRate: 30,
    sparkColor: 0xd68bff,
    sparkSize: 0.08,
    sparkLife: 0.6,
    sparkSpray: 3,
    sparkGravity: 9,
    trace: 'runes',
    traceColor: 0xc070ff,
    traceWidth: 0.9,
    traceFade: 4,
    traceGlow: 1.3,
    scorch: 0.5,
    groundLight: 3.5,
    embers: 0,
    dust: 0,
    arcs: 2,
    shards: 8,
    afterimages: 5,
  },
  starfall: {
    stoneTint: 0xfff3d6,
    stoneRough: 0.92,
    vein: 0xffe08a,
    veinGlow: 1.8,
    veinPulse: 0.3,
    sparkRate: 200,
    sparkColor: 0xfff6c8,
    sparkSize: 0.06,
    sparkLife: 0.9,
    sparkSpray: 3,
    sparkGravity: 9,
    trace: 'glow',
    traceColor: 0xffd66b,
    traceWidth: 0.7,
    traceFade: 3,
    traceGlow: 0.8,
    scorch: 0,
    groundLight: 3,
    embers: 60,
    dust: 0,
    arcs: 0,
    shards: 0,
    afterimages: 0,
  },
};

// The lab's numbers are at the Boulder's 1.7x scale with the speed of a 7 yd/s run.
const SIZE = 1.7;
const RUN_SPEED = 7;
const VEIN_MATERIAL = 'riftbound_vein';
const STONE_MATERIAL = 'riftbound_stone';
/** Only the stone and its veins take the form; the rig's other pieces keep their look. */
const isBoulderMesh = (o: THREE.Object3D): o is THREE.Mesh => {
  const mesh = o as THREE.Mesh;
  if (!mesh.isMesh) return false;
  const m = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
  return m?.name === VEIN_MATERIAL || m?.name === STONE_MATERIAL;
};

// ---------- shared canvas textures (built once, never disposed) ----------

const textures = new Map<string, THREE.Texture>();
function canvasTexture(key: string, draw: (g: CanvasRenderingContext2D, n: number) => void) {
  let t = textures.get(key);
  if (t) return t;
  const n = 128;
  const c = document.createElement('canvas');
  c.width = c.height = n;
  const g = c.getContext('2d');
  if (g) draw(g, n);
  t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  textures.set(key, t);
  return t;
}
function radial(g: CanvasRenderingContext2D, n: number, stops: [number, string][]): void {
  const r = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
  for (const [at, col] of stops) r.addColorStop(at, col);
  g.fillStyle = r;
  g.fillRect(0, 0, n, n);
}
export const softTex = () =>
  canvasTexture('soft', (g, n) =>
    radial(g, n, [
      [0, 'rgba(255,255,255,1)'],
      [0.45, 'rgba(255,255,255,0.55)'],
      [1, 'rgba(255,255,255,0)'],
    ]),
  );
/** A stroke soft across its width and tapered along its length, so overlapping
 *  strokes join into one even ribbon instead of a row of beads. */
const stripTex = (key: string, core: string) =>
  canvasTexture(key, (g, n) => {
    const img = g.createImageData(n, n);
    const [cr, cg, cb] = core.split(',').map(Number);
    for (let y = 0; y < n; y++) {
      const along = Math.sin((Math.PI * (y + 0.5)) / n);
      for (let x = 0; x < n; x++) {
        const across = Math.max(0, 1 - Math.abs((x + 0.5) / n - 0.5) * 2);
        const k = across * across * (3 - 2 * across);
        const hot = Math.max(0, k * 1.6 - 0.6);
        const i = (y * n + x) * 4;
        img.data[i] = 255 - (255 - cr) * (1 - hot);
        img.data[i + 1] = 255 - (255 - cg) * (1 - hot);
        img.data[i + 2] = 255 - (255 - cb) * (1 - hot);
        img.data[i + 3] = 255 * k * along;
      }
    }
    g.putImageData(img, 0, 0);
  });
export const glowStripTex = () => stripTex('glowStrip', '255,255,255');
export const moltenStripTex = () => stripTex('moltenStrip', '255,240,200');
export const scorchTex = () =>
  canvasTexture('scorch', (g, n) =>
    radial(g, n, [
      [0, 'rgba(0,0,0,0.9)'],
      [0.6, 'rgba(0,0,0,0.5)'],
      [1, 'rgba(0,0,0,0)'],
    ]),
  );
const crackTex = () =>
  canvasTexture('cracks', (g, n) => {
    g.strokeStyle = '#fff';
    g.lineCap = 'round';
    for (let k = 0; k < 7; k++) {
      let a = (k / 7) * Math.PI * 2 + k * 0.37;
      let x = n / 2;
      let y = n / 2;
      g.lineWidth = 3 - k * 0.25;
      g.beginPath();
      g.moveTo(x, y);
      for (let s = 0; s < 5; s++) {
        a += ((s * 7 + k * 3) % 5) * 0.12 - 0.24;
        x += (Math.cos(a) * n) / 11;
        y += (Math.sin(a) * n) / 11;
        g.lineTo(x, y);
      }
      g.stroke();
    }
  });
const RUNE_COUNT = 4;
const runeTex = (i: number) =>
  canvasTexture(`rune${i}`, (g, n) => {
    g.strokeStyle = '#fff';
    g.lineWidth = 7;
    g.lineJoin = 'round';
    const r = n * 0.36;
    g.translate(n / 2, n / 2);
    g.beginPath();
    if (i === 0) {
      g.arc(0, 0, r, 0, Math.PI * 2);
      g.moveTo(-r, 0);
      g.lineTo(r, 0);
      g.moveTo(0, -r);
      g.lineTo(0, r);
    } else if (i === 1) {
      g.moveTo(0, -r);
      g.lineTo(r * 0.87, r * 0.5);
      g.lineTo(-r * 0.87, r * 0.5);
      g.closePath();
    } else if (i === 2) {
      g.moveTo(0, -r);
      g.lineTo(r * 0.6, 0);
      g.lineTo(0, r);
      g.lineTo(-r * 0.6, 0);
      g.closePath();
      g.moveTo(-r, 0);
      g.lineTo(r, 0);
    } else {
      for (const k of [-0.5, 0, 0.5]) {
        g.moveTo(k * r, -r * 0.8);
        g.lineTo(k * r, r * 0.8);
      }
      g.moveTo(-r * 0.7, -r);
      g.lineTo(r * 0.7, -r);
    }
    g.stroke();
  });

// ---------- floor decals: one instanced layer per texture ----------

const FLAT = /* @__PURE__ */ new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
const tmpM = /* @__PURE__ */ new THREE.Matrix4();
const tmpQ = /* @__PURE__ */ new THREE.Quaternion();
const tmpS = /* @__PURE__ */ new THREE.Vector3();
const tmpP = /* @__PURE__ */ new THREE.Vector3();
const tmpC = /* @__PURE__ */ new THREE.Color();
const UP = /* @__PURE__ */ new THREE.Vector3(0, 1, 0);
const HIDDEN = /* @__PURE__ */ new THREE.Matrix4().makeScale(0, 0, 0);

/** Fading floor strokes; Blazing Path's fire trail (blazing_path_fx.ts) lays the same ones. */
export class DecalLayer {
  readonly mesh: THREE.InstancedMesh;
  private readonly born: Float32Array;
  private readonly life: Float32Array;
  private readonly base: THREE.Color[];
  private readonly sx: Float32Array;
  private readonly sz: Float32Array;
  private head = 0;
  private live = 0;
  constructor(
    map: THREE.Texture,
    private readonly additive: boolean,
    private readonly cap: number,
  ) {
    const mat = new THREE.MeshBasicMaterial({
      map,
      transparent: true,
      depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      toneMapped: !additive,
    });
    this.mesh = new THREE.InstancedMesh(FLAT, mat, cap);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = additive ? 2 : 1;
    this.born = new Float32Array(cap).fill(-1);
    this.life = new Float32Array(cap);
    this.sx = new Float32Array(cap);
    this.sz = new Float32Array(cap);
    this.base = Array.from({ length: cap }, () => new THREE.Color());
    for (let i = 0; i < cap; i++) {
      this.mesh.setMatrixAt(i, HIDDEN);
      this.mesh.setColorAt(i, tmpC.setRGB(0, 0, 0));
    }
  }
  stamp(
    at: THREE.Vector3,
    yaw: number,
    len: number,
    wid: number,
    color: THREE.Color,
    now: number,
    life: number,
  ) {
    const i = this.head;
    this.head = (this.head + 1) % this.cap;
    this.born[i] = now;
    this.life[i] = life;
    this.sx[i] = wid;
    this.sz[i] = len;
    this.base[i].copy(color);
    tmpQ.setFromAxisAngle(UP, yaw);
    this.mesh.setMatrixAt(i, tmpM.compose(at, tmpQ, tmpS.set(wid, 1, len)));
    this.mesh.setColorAt(i, color);
    this.live++;
  }
  /** Whether any stroke is still on the floor. */
  get active(): boolean {
    return this.live > 0;
  }
  update(now: number): void {
    if (this.live === 0) return;
    let live = 0;
    for (let i = 0; i < this.cap; i++) {
      if (this.born[i] < 0) continue;
      const k = (now - this.born[i]) / this.life[i];
      if (k >= 1) {
        this.born[i] = -1;
        this.mesh.setMatrixAt(i, HIDDEN);
        continue;
      }
      live++;
      const fade = 1 - k;
      if (this.additive) this.mesh.setColorAt(i, tmpC.copy(this.base[i]).multiplyScalar(fade));
      else {
        // A normal-blended stroke cannot fade one instance's alpha: it narrows away, keeping
        // its length so neighbouring strokes stay joined.
        this.mesh.getMatrixAt(i, tmpM);
        tmpM.decompose(tmpP, tmpQ, tmpS);
        tmpS.set(this.sx[i] * fade, 1, this.sz[i]);
        this.mesh.setMatrixAt(i, tmpM.compose(tmpP, tmpQ, tmpS));
      }
    }
    this.live = live;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
  dispose(): void {
    this.mesh.removeFromParent();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.dispose();
  }
}

// ---------- per-rider state ----------

interface Arc {
  line: THREE.Line;
  t: number;
}
interface Wave {
  mesh: THREE.Mesh;
  t: number;
  r0: number;
  r1: number;
}

class BoulderFx {
  form: RiftboundBoulderForm | null = null;
  look: FormLook = FORM_LOOKS.riftbound;
  private readonly originals = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();
  private readonly clones: THREE.Material[] = [];
  private veins: THREE.MeshStandardMaterial[] = [];
  private readonly layers = new Map<string, DecalLayer>();
  private readonly pool: THREE.Mesh;
  private readonly shardGeo = new THREE.OctahedronGeometry(0.13 * SIZE, 0);
  private readonly shardMat = new THREE.MeshStandardMaterial({ color: 0x241a38, roughness: 0.4 });
  private readonly shards: THREE.Mesh[] = [];
  private readonly ghosts: THREE.Group[] = [];
  private readonly ghostMat = new THREE.MeshBasicMaterial({
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  private readonly history: THREE.Matrix4[] = [];
  private histT = 0;
  private readonly arcs: Arc[] = [];
  private readonly waves: Wave[] = [];
  private scene: THREE.Object3D | null = null;
  private last = new THREE.Vector3();
  private hasLast = false;
  private travel = 0;
  private scorchTravel = 0;
  private runeIdx = 0;
  private moving = 0;
  private airT = 0;
  private time = 0;

  constructor(
    private readonly group: THREE.Object3D,
    private readonly visual: CharacterVisual,
  ) {
    this.pool = new THREE.Mesh(
      FLAT,
      new THREE.MeshBasicMaterial({
        map: softTex(),
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      }),
    );
    this.pool.renderOrder = 2;
    group.add(this.pool);
  }

  /** Recolour the stone and veins for a newly rolled form (per-instance material clones). */
  applyForm(form: RiftboundBoulderForm): void {
    this.form = form;
    this.look = FORM_LOOKS[form];
    this.restoreMaterials();
    this.veins = [];
    this.visual.root.traverse((mesh) => {
      if (!isBoulderMesh(mesh)) return;
      this.originals.set(mesh, mesh.material);
      const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      const cloned = list.map((m) => {
        const c = m.clone();
        this.clones.push(c);
        const std = c as THREE.MeshStandardMaterial;
        if (m.name === VEIN_MATERIAL && std.emissive) {
          std.emissive.setHex(this.look.vein);
          std.color?.setHex(this.look.vein).multiplyScalar(0.35);
          this.veins.push(std);
        } else if (std.color) {
          std.color.multiply(tmpC.setHex(this.look.stoneTint));
          if (typeof std.roughness === 'number') std.roughness = this.look.stoneRough;
        }
        return c;
      });
      mesh.material = Array.isArray(mesh.material) ? cloned : cloned[0];
    });
    const pm = this.pool.material as THREE.MeshBasicMaterial;
    pm.color.setHex(this.look.vein);
    this.shardMat.emissive.setHex(this.look.vein);
    this.shardMat.emissiveIntensity = 2;
    this.ghostMat.color.setHex(this.look.vein);
    while (this.shards.length < this.look.shards) {
      const s = new THREE.Mesh(this.shardGeo, this.shardMat);
      this.group.add(s);
      this.shards.push(s);
    }
    this.shards.forEach((s, i) => {
      s.visible = i < this.look.shards;
    });
  }

  private restoreMaterials(): void {
    for (const [mesh, mat] of this.originals) mesh.material = mat;
    this.originals.clear();
    for (const c of this.clones) c.dispose();
    this.clones.length = 0;
  }

  private layer(key: string, map: () => THREE.Texture, additive: boolean, cap = 160): DecalLayer {
    let l = this.layers.get(key);
    if (!l) {
      l = new DecalLayer(map(), additive, cap);
      this.layers.set(key, l);
    }
    if (this.scene && l.mesh.parent !== this.scene) this.scene.add(l.mesh);
    return l;
  }

  update(
    dt: number,
    roll: number,
    speed: number,
    airborne: boolean,
    reduced: boolean,
    shown: boolean,
    vfx: Vfx | null,
  ): void {
    this.time += dt;
    let scene: THREE.Object3D = this.group;
    while (scene.parent) scene = scene.parent;
    this.scene = scene === this.group ? null : scene;
    const L = this.look;
    const root = this.visual.root;
    this.pool.visible = shown;
    for (const s of this.shards) s.visible = shown && s.visible;
    for (const g of this.ghosts) g.visible = false;
    for (const l of this.layers.values()) l.update(this.time);
    this.stepArcs(dt);
    this.stepWaves(dt);
    if (!shown || !this.scene) {
      this.hasLast = false;
      return;
    }
    const R = root.position.y; // the presentation pass lifts the centre one radius
    const moving = speed > 0.2 && !airborne ? 1 : 0;
    this.moving += (moving - this.moving) * Math.min(1, dt * 6);
    const go = Math.min(1.6, speed / RUN_SPEED) * this.moving;

    // Veins: brighter on the move, pulsing with each turn of the stone.
    const glow = L.veinGlow * (1 + L.veinPulse * Math.sin(roll * 2)) * (1 + 0.4 * this.moving);
    for (const v of this.veins) v.emissiveIntensity = glow;

    // The pool of light under the stone, in the group's frame (it does not roll).
    this.pool.position.set(root.position.x, 0.06, root.position.z);
    this.pool.scale.setScalar(R * 3.2);
    (this.pool.material as THREE.MeshBasicMaterial).opacity = Math.min(
      1,
      (L.groundLight / 4) * (glow / Math.max(0.1, L.veinGlow)),
    );

    // World frame: contact point under the centre, travel direction from the last frame.
    this.group.updateWorldMatrix(true, false);
    root.updateWorldMatrix(false, false);
    const centre = tmpP.setFromMatrixPosition(root.matrixWorld);
    const scale = tmpS.setFromMatrixScale(this.group.matrixWorld).y;
    const rWorld = R * scale;
    const groundY = centre.y - rWorld;
    const cx = centre.x;
    const cz = centre.z;
    let dx = 0;
    let dz = 0;
    let dist = 0;
    if (this.hasLast) {
      dx = cx - this.last.x;
      dz = cz - this.last.z;
      dist = Math.hypot(dx, dz);
    }
    this.last.set(cx, groundY, cz);
    this.hasLast = true;
    const dirX = dist > 1e-5 ? dx / dist : 0;
    const dirZ = dist > 1e-5 ? dz / dist : 0;

    // Landing: a ring and a burst where the stone comes down.
    if (airborne) this.airT += dt;
    else {
      if (this.airT > 0.25) this.land(cx, groundY, cz, rWorld, vfx, reduced);
      this.airT = 0;
    }

    if (!airborne && dist > 1e-4 && dist < 4) this.paintTrace(cx, groundY, cz, dirX, dirZ, dist);

    if (vfx && !reduced) this.emit(vfx, dt, go, cx, groundY, cz, dirX, dirZ, rWorld, centre);

    // Orbiting shards (group frame).
    const n = L.shards;
    for (let i = 0; i < n; i++) {
      const s = this.shards[i];
      if (!s) continue;
      s.visible = true;
      const a = this.time * 1.2 + (i / n) * Math.PI * 2;
      const rr = R * 1.6;
      s.position.set(
        root.position.x + Math.cos(a) * rr,
        root.position.y + Math.sin(a * 2 + i) * 0.35 * SIZE,
        root.position.z + Math.sin(a) * rr,
      );
      s.rotation.set(this.time * 2 + i, this.time * 3, 0);
    }

    if (!reduced) {
      this.stepAfterimages(dt, root);
      if (L.arcs > 0 && Math.random() < L.arcs * dt) this.spawnArc(centre, rWorld, cx, groundY, cz);
    }
  }

  /** Stamp the trace back along this frame's travel at even spacing, so a slow frame
   *  still leaves an unbroken line. Strokes are normal-blended (they read on a sunlit
   *  floor) and narrow as they fade; glow traces add a soft additive halo for the dark. */
  private paintTrace(x: number, y: number, z: number, dirX: number, dirZ: number, dist: number) {
    const L = this.look;
    const w = L.traceWidth * SIZE;
    const yaw = Math.atan2(dirX, dirZ);
    const kind = L.trace;
    const spacing = kind === 'runes' ? 1.3 * SIZE : kind === 'cracks' ? 0.45 * SIZE : 0.25 * w;
    const scorchSpacing = 0.35 * w;
    this.travel += dist;
    this.scorchTravel += dist;
    let budget = 48;
    if (L.scorch > 0) {
      const scorch = this.layer('scorch', scorchTex, false);
      // Normal blending cannot fade one instance's alpha, so the form's scorch strength
      // is the layer's opacity.
      (scorch.mesh.material as THREE.MeshBasicMaterial).opacity = Math.min(1, L.scorch * 1.4);
      while (this.scorchTravel >= scorchSpacing && budget-- > 0) {
        this.scorchTravel -= scorchSpacing;
        const back = this.scorchTravel;
        tmpC.setScalar(Math.min(1, L.scorch * 1.4));
        scorch.stamp(
          tmpP.set(x - dirX * back, y + 0.04, z - dirZ * back),
          yaw,
          w * 0.8,
          w * 1.15,
          tmpC,
          this.time,
          L.traceFade,
        );
      }
    }
    this.scorchTravel %= scorchSpacing;
    const glow = Math.min(0.6, L.traceGlow * 0.3);
    while (this.travel >= spacing && budget-- > 0) {
      this.travel -= spacing;
      const back = this.travel;
      const at = tmpP.set(x - dirX * back, y + 0.05, z - dirZ * back);
      const col = tmpC.setHex(L.traceColor).lerp(WHITE, glow * (kind === 'molten' ? 1 : 0.5));
      if (kind === 'glow' || kind === 'molten') {
        const molten = kind === 'molten';
        this.layer(kind, molten ? moltenStripTex : glowStripTex, false).stamp(
          at,
          yaw,
          spacing * 2.2,
          w * (molten ? 0.5 : 0.42),
          col,
          this.time,
          L.traceFade,
        );
        col.setHex(L.traceColor).multiplyScalar(0.25 * L.traceGlow);
        this.layer(`${kind}Halo`, glowStripTex, true).stamp(
          at,
          yaw,
          spacing * 2.2,
          w * 1.1,
          col,
          this.time,
          L.traceFade,
        );
      } else if (kind === 'cracks') {
        const sz = w * (0.6 + Math.random() * 0.5);
        this.layer('cracks', crackTex, false).stamp(
          at,
          Math.random() * Math.PI * 2,
          sz,
          sz,
          col,
          this.time,
          L.traceFade,
        );
      } else {
        const i = this.runeIdx++ % RUNE_COUNT;
        this.layer(`rune${i}`, () => runeTex(i), false, 40).stamp(
          at,
          yaw,
          w,
          w,
          col,
          this.time,
          L.traceFade,
        );
      }
    }
    this.travel %= spacing;
  }

  private emit(
    vfx: Vfx,
    dt: number,
    go: number,
    x: number,
    groundY: number,
    z: number,
    dirX: number,
    dirZ: number,
    r: number,
    centre: THREE.Vector3,
  ): void {
    const L = this.look;
    const sp = L.sparkSpray;
    vfx.riftboundBoulderParticles(L.sparkRate * go, dt, (out) => {
      const side = (Math.random() - 0.5) * 0.7 * SIZE;
      out.x = x - dirX * 0.15 * r - dirZ * side;
      out.y = groundY + 0.05;
      out.z = z - dirZ * 0.15 * r + dirX * side;
      out.vx = -dirX * sp * (0.4 + Math.random()) + (Math.random() - 0.5) * sp * 0.8;
      out.vy = sp * (0.3 + Math.random() * 0.9);
      out.vz = -dirZ * sp * (0.4 + Math.random()) + (Math.random() - 0.5) * sp * 0.8;
      out.color = tmpC.setHex(L.sparkColor).lerp(WHITE, Math.random() * 0.5);
      out.size = L.sparkSize * (0.6 + Math.random() * 0.8);
      out.life = L.sparkLife * (0.5 + Math.random());
      out.gravity = L.sparkGravity;
      out.sprite = 'spark';
    });
    vfx.riftboundBoulderParticles(L.embers, dt, (out) => {
      const a = Math.random() * Math.PI * 2;
      const up = Math.random();
      const h = Math.sqrt(1 - up * up);
      out.x = centre.x + Math.cos(a) * h * r;
      out.y = centre.y + up * r;
      out.z = centre.z + Math.sin(a) * h * r;
      out.vx = (Math.random() - 0.5) * 0.4;
      out.vy = 0.5 + Math.random() * 0.9;
      out.vz = (Math.random() - 0.5) * 0.4;
      out.color = tmpC.setHex(L.vein).lerp(WHITE, 0.3);
      out.size = 0.08 + Math.random() * 0.06;
      out.life = 1.2 + Math.random() * 1.4;
      out.gravity = -0.2;
      out.sprite = 'ember';
    });
    vfx.riftboundBoulderParticles(L.dust * 14 * go, dt, (out) => {
      const s = Math.random() < 0.5 ? -1 : 1;
      out.x = x - dirZ * s * r * 0.5;
      out.y = groundY + 0.15;
      out.z = z + dirX * s * r * 0.5;
      out.vx = -dirZ * s * 0.6 - dirX * 0.4;
      out.vy = 0.25;
      out.vz = dirX * s * 0.6 - dirZ * 0.4;
      out.color = tmpC.setHex(0x5c5168);
      out.size = 0.6 * SIZE;
      out.life = 1 + Math.random();
      out.gravity = -0.25;
      out.sprite = 'dust';
    });
  }

  private land(x: number, y: number, z: number, r: number, vfx: Vfx | null, reduced: boolean) {
    if (!this.scene) return;
    const mat = new THREE.MeshBasicMaterial({
      color: tmpC.setHex(this.look.vein).multiplyScalar(3),
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    const mesh = new THREE.Mesh(RING, mat);
    mesh.position.set(x, y + 0.08, z);
    this.scene.add(mesh);
    this.waves.push({ mesh, t: 0, r0: r, r1: 4 * SIZE });
    const L = this.look;
    if (L.trace !== 'glow' || L.traceGlow > 0) {
      const s = 2.4 * SIZE;
      this.layer('impact', crackTex, false, 16).stamp(
        tmpP.set(x, y + 0.05, z),
        Math.random() * Math.PI * 2,
        s,
        s,
        tmpC.setHex(L.traceColor).multiplyScalar(1.2),
        this.time,
        L.traceFade,
      );
    }
    if (!vfx || reduced) return;
    vfx.riftboundBoulderParticles(90 / Math.max(1e-3, 1 / 60), 1 / 60, (out) => {
      const a = Math.random() * Math.PI * 2;
      const s = 2 + Math.random() * 5;
      out.x = x;
      out.y = y + 0.05;
      out.z = z;
      out.vx = Math.cos(a) * s;
      out.vy = 1 + Math.random() * 4;
      out.vz = Math.sin(a) * s;
      out.color = tmpC.setHex(L.sparkColor).lerp(WHITE, Math.random() * 0.5);
      out.size = Math.max(0.08, L.sparkSize) * 0.8;
      out.life = 0.5 + Math.random() * 0.6;
      out.gravity = 9;
      out.sprite = 'spark';
    });
  }

  private stepWaves(dt: number): void {
    for (let i = this.waves.length - 1; i >= 0; i--) {
      const w = this.waves[i];
      w.t += dt;
      const k = w.t / 0.7;
      w.mesh.scale.setScalar(w.r0 + k * w.r1);
      (w.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - k);
      if (k >= 1) {
        w.mesh.removeFromParent();
        (w.mesh.material as THREE.Material).dispose();
        this.waves.splice(i, 1);
      }
    }
  }

  private stepAfterimages(dt: number, root: THREE.Object3D): void {
    const n = this.look.afterimages;
    if (n <= 0 || !this.scene) return;
    this.histT += dt;
    if (this.histT > 0.04) {
      this.histT = 0;
      const m =
        this.history.length >= 24 ? (this.history.shift() as THREE.Matrix4) : new THREE.Matrix4();
      this.history.push(m.copy(root.matrixWorld));
    }
    while (this.ghosts.length < n) {
      const g = new THREE.Group();
      g.matrixAutoUpdate = false;
      const rootInv = new THREE.Matrix4().copy(root.matrixWorld).invert();
      root.traverse((mesh) => {
        if (!isBoulderMesh(mesh)) return;
        const ghost = new THREE.Mesh(mesh.geometry, this.ghostMat);
        ghost.matrixAutoUpdate = false;
        ghost.matrix.multiplyMatrices(rootInv, mesh.matrixWorld);
        g.add(ghost);
      });
      this.scene.add(g);
      this.ghosts.push(g);
    }
    this.ghostMat.opacity = 0.16;
    if (this.moving < 0.3) return;
    this.ghosts.forEach((g, i) => {
      const h = this.history[this.history.length - 1 - (i + 1) * 2];
      if (i >= n || !h) return;
      g.matrix.copy(h);
      g.matrixWorldNeedsUpdate = true;
      g.visible = true;
    });
  }

  private spawnArc(centre: THREE.Vector3, r: number, x: number, y: number, z: number): void {
    if (!this.scene) return;
    const d = new THREE.Vector3().randomDirection();
    d.y = Math.abs(d.y) * 0.6;
    const a0 = centre.clone().addScaledVector(d.normalize(), r);
    const a1 = new THREE.Vector3(
      x + (Math.random() - 0.5) * 3 * SIZE,
      y + 0.05,
      z + (Math.random() - 0.5) * 3 * SIZE,
    );
    const pts: THREE.Vector3[] = [];
    for (let k = 0; k <= 10; k++) {
      const p = a0.clone().lerp(a1, k / 10);
      const j = Math.sin((k / 10) * Math.PI) * 0.35 * SIZE;
      p.x += (Math.random() - 0.5) * j;
      p.y += (Math.random() - 0.5) * j;
      p.z += (Math.random() - 0.5) * j;
      pts.push(p);
    }
    const line = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineBasicMaterial({
        color: tmpC.setHex(this.look.vein).multiplyScalar(4),
        transparent: true,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      }),
    );
    line.frustumCulled = false;
    this.scene.add(line);
    this.arcs.push({ line, t: 0.14 });
  }

  private stepArcs(dt: number): void {
    for (let i = this.arcs.length - 1; i >= 0; i--) {
      const a = this.arcs[i];
      a.t -= dt;
      (a.line.material as THREE.LineBasicMaterial).opacity = Math.max(0, a.t / 0.14);
      if (a.t <= 0) {
        a.line.removeFromParent();
        a.line.geometry.dispose();
        (a.line.material as THREE.Material).dispose();
        this.arcs.splice(i, 1);
      }
    }
  }

  dispose(): void {
    this.restoreMaterials();
    this.pool.removeFromParent();
    (this.pool.material as THREE.Material).dispose();
    for (const s of this.shards) s.removeFromParent();
    this.shardGeo.dispose();
    this.shardMat.dispose();
    for (const g of this.ghosts) g.removeFromParent();
    this.ghostMat.dispose();
    for (const l of this.layers.values()) l.dispose();
    this.layers.clear();
    this.stepArcs(1);
    for (const w of this.waves) {
      w.mesh.removeFromParent();
      (w.mesh.material as THREE.Material).dispose();
    }
    this.waves.length = 0;
  }
}

const WHITE = /* @__PURE__ */ new THREE.Color(1, 1, 1);
const RING = /* @__PURE__ */ new THREE.RingGeometry(0.9, 1, 72).rotateX(-Math.PI / 2);

const FX = new WeakMap<THREE.Object3D, BoulderFx>();

/** The slice of a rider's view the Boulder look reads. */
export interface RiftboundBoulderView {
  group: THREE.Object3D;
  mountVisual: CharacterVisual | null;
  mountVisualKey: string;
  mountRoll?: number;
}

/** Drop the Boulder look for this rider's view (mount swap, dismount, view disposal). */
export function releaseRiftboundBoulderFx(group: THREE.Object3D): void {
  FX.get(group)?.dispose();
  FX.delete(group);
}

/** Per frame, for every player view: draws the rolled form while the Boulder is ridden.
 *  `vfx` is null when the rider is off screen or the mount is not presented. */
export function updateRiftboundBoulderFx(
  v: RiftboundBoulderView,
  mountForm: number | undefined,
  dt: number,
  speed: number,
  airborne: boolean,
  reduced: boolean,
  vfx: Vfx | null,
): void {
  if (v.mountVisualKey !== 'mount_riftbound_boulder' || !v.mountVisual) {
    if (FX.has(v.group)) releaseRiftboundBoulderFx(v.group);
    return;
  }
  let fx = FX.get(v.group);
  if (!fx) {
    fx = new BoulderFx(v.group, v.mountVisual);
    FX.set(v.group, fx);
  }
  const form = riftboundBoulderForm(mountForm);
  if (fx.form !== form) fx.applyForm(form);
  fx.update(
    dt,
    v.mountRoll ?? 0,
    speed,
    airborne,
    reduced,
    !!vfx && v.mountVisual.root.visible,
    vfx,
  );
}

/** Every form the Boulder can roll, for the mount preview and tests. */
export const RIFTBOUND_BOULDER_FORM_IDS: readonly RiftboundBoulderForm[] = RIFTBOUND_BOULDER_FORMS;
