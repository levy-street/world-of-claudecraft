// /dev riftboss: drop straight onto a ranked rift's boss floor facing one of
// the kit bosses (rift/rift_boss_kit/), for playtests and screenshots
// (ALLOW_DEV_COMMANDS only: reached through handleDevChat's devCommands gate).
//
//   /dev riftboss <tholaris|ixavor|krellun|durgan|kaelvyr|zhyra|ossenth|mavrok> [C|B|A|S]
//
// The boss may also be named by its template kind (arcane, storm, tide,
// brute, frost, venom, necro, ember). Rank defaults to B (both mechanics, normal tempo). It searches the
// procedural seeds for one whose FINAL floor rolls that boss at the rank's
// level, enters it, and descends floor by floor (the party comes along, like
// a normal descent). Everything after that is the real run.

import { RIFT_KIT_BOSSES, type RiftKitBoss } from '../content/rift/rift_boss_kit_tuning';
import { RIFT_RANK_BASE_LEVEL } from '../rift/ranks';
import { generateRiftFloor, isSetPieceSeed, riftFloorCount } from '../rift/rift_gen';
import { descendRift, enterRift, riftInstanceAtPos } from '../rift/runs';
import type { SimContext } from '../sim_context';
import type { RiftTier } from '../types';

const NAMES: Record<string, RiftKitBoss> = {
  tholaris: 'arcane',
  arcane: 'arcane',
  ixavor: 'storm',
  storm: 'storm',
  krellun: 'tide',
  tide: 'tide',
  durgan: 'brute',
  brute: 'brute',
  kaelvyr: 'frost',
  frost: 'frost',
  zhyra: 'venom',
  venom: 'venom',
  ossenth: 'necro',
  necro: 'necro',
  mavrok: 'ember',
  ember: 'ember',
};

/** The template id behind a kit boss kind. */
function templateFor(kind: RiftKitBoss): string {
  const id = Object.keys(RIFT_KIT_BOSSES).find(
    (k) => RIFT_KIT_BOSSES[k as keyof typeof RIFT_KIT_BOSSES] === kind,
  );
  return id ?? '';
}

/** A procedural seed whose final floor rolls `templateId` at `baseLevel`. */
export function seedForRiftKitBoss(templateId: string, baseLevel: number, from = 1): number | null {
  for (let s = from; s < from + 4000; s++) {
    if (isSetPieceSeed(s)) continue;
    const last = riftFloorCount(s) - 1;
    const boss = generateRiftFloor(s, baseLevel, last).spawns.find((sp) => sp.boss);
    if (boss?.templateId === templateId) return s;
  }
  return null;
}

export function handleRiftBossKitDevChat(ctx: SimContext, raw: string, pid: number): boolean {
  const m = /^\/(?:dev\s+riftboss|devriftboss)\s+([a-z]+)(?:\s+([CBAScbas]))?\s*$/i.exec(raw);
  if (!m) return false;
  const kind = NAMES[m[1].toLowerCase()];
  if (!kind) {
    ctx.error(
      pid,
      '[dev] Usage: /dev riftboss <tholaris|ixavor|krellun|durgan|kaelvyr|zhyra|ossenth|mavrok> [C|B|A|S]',
    );
    return true;
  }
  const tier = (m[2]?.toUpperCase() ?? 'B') as RiftTier;
  const baseLevel = RIFT_RANK_BASE_LEVEL[tier];
  const templateId = templateFor(kind);
  const seed = seedForRiftKitBoss(templateId, baseLevel, ctx.rng.int(1, 50_000));
  if (seed === null) {
    ctx.error(pid, '[dev] Found no seed for that boss. Try again.');
    return true;
  }
  const e = ctx.entities.get(pid);
  if (!e) return true;
  enterRift(ctx, seed, baseLevel, pid);
  for (let guard = 0; guard < 12; guard++) {
    const inst = riftInstanceAtPos(ctx, e.pos);
    if (!inst || inst.floorIndex >= inst.floorCount - 1) break;
    inst.descentOpen = true;
    descendRift(ctx, pid);
  }
  ctx.emit({
    type: 'log',
    text: `[dev] ${tier}-rank rift, boss floor (${templateId}, seed ${seed}, L${baseLevel}).`,
    color: '#b9f',
    pid,
  });
  return true;
}
