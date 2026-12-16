// Pure planning for the ranked-rift boss kit VFX (rift_boss_kit_fx.ts and its
// per-boss painters). Three/DOM/i18n-free and deterministic: every per-frame
// decision the painters make (phase looks, countdown pulses, ring sweeps, the
// duel bars, the shard meteor rows, which layer draws on which preset) lives
// here so a plain Vitest pins it (tests/rift_boss_kit_fx_core.test.ts).
//
// Fairness: an actionable read (a danger ring, the tether beam, a mark, a
// reflection's countdown, the duel ring) is a REQUIRED layer and draws on every preset;
// a preset may only thin the cosmetic garnish (sparks, spray, embers).

import type {
  RiftBossKitView,
  RiftKitBoss,
  RiftKitEffectView,
} from '../sim/rift/rift_boss_kit/types';
import type { GfxTier } from './gfx';
import { orbitalBoltPoints } from './hoard_orbital_lightning_core';

// ---------------------------------------------------------------- palettes

/** One colour family per kit boss (hex ints; the painters tint pooled
 *  materials with them, never mint a material per colour). */
export interface RiftKitPalette {
  /** The signature colour: rims, beams, rings. */
  primary: number;
  /** The hot centre of a beam or a flash (near white, tinted). */
  core: number;
  /** The dark body colour: washes, ink, the deep water. */
  deep: number;
  /** The secondary accent (foam, sparks, banner cloth). */
  accent: number;
}

export const RIFT_KIT_PALETTES: Readonly<Record<RiftKitBoss, RiftKitPalette>> = {
  // Tholaris: arcane void.
  arcane: { primary: 0x9a4dff, core: 0xeedcff, deep: 0x22063f, accent: 0xd18bff },
  // Ixavor: electric storm.
  storm: { primary: 0x3fb2ff, core: 0xeaffff, deep: 0x0a2b5c, accent: 0x9be6ff },
  // Krellun: tide and abyss.
  tide: { primary: 0x22d3c5, core: 0xd8fffb, deep: 0x062a4a, accent: 0x8ff7ff },
  // Durgan: earth, gold and blood.
  brute: { primary: 0xffa531, core: 0xfff0c8, deep: 0x3a1c0c, accent: 0xff3b1f },
  // Kaelvyr: glacial ice.
  frost: { primary: 0x6fd8ff, core: 0xeefcff, deep: 0x0b2a48, accent: 0xa8f0ff },
  // Zhyra: venom and silk.
  venom: { primary: 0x8cff3a, core: 0xf2ffd8, deep: 0x0e1f06, accent: 0xd5ff6a },
  // Ossenth: necrotic soul-fire and bone.
  necro: { primary: 0x4dff9a, core: 0xe6fff0, deep: 0x06140c, accent: 0xd8e6c8 },
  // Mavrok: forge fire.
  ember: { primary: 0xff6a1a, core: 0xfff1c2, deep: 0x2a0a02, accent: 0xffb02e },
};

/** The holy cleanse colour (Purify), shared by the column and the burst. */
export const RIFT_KIT_PURIFY_COLOR = 0xfff1b8;
/** The abyssal ink of a corruption mark (dark, normal-blended). */
export const RIFT_KIT_CORRUPTION_INK = 0x0b1a24;
/** The duel's two stamina bar colours (aId, bId) and the bar backing. */
export const RIFT_KIT_DUEL_BAR_A = 0x47b5ff;
export const RIFT_KIT_DUEL_BAR_B = 0xff4a36;
export const RIFT_KIT_DUEL_BAR_BACK = 0x120a06;
/** The S-rank Rift Fury aura colour. */
export const RIFT_KIT_FURY_COLOR = 0xff2a12;

export function riftKitPalette(boss: RiftKitBoss): RiftKitPalette {
  return RIFT_KIT_PALETTES[boss];
}

// ---------------------------------------------------------------- layers

/** Every drawable piece a kit painter owns. The REQUIRED set is the
 *  actionable read and draws on every preset; the rest is garnish. */
export type RiftKitLayer =
  // Tholaris
  | 'reflection-rift'
  | 'reflection-tether'
  | 'reflection-clock'
  | 'reflection-wisps'
  | 'reflection-shatter'
  | 'reflection-collapse'
  | 'shard-fall'
  | 'shard-impact'
  | 'shard-debris'
  // Ixavor
  | 'chain-charge'
  | 'chain-target-mark'
  | 'chain-bolt'
  | 'chain-sparks'
  | 'tether-beam'
  | 'tether-ends'
  | 'tether-shackle'
  | 'tether-sparks'
  // Krellun
  | 'undertow-danger'
  | 'undertow-vortex'
  | 'undertow-flow'
  | 'undertow-wave'
  | 'undertow-spray'
  | 'corruption-mark'
  | 'corruption-tendrils'
  | 'corruption-purify'
  | 'corruption-burst'
  // Durgan
  | 'duel-ring'
  | 'duel-posts'
  | 'duel-bars'
  | 'duel-embers'
  | 'duel-result'
  // the closed ring throwing an outsider back (wall flare + impact burst)
  | 'duel-repel'
  // Durgan's ranked-room readability accent
  | 'brute-accent'
  // Kaelvyr
  | 'heart-crystal'
  | 'heart-ring'
  | 'heart-mist'
  | 'heart-pass'
  | 'heart-burst'
  | 'frost-telegraph'
  | 'frost-blast'
  | 'frost-debris'
  | 'echo-shell'
  | 'echo-sigil'
  | 'echo-mist'
  | 'echo-shatter'
  // Zhyra
  | 'ambush-shadow'
  | 'ambush-silk'
  | 'ambush-lock'
  | 'ambush-impact'
  | 'thread-silk'
  | 'thread-shimmer'
  | 'thread-snap'
  | 'pounce-strand'
  | 'pounce-impact'
  // Ossenth
  | 'skeleton-aura'
  | 'skeleton-embers'
  | 'skeleton-end'
  | 'divide-marker'
  | 'divide-shade'
  | 'divide-swap'
  | 'bone-act'
  // Mavrok
  | 'heat-aura'
  | 'heat-burn'
  | 'heat-embers'
  | 'discharge-lance'
  | 'discharge-blast'
  // playtest round: a second mechanic for every boss
  | 'pool-surface'
  | 'pool-wisps'
  | 'tentacle-telegraph'
  | 'tentacle-body'
  | 'tentacle-impact'
  | 'sky-telegraph'
  | 'sky-charge'
  | 'sky-bolt'
  | 'sky-impact'
  | 'pillar-stone'
  | 'pillar-dust'
  | 'pillar-rubble'
  | 'charge-lane'
  | 'charge-mark'
  | 'charge-trail'
  | 'charge-daze'
  | 'pillar-shatter'
  | 'blink-burst'
  | 'fissure-crack'
  | 'fissure-glow'
  | 'fissure-shimmer'
  | 'fissure-erupt'
  | 'fissure-embers'
  | 'cinder-shelter'
  | 'cinder-blast'
  // S rank
  | 'fury-aura';

/** The actionable layers: drawn on every preset (pinned per painter in
 *  tests/rift_boss_kit_fx.test.ts). */
export const RIFT_KIT_REQUIRED_LAYERS: readonly RiftKitLayer[] = [
  'reflection-rift',
  'reflection-tether',
  'reflection-clock',
  'reflection-shatter',
  'reflection-collapse',
  'shard-fall',
  'shard-impact',
  'chain-charge',
  'chain-target-mark',
  'chain-bolt',
  'tether-beam',
  'tether-ends',
  'tether-shackle',
  'undertow-danger',
  'undertow-vortex',
  'undertow-flow',
  'undertow-wave',
  'corruption-mark',
  'corruption-purify',
  'corruption-burst',
  'duel-ring',
  'duel-bars',
  'duel-result',
  'duel-repel',
  'brute-accent',
  'heart-crystal',
  'heart-ring',
  'heart-pass',
  'heart-burst',
  'frost-telegraph',
  'frost-blast',
  'echo-shell',
  'echo-sigil',
  'echo-shatter',
  'ambush-shadow',
  'ambush-lock',
  'ambush-impact',
  'thread-silk',
  'pounce-strand',
  'skeleton-aura',
  'skeleton-end',
  'divide-marker',
  'divide-shade',
  'divide-swap',
  'bone-act',
  'heat-aura',
  'heat-burn',
  'discharge-lance',
  'pool-surface',
  'tentacle-telegraph',
  'tentacle-body',
  'sky-telegraph',
  'sky-bolt',
  'pillar-stone',
  'pillar-rubble',
  'charge-lane',
  'charge-mark',
  'charge-daze',
  'blink-burst',
  'fissure-crack',
  'cinder-shelter',
  'cinder-blast',
  'fissure-erupt',
  'fury-aura',
];

const REQUIRED_LAYERS: ReadonlySet<RiftKitLayer> = new Set(RIFT_KIT_REQUIRED_LAYERS);

export function riftKitLayerRequired(layer: RiftKitLayer): boolean {
  return REQUIRED_LAYERS.has(layer);
}

/** True when `layer` draws on `tier`: required layers always, garnish from
 *  Medium up (the low preset sheds only cosmetic richness). */
export function riftKitLayerVisible(layer: RiftKitLayer, tier: GfxTier): boolean {
  return REQUIRED_LAYERS.has(layer) || tier !== 'low';
}

/** Particle budget multiplier for the cosmetic burst pools. */
export function riftKitParticleScale(tier: GfxTier): number {
  if (tier === 'low') return 0.4;
  if (tier === 'medium') return 0.7;
  return 1;
}

/** The layers a live effect (kind + phase) draws, required ones first. The
 *  painters build exactly these; the test walks every kind and phase. */
export function riftKitEffectLayers(effect: RiftKitEffectView): readonly RiftKitLayer[] {
  switch (effect.kind) {
    case 'reflection':
      if (effect.phase === 'summon') return REFLECTION_SUMMON;
      if (effect.phase === 'hunt') return REFLECTION_HUNT;
      if (effect.phase === 'shatter') return REFLECTION_SHATTER;
      return effect.phase === 'collapse' ? REFLECTION_COLLAPSE : REFLECTION_FADE;
    case 'shard':
      return effect.phase === 'impact' ? SHARD_IMPACT : SHARD_FALLING;
    case 'chainCast':
      return CHAIN_CAST;
    case 'chainBolt':
      return CHAIN_BOLT;
    case 'tether':
      return effect.phase === 'linked' ? TETHER_LINKED : TETHER_END;
    case 'undertow':
      if (effect.phase === 'wave') return UNDERTOW_WAVE;
      return effect.phase === 'pull' ? UNDERTOW_PULL : UNDERTOW_CAST;
    case 'corruption':
      return effect.entries.some((x) => x.purifying) ? CORRUPTION_PURIFYING : CORRUPTION_MARKED;
    case 'rupture':
      return CORRUPTION_END;
    case 'pool':
      return POOL;
    case 'tentacle':
      if (effect.phase === 'warn') return TENTACLE_WARN;
      return effect.phase === 'slam' ? TENTACLE_SLAM : TENTACLE_STAND;
    case 'tentacleLash':
      return effect.phase === 'warn' ? TENTACLE_LASH_WARN : TENTACLE_SLAM;
    case 'skyStrike':
      return effect.phase === 'warn' ? SKY_WARN : SKY_BOLT;
    case 'pillars':
      return effect.phase === 'rubble' ? PILLARS_RUBBLE : PILLARS;
    case 'charge':
      if (effect.phase === 'mark') return CHARGE_MARK;
      if (effect.phase === 'rush') return CHARGE_RUSH;
      return effect.phase === 'dazed' ? CHARGE_DAZED : CHARGE_RECOVER;
    case 'blink':
      return BLINK;
    case 'fissure':
      return effect.phase === 'crack' ? FISSURE_CRACK : FISSURE_ERUPT;
    case 'emberRain':
      return effect.phase === 'falling' ? CINDER_FALLING : CINDER_BLAST;
    case 'duel':
      return effect.phase === 'result' ? DUEL_RESULT : DUEL_LIVE;
    case 'duelRepel':
      return DUEL_REPEL;
    case 'heart':
      return effect.phase === 'held' || effect.phase === 'lodged' ? HEART_HELD : HEART_END;
    case 'heartPass':
      return HEART_PASS;
    case 'frostStrike':
      return effect.phase === 'cast' ? FROST_CAST : FROST_HIT;
    case 'echo':
      return effect.phase === 'shatter' ? ECHO_SHATTER : ECHO_STANDING;
    case 'ambush':
      if (effect.phase === 'drop') return AMBUSH_DROP;
      return effect.phase === 'lock' ? AMBUSH_LOCK : AMBUSH_STALK;
    case 'threads':
      return THREADS;
    case 'pounce':
      return POUNCE;
    case 'skeleton':
      return effect.phase === 'risen' ? SKELETON_RISEN : SKELETON_END;
    case 'divide':
      return effect.phase === 'swap' ? DIVIDE_SWAP : DIVIDE_SPLIT;
    case 'boneAct':
      return BONE_ACT;
    case 'heat':
      return HEAT;
    case 'discharge':
      return DISCHARGE;
  }
}

const HEART_HELD: readonly RiftKitLayer[] = ['heart-crystal', 'heart-ring', 'heart-mist'];
const HEART_END: readonly RiftKitLayer[] = ['heart-burst'];
const HEART_PASS: readonly RiftKitLayer[] = ['heart-pass'];
const FROST_CAST: readonly RiftKitLayer[] = ['frost-telegraph'];
const FROST_HIT: readonly RiftKitLayer[] = ['frost-blast', 'frost-debris'];
const ECHO_STANDING: readonly RiftKitLayer[] = ['echo-shell', 'echo-sigil', 'echo-mist'];
const ECHO_SHATTER: readonly RiftKitLayer[] = ['echo-shatter', 'frost-debris'];
const AMBUSH_STALK: readonly RiftKitLayer[] = ['ambush-shadow', 'ambush-silk'];
const AMBUSH_LOCK: readonly RiftKitLayer[] = ['ambush-shadow', 'ambush-lock', 'ambush-silk'];
const AMBUSH_DROP: readonly RiftKitLayer[] = ['ambush-impact'];
const THREADS: readonly RiftKitLayer[] = ['thread-silk', 'thread-shimmer', 'thread-snap'];
const POUNCE: readonly RiftKitLayer[] = ['pounce-strand', 'pounce-impact'];
const SKELETON_RISEN: readonly RiftKitLayer[] = ['skeleton-aura', 'skeleton-embers'];
const SKELETON_END: readonly RiftKitLayer[] = ['skeleton-end'];
const DIVIDE_SPLIT: readonly RiftKitLayer[] = ['divide-marker', 'divide-shade'];
const DIVIDE_SWAP: readonly RiftKitLayer[] = ['divide-marker', 'divide-shade', 'divide-swap'];
const BONE_ACT: readonly RiftKitLayer[] = ['bone-act'];
const HEAT: readonly RiftKitLayer[] = ['heat-aura', 'heat-burn', 'heat-embers'];
const DISCHARGE: readonly RiftKitLayer[] = ['discharge-lance', 'discharge-blast'];

const REFLECTION_SUMMON: readonly RiftKitLayer[] = ['reflection-rift', 'reflection-wisps'];
const REFLECTION_HUNT: readonly RiftKitLayer[] = [
  'reflection-tether',
  'reflection-clock',
  'reflection-wisps',
];
const REFLECTION_SHATTER: readonly RiftKitLayer[] = ['reflection-shatter'];
const REFLECTION_COLLAPSE: readonly RiftKitLayer[] = ['reflection-collapse'];
const REFLECTION_FADE: readonly RiftKitLayer[] = ['reflection-shatter', 'reflection-wisps'];
// The falling read itself is the reused raid meteor (MageGroundFx's void
// flavour, fed by riftKitShardWarningsInto); the kit adds the impact.
const SHARD_FALLING: readonly RiftKitLayer[] = ['shard-fall', 'shard-impact'];
const SHARD_IMPACT: readonly RiftKitLayer[] = ['shard-impact', 'shard-debris'];
const CHAIN_CAST: readonly RiftKitLayer[] = ['chain-charge', 'chain-target-mark'];
const CHAIN_BOLT: readonly RiftKitLayer[] = ['chain-bolt', 'chain-sparks'];
const TETHER_LINKED: readonly RiftKitLayer[] = [
  'tether-beam',
  'tether-ends',
  'tether-shackle',
  'tether-sparks',
];
const TETHER_END: readonly RiftKitLayer[] = ['tether-beam', 'tether-sparks'];
const UNDERTOW_CAST: readonly RiftKitLayer[] = ['undertow-danger', 'undertow-vortex'];
const UNDERTOW_PULL: readonly RiftKitLayer[] = [
  'undertow-danger',
  'undertow-vortex',
  'undertow-flow',
  'undertow-spray',
];
const UNDERTOW_WAVE: readonly RiftKitLayer[] = ['undertow-wave', 'undertow-spray'];
const CORRUPTION_MARKED: readonly RiftKitLayer[] = ['corruption-mark', 'corruption-tendrils'];
const CORRUPTION_PURIFYING: readonly RiftKitLayer[] = [
  'corruption-mark',
  'corruption-purify',
  'corruption-tendrils',
];
const CORRUPTION_END: readonly RiftKitLayer[] = ['corruption-burst'];
const POOL: readonly RiftKitLayer[] = ['pool-surface', 'pool-wisps'];
const TENTACLE_WARN: readonly RiftKitLayer[] = ['tentacle-telegraph'];
const TENTACLE_SLAM: readonly RiftKitLayer[] = ['tentacle-body', 'tentacle-impact'];
const TENTACLE_STAND: readonly RiftKitLayer[] = ['tentacle-body'];
const TENTACLE_LASH_WARN: readonly RiftKitLayer[] = ['tentacle-telegraph', 'tentacle-body'];
const SKY_WARN: readonly RiftKitLayer[] = ['sky-telegraph', 'sky-charge'];
const SKY_BOLT: readonly RiftKitLayer[] = ['sky-bolt', 'sky-impact'];
const PILLARS: readonly RiftKitLayer[] = ['pillar-stone', 'pillar-dust'];
const PILLARS_RUBBLE: readonly RiftKitLayer[] = ['pillar-rubble', 'pillar-dust'];
const CHARGE_MARK: readonly RiftKitLayer[] = ['charge-lane', 'charge-mark'];
const CHARGE_RUSH: readonly RiftKitLayer[] = ['charge-lane', 'charge-trail'];
const CHARGE_DAZED: readonly RiftKitLayer[] = ['charge-daze', 'pillar-shatter'];
const CHARGE_RECOVER: readonly RiftKitLayer[] = ['charge-lane', 'charge-trail'];
const BLINK: readonly RiftKitLayer[] = ['blink-burst'];
const FISSURE_CRACK: readonly RiftKitLayer[] = ['fissure-crack', 'fissure-glow', 'fissure-shimmer'];
const FISSURE_ERUPT: readonly RiftKitLayer[] = ['fissure-erupt', 'fissure-embers'];
// The falling meteors themselves are the raid fire meteor (MageGroundFx, fed by
// riftKitCinderWarningsInto); the kit draws the shelter and the blast.
const CINDER_FALLING: readonly RiftKitLayer[] = ['cinder-shelter'];
const CINDER_BLAST: readonly RiftKitLayer[] = ['cinder-blast'];
const DUEL_REPEL: readonly RiftKitLayer[] = ['duel-ring', 'duel-repel'];
const DUEL_LIVE: readonly RiftKitLayer[] = ['duel-ring', 'duel-bars', 'duel-posts', 'duel-embers'];
const DUEL_RESULT: readonly RiftKitLayer[] = ['duel-ring', 'duel-bars', 'duel-result'];

// ---------------------------------------------------------------- timing

const clamp01 = (v: number): number => (v <= 0 ? 0 : v >= 1 ? 1 : v);

/** 0 at the phase start, 1 at its end (a zero total reads as done). */
export function riftKitProgress(remaining: number, total: number): number {
  if (!(total > 0)) return 1;
  return clamp01(1 - remaining / total);
}

/** Smoothstep 0..1. */
export function riftKitSmooth(t: number): number {
  const c = clamp01(t);
  return c * c * (3 - 2 * c);
}

// ---------------------------------------------------------------- Ixavor

/** Seconds between hops lighting up along a chain bolt. */
export const RIFT_KIT_CHAIN_HOP_DELAY = 0.08;

/** How much of hop `index` (0 = boss to first target) is lit at `elapsed`
 *  seconds into the bolt: 0 not yet, 1 fully drawn; fades over the tail. */
export function riftKitChainHopAlpha(elapsed: number, index: number, total: number): number {
  const start = index * RIFT_KIT_CHAIN_HOP_DELAY;
  if (elapsed < start) return 0;
  const grow = clamp01((elapsed - start) / 0.05);
  const fade = clamp01((total - elapsed) / Math.max(0.05, total * 0.45));
  return grow * fade;
}

/** The tether's escalation as its timer runs out: 0 calm, 1 about to blow. */
export function riftKitTetherIntensity(remaining: number, total: number): number {
  return riftKitSmooth(riftKitProgress(remaining, total));
}

/** Arc re-roll rate (Hz): the beam crackles faster as it heats up. */
export function riftKitTetherJitterHz(intensity: number, calm: boolean): number {
  if (calm) return 3;
  return 12 + intensity * 28;
}

/** 0..1 how close the pair is to the break distance (1 = far enough). */
export function riftKitTetherStretch(distance: number, breakDistance: number): number {
  if (!(breakDistance > 0)) return 0;
  return clamp01(distance / breakDistance);
}

/** A jagged lightning trunk from a to b written into `out` (xyz triples,
 *  endpoints exact). The Buried Hoard orbital lightning's stable trunk
 *  (orbitalBoltPoints) is the base; its fixed 0.18 yd wobble is rescaled to
 *  `amplitude` under a sine envelope so a long hop still reads as a bolt. */
export function riftKitBoltPointsInto(
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  seed: number,
  bucket: number,
  amplitude: number,
  out: Float32Array,
): Float32Array {
  orbitalBoltPoints(ax, ay, az, bx, by, bz, seed, bucket, out);
  const count = out.length / 3;
  const k = amplitude / 0.18;
  for (let i = 1; i < count - 1; i++) {
    const t = i / (count - 1);
    const env = Math.sin(t * Math.PI) * k;
    const o = i * 3;
    out[o] = ax + (bx - ax) * t + (out[o] - (ax + (bx - ax) * t)) * env;
    out[o + 1] = ay + (by - ay) * t + (out[o + 1] - (ay + (by - ay) * t)) * env;
    out[o + 2] = az + (bz - az) * t + (out[o + 2] - (az + (bz - az) * t)) * env;
  }
  return out;
}

/** A stable re-roll bucket for jittered arcs. */
export function riftKitJitterBucket(time: number, hz: number): number {
  return Math.floor(time * hz);
}

// ---------------------------------------------------------------- Krellun

/** Inward flow rings during the pull: ring `i` of `n` at this time, as a
 *  fraction of the knock radius (1 = outer edge, 0 = the centre). */
export function riftKitUndertowFlowFraction(i: number, n: number, time: number): number {
  const cycle = (time * 0.75 + i / n) % 1;
  return 1 - cycle;
}

export interface RiftKitWavePlan {
  /** The breaking wave's ring radius (yards). */
  radius: number;
  /** Crest height multiplier (0..1). */
  height: number;
  /** Overall opacity (fades over the tail). */
  alpha: number;
}

/** The breaker races from inside the danger zone out past the knock radius,
 *  rising fast then collapsing as it travels. */
export function riftKitUndertowWavePlanInto(
  out: RiftKitWavePlan,
  remaining: number,
  total: number,
  waveRadius: number,
  knockRadius: number,
): RiftKitWavePlan {
  const p = riftKitProgress(remaining, total);
  const travel = 1 - (1 - p) * (1 - p);
  out.radius = waveRadius * 0.35 + (knockRadius - waveRadius * 0.35) * travel;
  out.height = Math.sin(Math.min(1, p * 1.15) * Math.PI) ** 0.6;
  out.alpha = clamp01((1 - p) / 0.35);
  return out;
}

// ---------------------------------------------------------------- Durgan

/** Stamina fraction 0..1 (a missing pool reads full). */
export function riftKitStaminaFraction(stamina: number, maxStamina: number): number {
  if (!(maxStamina > 0)) return 1;
  return clamp01(stamina / maxStamina);
}

/** A camera-facing sprite bar fills from its LEFT edge: the fill sprite's
 *  `center.x` that keeps its left edge on the backing's left edge when the
 *  backing is centred on the anchor (fill width = fraction x backing width). */
export function riftKitBarFillCenterX(fraction: number): number {
  return 0.5 / Math.max(0.02, fraction);
}

export interface RiftKitDuelRingPlan {
  /** Boundary wall height multiplier (rises through the countdown). */
  wall: number;
  /** Rim brightness. */
  rim: number;
  /** 0 = gold, 1 = blood red (heats through the fight). */
  heat: number;
}

export function riftKitDuelRingPlanInto(
  out: RiftKitDuelRingPlan,
  phase: 'countdown' | 'fight' | 'result',
  remaining: number,
  total: number,
): RiftKitDuelRingPlan {
  const p = riftKitProgress(remaining, total);
  if (phase === 'countdown') {
    out.wall = riftKitSmooth(p);
    out.rim = 0.55 + 0.35 * p;
    out.heat = 0;
  } else if (phase === 'fight') {
    out.wall = 1;
    out.rim = 0.9;
    out.heat = p;
  } else {
    out.wall = 1 - riftKitSmooth(p);
    out.rim = 0.9 * (1 - p);
    out.heat = 1;
  }
  return out;
}

/** Rift Fury aura strength 0..1 from the S-rank stacks (20 = max). */
export function riftKitFuryStrength(stacks: number): number {
  if (!(stacks > 0)) return 0;
  return clamp01(0.25 + (stacks / 20) * 0.75);
}

// ---------------------------------------------------------------- shards

/** The cast id the reused raid meteor (MageGroundFx) reads as the void
 *  flavour: purple telegraph, purple crack glow and trail, no fire disc. */
export const RIFT_VOID_SHARD_CAST_ID = 'rift-kit-void-shard';
/** The school the landing burst detonates in. */
export const RIFT_VOID_SHARD_SCHOOL = 'shadow';
/** Warning-only lead before the shard appears in the sky. */
export const RIFT_VOID_SHARD_REVEAL_SEC = 0.5;
/** Yards above the impact the void shard appears: low enough that the whole
 *  fall reads inside the default third-person frame (the raid meteor's 45 yd
 *  starts far above the camera, so only its ground rings were ever seen). */
export const RIFT_VOID_SHARD_DROP_HEIGHT = 16;

export interface RiftVoidShardFall {
  /** The crystal is in the air (past the reveal lead, before the landing). */
  falling: boolean;
  /** Yards above the ground the crystal's centre sits. */
  height: number;
  /** 0 at release .. 1 at the landing (the eased drop's linear clock). */
  t: number;
}

/** The void shard's fall at this moment of its 'falling' phase: the same
 *  ease-in drop MageGroundFx gives its body (eased = t squared), from
 *  RIFT_VOID_SHARD_DROP_HEIGHT, after the same reveal lead
 *  riftKitShardWarningsInto hands it, so the kit's crystal glow rides the
 *  meteor body exactly. */
export function riftVoidShardFallInto(
  out: RiftVoidShardFall,
  remaining: number,
  total: number,
): RiftVoidShardFall {
  const duration = Math.max(0.3, total);
  const lead = Math.min(RIFT_VOID_SHARD_REVEAL_SEC, duration * 0.3);
  const elapsed = duration - Math.min(duration, Math.max(0, remaining));
  const t = clamp01((elapsed - lead) / Math.max(0.05, duration - lead));
  out.falling = elapsed >= lead && t < 1;
  out.t = t;
  out.height = RIFT_VOID_SHARD_DROP_HEIGHT * (1 - t * t) + 1.12;
  return out;
}

/** Structural twin of mage_ground_fx's MeteorWarningState (no Three import). */
export interface RiftKitShardWarning {
  id: string;
  x: number;
  z: number;
  radius: number;
  duration: number;
  remaining: number;
  warningLead: number;
}

/** True for the void shard cast id. */
export function isRiftVoidShard(ability: string | undefined): boolean {
  return ability === RIFT_VOID_SHARD_CAST_ID;
}

/** Pooled storage for the shard rows: `pool` keeps every row ever built
 *  (never truncated), `live` is the reused array MageGroundFx reads. */
export interface RiftKitShardRowPool {
  readonly pool: (RiftKitShardWarning & { key: number })[];
  readonly live: RiftKitShardWarning[];
}

export function createRiftKitShardRowPool(): RiftKitShardRowPool {
  return { pool: [], live: [] };
}

/** One meteor warning row per live void shard, written into `rows`' pooled
 *  objects and returned as its reused `live` array. A shard in its 'impact'
 *  phase keeps its row at zero remaining, so the meteor lands on the very
 *  next frame even if the falling row was last read a tick early. The row id
 *  string is rebuilt only when a slot starts serving a different shard, so
 *  the steady state allocates nothing. */
export function riftKitShardWarningsInto(
  rows: RiftKitShardRowPool,
  view: RiftBossKitView | null,
): readonly RiftKitShardWarning[] {
  const { pool, live } = rows;
  let n = 0;
  if (view) {
    for (const effect of view.effects) {
      if (effect.kind !== 'shard') continue;
      let row = pool[n];
      if (!row) {
        row = { id: '', key: -1, x: 0, z: 0, radius: 0, duration: 0, remaining: 0, warningLead: 0 };
        pool.push(row);
      }
      const key = riftKitEffectKey(view.instanceId, effect.id);
      if (row.key !== key) {
        row.key = key;
        row.id = `rift-void-shard:${view.instanceId}:${effect.id}`;
      }
      const duration = effect.phase === 'falling' ? Math.max(0.3, effect.total) : 2.2;
      row.x = effect.x;
      row.z = effect.z;
      row.radius = effect.radius;
      row.duration = duration;
      row.remaining = effect.phase === 'falling' ? Math.min(duration, effect.remaining) : 0;
      row.warningLead = Math.min(RIFT_VOID_SHARD_REVEAL_SEC, duration * 0.3);
      live[n] = row;
      n++;
    }
  }
  if (live.length !== n) live.length = n;
  return live;
}

// ---------------------------------------------------------------- edges

/** The per-fight key stride: effect ids restart per fight and stay far below it.
 *  A power of two, so the key is exact in a double for any realistic instance id. */
export const RIFT_KIT_EFFECT_KEY_STRIDE = 2 ** 17;

/** A stable key for one effect of one kit fight (ids restart per fight). */
export function riftKitEffectKey(instanceId: number, effectId: number): number {
  return instanceId * RIFT_KIT_EFFECT_KEY_STRIDE + effectId;
}

/** How long a landed Cinder Hail meteor keeps its row (at zero remaining) so
 *  the meteor lands even when the landing frame was read a tick late. */
export const RIFT_CINDER_LANDED_HOLD_SEC = 0.6;

/** One meteor warning row per Cinder Hail meteor whose telegraph has begun
 *  (Mavrok, rift_boss_kit/ember_rain.ts): the raid fire meteor, the Ignivar
 *  look (no cast id, so MageGroundFx draws its own fire flavour and ground
 *  fire). Elapsed is the call's own (total - remaining), so the online
 *  mirror's countdown drives it too. Pooled like the shard rows. */
export function riftKitCinderWarningsInto(
  rows: RiftKitShardRowPool,
  view: RiftBossKitView | null,
): readonly RiftKitShardWarning[] {
  const { pool, live } = rows;
  let n = 0;
  if (view) {
    for (const effect of view.effects) {
      if (effect.kind !== 'emberRain' || effect.phase !== 'falling') continue;
      const elapsed = Math.max(0, effect.total - effect.remaining);
      for (const m of effect.meteors) {
        const start = m.at - m.fall;
        if (elapsed < start || elapsed > m.at + RIFT_CINDER_LANDED_HOLD_SEC) continue;
        let row = pool[n];
        if (!row) {
          row = {
            id: '',
            key: -1,
            x: 0,
            z: 0,
            radius: 0,
            duration: 0,
            remaining: 0,
            warningLead: 0,
          };
          pool.push(row);
        }
        const key = riftKitEffectKey(view.instanceId, effect.id) * 32 + m.id;
        if (row.key !== key) {
          row.key = key;
          row.id = `rift-cinder-hail:${view.instanceId}:${effect.id}:${m.id}`;
        }
        row.x = m.x;
        row.z = m.z;
        row.radius = m.radius;
        row.duration = Math.max(0.3, m.fall);
        row.remaining = m.landed ? 0 : Math.max(0, Math.min(row.duration, m.at - elapsed));
        row.warningLead = Math.min(0.5, row.duration * 0.3);
        live[n] = row;
        n++;
      }
    }
  }
  if (live.length !== n) live.length = n;
  return live;
}
