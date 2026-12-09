// Durgan Riftsunder: the stone pillars and Riftsunder Charge.
//
// Pillars: rough standing stones (faceted, weathered, cracked, moss at the
// foot, a carved band of glowing war runes) grind up out of the floor with a
// rumble, dust and chips; once he slams into one it bursts into tumbling
// rock chunks and dust and lies as a broken stump in a ring of rubble.
//
// Charge: while he marks his prey a lane of the EXACT trample width runs from
// him to where the rush will end (bright rims, a dark bed, a fill racing to
// its end like a cast bar, chevrons streaming along it, heating from gold to
// blood red, over a translucent dark red bed), a spinning red reticle sits under the marked player with a
// bobbing arrow over their head, and the pillar the lane will hit flares (its
// runes blaze, a pulsing ring round its foot). The rush gouges a dusty scar
// behind him; a pillar hit leaves him dazed, stars and a swirl circling his
// head.
//
// pillar-stone, pillar-rubble, charge-lane, charge-mark and charge-daze are
// REQUIRED and draw on every preset; the dust, chips, scar and shatter burst
// are garnish. Built once under the kit's compile gate; no light.

import * as THREE from 'three';
import type { RiftKitChargeView, RiftKitPillarsView } from '../sim/rift/rift_boss_kit/types';
import { floorVfxRenderOrder } from './floor_vfx_layer';
import { surfaceMat } from './gfx';
import { type RiftKitPalette, riftKitEffectKey, riftKitPalette } from './rift_boss_kit_fx_core';
import { riftKitDazeCrownY } from './rift_kit_body_footprint_core';
import { BurstPool, type KitFx, kitCount, PhaseEdges } from './rift_kit_fx_kit';
import {
  RIFT_KIT_PILLAR_HEIGHT,
  type RiftKitLanePlan,
  riftKitChargeLaneInto,
  riftKitChevronAlong,
  riftKitHash01,
  riftKitPillarRise,
  riftKitPillarRumble,
} from './rift_kit_mechanics_fx_core';
import {
  chevronGeometry,
  laneFillGeometry,
  laneRimGeometry,
  pillarRuneGeometry,
  reticleGeometry,
  rockChunkGeometry,
  starGeometry,
  stonePillarGeometry,
} from './rift_kit_mechanics_geometry';

const P: RiftKitPalette = riftKitPalette('brute');
const PILLARS = 4;
const CHUNKS = 8;
const CHEVRONS = 12;
const CHEVRON_GAP = 2.2;
const STARS = 5;
const STAR_GOLD = 0xffe27a;
/** The lane bed: a translucent dark blood red, never an opaque slab. */
const LANE_BED = 0x5a0e08;
const LANE_BED_MAX = 0.35;

type Glow = THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;

interface PillarSlot {
  stone: THREE.Mesh;
  runes: Glow;
  foot: Glow;
}

export class RiftKitBruteChargeFx {
  private readonly edges = new PhaseEdges();
  private readonly pillarSlots: PillarSlot[] = [];
  private readonly rubble: THREE.InstancedMesh;
  private readonly debris: BurstPool;
  private readonly laneBed: Glow;
  private readonly laneRim: Glow;
  private readonly laneFill: Glow;
  private readonly laneEnd: Glow;
  private readonly chevrons: THREE.InstancedMesh;
  private readonly scar: Glow;
  private readonly reticle: Glow;
  private readonly markRing: Glow;
  private readonly arrow: Glow;
  private readonly arrowCore: Glow;
  private readonly stars: Glow[] = [];
  private readonly swirl: Glow;
  private readonly hideEachFrame: THREE.Object3D[] = [];
  private readonly lane: RiftKitLanePlan = {
    len: 0,
    angle: 0,
    fill: 0,
    body: 0,
    rim: 0,
    heat: 0,
    flow: 0,
  };
  private readonly gold = new THREE.Color(P.primary);
  private readonly blood = new THREE.Color(P.accent);
  private readonly dummy = new THREE.Object3D();
  /** Floor height per pillar id (sampled once) and the last broken state. */
  private readonly pillarY = new Map<number, number>();
  private readonly pillarBroken = new Map<number, boolean>();
  /** Scratch for the drawn crown. */
  private readonly crown = { x: 0, y: 0, z: 0 };
  /** Last known pillar spots (the daze burst lands on the one he hit). */
  private readonly pillarAt = new Map<number, { x: number; z: number; y: number }>();
  /** The pillar the marked lane ends on (set by charge, read next frame). */
  private highlight: number | null = null;
  private highlightNext: number | null = null;
  private laneY = 0;
  private laneKey = -1;
  private dustClock = 0;
  /** True while a charge (any phase) or rising pillars drew this frame: the
   *  duel painter drops Durgan's body accent shell then (it hides the lane and
   *  the daze, and right by the camera it reads as a huge disc). */
  charging = false;

  constructor(
    root: THREE.Group,
    private readonly fx: KitFx,
  ) {
    const { res, geo } = fx;
    const stoneMat = surfaceMat({ vertexColors: true, flatShading: true, roughness: 0.95 });
    const stoneGeo = res.geo(stonePillarGeometry());
    const runeGeo = res.geo(pillarRuneGeometry());
    const chunkGeo = res.geo(rockChunkGeometry(3));
    const tinted = (color: number): THREE.MeshBasicMaterial => {
      const m = res.gradient(0);
      m.color.setHex(color);
      return m;
    };
    const mesh = (
      g: THREE.BufferGeometry,
      m: THREE.MeshBasicMaterial,
      name: string,
      step: number,
    ): Glow => {
      const out = new THREE.Mesh(g, m);
      out.name = name;
      out.visible = false;
      out.frustumCulled = false;
      out.renderOrder = floorVfxRenderOrder('encounter', step);
      root.add(out);
      this.hideEachFrame.push(out);
      return out;
    };
    for (let i = 0; i < PILLARS; i++) {
      const stone = new THREE.Mesh(stoneGeo, stoneMat);
      stone.name = `rift-kit-pillar-stone-${i}`;
      stone.visible = false;
      stone.frustumCulled = false;
      root.add(stone);
      this.hideEachFrame.push(stone);
      this.pillarSlots.push({
        stone,
        runes: mesh(runeGeo, tinted(P.primary), `rift-kit-pillar-runes-${i}`, 21),
        foot: mesh(geo.ring, res.glow(P.accent, 0), `rift-kit-pillar-target-${i}`, 14),
      });
    }
    this.rubble = new THREE.InstancedMesh(chunkGeo, stoneMat, PILLARS * CHUNKS);
    this.rubble.name = 'rift-kit-pillar-rubble';
    this.rubble.visible = false;
    this.rubble.frustumCulled = false;
    this.rubble.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.rubble.count = 0;
    root.add(this.rubble);
    this.debris = new BurstPool(root, res, chunkGeo, 72, 'rift-kit-pillar-debris', 17, stoneMat);
    // The charge lane (unit: x 0..1 along, z the half width).
    const bedGeo = res.geo(
      new THREE.PlaneGeometry(1, 2).rotateX(-Math.PI / 2).translate(0.5, 0, 0),
    );
    this.laneBed = mesh(bedGeo, res.wash(LANE_BED, 0), 'rift-kit-charge-lane-bed', 9);
    this.laneRim = mesh(res.geo(laneRimGeometry()), tinted(P.primary), 'rift-kit-charge-lane', 11);
    this.laneFill = mesh(res.geo(laneFillGeometry()), tinted(P.accent), 'rift-kit-charge-fill', 10);
    this.laneEnd = mesh(geo.ring, res.glow(P.accent, 0), 'rift-kit-charge-lane-end', 12);
    this.chevrons = new THREE.InstancedMesh(res.geo(chevronGeometry()), tinted(P.core), CHEVRONS);
    this.chevrons.name = 'rift-kit-charge-chevrons';
    this.chevrons.visible = false;
    this.chevrons.frustumCulled = false;
    this.chevrons.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.chevrons.renderOrder = floorVfxRenderOrder('encounter', 13);
    root.add(this.chevrons);
    this.hideEachFrame.push(this.chevrons);
    this.scar = mesh(bedGeo, res.wash(0x2a1208, 0), 'rift-kit-charge-scar', 8);
    // The marked player's reticle and arrow.
    this.reticle = mesh(res.geo(reticleGeometry()), tinted(P.accent), 'rift-kit-charge-mark', 16);
    this.markRing = mesh(geo.ring, res.glow(P.accent, 0), 'rift-kit-charge-mark-ring', 15);
    const arrowGeo = res.geo(new THREE.ConeGeometry(0.34, 0.8, 4).rotateX(Math.PI));
    this.arrow = mesh(arrowGeo, res.softGlow(P.accent, 0), 'rift-kit-charge-mark-arrow', 22);
    this.arrowCore = mesh(arrowGeo, res.softGlow(P.core, 0), 'rift-kit-charge-mark-arrow-core', 23);
    // The daze over his head.
    const starGeo = res.geo(starGeometry());
    for (let i = 0; i < STARS; i++) {
      this.stars.push(mesh(starGeo, tinted(STAR_GOLD), `rift-kit-charge-daze-star-${i}`, 23));
    }
    this.swirl = mesh(geo.thinRing, res.glow(P.core, 0), 'rift-kit-charge-daze-swirl', 22);
  }

  begin(): void {
    this.edges.begin();
    this.highlight = this.highlightNext;
    this.highlightNext = null;
  }

  reset(): void {
    this.charging = false;
    for (const o of this.hideEachFrame) o.visible = false;
    this.rubble.visible = false;
  }

  end(dt: number): void {
    this.edges.end();
    this.debris.update(dt);
    this.dustClock += dt;
    if (this.dustClock > 0.07) this.dustClock = 0;
    if (this.pillarY.size > 48) {
      this.pillarY.clear();
      this.pillarBroken.clear();
      this.pillarAt.clear();
    }
  }

  clear(): void {
    this.edges.clear();
    this.pillarY.clear();
    this.pillarBroken.clear();
    this.pillarAt.clear();
    this.highlight = this.highlightNext = null;
    this.laneKey = -1;
  }

  // ------------------------------------------------------------ pillars

  pillars(e: RiftKitPillarsView, instanceId: number): void {
    const fx = this.fx;
    const entered = this.edges.enter(riftKitEffectKey(instanceId, e.id), e.phase);
    const rise = riftKitPillarRise(e.phase, e.remaining, e.total);
    if (e.phase === 'rise') this.charging = true;
    let chunks = 0;
    for (let i = 0; i < e.pillars.length && i < PILLARS; i++) {
      const pl = e.pillars[i];
      let y = this.pillarY.get(pl.id);
      if (y === undefined) {
        y = fx.groundY(pl.x, pl.z);
        this.pillarY.set(pl.id, y);
      }
      const at = this.pillarAt.get(pl.id);
      if (at) {
        at.x = pl.x;
        at.z = pl.z;
        at.y = y;
      } else this.pillarAt.set(pl.id, { x: pl.x, z: pl.z, y });
      const slot = this.pillarSlots[i];
      const seed = pl.id * 1.618;
      const wasBroken = this.pillarBroken.get(pl.id) ?? false;
      this.pillarBroken.set(pl.id, pl.broken);
      if (pl.broken && !wasBroken && !entered) this.shatter(pl.x, y, pl.z, pl.radius);
      const yaw = riftKitHash01(seed) * Math.PI * 2;
      if (pl.broken) {
        // The stump: the lower shaft, tilted, sunk a little.
        slot.stone.visible = true;
        // Low enough that it never reads as a standing pillar.
        slot.stone.position.set(pl.x, y - 0.12, pl.z);
        slot.stone.scale.set(pl.radius * 0.95, 0.2, pl.radius * 0.95);
        slot.stone.rotation.set(0.08 * Math.sin(seed), yaw, 0.07 * Math.cos(seed));
        for (let c = 0; c < CHUNKS; c++) {
          const a = yaw + (c / CHUNKS) * Math.PI * 2 + riftKitHash01(seed + c) * 0.6;
          const d = pl.radius * (0.95 + 0.75 * riftKitHash01(seed * 3 + c));
          const s = 0.34 + 0.4 * riftKitHash01(seed * 5 + c);
          this.dummy.position.set(pl.x + Math.cos(a) * d, y + s * 0.35, pl.z + Math.sin(a) * d);
          this.dummy.rotation.set(seed + c, c * 1.3, seed * 0.5 + c);
          this.dummy.scale.setScalar(s);
          this.dummy.updateMatrix();
          this.rubble.setMatrixAt(chunks++, this.dummy.matrix);
        }
        continue;
      }
      const rumble = riftKitPillarRumble(rise, fx.time, seed, fx.calm);
      const sink = RIFT_KIT_PILLAR_HEIGHT * (1 - rise);
      slot.stone.visible = true;
      slot.stone.position.set(pl.x + rumble, y - sink, pl.z - rumble * 0.6);
      slot.stone.scale.set(pl.radius, 1, pl.radius);
      slot.stone.rotation.set(0, yaw, 0);
      const target = this.highlight === pl.id;
      const breathe = fx.calm ? 1 : 0.75 + 0.25 * Math.sin(fx.time * 1.7 + seed);
      const blaze = target ? (fx.calm ? 1 : 0.8 + 0.2 * Math.sin(fx.time * 14)) : 0;
      slot.runes.visible = true;
      slot.runes.position.copy(slot.stone.position);
      slot.runes.scale.copy(slot.stone.scale);
      slot.runes.rotation.copy(slot.stone.rotation);
      slot.runes.material.color.copy(this.gold).lerp(this.blood, target ? 0.6 : 0);
      slot.runes.material.opacity = Math.min(1, (0.45 * breathe + 0.6 * blaze) * rise);
      if (target) {
        slot.foot.visible = true;
        slot.foot.position.set(pl.x, y + 0.13, pl.z);
        const fr = pl.radius * (1.45 + (fx.calm ? 0 : 0.12 * Math.sin(fx.time * 9)));
        slot.foot.scale.set(fr, 1, fr);
        slot.foot.material.opacity = 0.9;
      }
      if (e.phase === 'rise') {
        if (entered) {
          fx.rings.spawn(pl.x, y + 0.12, pl.z, pl.radius, pl.radius * 3, 0.6, 0x9a8466, 0.7);
          fx.shake(0.12);
        }
        if (!fx.low && this.dustClock === 0 && rise < 0.95) {
          fx.dust.emit(pl.x, y + 0.15, pl.z, 2, 1.6, 1.2, 0x6a5a48, 0.9, 0.45, 0.4, pl.radius);
          this.debris.emit(pl.x, y + 0.2, pl.z, 1, 2.5, 4, 0x9a9080, 0.8, 0.14, 14, pl.radius);
        }
      }
    }
    this.rubble.count = chunks;
    if (chunks > 0) {
      this.rubble.visible = true;
      this.rubble.instanceMatrix.needsUpdate = true;
    }
  }

  /** A pillar bursting: tumbling chunks, a dust cloud, a flash and a ring. */
  private shatter(x: number, y: number, z: number, radius: number): void {
    const fx = this.fx;
    this.debris.emit(x, y + 1.6, z, kitCount(fx, 22), 7, 6, 0x9a9080, 1.3, 0.34, 16, radius);
    this.debris.emit(x, y + 3, z, kitCount(fx, 10), 4, 3, 0x8a8070, 1.1, 0.5, 14, radius * 0.8);
    if (!fx.low) {
      fx.dust.emit(x, y + 1, z, 12, 3.5, 2, 0x7a6a56, 1.6, 0.9, 0.4, radius);
      fx.dust.emit(x, y + 0.3, z, 8, 5, 0.6, 0x5a4a3a, 1.3, 0.7, 0.2, radius * 1.4);
    }
    fx.rings.spawn(x, y + 0.13, z, radius, radius * 4, 0.6, 0xb8a284, 0.85);
    fx.flashes.spawn(x, y + 2, z, 0.5, 2.5, 0.3, P.core, 0.6);
    fx.shake(0.5);
  }

  // ------------------------------------------------------------ charge

  charge(e: RiftKitChargeView, instanceId: number): void {
    const fx = this.fx;
    const key = riftKitEffectKey(instanceId, e.id);
    const entered = this.edges.enter(key, e.phase);
    if (key !== this.laneKey) {
      this.laneKey = key;
      this.laneY = Math.max(fx.groundY(e.fromX, e.fromZ), fx.groundY(e.toX, e.toZ));
    }
    const boss = fx.anchors.get(e.bossId);
    // On the floor the bodies stand on (a raised tier included), never under it.
    const y = boss ? Math.max(boss.y, this.laneY) : this.laneY;
    // His body shell is dropped for the whole charge (see duel accent()).
    this.charging = true;
    const lane = riftKitChargeLaneInto(
      this.lane,
      e.phase,
      e.fromX,
      e.fromZ,
      e.toX,
      e.toZ,
      e.remaining,
      e.total,
      fx.time,
      fx.calm,
    );
    const len = Math.max(0.1, lane.len);
    const dx = (e.toX - e.fromX) / len;
    const dz = (e.toZ - e.fromZ) / len;
    if (e.phase !== 'dazed') {
      if (e.pillarId !== null && e.phase !== 'recover') this.highlightNext = e.pillarId;
      const heat = this.laneRim.material.color.copy(this.gold).lerp(this.blood, lane.heat);
      this.laneBed.visible = this.laneRim.visible = this.laneFill.visible = true;
      for (const m of [this.laneBed, this.laneRim, this.laneFill]) {
        m.position.set(e.fromX, y + (m === this.laneBed ? 0.06 : 0.1), e.fromZ);
        m.rotation.set(0, lane.angle, 0);
      }
      this.laneBed.scale.set(len, 1, e.width);
      this.laneBed.material.opacity = Math.min(LANE_BED_MAX, 0.1 + lane.body * 0.6);
      this.laneRim.scale.set(len, 1, e.width);
      this.laneRim.material.opacity = lane.rim;
      this.laneFill.scale.set(Math.max(0.05, len * lane.fill), 1, e.width * 0.9);
      this.laneFill.material.color.copy(heat);
      this.laneFill.material.opacity = Math.min(1, 0.6 + lane.body);
      // The lane's end: on the pillar it will hit, or a ring where it stops.
      const at = e.pillarId === null ? null : this.pillarAt.get(e.pillarId);
      if (!at) {
        this.laneEnd.visible = true;
        this.laneEnd.position.set(e.toX, y + 0.12, e.toZ);
        this.laneEnd.scale.set(e.width * 1.2, 1, e.width * 1.2);
        this.laneEnd.material.opacity = lane.rim * 0.8;
      }
      // Chevrons streaming toward the end (the spent lane drops them).
      this.chevrons.visible = e.phase !== 'recover';
      const n = Math.min(CHEVRONS, Math.floor(len / CHEVRON_GAP));
      const scroll = fx.calm ? 0 : fx.time * lane.flow;
      for (let i = 0; i < n; i++) {
        const v = riftKitChevronAlong(i, CHEVRON_GAP, len, scroll);
        this.dummy.position.set(e.fromX + dx * v, y + 0.13, e.fromZ + dz * v);
        this.dummy.rotation.set(0, lane.angle, 0);
        const edgeFade = Math.min(1, v / 1.5, (len - v) / 1.5);
        const s = e.width * 0.7 * Math.max(0.05, edgeFade);
        this.dummy.scale.set(s, 1, s);
        this.dummy.updateMatrix();
        this.chevrons.setMatrixAt(i, this.dummy.matrix);
      }
      this.chevrons.count = n;
      this.chevrons.instanceMatrix.needsUpdate = true;
      (this.chevrons.material as THREE.MeshBasicMaterial).opacity = 0.55 + 0.4 * lane.heat;
    }
    if (e.phase === 'mark') {
      this.drawMark(e, lane.heat);
      if (entered) {
        const t = fx.anchors.get(e.targetId);
        if (t) fx.rings.spawn(t.x, t.y + 0.12, t.z, 3, 0.9, 0.45, P.accent, 0.9);
      }
      return;
    }
    if (e.phase === 'rush' || e.phase === 'recover') {
      // The scar he gouges behind him (garnish).
      if (!fx.low && boss) {
        const along = Math.max(0, Math.min(len, (boss.x - e.fromX) * dx + (boss.z - e.fromZ) * dz));
        this.scar.visible = along > 0.2;
        this.scar.position.set(e.fromX, y + 0.055, e.fromZ);
        this.scar.rotation.set(0, lane.angle, 0);
        this.scar.scale.set(along, 1, e.width * 0.55);
        const left = e.total > 0 ? Math.max(0, Math.min(1, e.remaining / e.total)) : 0;
        this.scar.material.opacity = e.phase === 'rush' ? 0.32 : 0.32 * left;
        if (e.phase === 'rush' && this.dustClock === 0) {
          fx.dust.emit(boss.x, boss.y + 0.15, boss.z, 2, 1.6, 0.9, 0x4a3e32, 0.6, 0.3, 0.3, 0.5);
          fx.sparks.emit(boss.x, boss.y + 0.3, boss.z, 2, 3, 2, P.primary, 0.4, 0.08, 8, 0.6);
        }
      }
      if (entered && e.phase === 'rush' && boss) {
        fx.rings.spawn(boss.x, boss.y + 0.12, boss.z, 0.6, 4, 0.4, P.primary, 0.9);
        fx.dust.emit(
          boss.x,
          boss.y + 0.2,
          boss.z,
          kitCount(fx, 8),
          3.5,
          1,
          0x4a3e32,
          0.7,
          0.38,
          0.3,
          0.8,
        );
        fx.shake(0.2);
      }
      return;
    }
    // Dazed: stars and a swirl round his head.
    if (!boss) return;
    if (entered) {
      const at = e.pillarId === null ? null : this.pillarAt.get(e.pillarId);
      fx.flashes.spawn(boss.x, boss.y + boss.height * 1.02, boss.z, 0.2, 0.9, 0.25, P.core, 0.55);
      if (at && e.pillarId !== null && !this.pillarBroken.get(e.pillarId)) {
        // Whichever of the two effects is read first bursts it, once.
        this.pillarBroken.set(e.pillarId, true);
        this.shatter(at.x, at.y, at.z, 1.4);
      }
    }
    // Round the head he is DRAWN with: the anchor's nominal height sits well
    // below a brute's real crown at rift scale, so the ring hid in his chest.
    const crown = this.crown;
    const drawn = fx.bodies.crownInto(e.bossId, crown);
    const top = riftKitDazeCrownY(boss.y, boss.height, drawn ? crown.y : null);
    const near = drawn && Math.hypot(crown.x - boss.x, crown.z - boss.z) < boss.height;
    this.drawDaze(near ? crown.x : boss.x, top, near ? crown.z : boss.z, boss.height);
  }

  private drawMark(e: RiftKitChargeView, heat: number): void {
    const fx = this.fx;
    const t = fx.anchors.get(e.targetId);
    if (!t) return;
    const pulse = fx.calm ? 1 : 0.8 + 0.2 * Math.sin(fx.time * (6 + 10 * heat));
    this.reticle.visible = this.markRing.visible = true;
    this.reticle.position.set(t.x, t.y + 0.14, t.z);
    const rr = 1.25 - 0.25 * heat;
    this.reticle.scale.set(rr, 1, rr);
    this.reticle.rotation.y = fx.calm ? 0 : fx.time * (1.2 + 3 * heat);
    this.reticle.material.opacity = pulse;
    this.markRing.position.set(t.x, t.y + 0.13, t.z);
    this.markRing.scale.set(rr * 1.05, 1, rr * 1.05);
    this.markRing.material.opacity = 0.85 * pulse;
    // The arrow over their head, bobbing, pulsing faster as he locks on.
    const bob = fx.calm ? 0 : 0.15 * Math.sin(fx.time * 4.5);
    const ay = t.y + t.height + 0.9 + bob;
    this.arrow.visible = this.arrowCore.visible = true;
    this.arrow.position.set(t.x, ay, t.z);
    this.arrow.scale.setScalar(1.1);
    this.arrow.rotation.y = fx.calm ? 0 : fx.time * 2;
    this.arrow.material.opacity = 0.95 * pulse;
    this.arrowCore.position.set(t.x, ay - 0.05, t.z);
    this.arrowCore.scale.setScalar(0.6);
    this.arrowCore.rotation.y = this.arrow.rotation.y;
    this.arrowCore.material.opacity = 0.8 * pulse;
  }

  private drawDaze(x: number, y: number, z: number, height: number): void {
    const fx = this.fx;
    // Small and tight round the head: readable, never a screen-filling disc.
    const r = Math.min(0.8, 0.3 + height * 0.07);
    const spin = fx.calm ? 0.6 : 3.2;
    for (let i = 0; i < STARS; i++) {
      const star = this.stars[i];
      const a = fx.time * spin + (i / STARS) * Math.PI * 2;
      star.visible = true;
      star.position.set(x + Math.cos(a) * r, y + 0.12 * Math.sin(a * 2 + i), z + Math.sin(a) * r);
      star.rotation.set(0, -a * 1.5, fx.calm ? 0 : fx.time * 4 + i);
      // Sized to the head they circle: a brute's stars read from the chase camera.
      star.scale.setScalar(r * (0.32 + 0.06 * Math.sin(fx.time * 6 + i)));
      star.material.opacity = 0.95;
    }
    this.swirl.visible = true;
    this.swirl.position.set(x, y, z);
    this.swirl.scale.set(r, 1, r);
    this.swirl.rotation.set(0.25, fx.time * spin * -1.3, 0.15);
    this.swirl.material.opacity = 0.6;
  }
}
