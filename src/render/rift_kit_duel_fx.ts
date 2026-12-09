// Durgan Riftsunder (ranked-rift brute kit boss): Riftsunder's Challenge, the
// duel ring two players are locked in. A terrain-draped glowing boundary
// with a soft light wall rising through the countdown, eight standing stones
// with brazier flames and war banners, embers through the fight (the rim heats
// from gold to blood red), in-world stamina bars over both duelists, and the
// winner's flare. The HUD draws its own screen frame; these bars are the
// in-world twin.
//
// The ring boundary, the wall (its haze, the runic lattice of light bars
// circling it and the bright crown on top), the repel flare and the bars are
// actionable and draw on every preset; the stones, flames, banners, the inner
// haze and the embers are garnish. When the closed ring throws an outsider
// back, the whole wall flares and an impact burst marks where they hit it.

import * as THREE from 'three';
import type {
  RiftKitChargeView,
  RiftKitDuelRepelView,
  RiftKitDuelView,
  RiftKitPillarsView,
} from '../sim/rift/rift_boss_kit/types';
import { floorVfxRenderOrder } from './floor_vfx_layer';
import { surfaceMat } from './gfx';
import {
  RIFT_KIT_DUEL_BAR_A,
  RIFT_KIT_DUEL_BAR_B,
  RIFT_KIT_DUEL_BAR_BACK,
  type RiftKitDuelRingPlan,
  type RiftKitPalette,
  riftKitBarFillCenterX,
  riftKitDuelRingPlanInto,
  riftKitEffectKey,
  riftKitPalette,
  riftKitStaminaFraction,
} from './rift_boss_kit_fx_core';
import { RiftKitBruteChargeFx } from './rift_kit_brute_charge_fx';
import { type KitAnchor, type KitFx, kitCount, PhaseEdges } from './rift_kit_fx_kit';

const P: RiftKitPalette = riftKitPalette('brute');
const SEGMENTS = 72;
const POSTS = 8;
const WALL_HEIGHT = 3;
/** Light bars in the runic lattice (every one a soft vertical stripe). */
const LATTICE_BARS = 24;
const LATTICE_SEGMENTS = LATTICE_BARS * 4;
/** How long the wall-wide flare of a repel lasts (seconds). */
const REPEL_FLARE_SEC = 0.55;
const BAR_WIDTH = 1.7;
const BAR_HEIGHT = 0.17;

type Glow = THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;

interface Bar {
  back: THREE.Sprite;
  fill: THREE.Sprite;
  fillMat: THREE.SpriteMaterial;
}

export class RiftKitDuelFx {
  private readonly edges = new PhaseEdges();
  private readonly group = new THREE.Group();
  private readonly rim: Glow;
  private readonly rimPositions: Float32Array;
  private readonly floor: Glow;
  private readonly floorPositions: Float32Array;
  private readonly wall: Glow;
  private readonly innerWall: Glow;
  private readonly lattice: Glow;
  private readonly crown: Glow;
  /** 1 on a repel, decaying to 0 over REPEL_FLARE_SEC: the wall flares. */
  private repelFlare = 0;
  private readonly posts: THREE.InstancedMesh;
  private readonly flames: THREE.InstancedMesh;
  private readonly flameMat: THREE.MeshBasicMaterial;
  private readonly banners: THREE.InstancedMesh;
  private readonly bars: Bar[] = [];
  private readonly plan: RiftKitDuelRingPlan = { wall: 0, rim: 0, heat: 0 };
  private readonly gold = new THREE.Color(P.primary);
  private readonly blood = new THREE.Color(P.accent);
  /** The white-hot flare a repel throws over the wall. */
  private readonly hot = new THREE.Color(P.core);
  private readonly dummy = new THREE.Object3D();
  private ringKey = -1;
  private ringY = 0;
  private readonly postY = new Float32Array(POSTS);
  private emberClock = 0;
  // Durgan's ranked-room readability accent ('brute-accent'): the Warcamp's
  // dark fog swallowed his brown hide, so a warm rim shell and a gold ground
  // ring trace him whenever his kit is live. Additive glow only, no light.
  private readonly accentShell: Glow;
  private readonly accentRing: Glow;
  /** The stone pillars and Riftsunder Charge (rift_kit_brute_charge_fx.ts). */
  private readonly brute: RiftKitBruteChargeFx;

  constructor(
    root: THREE.Group,
    private readonly fx: KitFx,
  ) {
    const { res, geo } = fx;
    this.brute = new RiftKitBruteChargeFx(root, fx);
    this.group.name = 'rift-kit-duel-ring';
    this.group.visible = false;
    root.add(this.group);

    // Terrain-draped rim band and floor wash, rewritten once per duel.
    this.rimPositions = new Float32Array(SEGMENTS * 2 * 3);
    const rimGeo = res.geo(new THREE.BufferGeometry());
    rimGeo.setAttribute('position', new THREE.BufferAttribute(this.rimPositions, 3));
    const band: number[] = [];
    for (let i = 0; i < SEGMENTS; i++) {
      const n = (i + 1) % SEGMENTS;
      band.push(i * 2, n * 2, n * 2 + 1, i * 2, n * 2 + 1, i * 2 + 1);
    }
    rimGeo.setIndex(band);
    this.rim = this.add(new THREE.Mesh(rimGeo, res.glow(P.primary, 0)), 'rift-kit-duel-rim', 10);
    this.floorPositions = new Float32Array((SEGMENTS + 1) * 3);
    const floorGeo = res.geo(new THREE.BufferGeometry());
    floorGeo.setAttribute('position', new THREE.BufferAttribute(this.floorPositions, 3));
    const fan: number[] = [];
    for (let i = 0; i < SEGMENTS; i++) fan.push(0, 1 + i, 1 + ((i + 1) % SEGMENTS));
    floorGeo.setIndex(fan);
    this.floor = this.add(new THREE.Mesh(floorGeo, res.wash(P.deep, 0)), 'rift-kit-duel-floor', 8);

    // The boundary wall: an open cylinder whose vertex colour fades to black
    // at the top, so under additive blending it reads as a rising heat haze.
    const wallGeo = res.geo(new THREE.CylinderGeometry(1, 1, 1, 48, 4, true).translate(0, 0.5, 0));
    const pos = wallGeo.getAttribute('position');
    const colors = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const k = (1 - pos.getY(i)) ** 1.8;
      colors[i * 3] = colors[i * 3 + 1] = colors[i * 3 + 2] = k;
    }
    wallGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.wall = this.add(new THREE.Mesh(wallGeo, res.gradient(0)), 'rift-kit-duel-wall', 20);
    this.innerWall = this.add(
      new THREE.Mesh(wallGeo, res.gradient(0)),
      'rift-kit-duel-wall-inner',
      20,
    );

    // The runic lattice: soft vertical light bars (a vertex-colour pattern
    // round the cylinder, brightest at the foot) turning slowly, so the wall
    // reads as a standing energy barrier and not only as a glow on the floor.
    const latticeGeo = res.geo(
      new THREE.CylinderGeometry(1, 1, 1, LATTICE_SEGMENTS, 3, true).translate(0, 0.5, 0),
    );
    const lpos = latticeGeo.getAttribute('position');
    const lcol = new Float32Array(lpos.count * 3);
    const cols = LATTICE_SEGMENTS + 1;
    for (let i = 0; i < lpos.count; i++) {
      const c = (i % cols) % 4;
      const bar = c === 0 ? 1 : c === 2 ? 0.18 : 0.06;
      const h = lpos.getY(i);
      const k = bar * (0.3 + 0.7 * (1 - h) ** 1.3);
      lcol[i * 3] = lcol[i * 3 + 1] = lcol[i * 3 + 2] = k;
    }
    latticeGeo.setAttribute('color', new THREE.BufferAttribute(lcol, 3));
    this.lattice = this.add(
      new THREE.Mesh(latticeGeo, res.gradient(0)),
      'rift-kit-duel-lattice',
      21,
    );
    // The crown: a bright band riding the top edge of the wall.
    this.crown = this.add(
      new THREE.Mesh(geo.thinRing, res.glow(P.core, 0)),
      'rift-kit-duel-crown',
      22,
    );

    // Standing stones with brazier flames, banners on every other stone.
    const stoneGeo = res.geo(new THREE.CylinderGeometry(0.16, 0.24, 1.7, 6).translate(0, 0.85, 0));
    this.posts = new THREE.InstancedMesh(stoneGeo, surfaceMat({ color: 0x5f5244 }), POSTS);
    this.posts.name = 'rift-kit-duel-stones';
    const flameGeo = res.geo(new THREE.ConeGeometry(0.16, 0.6, 7, 1, true).translate(0, 0.3, 0));
    this.flameMat = res.glow(0xff9a2a, 0.9);
    this.flames = new THREE.InstancedMesh(flameGeo, this.flameMat, POSTS);
    this.flames.name = 'rift-kit-duel-flames';
    const bannerGeo = res.geo(new THREE.PlaneGeometry(0.5, 0.9).translate(0.27, -0.45, 0));
    this.banners = new THREE.InstancedMesh(bannerGeo, res.wash(0x8a1610, 0.95), POSTS / 2);
    this.banners.name = 'rift-kit-duel-banners';
    for (const m of [this.posts, this.flames, this.banners]) {
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.frustumCulled = false;
      this.group.add(m);
    }
    this.flames.renderOrder = floorVfxRenderOrder('encounter', 21);

    // Two camera-facing stamina bars (backing + left-anchored fill).
    for (const color of [RIFT_KIT_DUEL_BAR_A, RIFT_KIT_DUEL_BAR_B]) {
      const back = new THREE.Sprite(
        res.mat(
          new THREE.SpriteMaterial({
            color: RIFT_KIT_DUEL_BAR_BACK,
            opacity: 0.85,
            transparent: true,
            depthTest: false,
            depthWrite: false,
            toneMapped: false,
          }),
        ),
      );
      const fillMat = res.mat(
        new THREE.SpriteMaterial({
          color,
          transparent: true,
          depthTest: false,
          depthWrite: false,
          toneMapped: false,
        }),
      );
      const fill = new THREE.Sprite(fillMat);
      back.name = 'rift-kit-duel-bar-back';
      fill.name = 'rift-kit-duel-bar-fill';
      back.scale.set(BAR_WIDTH + 0.08, BAR_HEIGHT + 0.08, 1);
      back.visible = fill.visible = false;
      root.add(back, fill);
      this.bars.push({ back, fill, fillMat });
    }
    this.accentShell = new THREE.Mesh(geo.sphere, res.glow(P.core, 0, THREE.BackSide));
    this.accentRing = new THREE.Mesh(geo.ring, res.glow(P.primary, 0));
    for (const [m, name, step] of [
      [this.accentShell, 'rift-kit-brute-accent', 19],
      [this.accentRing, 'rift-kit-brute-accent-ring', 12],
    ] as const) {
      m.name = name;
      m.visible = false;
      m.frustumCulled = false;
      m.renderOrder = floorVfxRenderOrder('encounter', step);
      root.add(m);
    }
  }

  private add(mesh: Glow, name: string, step: number): Glow {
    mesh.name = name;
    mesh.frustumCulled = false;
    mesh.renderOrder = floorVfxRenderOrder('encounter', step);
    this.group.add(mesh);
    return mesh;
  }

  begin(): void {
    this.edges.begin();
    this.brute.begin();
  }

  reset(): void {
    this.group.visible = false;
    this.accentShell.visible = this.accentRing.visible = false;
    for (const b of this.bars) b.back.visible = b.fill.visible = false;
    this.brute.reset();
  }

  end(dt: number): void {
    this.edges.end();
    this.emberClock += dt;
    if (this.emberClock > 0.08) this.emberClock = 0;
    this.repelFlare = Math.max(0, this.repelFlare - dt / REPEL_FLARE_SEC);
    this.brute.end(dt);
  }

  clear(): void {
    this.edges.clear();
    this.ringKey = -1;
    this.repelFlare = 0;
    this.brute.clear();
  }

  pillars(e: RiftKitPillarsView, instanceId: number): void {
    this.brute.pillars(e, instanceId);
  }

  charge(e: RiftKitChargeView, instanceId: number): void {
    this.brute.charge(e, instanceId);
  }

  /** Durgan's readability rim in a ranked rift (the vault never runs a kit
   *  view, so it is unchanged there). */
  accent(bossId: number): void {
    const fx = this.fx;
    const boss = fx.anchors.get(bossId);
    if (!boss?.live) return;
    const breathe = fx.calm ? 1 : 0.88 + 0.12 * Math.sin(fx.time * 1.6);
    const r = boss.height * 0.42;
    // Through a charge (any phase) and rising pillars the shell would hide the
    // lane and the daze (and by the camera it reads as a screen-sized disc):
    // keep only the ground ring then.
    this.accentShell.visible = !this.brute.charging;
    this.accentRing.visible = true;
    this.accentShell.position.set(boss.x, boss.y + boss.height * 0.5, boss.z);
    this.accentShell.scale.set(r, boss.height * 0.56, r);
    this.accentShell.material.opacity = 0.16 * breathe;
    this.accentRing.position.set(boss.x, boss.y + 0.1, boss.z);
    const rr = r * 1.25;
    this.accentRing.scale.set(rr, 1, rr);
    this.accentRing.material.opacity = 0.42 * breathe;
  }

  /** The closed ring threw an outsider back: the whole wall flares (its
   *  haze, lattice and crown jump white-hot for a beat) and the spot
   *  they hit bursts: a tall shaft of light up the wall, a hot flash, a shock
   *  ring and sparks thrown back outward. Pooled one-shots plus the wall's own
   *  meshes: nothing new to compile, and all of it on every preset. */
  repel(e: RiftKitDuelRepelView, instanceId: number): void {
    const fx = this.fx;
    if (!this.edges.enter(riftKitEffectKey(instanceId, e.id), 'flash')) return;
    this.repelFlare = 1;
    const y = fx.groundY(e.x, e.z);
    fx.columns.spawn(e.x, y, e.z, 0.55, 0.9, 0.5, P.core, 0.95, WALL_HEIGHT * 1.15);
    fx.flashes.spawn(e.x, y + 1.2, e.z, 0.5, 2.4, 0.35, P.accent, 1);
    fx.flashes.spawn(e.x, y + 1.2, e.z, 0.2, 1.1, 0.22, P.core, 0.9);
    fx.rings.spawn(e.x, y + 0.12, e.z, 0.3, 2.6, 0.45, P.primary, 1);
    fx.sparks.emit(e.x, y + 1, e.z, kitCount(fx, 26), 2, 7, P.accent, 0.7, 0.11, 4, 0.6);
    fx.shake(0.12);
  }

  duel(e: RiftKitDuelView, instanceId: number): void {
    const fx = this.fx;
    const key = riftKitEffectKey(instanceId, e.id);
    const entered = this.edges.enter(key, e.phase);
    if (key !== this.ringKey) {
      this.ringKey = key;
      this.build(e.x, e.z, e.radius);
    }
    const plan = riftKitDuelRingPlanInto(this.plan, e.phase, e.remaining, e.total);
    const t = fx.time;
    const y = this.ringY;
    const flicker = fx.calm ? 1 : 0.85 + 0.15 * Math.sin(t * 13);
    this.group.visible = true;
    const rimColor = this.rim.material.color.copy(this.gold).lerp(this.blood, plan.heat);
    this.floor.material.opacity = 0.28 * plan.wall + 0.08;
    // A repel flares the whole wall hot and bright for a beat.
    const flare = this.repelFlare * this.repelFlare;
    if (flare > 0) rimColor.lerp(this.hot, 0.75 * flare);
    this.rim.material.opacity = Math.min(1, plan.rim * flicker + 0.4 * flare);
    this.wall.material.color.copy(rimColor);
    this.wall.material.opacity = Math.min(1, (0.48 * flicker + 0.52 * flare) * plan.wall);
    this.wall.position.set(e.x, y, e.z);
    this.wall.scale.set(e.radius, WALL_HEIGHT * Math.max(0.02, plan.wall), e.radius);
    this.innerWall.material.color.copy(rimColor);
    this.innerWall.material.opacity = 0.3 * plan.wall;
    this.innerWall.position.set(e.x, y, e.z);
    const ir = e.radius * 0.97;
    this.innerWall.scale.set(ir, WALL_HEIGHT * 0.55 * Math.max(0.02, plan.wall), ir);
    this.innerWall.rotation.y = t * 0.3;
    const wallH = WALL_HEIGHT * Math.max(0.02, plan.wall);
    this.lattice.material.color.copy(rimColor);
    this.lattice.material.opacity = Math.min(1, (0.5 + 0.5 * flare) * plan.wall);
    this.lattice.position.set(e.x, y, e.z);
    const lr = e.radius * 1.005;
    this.lattice.scale.set(lr, wallH, lr);
    this.lattice.rotation.y = fx.calm ? 0 : -t * 0.45;
    this.crown.material.opacity = Math.min(1, (0.55 * flicker + 0.45 * flare) * plan.wall);
    this.crown.position.set(e.x, y + wallH, e.z);
    this.crown.scale.set(e.radius, 1, e.radius);
    // The inner haze is garnish: dropped on low to cut overdraw (the outer
    // wall and the rim are the read).
    this.innerWall.visible = !fx.low;

    // Stones rise out of the floor through the countdown.
    this.posts.visible = this.flames.visible = this.banners.visible = !fx.low;
    if (!fx.low) {
      const rise =
        e.phase === 'countdown' ? plan.wall : e.phase === 'result' ? Math.max(0.15, plan.wall) : 1;
      for (let i = 0; i < POSTS; i++) {
        const a = (i / POSTS) * Math.PI * 2 + Math.PI / POSTS;
        const px = e.x + Math.cos(a) * (e.radius + 0.55);
        const pz = e.z + Math.sin(a) * (e.radius + 0.55);
        const base = this.postY[i] - 1.75 * (1 - rise);
        this.dummy.position.set(px, base, pz);
        this.dummy.rotation.set(0, a * 3.1, 0);
        this.dummy.scale.set(1, 1, 1);
        this.dummy.updateMatrix();
        this.posts.setMatrixAt(i, this.dummy.matrix);
        const fl = fx.calm ? 1 : 0.75 + 0.3 * Math.sin(t * 11 + i * 2.3);
        this.dummy.position.set(px, base + 1.7, pz);
        this.dummy.rotation.set(0, t * 2 + i, 0);
        this.dummy.scale.set(1 + 0.4 * plan.heat, fl * (1 + 0.6 * plan.heat), 1 + 0.4 * plan.heat);
        this.dummy.updateMatrix();
        this.flames.setMatrixAt(i, this.dummy.matrix);
        if (i % 2 === 0) {
          this.dummy.position.set(px, base + 1.5, pz);
          this.dummy.rotation.set(0, -a + Math.PI / 2, Math.sin(t * 2.2 + i) * 0.12);
          this.dummy.scale.set(1, 1, 1);
          this.dummy.updateMatrix();
          this.banners.setMatrixAt(i / 2, this.dummy.matrix);
        }
      }
      this.posts.instanceMatrix.needsUpdate = true;
      this.flames.instanceMatrix.needsUpdate = true;
      this.banners.instanceMatrix.needsUpdate = true;
      this.flameMat.color.setHex(0xff9a2a).lerp(this.blood, plan.heat * 0.6);
      if (e.phase === 'fight' && this.emberClock === 0) {
        const a = t * 4.7;
        fx.sparks.emit(
          e.x + Math.cos(a) * e.radius,
          y + 0.2,
          e.z + Math.sin(a) * e.radius,
          2,
          0.4,
          3,
          plan.heat > 0.5 ? P.accent : P.primary,
          1.2,
          0.09,
          -1,
          0.2,
        );
      }
    }

    const da = fx.anchors.get(e.aId);
    const db = fx.anchors.get(e.bId);
    this.drawBar(this.bars[0], da, riftKitStaminaFraction(e.aStamina, e.maxStamina));
    this.drawBar(this.bars[1], db, riftKitStaminaFraction(e.bStamina, e.maxStamina));

    if (!entered) return;
    if (e.phase === 'countdown') {
      // The ring slams down.
      fx.rings.spawn(e.x, y + 0.13, e.z, e.radius * 2.4, e.radius, 0.5, P.primary, 0.9);
      fx.flashes.spawn(e.x, y + 0.4, e.z, 0.5, e.radius * 0.8, 0.4, P.core, 0.5);
      fx.shards.emit(e.x, y + 0.2, e.z, kitCount(fx, 16), 5, 5, 0x9a8466, 0.9, 0.22, 14, e.radius);
      fx.shake(0.22);
    } else if (e.phase === 'fight') {
      fx.rings.spawn(e.x, y + 0.13, e.z, e.radius, e.radius * 1.5, 0.45, P.accent, 0.9);
    } else {
      const w = e.winnerId === null ? null : fx.anchors.get(e.winnerId);
      const wx = w ? w.x : e.x;
      const wz = w ? w.z : e.z;
      const wy = w ? w.y : y;
      // A slim, faint shaft on the winner only (a draw gets no column): a
      // wide opaque pillar here hid both duellists.
      if (w) fx.columns.spawn(wx, wy, wz, 0.3, 0.6, 1.1, P.primary, 0.4, 9);
      fx.flashes.spawn(wx, wy + 1.3, wz, 0.4, 2.2, 0.5, P.core, 0.6);
      fx.rings.spawn(wx, wy + 0.13, wz, 0.4, 6.5, 0.9, P.primary, 1);
      fx.sparks.emit(wx, wy + 0.5, wz, kitCount(fx, 36), 4, 9, P.primary, 1.4, 0.14, 2, 0.8);
      fx.shake(0.3);
    }
  }

  private drawBar(bar: Bar, at: KitAnchor | null, fraction: number): void {
    if (!at) return;
    const y = at.y + at.height + 0.65;
    bar.back.visible = bar.fill.visible = true;
    bar.back.position.set(at.x, y, at.z);
    bar.fill.position.set(at.x, y, at.z);
    bar.fill.center.set(riftKitBarFillCenterX(fraction), 0.5);
    bar.fill.scale.set(BAR_WIDTH * Math.max(0.02, fraction), BAR_HEIGHT, 1);
    bar.fillMat.opacity = fraction <= 0.02 ? 0 : 1;
  }

  /** Samples the floor ONCE per duel ring (the rift groundY closure is costly). */
  private build(x: number, z: number, radius: number): void {
    const gy = this.fx.groundY;
    this.ringY = gy(x, z);
    const f = this.floorPositions;
    f[0] = x;
    f[1] = this.ringY + 0.06;
    f[2] = z;
    const inner = radius - 0.32;
    const outer = radius + 0.06;
    for (let i = 0; i < SEGMENTS; i++) {
      const a = (i / SEGMENTS) * Math.PI * 2;
      const c = Math.cos(a);
      const s = Math.sin(a);
      const oy = gy(x + c * radius, z + s * radius);
      const o = (1 + i) * 3;
      f[o] = x + c * radius;
      f[o + 1] = oy + 0.06;
      f[o + 2] = z + s * radius;
      const r = i * 6;
      this.rimPositions[r] = x + c * outer;
      this.rimPositions[r + 1] = oy + 0.1;
      this.rimPositions[r + 2] = z + s * outer;
      this.rimPositions[r + 3] = x + c * inner;
      this.rimPositions[r + 4] = oy + 0.1;
      this.rimPositions[r + 5] = z + s * inner;
    }
    for (let i = 0; i < POSTS; i++) {
      const a = (i / POSTS) * Math.PI * 2 + Math.PI / POSTS;
      this.postY[i] = gy(x + Math.cos(a) * (radius + 0.55), z + Math.sin(a) * (radius + 0.55));
    }
    for (const m of [this.rim, this.floor]) {
      (m.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
      m.geometry.computeBoundingSphere();
    }
  }
}
