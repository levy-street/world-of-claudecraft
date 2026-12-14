// Site nodes: every wood node is a tree, every ore node a vein and every herb node a
// herb patch that stands somewhere inside its own 30 yard site for a while, then
// rests and comes back elsewhere in the site, possibly as a different grade. One tree or vein is ONE
// object everybody sees, and every player may work it once: their lock on the node
// lasts until it stands again (TREE_CHOP_LOCK_SEC is only the ceiling a saved lock is
// clamped to). Trees, veins and herbs run the same rules; only their tables differ
// (content/wood_sites.ts, content/ore_sites.ts, content/herb_sites.ts). "Tree" below
// means any of them.
//
// COST. The sweep compares one integer per site every 15 seconds, and the wire state
// is one short string that changes at most that often. Nothing is persisted.
//
// RNG. Draws come from a PRIVATE Rng salted with the host clock, never ctx.rng: the
// shared stream cannot move and a live realm's next spot cannot be computed from the
// public seed, while the offline and headless hosts (clock 0) stay reproducible.

import { GATHER_NODES } from '../content/gather_nodes';
import { HERB_SITE_SPOTS } from '../content/herb_site_spots';
import { HERB_ZONES } from '../content/herb_sites';
import { ORE_SITE_SPOTS } from '../content/ore_site_spots';
import { ORE_ZONES } from '../content/ore_sites';
import { isSiteNodeType } from '../content/site_kinds';
import { WOOD_SITE_SPOTS } from '../content/wood_site_spots';
import { WOOD_ZONES, type WoodTier } from '../content/wood_sites';
import { usesOverworldSiteDressing } from '../map_presentation';
import { gatherNodesFor, type ObjectMoves } from '../moved_objects';
import { Rng } from '../rng';
import type { SimContext } from '../sim_context';
import { DT, type GatherNodeDef } from '../types';
import { asSiteGrade } from './site_materials';

// The same life cycle as a school of fish (fishing_schools.ts): half an hour up,
// then a rest of two to eight minutes before the site grows again.
export const TREE_LIFE_SEC = 30 * 60;
export const TREE_REST_MIN_SEC = 2 * 60;
export const TREE_REST_MAX_SEC = 8 * 60;
/** The longest a chop can lock a tree for one player: a whole life, plus the
 *  sweeps a tree being chopped may stay past it. */
export const TREE_CHOP_LOCK_SEC = TREE_LIFE_SEC + 60;
const SWEEP_TICKS = Math.round(15 / DT);
/** A tree never grows back with a player standing on it. */
const PLAYER_CLEAR = 3;

/** Every site row, trees first, then veins, then herbs: the order of the wire codes.
 *  Only kinds on the site engine (content/site_kinds.ts); the rest are static rows. */
const WOOD_ROWS: readonly GatherNodeDef[] = (['wood', 'ore', 'herb'] as const)
  .filter(isSiteNodeType)
  .flatMap((type) => GATHER_NODES.filter((n) => n.type === type));
/** The authored rows of every kind that is not on the site engine: always standing. */
const STATIC_ROWS: readonly GatherNodeDef[] = GATHER_NODES.filter((n) => !isSiteNodeType(n.type));
const REST_CODE = '00';
const TIERS = 3;

type SiteType = GatherNodeDef['type'];
const SITE_ZONES = { wood: WOOD_ZONES, ore: ORE_ZONES, herb: HERB_ZONES } as const;
const SITE_SPOTS = { wood: WOOD_SITE_SPOTS, ore: ORE_SITE_SPOTS, herb: HERB_SITE_SPOTS } as const;
const siteType = (row: GatherNodeDef): SiteType => row.type;
/** The zone's mix and floor for this row's kind of site. */
const zoneOf = (row: GatherNodeDef) => SITE_ZONES[siteType(row)][row.zoneId];

/** The surveyed spots of each site, in row order. A row is its zone's n-th site of
 *  its kind, which is the n-th site the survey wrote for that zone. */
const SPOTS: readonly (readonly { x: number; z: number }[])[] = WOOD_ROWS.map((row, i) => {
  const nth = WOOD_ROWS.slice(0, i).filter(
    (r) => r.type === row.type && r.zoneId === row.zoneId,
  ).length;
  const flat = SITE_SPOTS[siteType(row)][row.zoneId]?.[nth] ?? [];
  return Array.from({ length: flat.length / 2 }, (_, k) =>
    Object.freeze({ x: flat[k * 2], z: flat[k * 2 + 1] }),
  );
});

/** Every spot a site's tree or vein may stand on. */
export function woodSiteSpots(nodeId: string): readonly { x: number; z: number }[] {
  return SPOTS[WOOD_ROWS.findIndex((row) => row.id === nodeId)] ?? [];
}

interface WoodSite {
  readonly row: GatherNodeDef;
  readonly spots: readonly { x: number; z: number }[];
  tree: { spot: number; tier: WoodTier } | null;
  last: number;
  nextAtTick: number;
  /** Lives grown so far (0: never grown). */
  life: number;
  /** The boot's growth count when this site's current (or last) life grew: a saved
   *  stamp taken before it means the node regrew after that save. */
  bornAt: number;
}

export class WoodTreeState {
  readonly sites: WoodSite[] = WOOD_ROWS.map((row, i) => ({
    row,
    spots: SPOTS[i],
    tree: null,
    last: -1,
    nextAtTick: 0,
    life: 0,
    bornAt: 0,
  }));
  rev = 0;
  private readonly rng: Rng;
  /** Names this boot, so a stamp saved before a restart never matches one after. */
  private readonly boot: string;
  /** Lives grown across every site this boot: the clock a saved stamp reads. */
  private grown = 0;
  /** The tick of the last sweep: what a save or load reads a life's time left at. */
  private tick = 0;
  private wireRev = -1;
  private wire = '';
  private nodesRev = -1;
  private nodesMoves: ObjectMoves | undefined;
  private nodes: readonly GatherNodeDef[] = [];

  constructor(
    seed: number,
    salt: number,
    presentation: Parameters<typeof usesOverworldSiteDressing>[0],
  ) {
    this.rng = new Rng((Math.imul(seed ^ 0x3a11c09d, 0x9e3779b1) ^ (salt | 0)) >>> 0);
    this.boot = Math.max(0, Math.floor(salt)).toString(36);
    if (!usesOverworldSiteDressing(presentation)) return;
    for (const site of this.sites) {
      this.grow(site, 0, () => true);
      // A fresh realm starts with trees of every age, so they do not all fall at once.
      site.nextAtTick = this.seconds(TREE_LIFE_SEC * 0.25, TREE_LIFE_SEC);
    }
  }

  static forWorld(
    cfg: { seed: number; lockoutNowMs: () => number },
    world: { presentationMode?: Parameters<typeof usesOverworldSiteDressing>[0] },
  ): WoodTreeState {
    return new WoodTreeState(cfg.seed, cfg.lockoutNowMs(), world.presentationMode);
  }

  sweep(ctx: SimContext): void {
    this.tick = ctx.tickCount;
    if (ctx.tickCount % SWEEP_TICKS !== 0) return;
    for (const site of this.sites) {
      if (ctx.tickCount < site.nextAtTick) continue;
      if (!site.tree) {
        // Only sites that once grew a tree rest; an authored map's never did.
        if (site.last >= 0) this.growFor(ctx, site);
        continue;
      }
      // Never pull a tree from under an axe.
      if (this.chopping(ctx, site.row.id)) continue;
      const zone = zoneOf(site.row);
      const up = this.sites.filter(
        (s) => s.tree && s.row.zoneId === site.row.zoneId && s.row.type === site.row.type,
      ).length;
      if (up <= zone.min) {
        this.growFor(ctx, site);
        continue;
      }
      site.tree = null;
      site.nextAtTick = ctx.tickCount + this.seconds(TREE_REST_MIN_SEC, TREE_REST_MAX_SEC);
      this.rev++;
    }
  }

  private seconds(min: number, max: number): number {
    return Math.ceil(this.rng.range(min, max) / DT);
  }

  private chopping(ctx: SimContext, nodeId: string): boolean {
    for (const pid of ctx.players.keys()) {
      if (ctx.entities.get(pid)?.gatherCastNodeId === nodeId) return true;
    }
    return false;
  }

  private growFor(ctx: SimContext, site: WoodSite): void {
    const before = site.tree;
    this.grow(site, ctx.tickCount, (at) => {
      for (const pid of ctx.players.keys()) {
        const p = ctx.entities.get(pid);
        if (p && Math.hypot(p.pos.x - at.x, p.pos.z - at.z) < PLAYER_CLEAR) return false;
      }
      return true;
    });
    // A new tree: everyone who chopped the old one may chop this one.
    if (site.tree !== before) {
      for (const meta of ctx.players.values()) delete meta.nodeHarvestReadyAt[site.row.id];
    }
  }

  /** Seconds the tree on this node has left before it rests or moves, capped at
   *  TREE_CHOP_LOCK_SEC; the ceiling when nothing stands there. */
  secondsLeft(nodeId: string, tick: number): number {
    const site = this.sites.find((s) => s.row.id === nodeId);
    if (!site?.tree) return TREE_CHOP_LOCK_SEC;
    return Math.min(TREE_CHOP_LOCK_SEC, Math.max(0, (site.nextAtTick - tick) * DT) + 60);
  }

  private grow(
    site: WoodSite,
    tick: number,
    free: (at: { x: number; z: number }) => boolean,
  ): void {
    const open: number[] = [];
    for (let i = 0; i < site.spots.length; i++) {
      if (i !== site.last && free(site.spots[i])) open.push(i);
    }
    if (open.length === 0) return;
    const spot = open[Math.floor(this.rng.next() * open.length)];
    const mix = zoneOf(site.row).mix;
    let roll = this.rng.next() * 100;
    let tier: WoodTier = 1;
    for (const t of [1, 2, 3] as const) {
      if (mix[t - 1] <= 0) continue;
      tier = t;
      roll -= mix[t - 1];
      if (roll < 0) break;
    }
    this.place(site, spot, tier);
    site.nextAtTick = tick + Math.ceil(TREE_LIFE_SEC / DT);
  }

  private place(site: WoodSite, spot: number, tier: WoodTier): void {
    site.tree = { spot, tier };
    site.last = spot;
    site.life++;
    site.bornAt = ++this.grown;
    this.rev++;
  }

  /** Whether this node is a site that has grown (false for a static row or a site
   *  that never grew): only those locks are tied to a life (professions/node_persist.ts). */
  isSite(nodeId: string): boolean {
    const site = this.sites.find((s) => s.row.id === nodeId);
    return !!site && site.life > 0;
  }

  /** One stamp for a whole save: this boot plus the lives grown so far. */
  stamp(): string {
    return `${this.boot}.${this.grown.toString(36)}`;
  }

  /** Whether the node's current life grew after the stamp was taken, or the stamp
   *  names another boot (a restart: every site is on a new life). */
  grownSince(nodeId: string, stamp: string): boolean {
    const dot = stamp.lastIndexOf('.');
    if (stamp.slice(0, dot) !== this.boot) return true;
    const site = this.sites.find((s) => s.row.id === nodeId);
    return !!site && site.bornAt > Number.parseInt(stamp.slice(dot + 1), 36);
  }

  /** secondsLeft at the last sweep's tick: for the save and load paths, which run
   *  outside the tick. */
  lockLeft(nodeId: string): number {
    return this.secondsLeft(nodeId, this.tick);
  }

  /** Test and capture seam: stand a site's tree on one spot and hold it there. */
  hold(nodeId: string, spot: number, tier: WoodTier): void {
    const site = this.sites.find((s) => s.row.id === nodeId);
    if (!site) return;
    this.place(site, spot, tier);
    site.nextAtTick = Number.POSITIVE_INFINITY;
  }

  /** The whole realm's trees as two base 36 characters a site, '00' while resting.
   *  Serialized once per change and shared by every session. */
  wireJson(): string {
    if (this.wireRev !== this.rev) {
      this.wireRev = this.rev;
      const codes = this.sites.map(({ tree }) =>
        tree ? (tree.spot * TIERS + tree.tier).toString(36).padStart(2, '0') : REST_CODE,
      );
      this.wire = JSON.stringify(codes.join(''));
    }
    return this.wire;
  }

  /** Every gather node standing right now, at its live place. */
  liveNodes(moves: ObjectMoves | undefined): readonly GatherNodeDef[] {
    if (this.nodesRev !== this.rev || this.nodesMoves !== moves) {
      this.nodesRev = this.rev;
      this.nodesMoves = moves;
      const code: unknown = this.rev === 0 ? '' : JSON.parse(this.wireJson());
      this.nodes = decodeLiveNodes(code, moves);
    }
    return this.nodes;
  }
}

/** The one decoder both hosts use. A site row is present only while its tree, vein or
 *  herb stands, at that spot and grade; a static row (a kind not on the site engine)
 *  is always present, where the map placed it. */
export function decodeLiveNodes(
  wire: unknown,
  moves: ObjectMoves | undefined,
): readonly GatherNodeDef[] {
  const code = typeof wire === 'string' ? wire : '';
  const placed = gatherNodesFor(moves, GATHER_NODES);
  const out: GatherNodeDef[] = [];
  const byId = new Map(placed.map((n) => [n.id, n]));
  const after = STATIC_ROWS.length ? placed.filter((n) => !isSiteNodeType(n.type)) : [];
  for (let i = 0; i < WOOD_ROWS.length; i++) {
    const n = Number.parseInt(code.slice(i * 2, i * 2 + 2), 36);
    const row = byId.get(WOOD_ROWS[i].id);
    if (!(n > 0) || !row) continue;
    const spot = SPOTS[i][Math.floor((n - 1) / TIERS)];
    if (!spot) continue;
    const pos = row === WOOD_ROWS[i] ? spot : row.pos;
    // The grade is also the node's tool tier: Ironbark, copper and Sheenleaf take any
    // tool, Ashwood, iron and Goldleaf a tier 2, Highpine, osmium and Sunpetal a tier
    // 3, so their wield skills (0, 40, 70) stay under the cap.
    const grade = (((n - 1) % TIERS) + 1) as WoodTier;
    out.push(Object.freeze(asSiteGrade({ ...row, pos }, grade)));
  }
  out.push(...after);
  return Object.freeze(out);
}

/** Is this node on the site engine (worked once per life) rather than a static row? */
export function isSiteNodeId(nodeId: string): boolean {
  return WOOD_ROWS.some((row) => row.id === nodeId);
}

export function liveNodesOf(ctx: SimContext): readonly GatherNodeDef[] {
  return ctx.woodTrees.liveNodes(ctx.objectMoves);
}

/** A live node by id: where it stands now, or undefined while it rests. */
export function liveGatherNodeById(ctx: SimContext, nodeId: string): GatherNodeDef | undefined {
  return liveNodesOf(ctx).find((n) => n.id === nodeId);
}
