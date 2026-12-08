// @vitest-environment happy-dom
// A race body file is prepared once per file (assets.ts optimizedScene: the rebake into the
// fit's bind space, the skin layout, the tucked shape). With the world renderer's work queue
// behind the character store that prepare is ONE unit of the queue, asked for the moment
// the file lands, and until the unit has run the file is nobody's to build on: a body that
// was waiting keeps waiting, a body built meanwhile stands on the shared base, and a host
// that builds directly is told to look again afterwards. So no body build pays the prepare
// on a live frame, and a crowd waiting on one file is not rebuilt inside the frame it
// landed in (the rebuilds themselves are paced by live_look_diff.ts, tests/woc_race.test.ts).
// Through the real character store and the real CharacterVisual, with only asset IO stubbed.
import type * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { wocHeadCoreUrl } from '../src/render/characters/woc_head_catalog';
import { wocRaceBodyUrl } from '../src/render/characters/woc_race_core';
import {
  wocVisualHarness as harness,
  KEY,
  releaseWocVisualHarness,
} from './helpers/woc_visual_harness';

afterEach(() => releaseWocVisualHarness());

/** A work queue that holds every race body prepare until the case runs it, and runs any
 *  other unit (an armor pack's prepare) on the spot. */
function heldQueue() {
  const held: { label: string; run: () => void }[] = [];
  return {
    held,
    queue: {
      run<T>(work: () => T | Promise<T>, _priority?: number, label = ''): Promise<T> {
        if (!label.startsWith('woc-race-body-prepare:')) {
          return Promise.resolve().then(work);
        }
        return new Promise<T>((resolve, reject) => {
          held.push({
            label,
            run: () => {
              try {
                resolve(work());
              } catch (err) {
                reject(err);
              }
            },
          });
        });
      },
    },
  };
}

describe('a race body file that has just landed', () => {
  it("is prepared as one unit of the work queue, and is nobody's to build on until then", async () => {
    const h = await harness({ raceBodies: true });
    const assets = await import('../src/render/characters/assets');
    const { held, queue } = heldQueue();
    h.armor.setWocArmorWorkQueue(queue);
    const goblinApp = { ...h.DEFAULT_APPEARANCE, race: 'goblin' };
    const headUrl = wocHeadCoreUrl('ga');
    h.heads.ensureWocHeadFile(headUrl);
    await vi.waitFor(() => expect(h.heads.wocHeadFileResident(headUrl)).toBe(true));
    const build = () =>
      new h.CharacterVisual(KEY, 0xffffff, 0, null, null, null, null, { wocHead: goblinApp });
    // the first goblin asks for its body and stands on the shared base meanwhile
    const waiting = build();
    expect(waiting.wocRaceBodyLanded()).toBe(false);
    await vi.waitFor(() => expect(held).toHaveLength(1));
    expect(held[0].label).toBe('woc-race-body-prepare:goblin:male');
    // the file is in, and not ready: nobody is rebuilt, nobody builds on it
    expect(assets.wocRaceBodyState('goblin', 'male')).toBe('resident');
    expect(h.raceBodyResident('goblin')).toBe(false);
    expect(assets.wocRaceBodyReady(wocRaceBodyUrl('goblin', 'male'))).toBe(false);
    expect(waiting.wocRaceBodyLanded()).toBe(false);
    expect(assets.visualAssetsResident(KEY, false, 'goblin')).toBe(false);
    const meanwhile = build();
    expect(meanwhile.wocRaceBodyLanded()).toBe(false);
    // asking again queues nothing twice
    expect(assets.ensureWocRaceBody('goblin', 'male')).toBe(false);
    expect(held).toHaveLength(1);
    // the unit runs: the file is ready, the waiting bodies report it, and the hosts that
    // heard the file land (and found it not ready) are told to look again
    const heard: string[] = [];
    const stop = assets.onCharacterAssetReady((url) => heard.push(url));
    held[0].run();
    await vi.waitFor(() => expect(h.raceBodyResident('goblin')).toBe(true));
    expect(heard).toEqual([wocRaceBodyUrl('goblin', 'male')]);
    expect(waiting.wocRaceBodyLanded()).toBe(true);
    expect(meanwhile.wocRaceBodyLanded()).toBe(true);
    expect(assets.visualAssetsResident(KEY, false, 'goblin')).toBe(true);
    // a body built now draws its own race body: nothing left to land
    const own = build();
    expect(own.wocRaceBodyLanded()).toBe(false);
    stop();
    for (const v of [waiting, meanwhile, own]) v.dispose();
  });

  it('is prepared by the first body built on it when no work queue is behind the store', async () => {
    // (a launcher preview, before any world view: the way every direct build has worked)
    const h = await harness({ raceBodies: true });
    const assets = await import('../src/render/characters/assets');
    const goblinApp = { ...h.DEFAULT_APPEARANCE, race: 'goblin' };
    const headUrl = wocHeadCoreUrl('ga');
    h.heads.ensureWocHeadFile(headUrl);
    await vi.waitFor(() => expect(h.heads.wocHeadFileResident(headUrl)).toBe(true));
    const early = new h.CharacterVisual(KEY, 0xffffff, 0, null, null, null, null, {
      wocHead: goblinApp,
    });
    // ready the moment it lands: there is no unit to wait for
    await vi.waitFor(() => expect(h.raceBodyResident('goblin')).toBe(true));
    expect(assets.visualAssetsResident(KEY, false, 'goblin')).toBe(true);
    expect(early.wocRaceBodyLanded()).toBe(true);
    const own = new h.CharacterVisual(KEY, 0xffffff, 0, null, null, null, null, {
      wocHead: goblinApp,
    });
    expect(own.wocRaceBodyLanded()).toBe(false);
    early.dispose();
    own.dispose();
  });

  it('gives its bodies back to an inline prepare when the queue is shut down under the unit', async () => {
    const h = await harness({ raceBodies: true });
    const assets = await import('../src/render/characters/assets');
    let refuse: ((err: Error) => void) | null = null;
    h.armor.setWocArmorWorkQueue({
      run<T>(work: () => T | Promise<T>, _priority?: number, label = ''): Promise<T> {
        if (!label.startsWith('woc-race-body-prepare:')) return Promise.resolve().then(work);
        return new Promise<T>((_resolve, reject) => {
          refuse = reject;
        });
      },
    });
    const goblinApp = { ...h.DEFAULT_APPEARANCE, race: 'goblin' };
    const headUrl = wocHeadCoreUrl('ga');
    h.heads.ensureWocHeadFile(headUrl);
    await vi.waitFor(() => expect(h.heads.wocHeadFileResident(headUrl)).toBe(true));
    const waiting = new h.CharacterVisual(KEY, 0xffffff, 0, null, null, null, null, {
      wocHead: goblinApp,
    });
    await vi.waitFor(() => expect(refuse).not.toBeNull());
    expect(h.raceBodyResident('goblin')).toBe(false);
    (refuse as unknown as (err: Error) => void)(new Error('Renderer shut down'));
    // never stuck behind a unit that will not run: the next build prepares the file itself
    await vi.waitFor(() => expect(h.raceBodyResident('goblin')).toBe(true));
    expect(waiting.wocRaceBodyLanded()).toBe(true);
    expect(assets.wocRaceBodyState('goblin', 'male')).toBe('resident');
    waiting.dispose();
  });

  it('has its prepare queued by the entry head start when it landed before the queue existed', async () => {
    // guards: the default race's bodies set out the moment Play is pressed, before the
    // renderer and its work queue exist. Landed then, a body had no prepare queued, and the
    // first NPC built on it paid the prepare inside its own build
    const h = await harness({ raceBodies: true });
    const assets = await import('../src/render/characters/assets');
    const url = wocRaceBodyUrl('human', 'male');
    // Play: no queue behind the store yet. The head start asks for the file in the background
    expect(assets.prefetchWocEntryRaceBodies()).toBe(2);
    await vi.waitFor(() => expect(assets.wocRaceBodyState('human', 'male')).toBe('resident'));
    expect(assets.wocRaceBodyPreparesPending()).toBe(false);
    // under the curtain: the renderer's queue is behind the store, and the head start runs again
    const { held, queue } = heldQueue();
    h.armor.setWocArmorWorkQueue(queue);
    assets.prefetchWocEntryRaceBodies();
    expect(held.map((unit) => unit.label)).toContain('woc-race-body-prepare:human:male');
    expect(assets.wocRaceBodyPreparesPending()).toBe(true);
    // nobody builds on it until the unit has run
    expect(assets.wocRaceBodyReady(url)).toBe(false);
    // asked again while it waits: nothing is queued twice
    const queued = held.length;
    assets.prefetchWocEntryRaceBodies();
    expect(held).toHaveLength(queued);
    for (const unit of held) unit.run();
    await vi.waitFor(() => expect(assets.wocRaceBodyPreparesPending()).toBe(false));
    expect(assets.wocRaceBodyReady(url)).toBe(true);
    // ...and a body built now stands on its race's own body, with nothing left to land
    const born = new h.CharacterVisual(KEY, 0xffffff, 0, null, null, null, null, {
      wocHead: { ...h.DEFAULT_APPEARANCE, race: 'human' },
    });
    expect(born.wocRaceBodyLanded()).toBe(false);
    // once prepared, another head start queues nothing more
    assets.prefetchWocEntryRaceBodies();
    expect(held).toHaveLength(queued);
    born.dispose();
  });

  it('draws its two shipped surfaces as ONE mesh on one masked material, near and far', async () => {
    // guards: a race body is every character's body now, and skin and clothes on a material
    // each were two draws a character (two more in the shadow pass, one more far off) where
    // the shared body it replaced is one
    const h = await harness({ raceBodies: true, raceTwoSurfaces: true });
    // this module world's tint layer: the one the harness's bodies are wrapped by
    const { wocHeadTintOf, wocSkinMaskOf } = await import('../src/render/characters/woc_head_tint');
    const goblinApp = { ...h.DEFAULT_APPEARANCE, race: 'goblin' };
    const headUrl = wocHeadCoreUrl('ga');
    h.heads.ensureWocHeadFile(headUrl);
    await vi.waitFor(() => expect(h.heads.wocHeadFileResident(headUrl)).toBe(true));
    h.farVisual(goblinApp).dispose();
    await vi.waitFor(() => expect(h.raceBodyResident('goblin')).toBe(true));
    const v = h.farVisual(goblinApp, { chest: 'some-chest' });
    expect(v.wocRaceBodyLanded()).toBe(false);
    // near: the body node holds one drawn skinned mesh, standing for both file surfaces
    const node = v.root.getObjectByName('Character_Body');
    if (!node) throw new Error('the model has no body node');
    const bodies: THREE.SkinnedMesh[] = [];
    node.traverse((o) => {
      if ((o as THREE.SkinnedMesh).isSkinnedMesh) bodies.push(o as THREE.SkinnedMesh);
    });
    expect(bodies).toHaveLength(1);
    expect(bodies[0].geometry.getAttribute('position').count).toBe(48);
    const material = bodies[0].material as THREE.MeshStandardMaterial;
    expect(Array.isArray(bodies[0].material)).toBe(false);
    // its one material wears the masked skin layer, bound to the mask of the map it draws
    const tint = wocHeadTintOf(material);
    expect(tint?.role).toBe('skin');
    expect(tint?.surface).toBe('body');
    expect(material.customProgramCacheKey()).toContain('woc_head_tint|skin_body|');
    const mask = wocSkinMaskOf(material.map);
    expect(mask).not.toBeNull();
    expect(tint?.mask?.value).toBe(mask);
    // the mask says skin where the skin half was painted, and not where the clothes were
    const data = (mask as THREE.DataTexture).image.data as Uint8Array;
    const size = (mask as THREE.DataTexture).image.width;
    const at = (u: number, w: number): number =>
      data[Math.floor(w * size) * size + Math.floor(u * size)];
    expect(at(0.3, 0.15)).toBe(255);
    expect(at(0.3, 0.65)).toBe(0);
    // far: the body is one group of the far mesh, drawn by one material on the same layer
    const far = v.root.getObjectByName('character_far_mesh') as THREE.Mesh;
    const farMaterials = far.material as THREE.Material[];
    // (the far tier draws its own copy of the texture, over the same image)
    const farBodies = farMaterials.filter(
      (m) => (m as THREE.MeshStandardMaterial).map?.source === material.map?.source,
    );
    expect(farBodies).toHaveLength(1);
    expect(far.geometry.groups).toHaveLength(farMaterials.length);
    expect(wocHeadTintOf(farBodies[0])?.surface).toBe('body');
    expect(wocHeadTintOf(farBodies[0])?.mask?.value).toBe(mask);
    // the mask reaches the shader through a compile hook, where no walk of a material's
    // texture slots looks: the shared enumeration every reveal gate uploads from must
    // still find it, near and far, or it would upload inside the body's first drawn frame
    const { collectPrewarmTextures } = await import('../src/render/texture_prewarm');
    const near = new Set<THREE.Texture>();
    collectPrewarmTextures(node, near);
    expect(near.has(mask as THREE.Texture)).toBe(true);
    expect(near.has(material.map as THREE.Texture)).toBe(true);
    const farTextures = new Set<THREE.Texture>();
    collectPrewarmTextures(far, farTextures);
    expect(farTextures.has(mask as THREE.Texture)).toBe(true);
    v.dispose();
  });
});
