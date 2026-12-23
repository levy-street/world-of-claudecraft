// Props for delve interactable entities.
// All geometry is deterministic: any randomness uses entityId as a seed,
// never Math.random. Procedural materials go through surfaceMat() for dedup.
// The chest prefers the real dungeon-kit GLB (chest_gold) when loaded and falls
// back to procedural geometry otherwise. The grave/wall/crate props each
// prefer a small Tripo-generated GLB (see public/models/props/CLAUDE.md), same
// fallback contract. No DOM, sim imports limited to pure view predicates (render-only otherwise).

import * as THREE from 'three';
import {
  isObjectOpenedByViewer,
  type OpenedObjectEntity,
  type OpenedObjectQuestRow,
} from '../sim/quests/opened_object_view';
import { loadGltf } from './assets/loader';
import { registerDeferredPreload } from './assets/preload';
import { delveInteractableVisible } from './delve_interactable_visibility_core';
import {
  prepareStoneDetailProfileAssets,
  STONE_DETAIL_NORMAL_SCALE,
  stoneDetailNormal,
} from './detail_normals';
import { buildDungeonPropMesh } from './dungeon';
import { GFX, surfaceMat } from './gfx';
import { markSharedGeometry, markSharedMaterial } from './shared_resource';
import { isWorldQuestPlacerSourceHidden } from './world_quest_placer_mask';

// Small standalone GLB props (not part of the shared dungeon-kit pack): load
// once, clone per placement, and normalize to a target height like the reward
// chest does with buildDungeonPropMesh below.
const STANDALONE_PROP_URL = {
  crackedGrave: '/models/props/cracked_grave.glb',
  destructibleWall: '/models/props/destructible_wall.glb',
  fallbackCrate: '/models/props/fallback_crate.glb',
  moduleExit: '/models/props/delve_module_exit.glb',
  surfaceExit: '/models/props/delve_surface_exit.glb',
  pressurePlate: '/models/props/delve_pressure_plate.glb',
  riteShrineBell: '/models/props/delve_rite_shrine_bell.glb',
  riteShrineCandle: '/models/props/delve_rite_shrine_candle.glb',
  riteShrineReed: '/models/props/delve_rite_shrine_reed.glb',
  riteShrineSkull: '/models/props/delve_rite_shrine_skull.glb',
} as const;
type StandalonePropKey = keyof typeof STANDALONE_PROP_URL;
const loadedStandaloneProp = new Map<StandalonePropKey, THREE.Group>();
let delvePropAssetsPromise: Promise<void> | null = null;

export function ensureDelvePropAssets(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  delvePropAssetsPromise ??= Promise.all(
    (Object.entries(STANDALONE_PROP_URL) as [StandalonePropKey, string][]).map(([key, url]) =>
      loadGltf(url).then((gltf) => {
        // Per-view clones share this cached original's geometry and materials
        // by reference; tag both shared so the renderer's per-view disposal
        // never frees them (untagged, the first delve prop leaving interest
        // disposed the template's geometry out from under every later clone).
        gltf.scene.traverse((o) => {
          const mesh = o as THREE.Mesh;
          if (!mesh.isMesh) return;
          markSharedGeometry(mesh.geometry);
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          for (const m of mats) markSharedMaterial(m);
        });
        loadedStandaloneProp.set(key, gltf.scene);
      }),
    ),
  )
    .then(() => undefined)
    .catch((err) => {
      delvePropAssetsPromise = null;
      throw err;
    });
  return delvePropAssetsPromise;
}

if (typeof window !== 'undefined') {
  // stoneMat below keys its material on the shared stone detail normal, and a
  // texture SLOT is a program-cache-key input: a mass built while it is still
  // null carries normalMap absent and links a second variant nothing warmed.
  // The prepare memoizes, so registering it in THIS module's preload costs one
  // resolved promise and makes the dependency explicit where the key is formed.
  registerDeferredPreload(() => prepareStoneDetailProfileAssets(GFX));
}

/** Test-only window into the preload asset set (mirrors props.ts). */
export const delvePropsPreloadInternalsForTest = { standalonePropUrl: STANDALONE_PROP_URL };

// Clone the loaded GLB, scale it so its height matches targetHeight, and
// re-seat its base on the floor (the GLB's own origin is not guaranteed to
// sit at y=0). Returns null if the asset has not finished preloading yet.
function buildStandaloneGlb(key: StandalonePropKey, targetHeight: number): THREE.Group | null {
  const src = loadedStandaloneProp.get(key);
  if (!src) {
    void ensureDelvePropAssets().catch(() => undefined);
    return null;
  }
  const inst = src.clone(true);
  inst.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });
  const size = new THREE.Vector3();
  new THREE.Box3().setFromObject(inst).getSize(size);
  if (size.y > 1e-3) inst.scale.setScalar(targetHeight / size.y);
  const seated = new THREE.Box3().setFromObject(inst);
  inst.position.y -= seated.min.y;
  const group = new THREE.Group();
  group.add(inst);
  return group;
}

// Same contract as buildStandaloneGlb, but fits to a target world-unit WIDTH
// (max of x/z) instead of height: for flat floor props (the pressure plate)
// where the generated model's natural aspect ratio is not tall-and-thin, so
// matching height alone would leave the footprint too small to read against
// the collider it marks.
function buildStandaloneGlbFitWidth(
  key: StandalonePropKey,
  targetWidth: number,
): THREE.Group | null {
  const src = loadedStandaloneProp.get(key);
  if (!src) return null;
  const inst = src.clone(true);
  inst.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });
  const size = new THREE.Vector3();
  new THREE.Box3().setFromObject(inst).getSize(size);
  const width = Math.max(size.x, size.z);
  if (width > 1e-3) inst.scale.setScalar(targetWidth / width);
  const seated = new THREE.Box3().setFromObject(inst);
  inst.position.y -= seated.min.y;
  const group = new THREE.Group();
  group.add(inst);
  return group;
}

// ---------------------------------------------------------------------------
// Shared material helpers
// ---------------------------------------------------------------------------

function stoneMat(color: number): THREE.Material {
  // Same shared rock detail normal as the dungeon pack materials (one texture,
  // one extra bind for the whole stone family), so the procedural delve masses
  // match the surrounding walls' faint grain. Stays matte: roughness untouched.
  // surfaceMat keys on the normalMap uuid, so the post-set normalScale is
  // consistent for every material carrying this texture.
  const detail = GFX.standardMaterials ? stoneDetailNormal() : null;
  const mat = surfaceMat({
    color,
    roughness: 0.92,
    metalness: 0.0,
    flatShading: !GFX.standardMaterials,
    normalMap: detail ?? undefined,
  });
  if (detail && (mat as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
    (mat as THREE.MeshStandardMaterial).normalScale.set(
      STONE_DETAIL_NORMAL_SCALE,
      STONE_DETAIL_NORMAL_SCALE,
    );
  }
  return mat;
}

function ironMat(color: number, emissive?: number, emissiveIntensity?: number): THREE.Material {
  const mat = surfaceMat({
    color,
    roughness: 0.65,
    metalness: 0.6,
    flatShading: !GFX.standardMaterials,
    emissive,
    emissiveIntensity,
  });
  // Iron reflects the dungeon IBL: per-material envMapIntensity multiplies the
  // deliberately dim scene environment (0.05 in dungeons), so only the metal
  // brightens. Safe to set on the shared surfaceMat instance: the key
  // (color, roughness 0.65, metalness 0.6) IS the iron family.
  const std = mat as THREE.MeshStandardMaterial;
  if (std.isMeshStandardMaterial) std.envMapIntensity = 1.4;
  return mat;
}

function glowMat(color: number, opacity = 0.28): THREE.Material {
  return new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

// ---------------------------------------------------------------------------
// delve_locked_door, iron portcullis spanning the full aisle
//
// The collider uses hw=14 (~28 units wide), floor to ceiling (~8 units tall).
// The portcullis MUST visually cover that span so the invisible wall is not
// invisible. Bars run every 2.5 units across 28 u (13 inner bars + 2 edge posts).
// ---------------------------------------------------------------------------
function buildLockedDoor(): { group: THREE.Group; height: number } {
  const group = new THREE.Group();

  // Dimensions to match the collider: spans the full walkable aisle (|x|<24).
  const totalW = 48;
  const totalH = 8;

  const darkIron = ironMat(0x2a2a2e, 0x3a1810, 0.08);
  const rustyIron = ironMat(0x3a2820, 0x200a04, 0.05);

  // Top lintel bar, thick horizontal beam spanning the full width.
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(totalW, 0.55, 0.45), darkIron);
  lintel.position.set(0, totalH - 0.28, 0);
  lintel.castShadow = true;
  lintel.receiveShadow = true;
  group.add(lintel);

  // Bottom threshold bar, matches lintel.
  const threshold = new THREE.Mesh(new THREE.BoxGeometry(totalW, 0.45, 0.45), darkIron);
  threshold.position.set(0, 0.22, 0);
  threshold.castShadow = true;
  threshold.receiveShadow = true;
  group.add(threshold);

  // Mid horizontal crossbar.
  const crossbar = new THREE.Mesh(new THREE.BoxGeometry(totalW, 0.32, 0.38), rustyIron);
  crossbar.position.set(0, totalH * 0.5, 0);
  crossbar.castShadow = true;
  group.add(crossbar);

  // Edge posts (left and right).
  for (const sx of [-totalW / 2 + 0.25, totalW / 2 - 0.25]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.5, totalH, 0.5), darkIron);
    post.position.set(sx, totalH / 2, 0);
    post.castShadow = true;
    post.receiveShadow = true;
    group.add(post);
  }

  // Vertical bars, one every 2.5 units across the inner span.
  const barW = 0.28;
  const barH = totalH - 0.9; // leaves gap at top/bottom for lintel/threshold
  const barSpacing = 2.5;
  const innerHalfW = totalW / 2 - 0.55;
  const barCount = Math.floor((innerHalfW * 2) / barSpacing) - 1;
  const barStartX = -((barCount - 1) * barSpacing) / 2;

  for (let i = 0; i < barCount; i++) {
    const bx = barStartX + i * barSpacing;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(barW, barH, barW), rustyIron);
    bar.position.set(bx, totalH / 2, 0);
    bar.castShadow = true;
    group.add(bar);

    // Pointed tips at top of every bar.
    const tip = new THREE.Mesh(new THREE.ConeGeometry(barW * 0.55, 0.6, 4), darkIron);
    tip.position.set(bx, totalH - 0.28, 0);
    tip.rotation.y = Math.PI / 4;
    group.add(tip);
  }

  // Subtle red-ember glow plane in the gate aperture (dark fantasy mood).
  const glow = new THREE.Mesh(
    new THREE.PlaneGeometry(totalW - 1, totalH - 1),
    glowMat(0x5a1008, 0.06),
  );
  glow.position.set(0, totalH / 2, -0.1);
  group.add(glow);

  // Chain decorations near each post.
  for (const sx of [-totalW / 2 + 1.2, totalW / 2 - 1.2]) {
    for (let ci = 0; ci < 4; ci++) {
      const link = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.07, 4, 6), darkIron);
      link.position.set(sx, 2.5 + ci * 0.5, 0.0);
      link.rotation.z = ci % 2 === 0 ? 0 : Math.PI / 2;
      group.add(link);
    }
  }

  return { group, height: totalH + 0.5 };
}

// ---------------------------------------------------------------------------
// delve_pressure_plate, floor plate (flush when procedural, ankle-to-knee
// high when the fitted GLB wins the load race)
// ---------------------------------------------------------------------------
const PRESSURE_PLATE_WIDTH = 3.2;

// The base slab+rim prefers the Tripo GLB (fit to the same 3.2-unit footprint
// the procedural rim covered); the triggered-state glow/rune overlay stays
// procedural and is layered on top either way, so the "triggered" gameplay
// cue a player reacts to is never lost to the swap.
function buildPressurePlate(
  triggered: boolean,
  entityId: number,
): { group: THREE.Group; height: number } {
  const group = new THREE.Group();

  // Deterministic small rotation using entityId.
  const rotY = ((entityId * 17) % 6) * 0.1 - 0.3;

  // Top surface the triggered-state overlay seats on: the old procedural
  // slab was 0.12 thick (top at 0.12), but the GLB path can stand taller
  // (e.g. 0.495 for a fitted 3.2-wide plate), so measure the real top
  // instead of reusing the procedural slab's hardcoded height.
  let plateTopY = 0.12;

  const glb = buildStandaloneGlbFitWidth('pressurePlate', PRESSURE_PLATE_WIDTH);
  if (glb) {
    glb.rotation.y = rotY;
    if (triggered) {
      const tint = stoneMat(0x2c3a24);
      glb.traverse((child) => {
        if (child instanceof THREE.Mesh) child.material = tint;
      });
    }
    group.add(glb);
    glb.updateMatrixWorld(true);
    plateTopY = new THREE.Box3().setFromObject(glb).max.y;
  } else {
    const slabMat = stoneMat(triggered ? 0x3a4830 : 0x6a6460);
    const rimMat = stoneMat(triggered ? 0x505c3a : 0x504c48);

    // Main slab, large, nearly flush with floor.
    const slab = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.12, 2.8), slabMat);
    slab.position.y = 0.06;
    slab.rotation.y = rotY;
    slab.receiveShadow = true;
    group.add(slab);

    // Rim border (slightly lower).
    const rim = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.07, 3.2), rimMat);
    rim.position.y = 0.035;
    rim.rotation.y = rotY;
    rim.receiveShadow = true;
    group.add(rim);
  }

  if (triggered) {
    // Green glow inset when triggered, seated just above the plate's real top
    // (GLB or procedural) so it is never occluded by the mesh beneath it.
    const overlayY = plateTopY + 0.02;
    const glowPlane = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 2.2), glowMat(0x22aa44, 0.32));
    glowPlane.rotation.x = -Math.PI / 2;
    glowPlane.position.y = overlayY;
    glowPlane.rotation.z = rotY;
    group.add(glowPlane);

    // Rune lines (emissive slits).
    const runeMat = surfaceMat({
      color: 0x44ff88,
      emissive: 0x22cc55,
      emissiveIntensity: 1.2,
      roughness: 0.4,
      metalness: 0,
      flatShading: !GFX.standardMaterials,
    });
    for (let ri = 0; ri < 2; ri++) {
      const rune = new THREE.Mesh(
        new THREE.BoxGeometry(ri === 0 ? 1.8 : 0.08, 0.025, ri === 0 ? 0.08 : 1.8),
        runeMat,
      );
      rune.position.y = overlayY - 0.005;
      rune.rotation.y = rotY;
      group.add(rune);
    }

    const light = new THREE.PointLight(0x44ff88, 1.2, 6, 2);
    light.position.y = 0.5;
    group.add(light);
  }

  return { group, height: 0.4 };
}

// ---------------------------------------------------------------------------
// delve_cracked_grave, broken/tilted tombstone over disturbed earth
// ---------------------------------------------------------------------------
const GRAVE_TARGET_H = 2.2;

function buildCrackedGrave(entityId: number): { group: THREE.Group; height: number } {
  const glb = buildStandaloneGlb('crackedGrave', GRAVE_TARGET_H);
  if (glb) {
    glb.rotation.z = ((entityId * 13) % 10) * 0.025 - 0.12;
    return { group: glb, height: GRAVE_TARGET_H };
  }
  return buildProceduralCrackedGrave(entityId);
}

function buildProceduralCrackedGrave(entityId: number): { group: THREE.Group; height: number } {
  const group = new THREE.Group();

  const tilt = ((entityId * 13) % 10) * 0.025 - 0.12; // -0.12 .. +0.1 rad

  const stoneDark = stoneMat(0x4a4642);
  const stoneCracked = stoneMat(0x3e3a36);
  const dirtMat = stoneMat(0x4a3a2a);

  // Disturbed earth mound.
  const mound = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.6, 0.28, 12), dirtMat);
  mound.position.y = 0.14;
  mound.receiveShadow = true;
  group.add(mound);

  // Main stone body, tilted.
  const stone = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.8, 0.22), stoneDark);
  stone.position.y = 1.05;
  stone.rotation.z = tilt;
  stone.castShadow = true;
  stone.receiveShadow = true;
  group.add(stone);

  // Rounded top cap.
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.22, 12), stoneDark);
  cap.rotation.z = tilt;
  cap.position.set(Math.sin(tilt) * 0.9, 1.95 + Math.cos(tilt) * 0.1, 0);
  cap.castShadow = true;
  group.add(cap);

  // Crack slit across the stone body.
  const crack = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.9, 0.24), stoneCracked);
  crack.position.set(0.12, 1.2, 0);
  crack.rotation.z = tilt + 0.15;
  group.add(crack);

  // Rubble chips.
  const chipPositions = [
    [-0.7, 0, 0.4],
    [0.5, 0, -0.5],
    [-0.3, 0, -0.8],
  ] as const;
  for (const [cx, , cz] of chipPositions) {
    const chip = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.12, 0.22), stoneCracked);
    chip.position.set(cx, 0.06, cz);
    chip.rotation.y = ((entityId + cx * 10) % 12) * 0.3;
    chip.receiveShadow = true;
    group.add(chip);
  }

  return { group, height: 2.2 };
}

// ---------------------------------------------------------------------------
// delve_module_exit, sealed passage / rubble-blocked doorway
// ---------------------------------------------------------------------------
const MODULE_EXIT_TARGET_H = 5.5;
const PERIL_GLOW = 0xff3a1c;
const FORGE_GLOW = 0xff8a2a;

function buildModuleExit(): { group: THREE.Group; height: number } {
  const glb = buildStandaloneGlb('moduleExit', MODULE_EXIT_TARGET_H);
  if (glb) {
    // The model's arch opens along its own x: turn it to open down the hallway, then
    // stand it square on its spot (its origin is not the middle of the arch).
    const arch = glb.children[0];
    arch.rotation.y = Math.PI / 2;
    const box = new THREE.Box3().setFromObject(arch);
    arch.position.x -= (box.min.x + box.max.x) / 2;
    arch.position.z -= (box.min.z + box.max.z) / 2;
    return { group: glb, height: MODULE_EXIT_TARGET_H };
  }
  return buildProceduralModuleExit();
}

let perilGlowTex: THREE.DataTexture | null = null;
/** A soft round falloff, shared by every perilous passage. */
function perilGlow(): THREE.DataTexture {
  if (perilGlowTex) return perilGlowTex;
  const n = 64;
  const data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const r = Math.min(1, Math.hypot((x + 0.5) / n - 0.5, (y + 0.5) / n - 0.5) * 2);
      data.set([255, 255, 255, Math.round(255 * (1 - r) ** 2)], (y * n + x) * 4);
    }
  }
  perilGlowTex = new THREE.DataTexture(data, n, n);
  perilGlowTex.magFilter = THREE.LinearFilter;
  perilGlowTex.minFilter = THREE.LinearFilter;
  perilGlowTex.needsUpdate = true;
  return perilGlowTex;
}

/** The perilous passage (sim/delves/perilous_path.ts): the same doorway in a red haze,
 *  over a red ring on the floor. */
function buildPerilousDoor(): { group: THREE.Group; height: number } {
  const built = buildModuleExit();
  const group = new THREE.Group();
  group.add(built.group);
  const haze = (w: number, h: number, opacity: number): THREE.Mesh => {
    const mat = glowMat(PERIL_GLOW, opacity) as THREE.MeshBasicMaterial;
    mat.map = perilGlow();
    return new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  };
  for (const z of [1.5, -1.5]) {
    const veil = haze(7, 9, 0.75);
    veil.position.set(0, 2.6, z);
    group.add(veil);
  }
  const pool = haze(9, 9, 0.7);
  pool.rotation.x = -Math.PI / 2;
  pool.position.y = 0.05;
  group.add(pool);
  const ring = new THREE.Mesh(new THREE.RingGeometry(2.5, 2.65, 48), glowMat(PERIL_GLOW, 0.55));
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.07;
  group.add(ring);
  return { group, height: built.height };
}

/** The Pact Forge (sim/delves/pact_forge.ts): a stone basin of live coals. */
function buildPactForge(): { group: THREE.Group; height: number } {
  const group = new THREE.Group();
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, y: number): THREE.Mesh => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = y;
    group.add(mesh);
    return mesh;
  };
  const stone = stoneMat(0x5b5450);
  add(new THREE.CylinderGeometry(1.0, 1.25, 0.3, 8), stone, 0.15);
  add(new THREE.CylinderGeometry(0.5, 0.75, 0.8, 8), stone, 0.7);
  add(new THREE.CylinderGeometry(1.15, 0.65, 0.5, 8), stone, 1.3);
  for (const part of group.children) part.castShadow = part.receiveShadow = true;
  add(
    new THREE.CylinderGeometry(0.95, 0.95, 0.08, 12),
    new THREE.MeshBasicMaterial({ color: FORGE_GLOW }),
    1.55,
  );
  const coal = stoneMat(0x2a201c);
  for (let i = 0; i < 7; i++) {
    const lump = add(new THREE.DodecahedronGeometry(0.2), coal, 1.62);
    const r = i === 0 ? 0 : 0.55;
    lump.position.x = Math.cos(i * 2.4) * r;
    lump.position.z = Math.sin(i * 2.4) * r;
    lump.rotation.set(i, i * 1.7, 0);
  }
  const glow = (w: number, h: number, opacity: number, y: number): THREE.Mesh => {
    const mat = glowMat(FORGE_GLOW, opacity) as THREE.MeshBasicMaterial;
    mat.map = perilGlow();
    return add(new THREE.PlaneGeometry(w, h), mat, y);
  };
  glow(3.4, 3.8, 0.6, 2.3);
  glow(3.4, 3.8, 0.6, 2.3).rotation.y = Math.PI / 2;
  glow(6.5, 6.5, 0.45, 0.05).rotation.x = -Math.PI / 2;
  return { group, height: 2.4 };
}

function buildProceduralModuleExit(): { group: THREE.Group; height: number } {
  const group = new THREE.Group();

  const archStone = stoneMat(0x6a6260);
  const rubbleMat = stoneMat(0x5a5450);
  const mortarMat = stoneMat(0x807a74);

  // Arch surround, simplified portal frame.
  // Side pillars.
  for (const sx of [-1.8, 1.8]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.6, 5.0, 0.55), archStone);
    pillar.position.set(sx, 2.5, 0);
    pillar.castShadow = true;
    pillar.receiveShadow = true;
    group.add(pillar);
  }

  // Top lintel.
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.55, 0.55), archStone);
  lintel.position.set(0, 5.28, 0);
  lintel.castShadow = true;
  group.add(lintel);

  // Rubble fill inside the arch, staggered blocks.
  const rubbleLayout: [number, number, number][] = [
    [-0.9, 0.25, 0],
    [0.2, 0.25, 0],
    [0.9, 0.35, 0],
    [-0.5, 0.95, 0],
    [0.5, 0.85, 0],
    [-1.0, 0.9, 0],
    [0.0, 1.55, 0],
    [-0.7, 1.6, 0],
    [0.8, 1.45, 0],
    [-0.2, 2.25, 0],
    [0.6, 2.2, 0],
    [-0.9, 2.3, 0],
    [0.2, 2.95, 0],
    [-0.4, 2.9, 0],
    [0.9, 3.0, 0],
    [-0.6, 3.55, 0],
    [0.3, 3.6, 0],
    [0.0, 4.25, 0],
    [-0.5, 4.2, 0],
  ];
  for (const [rx, ry] of rubbleLayout) {
    const bw = 0.9 + (Math.abs(rx * 7 + ry * 3) % 5) * 0.12;
    const bh = 0.6 + (Math.abs(rx * 5 + ry * 11) % 4) * 0.08;
    const block = new THREE.Mesh(
      new THREE.BoxGeometry(bw, bh, 0.48),
      (rx + ry) % 2 > 0 ? rubbleMat : mortarMat,
    );
    block.position.set(rx, ry + bh / 2, 0);
    block.rotation.y = ((rx * 5 + ry * 7) % 3) * 0.08 - 0.08;
    block.castShadow = true;
    block.receiveShadow = true;
    group.add(block);
  }

  return { group, height: 5.5 };
}

// ---------------------------------------------------------------------------
// delve_reward_chest / delve_locked_chest, reliquary chest.
//
// Prefer the real KayKit GLB (chest_gold) so it matches the dungeon dressing;
// fall back to procedural geometry when the interior kit has not loaded yet.
// The GLB is normalized to a target height so it sits right whatever its native
// scale, and re-seated on the floor. The locked variant overlays a ward seal.
// ---------------------------------------------------------------------------
const CHEST_TARGET_H = 2.8; // grand reliquary chest (2x the base 1.4 height)

function buildGlbChest(locked: boolean): { group: THREE.Group; height: number } | null {
  const mesh = buildDungeonPropMesh('chest_gold');
  if (!mesh) return null;
  const group = new THREE.Group();
  group.add(mesh);
  // Normalize size to CHEST_TARGET_H regardless of the GLB's native scale.
  const size = new THREE.Vector3();
  new THREE.Box3().setFromObject(mesh).getSize(size);
  if (size.y > 1e-3) mesh.scale.setScalar(CHEST_TARGET_H / size.y);
  // Re-seat the base on the floor (KayKit origin is not always at the base).
  const seated = new THREE.Box3().setFromObject(mesh);
  mesh.position.y -= seated.min.y;
  group.rotation.y = 0; // face south (toward the entrance)
  if (locked) {
    const half = new THREE.Vector3();
    new THREE.Box3().setFromObject(mesh).getSize(half);
    addWardSeal(group, CHEST_TARGET_H * 0.6, half.z / 2 + 0.05);
  }
  return { group, height: CHEST_TARGET_H + (locked ? 0.4 : 0.2) };
}

// Red ward seal overlaid on the locked chest's front face.
function addWardSeal(group: THREE.Group, y: number, frontZ: number): void {
  const wardMat = surfaceMat({
    color: 0xff4422,
    emissive: 0xdd2200,
    emissiveIntensity: 1.6,
    roughness: 0.3,
    metalness: 0.0,
    flatShading: !GFX.standardMaterials,
  });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.06, 6, 18), wardMat);
  ring.position.set(0, y, frontZ);
  group.add(ring);
  const seal = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.55), glowMat(0xff3300, 0.3));
  seal.position.set(0, y, frontZ + 0.01);
  group.add(seal);
  for (let wi = 0; wi < 3; wi++) {
    const wline = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.04, 0.04), wardMat);
    wline.rotation.z = (wi / 3) * Math.PI;
    wline.position.set(0, y, frontZ);
    group.add(wline);
  }
  const light = new THREE.PointLight(0xff2200, 1.0, 4, 2);
  light.position.set(0, y + 0.5, frontZ + 0.2);
  group.add(light);
}

function buildRewardChest(entityId: number): { group: THREE.Group; height: number } {
  return buildGlbChest(false) ?? buildProceduralRewardChest(entityId);
}

function buildLockedChest(entityId: number): { group: THREE.Group; height: number } {
  return buildGlbChest(true) ?? buildProceduralLockedChest(entityId);
}

function buildProceduralRewardChest(_entityId: number): { group: THREE.Group; height: number } {
  const group = new THREE.Group();

  group.rotation.y = 0; // face south (toward the entrance)

  const woodMat = stoneMat(0x4a3018);
  const ironBandMat = ironMat(0x2a2420, 0x200808, 0.06);
  const goldMat = ironMat(0xc8860a, 0x805008, 0.3);
  const gemMat = surfaceMat({
    color: 0x8822cc,
    emissive: 0x6010a0,
    emissiveIntensity: 0.9,
    roughness: 0.2,
    metalness: 0.1,
    flatShading: !GFX.standardMaterials,
  });

  // Body.
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.9, 1.1), woodMat);
  body.position.y = 0.45;
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  // Lid (slightly arched via scale).
  const lid = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.42, 1.12), woodMat);
  lid.position.y = 1.11;
  lid.castShadow = true;
  group.add(lid);

  // Iron bands.
  for (const bx of [-0.75, 0, 0.75]) {
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.38, 1.14), ironBandMat);
    band.position.set(bx, 0.69, 0);
    group.add(band);
  }

  // Corner studs.
  for (const sx of [-0.82, 0.82]) {
    for (const sz of [-0.54, 0.54]) {
      const stud = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.35, 6), ironBandMat);
      stud.position.set(sx, 0.68, sz);
      group.add(stud);
    }
  }

  // Gold latch on front.
  const latch = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.18, 0.1), goldMat);
  latch.position.set(0, 0.9, 0.57);
  group.add(latch);

  // Gem on lid center.
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.14), gemMat);
  gem.position.set(0, 1.36, 0);
  gem.rotation.y = Math.PI / 4;
  group.add(gem);

  const light = new THREE.PointLight(0x9933dd, 0.8, 4, 2);
  light.position.set(0, 1.8, 0);
  group.add(light);

  return { group, height: 1.6 };
}

// ---------------------------------------------------------------------------
// delve_locked_chest, warded reliquary chest (chest + glowing ward seal)
// ---------------------------------------------------------------------------
function buildProceduralLockedChest(entityId: number): { group: THREE.Group; height: number } {
  const { group } = buildProceduralRewardChest(entityId);

  // Overlay a glowing ward seal on the front face.
  const wardMat = surfaceMat({
    color: 0xff4422,
    emissive: 0xdd2200,
    emissiveIntensity: 1.6,
    roughness: 0.3,
    metalness: 0.0,
    flatShading: !GFX.standardMaterials,
  });

  // Seal ring.
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.06, 6, 18), wardMat);
  ring.rotation.y = Math.PI / 2;
  ring.position.set(0, 0.9, 0.6);
  group.add(ring);

  // Seal glow plane.
  const seal = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.55), glowMat(0xff3300, 0.3));
  seal.position.set(0, 0.9, 0.61);
  group.add(seal);

  // Ward lines (crossed).
  for (let wi = 0; wi < 3; wi++) {
    const wline = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.04, 0.04), wardMat);
    wline.rotation.y = Math.PI / 2;
    wline.rotation.z = (wi / 3) * Math.PI;
    wline.position.set(0, 0.9, 0.59);
    group.add(wline);
  }

  const light = new THREE.PointLight(0xff2200, 1.0, 4, 2);
  light.position.set(0, 1.4, 0.8);
  group.add(light);

  return { group, height: 1.8 };
}

// ---------------------------------------------------------------------------
// delve_surface_exit, ascending stairs / stairwell upward
// ---------------------------------------------------------------------------
const SURFACE_EXIT_TARGET_H = 5.0;

function buildSurfaceExit(): { group: THREE.Group; height: number } {
  const glb = buildStandaloneGlb('surfaceExit', SURFACE_EXIT_TARGET_H);
  if (glb) {
    glb.rotation.y = Math.PI;
    return { group: glb, height: SURFACE_EXIT_TARGET_H };
  }
  return buildProceduralSurfaceExit();
}

function buildProceduralSurfaceExit(): { group: THREE.Group; height: number } {
  const group = new THREE.Group();
  group.rotation.y = Math.PI; // face the player as they enter (steps ascend toward them)

  const stairMat = stoneMat(0x7a7470);
  const walledMat = stoneMat(0x5e5a56);
  const archMat = stoneMat(0x6a6260);
  const glowAscend = surfaceMat({
    color: 0xffee88,
    emissive: 0xddcc44,
    emissiveIntensity: 0.7,
    roughness: 0.5,
    metalness: 0.0,
    flatShading: !GFX.standardMaterials,
  });

  // Side walls flanking the stairwell.
  for (const sx of [-1.8, 1.8]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(0.5, 4.5, 4.5), walledMat);
    wall.position.set(sx, 2.25, 1.0);
    wall.castShadow = true;
    wall.receiveShadow = true;
    group.add(wall);
  }

  // Arch top.
  const archTop = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.5, 0.5), archMat);
  archTop.position.set(0, 4.25, -1.0);
  archTop.castShadow = true;
  group.add(archTop);

  // 5 stair steps ascending into the back.
  for (let s = 0; s < 5; s++) {
    const stepW = 3.0;
    const stepH = 0.55;
    const stepD = 0.85;
    const step = new THREE.Mesh(new THREE.BoxGeometry(stepW, stepH * (s + 1), stepD), stairMat);
    step.position.set(0, (stepH * (s + 1)) / 2, -s * stepD + 1.5);
    step.castShadow = true;
    step.receiveShadow = true;
    group.add(step);
  }

  // Warm glow at the top of the stairs (light beyond).
  const glowPlane = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 1.2), glowMat(0xffee44, 0.22));
  glowPlane.position.set(0, 3.5, -3.2);
  group.add(glowPlane);

  // Arrow marker (pointing up) on each side wall.
  for (const sx of [-1.3, 1.3]) {
    const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.5, 3), glowAscend);
    arrow.position.set(sx, 2.0, -0.5);
    arrow.rotation.z = sx < 0 ? 0 : 0;
    group.add(arrow);
  }

  const light = new THREE.PointLight(0xffdd88, 1.4, 8, 2);
  light.position.set(0, 3.5, -2.0);
  group.add(light);

  return { group, height: 5.0 };
}

// ---------------------------------------------------------------------------
// delve_destructible_wall, cracked masonry wall section (80 HP breakable)
// ---------------------------------------------------------------------------
const DESTRUCTIBLE_WALL_TARGET_H = 6.5;

function buildDestructibleWall(entityId: number): { group: THREE.Group; height: number } {
  const glb = buildStandaloneGlb('destructibleWall', DESTRUCTIBLE_WALL_TARGET_H);
  if (glb) return { group: glb, height: DESTRUCTIBLE_WALL_TARGET_H };
  return buildProceduralDestructibleWall(entityId);
}

function buildProceduralDestructibleWall(entityId: number): { group: THREE.Group; height: number } {
  const group = new THREE.Group();

  const wallMat = stoneMat(0x6a6460);
  const crackMat = stoneMat(0x3a3632);
  const chunkMat = stoneMat(0x5a5450);

  // Main wall section, wide and tall, slightly less than the aisle width.
  const wall = new THREE.Mesh(new THREE.BoxGeometry(7.0, 6.0, 0.8), wallMat);
  wall.position.y = 3.0;
  wall.castShadow = true;
  wall.receiveShadow = true;
  group.add(wall);

  // Stone block grid lines (darker strips to show masonry courses).
  const blockWide = 1.8;
  const blockTall = 1.0;
  // Horizontal mortar lines.
  for (let row = 1; row < 6; row++) {
    const mortar = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.06, 0.86), crackMat);
    mortar.position.y = row * blockTall;
    group.add(mortar);
  }
  // Vertical mortar lines (staggered per row).
  for (let row = 0; row < 6; row++) {
    const offset = (row % 2) * (blockWide / 2);
    for (let col = 0; col < 5; col++) {
      const mortar = new THREE.Mesh(new THREE.BoxGeometry(0.06, blockTall, 0.86), crackMat);
      mortar.position.set(-3.5 + offset + col * blockWide, row * blockTall + blockTall / 2, 0);
      group.add(mortar);
    }
  }

  // Crack fissures across the face.
  const crackDefs = [
    { x: 0.4, y: 3.2, w: 0.1, h: 2.8, rz: 0.15 },
    { x: -0.8, y: 2.0, w: 0.08, h: 1.8, rz: -0.2 },
    { x: 1.5, y: 1.5, w: 0.07, h: 1.4, rz: 0.08 },
  ] as const;
  for (const c of crackDefs) {
    const fissure = new THREE.Mesh(new THREE.BoxGeometry(c.w, c.h, 0.9), crackMat);
    fissure.position.set(c.x, c.y, 0);
    fissure.rotation.z = c.rz;
    group.add(fissure);
  }

  // Fallen rubble chunks at the base.
  const chunkDefs: [number, number, number][] = [
    [-2.0, 0, 0.6],
    [0.5, 0, 0.8],
    [2.5, 0, 0.5],
    [-0.8, 0, -0.5],
    [1.8, 0, -0.3],
  ];
  for (const [cx, , cz] of chunkDefs) {
    const cw = 0.5 + (Math.abs(cx * entityId) % 5) * 0.08;
    const ch = 0.25 + (Math.abs(cz * entityId) % 4) * 0.06;
    const chunk = new THREE.Mesh(new THREE.BoxGeometry(cw, ch, 0.4), chunkMat);
    chunk.position.set(cx, ch / 2, cz);
    chunk.rotation.y = ((cx * 7 + cz * 11) % 6) * 0.2;
    chunk.receiveShadow = true;
    group.add(chunk);
  }

  return { group, height: 6.5 };
}

// ---------------------------------------------------------------------------
// Fallback crate (for unknown delve_* ids)
// ---------------------------------------------------------------------------
const FALLBACK_CRATE_TARGET_H = 1.0;

function buildFallbackCrate(entityId: number): { group: THREE.Group; height: number } {
  const glb = buildStandaloneGlb('fallbackCrate', FALLBACK_CRATE_TARGET_H);
  if (glb) return { group: glb, height: FALLBACK_CRATE_TARGET_H };
  return buildProceduralFallbackCrate(entityId);
}

function buildProceduralFallbackCrate(entityId: number): { group: THREE.Group; height: number } {
  const group = new THREE.Group();
  group.rotation.y = ((entityId * 17) % 7) * 0.45;

  const woodMat = stoneMat(0x5a4228);
  const ironMat2 = ironMat(0x303030);

  const body = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.9, 1.0), woodMat);
  body.position.y = 0.45;
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  for (const sy of [0.18, 0.72]) {
    const band = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.1, 1.02), ironMat2);
    band.position.y = sy;
    group.add(band);
  }

  return { group, height: 1.0 };
}

// ---------------------------------------------------------------------------
// Drowned Reliquary Rite shrines (The Drowned Litany finale). Four shrines the
// puzzle lights in sequence; shape AND accent colour identify each one so the
// playback (a transient nova VFX per pulse, driven from renderer.handleEvent)
// is readable. Emissive accents only, no per-shrine dynamic lights (cosmetic,
// perf-friendly, gameplay-neutral).
// ---------------------------------------------------------------------------
type RiteShrineKind = 'bell' | 'candle' | 'reed' | 'skull';

/** Apply the object-view visibility policy after a delve prop mesh is
 *  rebuilt. Takes the entity and the viewer's quest log so an interact
 *  objective's already-credited ground object (an opened castaway crate)
 *  renders as gone for THIS player while everyone else still sees it. */
export function syncDelveInteractableVisibility(
  group: THREE.Object3D,
  entity: OpenedObjectEntity & { templateId?: string | null; lootable: boolean },
  questLog: ReadonlyMap<string, OpenedObjectQuestRow>,
  compilePending: boolean,
  withinPortalRange = true,
  worldQuestLog?: ReadonlyMap<string, OpenedObjectQuestRow>,
): boolean {
  const visible =
    !compilePending &&
    !isWorldQuestPlacerSourceHidden(group) &&
    delveInteractableVisible(entity.templateId ?? null, entity.lootable) &&
    withinPortalRange &&
    !isObjectOpenedByViewer(entity, questLog, worldQuestLog);
  group.visible = visible;
  return visible;
}

const RITE_SHRINE_ACCENT: Record<RiteShrineKind, number> = {
  bell: 0xc9a24b,
  candle: 0xff8030,
  reed: 0x6fae5a,
  skull: 0x9fb8c8,
};

const RITE_SHRINE_TARGET_H = 2.2;
const RITE_SHRINE_STANDALONE_KEY: Record<RiteShrineKind, StandalonePropKey> = {
  bell: 'riteShrineBell',
  candle: 'riteShrineCandle',
  reed: 'riteShrineReed',
  skull: 'riteShrineSkull',
};

function buildRiteShrine(
  templateId: string,
  entityId: number,
): { group: THREE.Group; height: number } {
  const kind = (templateId.replace('delve_rite_shrine_', '') as RiteShrineKind) ?? 'bell';
  const glb = buildStandaloneGlb(
    RITE_SHRINE_STANDALONE_KEY[kind] ?? 'riteShrineBell',
    RITE_SHRINE_TARGET_H,
  );
  if (glb) {
    glb.rotation.y = ((entityId * 13) % 6) * 0.12 - 0.36;
    return { group: glb, height: RITE_SHRINE_TARGET_H };
  }
  return buildProceduralRiteShrine(kind, entityId);
}

function buildProceduralRiteShrine(
  kind: RiteShrineKind,
  entityId: number,
): { group: THREE.Group; height: number } {
  const accent = RITE_SHRINE_ACCENT[kind] ?? RITE_SHRINE_ACCENT.bell;
  const group = new THREE.Group();
  group.rotation.y = ((entityId * 13) % 6) * 0.12 - 0.36;

  const stone = stoneMat(0x3b4a44);
  const accentGlow = surfaceMat({
    color: accent,
    emissive: accent,
    emissiveIntensity: 1.0,
    roughness: 0.4,
    metalness: 0.1,
    flatShading: !GFX.standardMaterials,
  });

  // Shared wet-stone pedestal.
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.78, 0.5, 8), stone);
  base.position.y = 0.25;
  base.castShadow = true;
  base.receiveShadow = true;
  group.add(base);
  const column = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 0.7, 8), stone);
  column.position.y = 0.85;
  column.castShadow = true;
  group.add(column);

  // Accent rune disc on the pedestal top, identifies the shrine at rest.
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.05, 12), accentGlow);
  disc.position.y = 1.22;
  group.add(disc);

  if (kind === 'bell') {
    const brass = ironMat(accent, accent, 0.25);
    const bell = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.5, 10, 1, true), brass);
    bell.position.y = 1.62;
    bell.castShadow = true;
    group.add(bell);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.06, 6, 12), brass);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 1.4;
    group.add(rim);
    const clapper = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), brass);
    clapper.position.y = 1.42;
    group.add(clapper);
  } else if (kind === 'candle') {
    const wax = stoneMat(0xe8e0c8);
    const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.7, 8), wax);
    candle.position.y = 1.6;
    candle.castShadow = true;
    group.add(candle);
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.28, 6), glowMat(accent, 0.9));
    flame.position.y = 2.05;
    group.add(flame);
  } else if (kind === 'reed') {
    const reedMat = stoneMat(accent);
    for (let i = 0; i < 5; i++) {
      const h = 0.9 + (i % 3) * 0.25;
      const a = (i / 5) * Math.PI * 2;
      const reed = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.05, h, 5), reedMat);
      reed.position.set(Math.sin(a) * 0.16, 1.3 + h / 2, Math.cos(a) * 0.16);
      reed.rotation.z = Math.sin(a) * 0.18;
      reed.rotation.x = Math.cos(a) * 0.18;
      group.add(reed);
    }
  } else {
    const bone = stoneMat(0xdfe0d0);
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 8), bone);
    skull.position.y = 1.62;
    skull.castShadow = true;
    group.add(skull);
    const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.14, 0.26), bone);
    jaw.position.y = 1.42;
    group.add(jaw);
    const socketMat = surfaceMat({
      color: 0x0a0e10,
      roughness: 0.9,
      metalness: 0,
      flatShading: !GFX.standardMaterials,
    });
    for (const sx of [-0.1, 0.1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 6), socketMat);
      eye.position.set(sx, 1.66, 0.2);
      group.add(eye);
    }
  }

  return { group, height: 2.2 };
}

// ---------------------------------------------------------------------------
// delve_drowned_reliquary, the Drowned Litany finale reward. A marsh reliquary
// that rises from the blackwater; closed shows a cyan rite ward, opened drops
// it and reveals an inner glow. Replaces the lockpick chest for this delve.
// ---------------------------------------------------------------------------
function buildDrownedReliquary(
  open: boolean,
  entityId: number,
): { group: THREE.Group; height: number } {
  const group = new THREE.Group();
  group.rotation.y = ((entityId * 11) % 5) * 0.06 - 0.12;

  const wetStone = stoneMat(0x35463f);
  const darkStone = stoneMat(0x26332e);
  const brass = ironMat(0x8f7a3a, 0x3a2e10, 0.2);
  const cyan = 0x3fd9d0;

  const plinth = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.25, 1.5), darkStone);
  plinth.position.y = 0.125;
  plinth.receiveShadow = true;
  group.add(plinth);

  const body = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.0, 1.2), wetStone);
  body.position.y = 0.5;
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  // Blackwater waterline streaks.
  for (const sy of [0.35, 0.6]) {
    const streak = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.05, 1.24), glowMat(cyan, 0.12));
    streak.position.y = sy;
    group.add(streak);
  }

  const lid = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.28, 1.26), wetStone);
  if (open) {
    lid.position.set(0, 1.18, -0.5);
    lid.rotation.x = -0.5;
    const inner = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.95), glowMat(cyan, 0.5));
    inner.rotation.x = -Math.PI / 2;
    inner.position.set(0, 1.02, 0.05);
    group.add(inner);
  } else {
    lid.position.y = 1.14;
  }
  lid.castShadow = true;
  group.add(lid);

  if (!open) {
    // Drowned bell motif on the sealed lid.
    const bell = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.42, 10, 1, true), brass);
    bell.position.set(0, 1.5, 0);
    bell.castShadow = true;
    group.add(bell);

    // Cyan rite ward on the front face.
    const wardMat = surfaceMat({
      color: cyan,
      emissive: cyan,
      emissiveIntensity: 1.5,
      roughness: 0.3,
      metalness: 0.0,
      flatShading: !GFX.standardMaterials,
    });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.055, 6, 18), wardMat);
    ring.position.set(0, 0.62, 0.61);
    group.add(ring);
    const seal = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5), glowMat(cyan, 0.32));
    seal.position.set(0, 0.62, 0.62);
    group.add(seal);
    for (let wi = 0; wi < 3; wi++) {
      const wline = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.04, 0.04), wardMat);
      wline.rotation.z = (wi / 3) * Math.PI;
      wline.position.set(0, 0.62, 0.6);
      group.add(wline);
    }
    const light = new THREE.PointLight(cyan, 1.0, 5, 2);
    light.position.set(0, 1.2, 0.6);
    group.add(light);
  }

  return { group, height: 1.9 };
}

// ---------------------------------------------------------------------------
// delve_bell_rope, a hanging rope on a wooden frame the player pulls with F
// (the Choir Loft puzzle). Unpulled: the rope hangs low with a knotted end,
// inviting the pull. Pulled: the rope is drawn short, the bell is tipped, and
// a green floor glow marks it done (same "triggered" cue as the plates).
// ---------------------------------------------------------------------------
function buildBellRope(pulled: boolean, entityId: number): { group: THREE.Group; height: number } {
  const group = new THREE.Group();
  const rotY = ((entityId * 13) % 7) * 0.12 - 0.4;
  group.rotation.y = rotY;

  const wood = stoneMat(0x4a3c28);
  const rope = stoneMat(0x8a7a58);
  const bronze = ironMat(pulled ? 0x53604f : 0x3a4440);

  // Frame: two posts plus a crossbeam.
  for (const side of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.24, 3.2, 0.24), wood);
    post.position.set(side * 1.0, 1.6, 0);
    post.castShadow = true;
    group.add(post);
  }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.2, 0.2), wood);
  beam.position.y = 3.2;
  beam.castShadow = true;
  group.add(beam);

  // Bell under the beam, tipped once rung.
  const bell = new THREE.Mesh(
    new THREE.SphereGeometry(0.34, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.72),
    bronze,
  );
  bell.position.set(0, 2.85, 0);
  bell.rotation.x = Math.PI;
  if (pulled) bell.rotation.z = 0.5;
  group.add(bell);

  // The rope itself: taut and knotted at grab height before the pull, drawn
  // up short after.
  const ropeLen = pulled ? 0.7 : 1.9;
  const ropeMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, ropeLen, 6), rope);
  ropeMesh.position.set(pulled ? 0.18 : 0, 2.62 - ropeLen / 2, 0);
  if (pulled) ropeMesh.rotation.z = 0.35;
  group.add(ropeMesh);
  if (!pulled) {
    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), rope);
    knot.position.set(0, 2.62 - ropeLen, 0);
    group.add(knot);
  } else {
    const glow = new THREE.Mesh(new THREE.CircleGeometry(1.0, 24), glowMat(0x22aa44, 0.32));
    glow.rotation.x = -Math.PI / 2;
    glow.position.y = 0.06;
    group.add(glow);
  }

  return { group, height: 3.5 };
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Build a procedural Three.js mesh for a delve interactable entity.
 * `templateId` is the entity's templateId (e.g. 'delve_locked_door').
 * `entityId` drives any deterministic variation (no Math.random).
 * Returns `{ group, height }` where height is used to place the nameplate.
 */
export function buildDelveInteractable(
  templateId: string,
  entityId: number,
): { group: THREE.Group; height: number } {
  switch (templateId) {
    case 'delve_locked_door':
      return buildLockedDoor();
    case 'delve_pressure_plate':
      return buildPressurePlate(false, entityId);
    case 'delve_pressure_plate_triggered':
      return buildPressurePlate(true, entityId);
    case 'delve_cracked_grave':
      return buildCrackedGrave(entityId);
    case 'delve_module_exit':
      return buildModuleExit();
    case 'delve_pact_forge':
      return buildPactForge();
    case 'delve_perilous_door':
      return buildPerilousDoor();
    case 'delve_reward_chest':
      return buildRewardChest(entityId);
    case 'delve_locked_chest':
      return buildLockedChest(entityId);
    case 'delve_surface_exit':
      return buildSurfaceExit();
    case 'delve_destructible_wall':
      return buildDestructibleWall(entityId);
    case 'delve_sluice_valve':
    case 'delve_sluice_valve_open':
      return buildPressurePlate(templateId.endsWith('_open'), entityId);
    case 'delve_grave_tablet':
    case 'delve_grave_tablet_lit':
      return buildPressurePlate(templateId.endsWith('_lit'), entityId);
    case 'delve_corpse_candle':
    case 'delve_corpse_candle_lit':
      return buildPressurePlate(templateId.endsWith('_lit'), entityId);
    case 'delve_bell_rope':
    case 'delve_bell_rope_pulled':
      return buildBellRope(templateId.endsWith('_pulled'), entityId);
    case 'delve_rite_shrine_bell':
    case 'delve_rite_shrine_candle':
    case 'delve_rite_shrine_reed':
    case 'delve_rite_shrine_skull':
      return buildRiteShrine(templateId, entityId);
    // The descent's Wayside Shrine reuses the candle rite shrine's model.
    case 'delve_descent_shrine':
      return buildRiteShrine('delve_rite_shrine_candle', entityId);
    case 'delve_drowned_reliquary':
      return buildDrownedReliquary(false, entityId);
    case 'delve_drowned_reliquary_open':
      return buildDrownedReliquary(true, entityId);
    default:
      return buildFallbackCrate(entityId);
  }
}
