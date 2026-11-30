// /dev heart: playtest helpers for the Smith's Heart raid
// (ALLOW_DEV_COMMANDS only: handleDevChat is reached through the
// ctx.devCommands gate like every /dev branch, and the raid's own door is
// dev-only too, encounters/smith_heart/entry.ts).
//
//   /dev heart                       this help line
//   /dev heart enter [normal|heroic] step in at the Cleft through the real
//                                    claim path: a named tier (the leader's)
//                                    gives up a live run of the other tier and
//                                    claims a fresh one (heroic plays the
//                                    Heroic trash, the per-boss Heroic lock and
//                                    the finale pay); bare, the party's live
//                                    run, else a fresh Normal one
//   /dev heart feat <council|breath|quench|heat|final|all> <grant|reset>
//                                    the encounter feats and their rewards
//                                    (smith_heart_feat_dev.ts)
//   /dev heart tp <area|boss>        jump inside the run (enters first)
//   /dev heart kill <what>           kill a vein's fight (hammer: the whole
//                                    Hammer Council; breath, quench,
//                                    heat), the final boss (final), all four
//                                    guardians (guardians), one pack (pack h1
//                                    to h3, r1 to r4, b1 to b3, q1 to q3, f1
//                                    to f3), the Ring's four (ring), every pack
//                                    (trash), or all
//   /dev heart gates                 open every gate of this run
//   /dev heart portal                burst the heart seal crystal now (a forced
//                                    burst: the portal is open for this run
//                                    whatever the veins say)
//   /dev heart seal                  print the gating readout (mask, slabOpen,
//                                    sealLit, ringClear, ready, portalOpen,
//                                    burst, awake)
//   /dev heart arrival               replay the arrival scene: the heart goes
//                                    back to sleep a moment and wakes again
//                                    (with a living player in the Heart)
//   /dev heart final quarter <breath|quench|hammer|heat|ring>
//                                    move the final boss (and its home) into
//                                    the middle of that quarter of the Anvil
//                                    of the World, or onto the central ring's
//                                    centre (ring also pulls it onto you: the
//                                    final phase's look is a fight's); the
//                                    quarter it stands in wakes (phase 2K)
//   /dev heart final [what]          the Masterless Strength (enters first):
//                                    its readout, pull, reset, death (the
//                                    death scene replayed on it), normal,
//                                    heroic or mythic, fill [vein|all] [pct],
//                                    burst, shock, root, unroot, or one
//                                    ability now (fist, whirl, embers,
//                                    freeze, cold <n>, ice, wind [deg], bolt,
//                                    drawn, orbs, tremor, anvil, shell);
//                                    sim/dev/smith_heart_final_dev.ts
//   /dev heart reset                 free the run and claim a fresh one
//   /dev heart council               the Hammer Council's readout
//   /dev heart council <what>        pull (both onto you), reset (whole
//                                    again, the five columns too), intro
//                                    (reset and asleep again: the quarry's
//                                    entrance replays as the raid comes
//                                    down), heroic
//                                    [on|off] or mythic [on|off] (this run's
//                                    council; one tier at a time), energy <n>,
//                                    hp guardian|singer|both <pct> (set the
//                                    health, to try Grieving Fury's window),
//                                    wrath, weight, rush, wake, rock, bolt,
//                                    song, resonance [n] (force one mechanic
//                                    now), soul guardian|singer (that
//                                    member's soul takes a pillar now),
//                                    soulpip <n> (leave every soul pillar at
//                                    n pips; 0 bursts them), death
//                                    [guardian|singer] (their death scenes
//                                    replayed on the living bodies:
//                                    sim/dev/smith_heart_death_dev.ts)
//   /dev heart kill guardian|singer|council
//                                    one council member (to test each kill
//                                    order) or both (= hammer)
//   /dev heart loot [boss]           a dev purse on the dead guardians'
//                                    corpses (the loot coffer and the corpse
//                                    loot, before the drops are wired:
//                                    smith_heart_loot_dev.ts)
//   /dev heart breath                the Guardian of the Breath's readout
//   /dev heart breath <what>         pull (onto the Cornice and pull it),
//                                    reset (whole again, the wind still),
//                                    death (its death scene replayed on the
//                                    living body:
//                                    sim/dev/smith_heart_death_dev.ts),
//                                    intro (reset and gathered into the still
//                                    air again: its entrance replays as the
//                                    raid climbs onto the Cornice), heroic [on|off] or mythic [on|off] (this
//                                    run's fight), phase2 (the storm breaks
//                                    now), blow [deg|n|ne|e|se|s|sw|w|nw],
//                                    calm, circle (Thessaly's), inhale (or roar),
//                                    isles (the Islands of the Wind at half health),
//                                    ride [0|1] and home (ride the gale now),
//                                    killisle, bulwark (break it), windworn off,
//                                    chain,
//                                    eye, conductor, tornado, gust [deg] (a
//                                    phase-2 gust; in the Wind half it plays,
//                                    then the blows resume); our names work too: fork,
//                                    cradle, drawn, gale
//   /dev heart quench                the Guardian of the Quench's readout
//   /dev heart quench <what>         pull (onto the Frozen Lake and pull it),
//                                    reset (whole again, the lake whole),
//                                    death (her death scene replayed on her
//                                    living body:
//                                    sim/dev/smith_heart_death_dev.ts),
//                                    intro (reset and under the ice again:
//                                    her entrance replays as the raid steps
//                                    onto the lake), heroic [on|off] or mythic [on|off] (this
//                                    run's fight), phase2 (the other blades
//                                    wake now, the guardian at half), blades
//                                    (all four awake at once, no bar), cold <n>
//                                    (set my cold bar), burst (freeze me
//                                    solid now), splash (my ice shatters
//                                    now), chain [n] (the others to n cold,
//                                    then I freeze), immune (a Cold Coffin's
//                                    stasis on me: the cold still bites),
//                                    huddle (the others gather round me),
//                                    hole (open a hole under me),
//                                    crack (crack the ice under me), breath
//                                    (Quenching Breath now), slash (a round of
//                                    slashes now), flurry (The Blades Hunt now)
//   /dev heart heat                  the Guardian of the Heat's readout
//   /dev heart heat <what>           pull (onto the Hearth's shore and pull
//                                    it), reset (whole again in its
//                                    wellspring, the Hearth calm), intro
//                                    (reset and cold again: its entrance
//                                    replays as the raid comes near), heroic
//                                    [on|off] or mythic [on|off] (this run's
//                                    fight), phase <1-3> (jump to a phase),
//                                    intermission (it sinks and the Hearth
//                                    overflows now), fist (Basalt Fist where
//                                    I stand), flare (Hearth Flare now),
//                                    seeds (Hearthseeds fall), zones (a
//                                    Wakefire run), ember (a Rolling Cinder
//                                    falls), coal (Live Coals now, any
//                                    tier), death (its death scene replayed
//                                    on the living body:
//                                    sim/dev/smith_heart_death_dev.ts)
//
// Areas: cleft, gallery, pit (or hammer), balcony, ring, ringse, ringsw,
// breath, bridge, cornice (or breathboss), quench, ice, lake (or quenchboss),
// heat, forge, anvil (or heatboss), heart or portal (the Seal Dais, beside
// the portal), heartroom or final (the Heart's Arrival Terrace, outside the
// final boss's reach). Each guardian's name lands beside it, on its floor.
// Kills credit through handleDeath, so the gates, the seal and the portal
// follow on the next tick.

import {
  SMITH_HEART_COUNCIL_PACK,
  SMITH_HEART_DUNGEON,
  SMITH_HEART_FINAL_BOSS,
  SMITH_HEART_GUARDIANS,
  SMITH_HEART_PACKS,
} from '../content/smith_heart';
import { HEARTH_WELL, SMITH_HEART_ANCHORS } from '../content/smith_heart_layout';
import { DUNGEONS, instanceOrigin } from '../data';
import {
  breathDevTrigger,
  breathGuardian,
  breathReadout,
  burstSmithHeartSeal,
  COUNCIL_TEMPLATE_IDS,
  councilBodies,
  councilDevTrigger,
  councilReadout,
  councilState,
  heatDevTrigger,
  heatGuardian,
  heatReadout,
  quenchDevTrigger,
  quenchGuardian,
  quenchReadout,
  replaySmithHeartArrivalForDev,
  SMITH_HEART_AWAKE_BIT,
  sealCrystalBurst,
  smithHeartProgress,
  smithHeartSealMaskOf,
  spendBreathIntro,
  spendCouncilIntro,
  spendHeatIntro,
  spendQuenchIntro,
} from '../encounters/smith_heart';
import { HEAT_LIP_WALL } from '../encounters/smith_heart/heat_ids';
import { setTierHealthDevScale } from '../encounters/smith_heart/tier_health';
import { setDungeonGatesDevOpen } from '../instances/dungeon_gates';
import {
  enterDungeon,
  freeInstance,
  instanceClaimContains,
  leaveDungeon,
} from '../instances/dungeons';
import { instanceHalfWidthOf } from '../instances/instance_footprint';
import type { InstanceSlot } from '../sim';
import type { SimContext } from '../sim_context';
import { revivePlayerAt } from '../spirit';
import { displacePlayerForDev } from './dev_displace';
import {
  breathDeathReplayForDev,
  councilDeathReplayForDev,
  heatDeathReplayForDev,
  quenchDeathReplayForDev,
} from './smith_heart_death_dev';
import { smithHeartFeatDev } from './smith_heart_feat_dev';
import { replayFinalDeathForDev, smithHeartFinalDevTrigger } from './smith_heart_final_dev';
import { seedSmithHeartDevLoot, smithHeartLootTargets } from './smith_heart_loot_dev';

const A = SMITH_HEART_ANCHORS;

/** `/dev heart tp` targets (instance-local). Boss aliases share the anchor
 *  that stands beside the boss on its floor. */
export const SMITH_HEART_DEV_AREAS: Readonly<Record<string, { x: number; z: number }>> = {
  cleft: A.cleft,
  gallery: A.gallery,
  pit: A.pit,
  hammer: A.pit,
  balcony: A.balcony,
  ring: A.ring,
  ringse: A.ringSouthEast,
  ringsw: A.ringSouthWest,
  breath: A.breath,
  bridge: A.bridge,
  cornice: A.cornice,
  breathboss: A.cornice,
  quench: A.quench,
  ice: A.ice,
  lake: A.lake,
  quenchboss: A.lake,
  heat: A.heat,
  forge: A.forge,
  anvil: A.anvil,
  heatboss: A.anvil,
  heart: A.portal,
  portal: A.portal,
  heartroom: A.heartRoom,
  final: A.heartRoom,
};

/** `/dev heart kill` boss names to template ids. */
const BOSS_ALIASES: Readonly<Record<string, string>> = {
  ...SMITH_HEART_GUARDIANS,
  guardian: SMITH_HEART_GUARDIANS.hammer,
  singer: 'heart_seam_singer',
  final: SMITH_HEART_FINAL_BOSS,
};

/** The four vein fights' bodies: the Hammer's is the whole council. */
const GUARDIAN_IDS: ReadonlySet<string> = new Set([
  ...Object.values(SMITH_HEART_GUARDIANS),
  ...COUNCIL_TEMPLATE_IDS,
]);
const COUNCIL_IDS: ReadonlySet<string> = new Set(COUNCIL_TEMPLATE_IDS);

const HELP =
  '[dev] /dev heart enter [normal|heroic] | feat <council|breath|quench|heat|final|all> <grant|reset> | tp <cleft|gallery|pit|hammer|balcony|ring|ringse|ringsw|breath|bridge|cornice|breathboss|quench|ice|lake|quenchboss|heat|forge|anvil|heatboss|heart|portal|heartroom|final> | kill <hammer|guardian|singer|council|breath|quench|heat|final|guardians|ring|pack <id>|trash|all> | loot [boss] | gates | portal | seal | pool <k> | arrival | cinematic | final [pull|reset|death|normal|heroic|mythic|quarter <breath|quench|hammer|heat|ring>|fill [vein|all] [pct]|burst|shock|fist|whirl|devils|embers|freeze|cold <n>|ice|wind [deg]|bolt|drawn|orbs|tremor|anvil|shell|strike [n]|fusion <steam|magma|firestorm|hail|avalanche|spires> [now]|opposites] | regroup [area] | reset | council [pull|reset|intro|death [guardian|singer]|heroic [on|off]|mythic [on|off]|energy <n>|hp <guardian|singer|both> <pct>|wrath|weight|rush|wake|rock|bolt|song|resonance [n]|soul <guardian|singer>|soulpip <n>] | breath [pull|reset|intro|death|heroic [on|off]|mythic [on|off]|phase2|blow [deg|n|e|s|w]|calm|circle|inhale|roar|sky|chain|eye|conductor|tornado|gust [deg]|isles [0|1]|ride [0|1]|home|killisle|bulwark|windworn|heart [2|portal a|b|c|d|carry|burst]] | quench [pull|reset|intro|death|heroic [on|off]|mythic [on|off]|phase2|blades|cold <n>|burst|splash|chain [n]|immune|huddle|hole|crack|breath|slash|flurry] | heat [pull|reset|intro|death|heroic [on|off]|mythic [on|off]|phase <1-3>|intermission|fist|flare|seeds|zones|ember|coal|brand]';

/** Where `/dev heart breath pull` sets the player down: on the Cornice, a
 *  few strides west of the guardian. */
const BREATH_PULL_SPOT = { x: -14, z: 198 } as const;
/** Where `/dev heart quench pull` sets the player down: on the Frozen Lake,
 *  a few strides south of the guardian. */
const QUENCH_PULL_SPOT = { x: 198, z: -11 } as const;
/** Where `/dev heart heat pull` sets the player down: on the Hearth's shore,
 *  in front of the guardian's wellspring, just past its lip wall (a body
 *  never stands in it) and inside its reach (HEAT_BODY_R). */
export const HEAT_PULL_SPOT = { x: HEARTH_WELL.x + HEAT_LIP_WALL.outer + 1.2, z: 2 } as const;

function log(ctx: SimContext, pid: number, text: string): void {
  ctx.emit({ type: 'log', text, pid });
}

/** The live Smith's Heart claim whose slot holds the player, or null. Reads
 *  the raid's own claim half width (instances/instance_footprint.ts: the
 *  field runs past |x| 250, wider than the generic envelope). */
function claimFor(ctx: SimContext, pid: number): InstanceSlot | null {
  const e = ctx.entities.get(pid);
  if (!e) return null;
  const index = DUNGEONS[SMITH_HEART_DUNGEON].index;
  for (const inst of ctx.instances) {
    if (inst.dungeonId !== SMITH_HEART_DUNGEON) continue;
    if (inst.partyKey === null || inst.exitId === null) continue;
    const o = instanceOrigin(index, inst.slot);
    const half = instanceHalfWidthOf(SMITH_HEART_DUNGEON);
    if (Math.abs(e.pos.x - o.x) < half && Math.abs(e.pos.z - o.z) < 250) return inst;
  }
  return null;
}

function ensureInside(ctx: SimContext, pid: number): InstanceSlot | null {
  const inside = claimFor(ctx, pid);
  if (inside) return inside;
  if (!enterDungeon(ctx, SMITH_HEART_DUNGEON, pid, true)) return null;
  return claimFor(ctx, pid);
}

/** Kill the placements a `/dev heart kill` names. Returns how many fell, or
 *  -1 when `what` names nothing. */
export function killSmithHeartMatching(
  ctx: SimContext,
  pid: number,
  inst: InstanceSlot,
  named: string,
): number {
  let what = named;
  const packArg = /^pack\s+(\S+)$/.exec(what);
  const packId = packArg ? packArg[1] : null;
  // The Hammer's vein is its whole fight: `hammer` kills both.
  if (what === 'hammer') what = 'council';
  const boss = BOSS_ALIASES[what];
  const spawns = DUNGEONS[SMITH_HEART_DUNGEON].spawns;
  if (
    what !== 'all' &&
    what !== 'trash' &&
    what !== 'ring' &&
    what !== 'guardians' &&
    what !== 'council' &&
    boss === undefined &&
    (packId === null || !spawns.some((s) => s.packId === packId))
  ) {
    return -1;
  }
  const killer = ctx.entities.get(pid) ?? null;
  let killed = 0;
  spawns.forEach((spawn, i) => {
    const hit =
      what === 'all' ||
      (what === 'trash' &&
        spawn.packId !== undefined &&
        spawn.packId !== SMITH_HEART_COUNCIL_PACK) ||
      (what === 'ring' && SMITH_HEART_PACKS.ring.includes(spawn.packId ?? '')) ||
      (what === 'guardians' && GUARDIAN_IDS.has(spawn.mobId)) ||
      (what === 'council' && COUNCIL_IDS.has(spawn.mobId)) ||
      (boss !== undefined && spawn.mobId === boss) ||
      (packId !== null && spawn.packId === packId);
    if (!hit) return;
    const mob = ctx.entities.get(inst.mobIds[i]);
    if (!mob || mob.dead) return;
    ctx.handleDeath(mob, killer);
    killed++;
  });
  return killed;
}

/** Is this claim's heart awake (its seal markers carry the arrival)? */
function heartAwake(ctx: SimContext, inst: InstanceSlot): boolean {
  for (const id of inst.objectIds) {
    const e = ctx.entities.get(id);
    const m = e ? smithHeartSealMaskOf(e.templateId) : null;
    if (m !== null) return (m & SMITH_HEART_AWAKE_BIT) !== 0;
  }
  return false;
}

/** The `/dev heart seal` readout line for one claim. */
export function smithHeartSealReadout(ctx: SimContext, inst: InstanceSlot): string {
  const p = smithHeartProgress(ctx, inst);
  return `[dev] Heart seal: mask ${p.mask}, slabOpen ${p.slabOpen}, sealLit ${p.sealLit}, ringClear ${p.ringClear}, ready ${p.ready}, portalOpen ${p.portalOpen}, burst ${sealCrystalBurst(ctx, inst)}, awake ${heartAwake(ctx, inst)}.`;
}

/** Handles `/dev heart ...`; returns false for any other line. */
export function handleSmithHeartDevChat(ctx: SimContext, raw: string, pid: number): boolean {
  const m = /^\/dev\s+heart(?:\s+(\S+))?(?:\s+(.*?))?\s*$/i.exec(raw);
  if (!m) return false;
  const verb = (m[1] ?? '').toLowerCase();
  const arg = (m[2] ?? '').toLowerCase().replace(/\s+/g, ' ');
  if (verb === 'feat') {
    smithHeartFeatDev(ctx, arg, pid);
    return true;
  }
  if (verb === 'enter') {
    // Either tier the raid claims in play (Heroic since the parity pass:
    // SELF_TUNED_HEROIC_DUNGEON_IDS). The claim is the real one (the
    // selection, then enterDungeon), so a Heroic run carries the Heroic trash,
    // the per-boss Heroic lock and the finale pay. A named tier from the
    // party's leader (or a lone player) gives up a live run of the other tier
    // first (the reset verb's path); a bare `enter`, or a member's, joins the
    // party's live run whatever its tier (the bot raid's members enter after
    // their leader), and claims Normal when there is none.
    const tier = arg === '' ? null : arg === 'normal' || arg === 'heroic' ? arg : undefined;
    if (tier === undefined) {
      ctx.error(pid, HELP);
      return true;
    }
    const party = ctx.partyOf(pid);
    const leads = !party || party.leader === pid;
    const key = ctx.instanceKeyFor(pid);
    const held = ctx.instances.find(
      (i) => i.dungeonId === SMITH_HEART_DUNGEON && i.partyKey === key,
    );
    if (tier !== null && leads && held && held.difficulty !== tier) {
      // freeInstance moves nobody: with anyone else inside, giving the run up
      // would strand them in a dropped claim, so the swap waits for them.
      for (const meta of ctx.players.values()) {
        const e = ctx.entities.get(meta.entityId);
        if (meta.entityId !== pid && e && instanceClaimContains(held, e.pos)) {
          ctx.error(pid, "[dev] Someone is still inside the Smith's Heart run; it stays.");
          return true;
        }
      }
      if (claimFor(ctx, pid) === held) leaveDungeon(ctx, pid);
      freeInstance(ctx, held);
    }
    const kept = tier === null || !leads ? held : undefined;
    if (!kept && leads) ctx.setDungeonDifficulty(tier ?? 'normal', pid);
    if (enterDungeon(ctx, SMITH_HEART_DUNGEON, pid, true)) {
      const claimed = claimFor(ctx, pid)?.difficulty ?? tier ?? 'normal';
      log(ctx, pid, `[dev] Entering the Smith's Heart (${claimed}).`);
    }
    return true;
  }
  if (verb === 'tp') {
    const area = SMITH_HEART_DEV_AREAS[arg];
    if (!area) {
      ctx.error(pid, HELP);
      return true;
    }
    const inst = ensureInside(ctx, pid);
    const e = ctx.entities.get(pid);
    if (!inst || !e) {
      ctx.error(pid, "[dev] Could not enter the Smith's Heart.");
      return true;
    }
    // groundPos reads the authored field's floor height for the instance.
    const o = instanceOrigin(DUNGEONS[SMITH_HEART_DUNGEON].index, inst.slot);
    displacePlayerForDev(ctx, e, o.x + area.x, o.z + area.z);
    log(ctx, pid, `[dev] Smith's Heart: ${arg}.`);
    return true;
  }
  if (verb === 'loot') {
    const targets = smithHeartLootTargets(arg);
    if (targets === undefined) {
      ctx.error(pid, HELP);
      return true;
    }
    const inst = ensureInside(ctx, pid);
    if (!inst) return true;
    const n = seedSmithHeartDevLoot(ctx, inst, targets);
    log(
      ctx,
      pid,
      n === 0
        ? "[dev] No dead Smith's Heart guardian to lay loot on (/dev heart kill <boss> first)."
        : `[dev] Laid dev loot on ${n} Smith's Heart guardian corpse${n === 1 ? '' : 's'}.`,
    );
    return true;
  }
  if (verb === 'kill') {
    const what = arg || 'all';
    const inst = ensureInside(ctx, pid);
    if (!inst) return true;
    const n = killSmithHeartMatching(ctx, pid, inst, what);
    if (n < 0) {
      ctx.error(pid, HELP);
      return true;
    }
    log(ctx, pid, `[dev] Killed ${n} Smith's Heart mob${n === 1 ? '' : 's'} (${what}).`);
    return true;
  }
  if (verb === 'pool') {
    // The bot raid's human-equivalent check: every boss pool (from the next
    // pull) and every add the encounters spawn (the final boss's Splinters,
    // the Heat's adds, the Breath's isle adds: from their next spawn) of this
    // run times k, until `/dev heart pool 1`.
    const k = Number(arg);
    const inst = ensureInside(ctx, pid);
    if (!inst) return true;
    if (!Number.isFinite(k) || k < 0.1 || k > 5) {
      ctx.error(pid, '[dev] /dev heart pool <0.1 to 5> (1 clears).');
      return true;
    }
    setTierHealthDevScale(inst, k);
    log(
      ctx,
      pid,
      `[dev] Smith's Heart pools of this run times ${k} (bosses from the next pull, adds from their next spawn).`,
    );
    return true;
  }
  if (verb === 'gates') {
    const inst = ensureInside(ctx, pid);
    if (!inst) return true;
    setDungeonGatesDevOpen(inst, true);
    log(ctx, pid, "[dev] Every Smith's Heart gate is open for this run.");
    return true;
  }
  if (verb === 'portal') {
    const inst = ensureInside(ctx, pid);
    if (!inst) return true;
    const burst = burstSmithHeartSeal(ctx, inst);
    log(
      ctx,
      pid,
      burst
        ? "[dev] The heart seal's portal is forced open for this run."
        : '[dev] The heart seal crystal has already burst: the portal is open for this run.',
    );
    return true;
  }
  if (verb === 'seal') {
    const inst = claimFor(ctx, pid);
    if (!inst) {
      ctx.error(pid, "[dev] Not inside a Smith's Heart run (/dev heart enter).");
      return true;
    }
    log(ctx, pid, smithHeartSealReadout(ctx, inst));
    return true;
  }
  if (verb === 'arrival') {
    const inst = claimFor(ctx, pid);
    if (!inst) {
      ctx.error(pid, "[dev] Not inside a Smith's Heart run (/dev heart enter).");
      return true;
    }
    replaySmithHeartArrivalForDev(ctx, inst);
    log(ctx, pid, '[dev] The heart sleeps a moment; it wakes again with the raid in the Heart.');
    return true;
  }
  if (verb === 'cinematic') {
    // The Masterless Strength's death cinematic again (smith_heart_final_dev.ts).
    const inst = ensureInside(ctx, pid);
    if (inst) log(ctx, pid, `[dev] ${replayFinalDeathForDev(ctx, inst)}`);
    return true;
  }
  if (verb === 'final') {
    const inst = ensureInside(ctx, pid);
    if (!inst) return true;
    const reply = smithHeartFinalDevTrigger(ctx, inst, arg, pid);
    if (reply === null) {
      ctx.error(pid, HELP);
      return true;
    }
    log(ctx, pid, `[dev] ${reply}`);
    return true;
  }
  if (verb === 'council') {
    const inst = ensureInside(ctx, pid);
    if (!inst) return true;
    if (!arg) {
      log(ctx, pid, councilReadout(ctx, inst));
      return true;
    }
    const pullAll = (): number => {
      const me = ctx.entities.get(pid);
      const bodies = councilBodies(ctx, inst);
      if (!me || !bodies) return 0;
      // A dev pull skips the entrance (the encounter would hold them asleep).
      spendCouncilIntro(ctx, bodies);
      let n = 0;
      for (const b of [bodies.guardian, bodies.singer]) {
        if (b && !b.dead && ctx.aggroMob(b, me, false)) n++;
      }
      return n;
    };
    if (arg === 'pull') {
      log(ctx, pid, `[dev] The Hammer Council wakes (${pullAll()} pulled).`);
      return true;
    }
    // A mechanic forced on a council nobody has pulled pulls it first (an
    // unpulled council resets its fight on the next tick).
    const verbName = arg.split(' ')[0];
    const bodies = councilBodies(ctx, inst);
    // Its deaths replayed on the living bodies: presentation only, no pull.
    if (verbName === 'death') {
      const reply = bodies
        ? councilDeathReplayForDev(ctx, [bodies.guardian, bodies.singer], arg.split(' ')[1])
        : 'This run holds no council.';
      log(ctx, pid, `[dev] ${reply}`);
      return true;
    }
    if (
      verbName !== 'reset' &&
      verbName !== 'intro' &&
      verbName !== 'heroic' &&
      verbName !== 'mythic' &&
      bodies &&
      !councilState(bodies)
    )
      pullAll();
    const reply = councilDevTrigger(ctx, inst, arg);
    if (reply === null) {
      ctx.error(pid, HELP);
      return true;
    }
    log(ctx, pid, `[dev] ${reply}`);
    return true;
  }
  if (verb === 'breath') {
    const inst = ensureInside(ctx, pid);
    if (!inst) return true;
    if (!arg) {
      log(ctx, pid, breathReadout(ctx, inst));
      return true;
    }
    const me = ctx.entities.get(pid);
    const boss = breathGuardian(ctx, inst);
    const pull = (): boolean => {
      if (!me || !boss || boss.dead) return false;
      // A dev pull skips its entrance (the encounter would hold it gathered).
      spendBreathIntro(boss);
      return ctx.aggroMob(boss, me, false);
    };
    const verbName = arg.split(' ')[0];
    if (verbName === 'pull') {
      const o = instanceOrigin(DUNGEONS[SMITH_HEART_DUNGEON].index, inst.slot);
      if (me) displacePlayerForDev(ctx, me, o.x + BREATH_PULL_SPOT.x, o.z + BREATH_PULL_SPOT.z);
      log(
        ctx,
        pid,
        pull()
          ? '[dev] The Guardian of the Breath wakes on the Storm Cornice.'
          : '[dev] The Guardian of the Breath cannot be pulled (fallen, or not in this run).',
      );
      return true;
    }
    // Its death replayed on the living body: presentation only, no pull.
    if (verbName === 'death') {
      log(ctx, pid, `[dev] ${breathDeathReplayForDev(ctx, boss ?? null)}`);
      return true;
    }
    // A mechanic forced on a guardian nobody pulled pulls it first (an
    // unpulled guardian resets its fight on the next tick).
    if (
      verbName !== 'reset' &&
      verbName !== 'intro' &&
      verbName !== 'heroic' &&
      verbName !== 'mythic' &&
      boss &&
      !boss.dead &&
      !boss.inCombat
    )
      pull();
    const reply = breathDevTrigger(ctx, inst, arg, pid);
    if (reply === null) {
      ctx.error(pid, HELP);
      return true;
    }
    log(ctx, pid, `[dev] ${reply}`);
    return true;
  }
  if (verb === 'quench') {
    const inst = ensureInside(ctx, pid);
    if (!inst) return true;
    if (!arg) {
      log(ctx, pid, quenchReadout(ctx, inst, pid));
      return true;
    }
    const me = ctx.entities.get(pid);
    const boss = quenchGuardian(ctx, inst);
    const pull = (): boolean => {
      if (!me || !boss || boss.dead) return false;
      // A dev pull skips her entrance (the encounter would hold her frozen).
      spendQuenchIntro(ctx, boss);
      return ctx.aggroMob(boss, me, false);
    };
    const verbName = arg.split(' ')[0];
    if (verbName === 'pull') {
      const o = instanceOrigin(DUNGEONS[SMITH_HEART_DUNGEON].index, inst.slot);
      if (me) displacePlayerForDev(ctx, me, o.x + QUENCH_PULL_SPOT.x, o.z + QUENCH_PULL_SPOT.z);
      log(
        ctx,
        pid,
        pull()
          ? '[dev] The Guardian of the Quench wakes on the Frozen Lake.'
          : '[dev] The Guardian of the Quench cannot be pulled (fallen, or not in this run).',
      );
      return true;
    }
    // Her death replayed on her living body: presentation only, no pull.
    if (verbName === 'death') {
      log(ctx, pid, `[dev] ${quenchDeathReplayForDev(ctx, boss ?? null)}`);
      return true;
    }
    // A mechanic forced on a guardian nobody pulled pulls it first (an
    // unpulled guardian resets its fight on the next tick). A run setting
    // (the tier, Living Rime on or off) is no mechanic: it pulls nothing.
    // Tokenised as quenchDevTrigger reads it (anything past the switch ignored).
    const switchArg = arg.split(' ')[1];
    const runSetting = verbName === 'rime' && (switchArg === 'on' || switchArg === 'off');
    if (
      verbName !== 'reset' &&
      verbName !== 'intro' &&
      verbName !== 'heroic' &&
      verbName !== 'mythic' &&
      !runSetting &&
      boss &&
      !boss.dead &&
      !boss.inCombat
    )
      pull();
    const reply = quenchDevTrigger(ctx, inst, arg, pid);
    if (reply === null) {
      ctx.error(pid, HELP);
      return true;
    }
    log(ctx, pid, `[dev] ${reply}`);
    return true;
  }
  if (verb === 'heat') {
    const inst = ensureInside(ctx, pid);
    if (!inst) return true;
    if (!arg) {
      log(ctx, pid, heatReadout(ctx, inst, pid));
      return true;
    }
    const me = ctx.entities.get(pid);
    const boss = heatGuardian(ctx, inst);
    const pull = (): boolean => {
      if (!me || !boss || boss.dead) return false;
      // A dev pull skips its entrance (the encounter would hold it cold).
      spendHeatIntro(ctx, boss);
      return ctx.aggroMob(boss, me, false);
    };
    const verbName = arg.split(' ')[0];
    if (verbName === 'pull') {
      const o = instanceOrigin(DUNGEONS[SMITH_HEART_DUNGEON].index, inst.slot);
      if (me) displacePlayerForDev(ctx, me, o.x + HEAT_PULL_SPOT.x, o.z + HEAT_PULL_SPOT.z);
      log(
        ctx,
        pid,
        pull()
          ? '[dev] The Guardian of the Heat wakes in the Hearth.'
          : '[dev] The Guardian of the Heat cannot be pulled (fallen, or not in this run).',
      );
      return true;
    }
    // Its death replayed on the living body: presentation only, no pull.
    if (verbName === 'death') {
      log(ctx, pid, `[dev] ${heatDeathReplayForDev(ctx, boss ?? null)}`);
      return true;
    }
    // A mechanic forced on a guardian nobody pulled pulls it first (an
    // unpulled guardian resets its fight on the next tick).
    if (
      verbName !== 'reset' &&
      verbName !== 'intro' &&
      verbName !== 'heroic' &&
      verbName !== 'mythic' &&
      boss &&
      !boss.dead &&
      !boss.inCombat
    )
      pull();
    const reply = heatDevTrigger(ctx, inst, arg, pid);
    if (reply === null) {
      ctx.error(pid, HELP);
      return true;
    }
    log(ctx, pid, `[dev] ${reply}`);
    return true;
  }
  if (verb === 'regroup') {
    // The bot raid's quick restart (scripts/heart_raid.mjs REPEAT): every
    // member of the issuer's party, wherever it stands (dead, a ghost, in
    // another copy), brought back alive and whole to `arg`'s spot in the
    // issuer's run (or where it is). Dev-only, like every /dev verb.
    const area = arg ? SMITH_HEART_DEV_AREAS[arg] : undefined;
    if (arg && !area) {
      ctx.error(pid, HELP);
      return true;
    }
    const inst = ensureInside(ctx, pid);
    if (!inst) return true;
    const o = instanceOrigin(DUNGEONS[SMITH_HEART_DUNGEON].index, inst.slot);
    const members = ctx.partyOf(pid)?.members ?? [pid];
    let n = 0;
    for (const m of members) {
      const e = ctx.entities.get(m);
      if (!e) continue;
      if (e.dead || e.ghost) revivePlayerAt(ctx, m, e.pos, 1);
      // Outside the issuer's run (out in the world, or in a copy of its own):
      // into the party's run first.
      if (m !== pid && claimFor(ctx, m) !== inst) enterDungeon(ctx, SMITH_HEART_DUNGEON, m, true);
      if (area) displacePlayerForDev(ctx, e, o.x + area.x, o.z + area.z);
      e.hp = e.maxHp;
      e.resource = e.maxResource;
      n++;
    }
    log(ctx, pid, `[dev] Smith's Heart: ${n} regrouped${arg ? ` at ${arg}` : ''}.`);
    return true;
  }
  if (verb === 'reset') {
    const inst = claimFor(ctx, pid);
    if (inst) {
      leaveDungeon(ctx, pid);
      freeInstance(ctx, inst);
    }
    if (enterDungeon(ctx, SMITH_HEART_DUNGEON, pid, true))
      log(ctx, pid, "[dev] Smith's Heart reset: a fresh run.");
    return true;
  }
  ctx.error(pid, HELP);
  return true;
}
