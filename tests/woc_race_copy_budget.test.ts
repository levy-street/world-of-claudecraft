// What the races' own copies of shared files cost, counted on the SHIPPED files.
//
// A race body draws the shared armor and the human heads through copies made for its race
// (woc_race_armor_fit.ts: one position buffer an armor geometry and race, freed with the
// pack; woc_race_head_warp.ts: positions, normals and slider moves a head piece and race
// head type, kept for the session, made only for the pieces a body of the race hangs). The
// counts here are read off each GLB's own JSON chunk (vertex and shape counts), so a file
// that grows, or a race added to a fit, moves them. Two numbers each:
//
// - the WORST case: every armor file of a fit and tier copied for every race of that fit,
//   and every piece of every head file copied for every race head made from it (a session
//   that met every race in every look);
// - the TYPICAL case: each race head type's opening look (what a crowd of new characters of
//   that race wears).
//
// Measured on the files of 14 Nov 2026: armor, worst case, 1.4 MB (male) and 1.7 MB (female) a
// tier; heads (only the hairstyles and facial hair are copied: a race's face is its own file),
// worst case, 3.7 MB (Type A) and 5.3 MB (Type B) for their three race heads each. The
// ceilings are the budget: a change past one is a decision (what it costs a phone), not a
// number to raise in passing.
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  WOC_HEAD_TYPES,
  type WocHeadType,
  wocHeadCoreUrl,
} from '../src/render/characters/woc_head_catalog';
import { wocHeadLookPieces } from '../src/render/characters/woc_head_stream_core';
import { WOC_RACE_DEFS, WOC_RACES } from '../src/render/characters/woc_race_core';
import { WOC_RACE_HEAD_WARPS } from '../src/render/characters/woc_race_head_warp_core';

const DIR = path.resolve(__dirname, '..', 'public', 'models', 'chars', 'players', 'woc');

interface GlbJson {
  nodes?: { name?: string; mesh?: number; children?: number[] }[];
  meshes?: { primitives: { attributes: { POSITION: number }; targets?: unknown[] }[] }[];
  accessors: { count: number }[];
}

function glbJson(file: string): GlbJson {
  const buf = readFileSync(file);
  expect(buf.readUInt32LE(0), `${file}: GLB magic`).toBe(0x46546c67);
  return JSON.parse(buf.subarray(20, 20 + buf.readUInt32LE(12)).toString('utf8')) as GlbJson;
}

/** Vertices, and vertices times shape keys, of a list of meshes. */
function counts(json: GlbJson, meshes: readonly number[]): { verts: number; shaped: number } {
  let verts = 0;
  let shaped = 0;
  for (const at of meshes) {
    for (const p of json.meshes?.[at]?.primitives ?? []) {
      const n = json.accessors[p.attributes.POSITION].count;
      verts += n;
      shaped += n * (p.targets?.length ?? 0);
    }
  }
  return { verts, shaped };
}

/** Every mesh of a file. */
const allMeshes = (json: GlbJson): number[] => (json.meshes ?? []).map((_, i) => i);

/** The meshes under a named node (itself and its children, all the way down). */
function meshesUnder(json: GlbJson, name: string): number[] {
  const nodes = json.nodes ?? [];
  const start = nodes.findIndex((n) => n.name === name);
  if (start < 0) return [];
  const out: number[] = [];
  const walk = (at: number): void => {
    const node = nodes[at];
    if (node.mesh !== undefined) out.push(node.mesh);
    for (const child of node.children ?? []) walk(child);
  };
  walk(start);
  return out;
}

/** A warped head piece: its own positions and normals (3 floats each) and its own slider
 *  moves (3 floats a vertex a key). */
const headBytes = (c: { verts: number; shaped: number }): number => c.verts * 24 + c.shaped * 12;
/** A fitted armor geometry: its own positions only. */
const armorBytes = (c: { verts: number }): number => c.verts * 12;

/** The race head types made from each human head. */
const raceTypesOf = (source: 'a' | 'b'): WocHeadType[] =>
  (Object.keys(WOC_RACE_HEAD_WARPS) as (keyof typeof WOC_RACE_HEAD_WARPS)[]).filter(
    (type) => WOC_RACE_HEAD_WARPS[type].source === source,
  );

/** The races (other than the human) whose bodies fit armor of a fit. */
const fittedRaces = (): number => WOC_RACES.filter((race) => race !== 'human').length;

const MB = 1_000_000;

describe("the races' own copies of shared files (memory)", () => {
  it('keeps the armor copies of a fit and tier within the budget, worst case', () => {
    const files = readdirSync(path.join(DIR, 'armor'));
    const byFitTier = new Map<string, number>();
    for (const file of files) {
      const m = /^(male|female)_(.+)_(low|medium|top)\.glb$/.exec(file);
      if (!m) continue;
      const json = glbJson(path.join(DIR, 'armor', file));
      const key = `${m[1]}:${m[3]}`;
      byFitTier.set(key, (byFitTier.get(key) ?? 0) + armorBytes(counts(json, allMeshes(json))));
    }
    expect(byFitTier.size).toBeGreaterThan(0);
    for (const [key, bytes] of byFitTier) {
      // every set of the fit at the tier, fitted to every race of the fit
      expect(bytes * fittedRaces(), key).toBeLessThan(2 * MB);
    }
  });

  it("keeps a race head's copies within the budget: its opening look, and every piece", () => {
    for (const source of ['a', 'b'] as const) {
      const files = readdirSync(DIR).filter((f) => f.startsWith(`head_type_${source}_`));
      // (the human head's own files: its core and its hairstyles and facial hair)
      expect(files.length, source).toBeGreaterThan(0);
      const json = new Map(
        files.map((f) => [`models/chars/players/woc/${f}`, glbJson(path.join(DIR, f))]),
      );
      // the worst case: every piece of every hairstyle and facial hair file, for every race
      // head wearing them (a race's own face file is its own: never copied)
      let every = 0;
      for (const [url, j] of json) {
        if (url === wocHeadCoreUrl(source)) continue;
        every += headBytes(counts(j, allMeshes(j)));
      }
      const types = raceTypesOf(source);
      expect(types).toHaveLength(3);
      expect(every * types.length, `${source} worst`).toBeLessThan(6 * MB);
      // the typical case: each race head type's opening look, the human pieces it hangs (its
      // hairstyle and facial hair; its own face is drawn as it ships)
      for (const type of types) {
        let look = 0;
        for (const [url, names] of wocHeadLookPieces(type, WOC_HEAD_TYPES[type].defaults)) {
          if (url === wocHeadCoreUrl(type)) continue;
          const j = json.get(url);
          expect(j, `${type}: ${url} ships`).toBeDefined();
          if (!j) continue;
          for (const name of names) look += headBytes(counts(j, meshesUnder(j, name)));
        }
        expect(look, `${type} opening look`).toBeGreaterThan(0);
        expect(look, `${type} opening look`).toBeLessThan(0.6 * MB);
      }
    }
    // (every race but the human draws its head through a copy)
    for (const race of WOC_RACES) {
      const reshaped = Object.values(WOC_RACE_DEFS[race].heads).every((type) =>
        Object.hasOwn(WOC_RACE_HEAD_WARPS, type),
      );
      expect(reshaped, race).toBe(race !== 'human');
    }
  });
});
