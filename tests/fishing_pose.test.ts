import { readFileSync } from 'node:fs';
import { MeshoptDecoder } from 'meshoptimizer';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { describe, expect, it } from 'vitest';
import {
  castIntroClip,
  FISH_CAST_CLIP,
  FISH_WAIT_CLIP,
  holdsFishingRod,
  withFishingClips,
} from '../src/render/characters/fishing_pose';
import {
  buildFishingRodStandIn,
  FishingRodProp,
  fishingRodMaterials,
  ROD_TIP,
} from '../src/render/characters/fishing_rod_prop';
import { VISUALS } from '../src/render/characters/manifest';
import { wocEntryBodyUrls } from '../src/render/characters/woc_entry_core';
import {
  WOC_KEYED_CLIP_NAMES,
  wocFishingAnimsUrl,
} from '../src/render/characters/woc_keyed_animations';
import { FISHING_LINE_POINTS, fishingLineInto } from '../src/render/fishing_line_core';
import { FISHING_CAST_ID } from '../src/sim/types';

const CLASSES = [
  'warrior',
  'paladin',
  'hunter',
  'rogue',
  'priest',
  'shaman',
  'mage',
  'warlock',
  'druid',
] as const;

describe('fishing pose', () => {
  it('routes fishing to the keyed cast out and wait on every class, both bodies', () => {
    const bodies = CLASSES.flatMap((c) => [`player_${c}`, `player_${c}_female`]);
    expect(bodies).toHaveLength(18);
    for (const key of bodies) {
      const clips = VISUALS[key]?.clips;
      expect(clips?.castByAbility?.[FISHING_CAST_ID], key).toBe(FISH_WAIT_CLIP);
      expect(clips?.castIntroByAbility?.[FISHING_CAST_ID], key).toBe(FISH_CAST_CLIP);
    }
  });

  it('keeps the hunter rifle aim as its generic cast: only fishing is rerouted', () => {
    const hunter = VISUALS.player_hunter.clips;
    expect(hunter.cast).toBe('Woc_Attack_Rifle#aim');
    expect(hunter.castByAbility?.volley).toBe('Woc_Attack_Rifle');
    expect(hunter.castByAbility?.[FISHING_CAST_ID]).toBe(FISH_WAIT_CLIP);
  });

  it.each(['male', 'female'] as const)(
    'ships both clips in a %s library of their own, outside world entry',
    async (fit) => {
      await MeshoptDecoder.ready;
      const url = wocFishingAnimsUrl(fit);
      // Bound after the body is built (woc_late_clips.ts): never an animUrls file, every
      // one of which is entry-critical and gates the first draw.
      for (const def of Object.values(VISUALS).filter((d) => d.wocCharacter?.fit === fit))
        expect(def.animUrls).not.toContain(url);
      // The entry files carry a byte ceiling; the keyed library itself is unchanged.
      expect(wocEntryBodyUrls()).not.toContain(url);
      expect(WOC_KEYED_CLIP_NAMES).not.toContain(FISH_CAST_CLIP);
      const bytes = readFileSync(`public/${url}`);
      const gltf = await new GLTFLoader()
        .setMeshoptDecoder(MeshoptDecoder)
        .parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
      expect(gltf.animations.map((c) => c.name).sort()).toEqual([FISH_CAST_CLIP, FISH_WAIT_CLIP]);
      const wait = gltf.animations.find((c) => c.name === FISH_WAIT_CLIP)!;
      const cast = gltf.animations.find((c) => c.name === FISH_CAST_CLIP)!;
      expect(cast.duration).toBeCloseTo(1.3, 2);
      expect(wait.duration).toBeCloseTo(3.2, 2);
    },
  );

  it('adds to a rig own per-ability routes without dropping any', () => {
    const out = withFishingClips({
      idle: 'Idle',
      walk: 'Walk',
      run: 'Run',
      attack: [],
      death: 'Death',
      castByAbility: { volley: 'Shoot' },
    });
    expect(out.castByAbility).toEqual({ volley: 'Shoot', [FISHING_CAST_ID]: FISH_WAIT_CLIP });
    expect(castIntroClip(out.castIntroByAbility, FISHING_CAST_ID)).toBe(FISH_CAST_CLIP);
    expect(castIntroClip(out.castIntroByAbility, 'volley')).toBeUndefined();
    expect(castIntroClip(out.castIntroByAbility, null)).toBeUndefined();
  });

  it('holds the rod, and stows the weapons, only while fishing', () => {
    expect(holdsFishingRod(FISHING_CAST_ID)).toBe(true);
    for (const other of [null, undefined, 'fireball', '__gather__'])
      expect(holdsFishingRod(other)).toBe(false);
  });

  it('points the rod up the socket axis every held weapon uses', () => {
    expect(ROD_TIP.x).toBe(0);
    expect(ROD_TIP.z).toBe(0);
    expect(ROD_TIP.y).toBeGreaterThan(2.5);
  });
});

describe('fishing rod prewarm', () => {
  it('stands in with exactly the meshes, geometry and materials a live rod draws', () => {
    const live = new FishingRodProp();
    const parts = (o: THREE.Object3D) => {
      const out: string[] = [];
      o.traverse((n) => {
        const m = n as THREE.Mesh;
        if (m.isMesh || (n as THREE.Line).isLine)
          out.push(
            `${n.type}|${(m.material as THREE.Material).uuid}|${Object.keys(m.geometry.attributes).sort()}`,
          );
      });
      return out.sort();
    };
    const standIn = parts(buildFishingRodStandIn());
    for (const p of parts(live.root)) expect(standIn).toContain(p);
    live.root.traverse((n) => expect((n as THREE.SkinnedMesh).isSkinnedMesh ?? false).toBe(false));
    for (const [key, m] of Object.entries(fishingRodMaterials())) {
      expect(m.name).toBe(`fishing_rod:${key}`);
      expect(m.userData.sharedRendererResource).toBe(true);
    }
  });

  it('starts the line at the very top of the rod', () => {
    const bounds = new THREE.Box3().setFromObject(new FishingRodProp().root);
    expect(ROD_TIP.y).toBeCloseTo(bounds.max.y, 6);
  });

  it('draws no line from a rod whose body is hidden', () => {
    const body = new THREE.Group();
    const rod = new FishingRodProp();
    body.add(rod.root);
    expect(rod.drawn()).toBe(true);
    body.visible = false;
    expect(rod.drawn()).toBe(false);
  });
});

describe('fishing line', () => {
  it('runs from the tip to the float and sags in the middle, more on a longer line', () => {
    const out = new Float32Array(FISHING_LINE_POINTS * 3);
    fishingLineInto(out, 0, 4, 0, 0, 0, 8);
    expect([out[0], out[1], out[2]]).toEqual([0, 4, 0]);
    const last = (FISHING_LINE_POINTS - 1) * 3;
    expect([out[last], out[last + 1], out[last + 2]]).toEqual([0, 0, 8]);
    const sagAt = (o: Float32Array, i: number) => {
      const t = i / (FISHING_LINE_POINTS - 1);
      return 4 * (1 - t) - o[i * 3 + 1];
    };
    const mid = Math.floor(FISHING_LINE_POINTS / 2);
    expect(sagAt(out, mid)).toBeGreaterThan(0);
    const longer = new Float32Array(FISHING_LINE_POINTS * 3);
    fishingLineInto(longer, 0, 4, 0, 0, 0, 16);
    expect(4 * (1 - mid / 9) - longer[mid * 3 + 1]).toBeGreaterThan(sagAt(out, mid));
  });
});
