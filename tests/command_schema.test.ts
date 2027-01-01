import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import { COMMAND_NAMES, type CommandName, DISPATCH_ONLY_COMMANDS } from '../src/world_api';

// W0b boundary gate: the command-schema lockstep invariant (00-SHARED-CONVENTIONS
// #2). Every command ClientWorld sends (`cmd:'X'` through the private cmd()
// helper, from src/net/online.ts or from a src/net sibling module that composes
// that sender, the online.ts extraction seam) MUST have a matching `case 'X':`
// in the server/game.ts dispatchMessage switch. This test pins the CURRENT contract by
// re-deriving both sets directly from source (not from the brief's numbers) and
// proving:
//   - the send-set is a SUBSET of the dispatch-set: zero send-only,
//   - dispatch-set \ send-set is exactly the verified dispatch-only
//     allowlist (DISPATCH_ONLY_COMMANDS),
//   - the send-set is disjoint from that allowlist,
//   - the shared COMMAND_NAMES table equals the scanned dispatch universe.
// A renamed or dropped wire token, an un-allowlisted server-only case, or a new
// client send with no server handler reddens this gate immediately. The shared
// table is append-only; never loosen this test to make it pass.

const repoRoot = fileURLToPath(new URL('..', import.meta.url));

// Verified counts on the current tree (re-derived below; never trust stale prose).
// Merged union: the Talent V2 row-selection surface (selectTalentRow supersedes the
// mage line's pickRowTalent) plus the mage line's empowered-cast release and pet
// Water Jet commands, on top of Season 1 Armory skin, ignore_add/ignore_remove,
// stow_weapon, Dungeon Finder, inv_move, the release's Card Duel minigame
// (card_queue_join/leave, play_card, card_forfeit), Professions 2.0's
// place_mobile_station, train_recipe, the three enchanting actions
// (disenchant_item, apply_enchant, salvage_item), unbind_item (the
// Maker's Bond unbind service), the Rift + mounts surface (rift and
// forge commands, learn_riding, mount selection), market_list_instance
// (the instance-payload market pipe), the commission order board
// (issue #1298: open/cancel/accept/deliver_commission_order), the
// profiler-only dev_profiler_invulnerable dispatch token, slot_tool_effect
// (attach a catalog effect to one gathering profession's tool, keyed per
// profession rather than per tool item because the live harvest path
// resolves a tier and never a tool), recharge_tool_effect (the acquisition
// craft), the guild_bank_* cluster (Guild Bank Phase 2) plus guild_bank_log
// (the activity log's on-demand READ request; its answer comes back on its own
// one-shot 'gbanklog' frame, not the snapshot), the battleground surface
// (bg_queue/bg_leave/bg_flag sends plus the dev-only bg_queue force start),
// stopAutoAttackOnTargetSwitch joining as a send + dispatch pair (issue #1358),
// the controlled Warlock pet's signature-skill command and autocast toggle
// (+2 send/dispatch from the class-overhauls integration), set_helm as a
// send + dispatch pair (the paperdoll helmet-visibility eye; helmHidden
// persists per character like weaponStowed), inv_sort as a send + dispatch
// pair (the one-shot bag clean-up; no payload, the sim re-derives the whole
// arrangement deterministically), and bg_respond as a send + dispatch pair
// (the release's battleground queue-pop confirmation).
// The Reliquary packet's nameplate border adds deed_set_border as a send +
// dispatch pair, the exact sibling of deed_set_title, and the release adds
// tabPrev as a send + dispatch pair (the backward half of the Tab target
// cycle, Shift+Tab by default; no payload, the sim walks the same ordered
// list in reverse) plus, at the v0.40.0 syncs, trade_close (the sibling of
// trade_cancel) and lock_item (the player item lock, issue 3042). Bank Storage
// adds the Materials Vault trio (vault_deposit, vault_withdraw,
// vault_buy_upgrade: the per-material material store beside the personal slot
// bank, appended at the end of COMMAND_NAMES because wire tokens are never
// reordered) plus vault_deposit_all, the batched server-side sweep (one
// command, one batched ledger write), each a send + dispatch pair.
// Bank Storage phase 07 adds the bag-socket trio (bank_unlock_socket,
// bank_socket_bag, bank_unsocket_bag), each a send + dispatch pair appended at
// the END of COMMAND_NAMES; the dispatch bodies live in server/bank_wire.ts
// behind the six-label bank case group, and bank_socket_bag reuses the
// equip_bag wire shape (`item` + optional `socket` + optional `slot`).
// NOTE (merge trap): both
// sides of every release sync bump these counts independently, and git has
// auto-merged identical numbers before while the real total was higher; the
// merged tree carries BOTH sides' pairs. Only the suite says what they really
// are, and the numbers below were set from a run, not from this narrative.
// Masterwrought phase 04 adds the extract_essence command (client-sent, so
// both counts move together); this merge composed it with deed_set_border,
// the exact silent-off-by-one the NOTE above warns about (both sides read
// 196/209 pre-merge, the merged tree carries both pairs). The v0.37.0 sync
// then repeated the same composition with the release's tabPrev pair: both
// sides read 197/210 pre-merge, and the merged tree carries both. The
// v0.38.0 sync repeated it a THIRD time with the release's lock_item pair
// (the issue #3042 player item lock; the IWorld member is setItemLocked but
// the wire token both surfaces carry is lock_item): both sides read 198/211
// pre-merge, and the merged tree carries both extract_essence and lock_item.
// The final v0.38.0 sync repeated it a FOURTH time with the release's market
// price-reference pair (marketSellPriceCheck on IWorld): both sides read
// 199/212 pre-merge, the constants auto-merged as identical, and the merged
// tree carries both pairs; the numbers below were re-set from a suite run.
// The farming absorb (masterwrought Phase 11d) composes a FIFTH time, at
// scale: farming's five client-sent pairs (plant_crop, harvest_crop,
// convert_husks from the growth phases, then the shared-feast place_feast +
// consume_feast) land beside extract_essence, so the merged universe is
// ours' 200/213 plus farming's five on each axis.

// The Phase 11k QA release sync composes a SIXTH time, and the trap held:
// both sides' constants differ, so this one CONFLICTED rather than
// auto-merging, and the numbers below were re-set from a suite run on the
// merged tree, never by adding the two sides' deltas on paper. They compose
// exactly: base 199/212, ours +6 (extract_essence plus farming's five),
// theirs +1 (the release's own pair), merged 206/219.
// The release side (v0.41.0): the New Eastbrook program then retires the
// Vale Cup minigame, removing its six vcup_* send + dispatch pairs
// (docs/design/eastbrook-revamp/master-plan.md); the Proving Shore tutorial
// added its now-retired ferry command pair on top, and the v0.40.0 sync merge
// brings the release side's one new pair with it, so the release read
// 199/212 on its own.
// The v0.41.0 sync composes a SEVENTH time, and again CONFLICTED: off the
// shared base 200/213, ours +6 (extract_essence plus farming's five), theirs
// -1 (six vcup_* pairs out, one now-retired ferry pair in), merged 205/218. The
// numbers below were re-set from a suite run on the merged tree, never by
// adding the two sides' deltas on paper.
// Masterwrought phase 12 (the Perfecting stage) adds the perfect_item command
// (client-sent, so both counts move together): 206/219, dispatch-only
// unchanged at 13. PREDICTED by the phase's contract before the token landed,
// then set from a suite run.
// Masterwrought phase 13 (the orange promotion) adds NO command: the optional
// legendary name rides the existing perfect_item frame as a new FIELD
// (parsePerfectItemName in server/perfect_item_ref.ts), so all three counts
// stay 206/219/13. Stated so the next sync does not misread the phase as a
// missing pair.
// The release side (v0.41.0 final): the Bank Storage branch adds the Materials
// Vault quartet (vault_deposit, vault_withdraw, vault_buy_upgrade,
// vault_deposit_all) plus the bag-socket trio (bank_unlock_socket,
// bank_socket_bag, bank_unsocket_bag), seven send + dispatch pairs, so the
// release also read 206/219 on its own.
// The final v0.41.0 sync composes an EIGHTH time, and the trap fired in its
// original form: both sides read 206/219 pre-merge, identical constants git
// would have auto-merged while the real totals are higher. Off the shared base
// 199/212, ours +7 (extract_essence, perfect_item, plus farming's five),
// theirs +7 (the vault quartet plus the bag-socket trio), merged 213/226,
// dispatch-only unchanged at 13. The numbers below were re-derived by
// replaying this suite's own scans over the three-way union of both sides'
// sources, never by trusting either side's constant.
// The release side (v0.41.0, the Crucible raid loot landing): the raid's
// Quartermaster sigil-redemption vendor adds its one crucible_buy send +
// dispatch pair, so the release read 207/220 on its own (its own narrative
// still spoke of the Vale Cup retirement and the now-retired ferry pair).
// The 2026-08-30 v0.41.0 sync composes a NINTH time and CONFLICTED (ours
// 213/226 against the release's 207/220): the merged tree carries both arms,
// ours' seven plus the release's one new pair, so the send and dispatch
// counts each move by one over the eighth composition; dispatch-only stays
// 13. Set from a suite run on the merged tree, never by arithmetic in the
// diff.
// Intentional Gathering PR3 adds the set_harvest_preference command (a
// client-sent, dispatched pair, so both counts move together by one);
// dispatch-only stays 13.
// Intentional Gathering PR3 adds a second command, inspectCorpseHarvest (the
// selected-corpse status query, also a client-sent + dispatched pair):
// 217/230, dispatch-only stays 13.
// Intentional Gathering PR4 adds three more client-sent + dispatched pairs
// (track_gathering_recipe, track_gathering_commission, clear_gathering_goal):
// 220/233, dispatch-only stays 13.
// Masterwrought Perfecting rank exchange adds swap_perfecting_ranks (one more
// client-sent + dispatched pair): 221/234, dispatch-only stays 13.
// The New Eastbrook program then retires the Vale Cup minigame, removing its
// six vcup_* send + dispatch pairs (docs/design/eastbrook-revamp/master-plan.md);
// the Proving Shore tutorial adds its one start_tutorial pair back on top, and
// the v0.40.0 sync merge brings the release side's one new pair with it: base
// 207/220/13 for this merge.
//
// RE-PINNED at this merge of release/v0.42.0 into feature/masterwrought.
// BOTH parent pins for the record: ours 221/234/13 (the professions-merge
// chain above), the release 207/221/14 (its own dispatch-only addition: one
// dispatch handler with no matching client send). Arithmetic reconciliation
// per axis (base + ours' delta + theirs' delta: send 207+14+0=221, dispatch
// 220+14+1=235, dispatch-only 13+0+1=14), NOT a suite run, which the NOTE
// above explicitly warns against trusting: confirm with
// `npx vitest run tests/command_schema.test.ts` before merge lands.
// +1 send / +1 dispatch for the Social window's Who tab (`who`: a structured
// realm roster answered by the `who` frame; the chat /who stays as it was).
// Market Sweep composes on top of it with `market_sweep_quote` and
// `market_sweep`, both client-sent and server-dispatched.
// RE-PINNED at the third release/v0.43.0 merge into feature/world-quests:
// the release's 225/239 plus the branch's eleven world-quest and vehicle
// commands, plus world_quest_reroll: 237/251/14. Plus the weekly emissary's
// pick and commendation (world_quest_weekly_choose, world_quest_weekly_commend):
// 239/253/14.
// +1 send / +1 dispatch for the Clue Scrolls tracker abandon
// (`clue_hunt_abandon`, sent by QuestWorldWireState.abandonClueHunt and
// routed through the delegated world-quest switch); on the quests
// integration branch (weekly + clue scrolls together): 240/254/14.
// +2 send / +2 dispatch for the Weekly Vault (weekly_reward_claim,
// weekly_reward_open; PR 4052) on the quests integration branch: 242/256/14.
// World PvP adds pvp_flag to both sets (sent by ClientWorld.setWorldPvpFlag,
// dispatched beside bg_flag), at the second release/v0.44.0 base merge: 243/257/14.
// The third release/v0.44.0 base merge adds the market buy orders (three
// commands) and guild custom ranks (guild_set_ranks): 247/261/14.
// The Mirefen world-boss branch adds the Shardpike trial's three commands (lance_brace,
// lance_thrust, lance_release), each a send plus a dispatch: 250/264/14 on its own.
// On the v0.45.0 integration: the membership integration's 252/266 plus those three
// commands = 255/269.
// + the five-dungeon rework (PR 4352) on the v0.45.0 integration: 256, 270.
// Buddy collection integration adds four sends and five dispatches: the retired
// buddy_cosmetic token is dispatch-only; buddy_rename is sent and dispatched.
// The Studio merge adds no command, so the v0.45.0 integration stays at 262/276.
// The tavern's seats add sit_seat (sent by ClientWorld.sitOnSeat, dispatched to
// Sim.sitOnSeat) on feature/walkable-tavern-aaa: 248/262/14 on its own. Merged with
// the v0.45.0 integration's 262/276: 263/277/14.
// Main commands plus Gourdlight Eve trick-or-treat.
// The guild bank bag sockets add three commands, each a send plus a dispatch.
// The guild level then sizes the guild bank, opens its sockets and grows its
// material vault, so guild_bank_buy_slots, guild_bank_unlock_socket and
// guild_vault_buy_rung are retired as SENDS: 276 sent. All three stay
// DISPATCHED as no-op tombstones (the wire is append-only and an older client
// may still send them): 293 dispatched, 17 dispatch-only.
const EXPECTED_SEND_COUNT = 276;
const EXPECTED_DISPATCH_COUNT = 293;
const EXPECTED_DISPATCH_ONLY_COUNT = 17;

// The chat sub-channel routing switch (server/game.ts `switch
// (session.rememberedChat.channel)`) is NOT a msg.cmd dispatch; its labels must
// never enter the command universe. Used to prove the dispatch scan is bounded.
const CHAT_CHANNEL_LABELS = [
  'guild',
  'officer',
  'whisper',
  'party',
  'general',
  'world',
  'lfg',
  'yell',
  'say',
] as const;

// Blank out comments while preserving the rest of the text, so a wire token named
// in a comment (or a `// case 'x'` example) can never be scanned as a real
// command. Mirrors the stripComments precedent in tests/architecture.test.ts.
function stripComments(src: string): string {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/(^|[^:])\/\/.*$/gm, '$1');
}

function readSource(relPath: string): string {
  return stripComments(readFileSync(join(repoRoot, relPath), 'utf8'));
}

// Distinct `cmd:'X'` literals ClientWorld sends. Commands are authored as object
// literals in online.ts and its wire-state bases; there is no dynamic cmd value.
function scanSendSet(src: string): Set<string> {
  const tokens = new Set<string>();
  for (const m of src.matchAll(/cmd:\s*'([^']+)'/g)) tokens.add(m[1]);
  return tokens;
}

// Every module under src/net (recursively): online.ts plus the sibling modules
// extracted from it that build a command payload for ClientWorld's cmd() seam
// (src/net/action_bar_upload.ts is the first). Scanning the directory rather
// than the one file keeps the gate honest across future extractions: a send
// moved into a sibling still needs its server handler, and a sibling that
// invents a token with no handler still reddens the subset check.
function listNetSources(dir = 'src/net'): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(join(repoRoot, dir), { withFileTypes: true })) {
    const rel = `${dir}/${entry.name}`;
    if (entry.isDirectory()) out.push(...listNetSources(rel));
    else if (entry.name.endsWith('.ts')) out.push(rel);
  }
  return out.sort();
}

function scanNetSendSet(): Set<string> {
  const tokens = new Set<string>();
  for (const rel of listNetSources()) {
    for (const token of scanSendSet(readSource(rel))) tokens.add(token);
  }
  return tokens;
}

// Distinct `case 'X':` labels in the dispatchMessage `switch (msg.cmd)` block.
// Bound the scan between the `private dispatchMessage(` method (its body opens
// with the msg.cmd switch and carries no other case labels) and the later
// `switch (session.rememberedChat.channel)` anchor, so the chat sub-channel
// switch's labels are excluded. Handles `case 'x':` and `case 'x': {` alike,
// plus the crypt/dungeon fall-through pairs (each label is matched independently).
function scanDispatchSet(src: string): Set<string> {
  const start = src.indexOf('private dispatchMessage(');
  const end = src.indexOf('switch (session.rememberedChat.channel)');
  if (start === -1) throw new Error('dispatchMessage method not found');
  if (end === -1) throw new Error('chat-channel switch boundary not found');
  if (end <= start) throw new Error('chat-channel switch precedes the dispatch method');
  const region = src.slice(start, end);
  const labels = new Set<string>();
  for (const m of region.matchAll(/\bcase\s+'([^']+)'\s*:/g)) labels.add(m[1]);
  return labels;
}

// The world-quest-only command family is routed out of dispatchMessage before
// its switch (`if (questWire.isWorldQuestWireCommand(command)) return void
// questWire.dispatchWorldQuestWire(...)`), so its `case 'X':` labels live in
// server/quest_command_wire.ts. Scan that one delegated switch, bounded by the
// dispatcher's own body, and require the guard in game.ts so the family cannot
// be counted as dispatched after the route is removed.
function scanDelegatedWorldQuestDispatchSet(gameSrc: string, wireSrc: string): Set<string> {
  if (!gameSrc.includes('questWire.dispatchWorldQuestWire(')) {
    throw new Error('dispatchMessage no longer routes the world-quest wire family');
  }
  const start = wireSrc.indexOf('export function dispatchWorldQuestWire(');
  if (start === -1) throw new Error('dispatchWorldQuestWire not found');
  const end = wireSrc.indexOf('\n}\n', start);
  if (end === -1) throw new Error('dispatchWorldQuestWire body end not found');
  const labels = new Set<string>();
  for (const m of wireSrc.slice(start, end).matchAll(/\bcase\s+'([^']+)'\s*:/g)) labels.add(m[1]);
  return labels;
}

function difference<T>(a: Set<T>, b: Set<T>): Set<T> {
  const out = new Set<T>();
  for (const v of a) if (!b.has(v)) out.add(v);
  return out;
}

const sendSet = scanNetSendSet();
const gameSource = readSource('server/game.ts');
const dispatchSet = new Set([
  ...scanDispatchSet(gameSource),
  ...scanDelegatedWorldQuestDispatchSet(gameSource, readSource('server/quest_command_wire.ts')),
]);
const tableSet = new Set<CommandName>(COMMAND_NAMES);
const allowlistSet = new Set<CommandName>(DISPATCH_ONLY_COMMANDS);

describe('command schema parity (W0b)', () => {
  it('re-derives the verified set sizes from source', () => {
    expect(sendSet.size, 'distinct cmd:X sends across src/net').toBe(EXPECTED_SEND_COUNT);
    expect(dispatchSet.size, 'distinct case labels in dispatchMessage').toBe(
      EXPECTED_DISPATCH_COUNT,
    );
    expect(DISPATCH_ONLY_COMMANDS.length).toBe(EXPECTED_DISPATCH_ONLY_COUNT);
  });

  it('includes the handshake send challengeResponse in the send-set', () => {
    // challengeResponse lives OUTSIDE the IWorld-commands block (the auth
    // handshake) but is dispatched server-side, so it must count.
    expect(sendSet.has('challengeResponse')).toBe(true);
    expect(dispatchSet.has('challengeResponse')).toBe(true);
  });

  it('pins unstuck in both the client send-set and authoritative dispatch-set', () => {
    expect(sendSet.has('unstuck')).toBe(true);
    expect(dispatchSet.has('unstuck')).toBe(true);
  });
  it('appends courier dispatch as a complete client/server command pair', () => {
    // The integration adds the dungeon guide answer, then the buddy rename command; the
    // Keep main wire tokens in place and append Gourdlight Eve.
    expect(COMMAND_NAMES.slice(-13)).toEqual([
      'courier_dispatch',
      'dungeon_guide_answer',
      'buddy_rename',
      'referralCards',
      'sit_seat',
      'guild_buy_cosmetic',
      'trick_or_treat',
      'guild_bank_unlock_socket',
      'guild_bank_socket_bag',
      'guild_bank_unsocket_bag',
      'guild_vault_withdraw',
      'guild_vault_buy_rung',
      'guild_bank_deposit_materials',
    ]);
    expect(sendSet.has('guild_buy_cosmetic')).toBe(true);
    expect(dispatchSet.has('guild_buy_cosmetic')).toBe(true);
    expect(sendSet.has('courier_dispatch')).toBe(true);
    expect(dispatchSet.has('courier_dispatch')).toBe(true);
    expect(allowlistSet.has('courier_dispatch' as CommandName)).toBe(false);
  });

  it('every ClientWorld send has a matching server dispatch case (send-set is a subset)', () => {
    const sendOnly = [...difference(sendSet, dispatchSet)].sort();
    expect(
      sendOnly,
      `these client sends have no server case 'X': in dispatchMessage:\n${sendOnly.join('\n')}`,
    ).toEqual([]);
  });

  it('dispatch-set minus send-set is exactly the pinned dispatch-only allowlist', () => {
    const dispatchOnly = [...difference(dispatchSet, sendSet)].sort();
    const expected = [...DISPATCH_ONLY_COMMANDS].sort();
    expect(dispatchOnly).toEqual(expected);
  });

  it('the send-set is disjoint from the dispatch-only allowlist', () => {
    const leaked = [...sendSet].filter((cmd) => allowlistSet.has(cmd as CommandName)).sort();
    expect(
      leaked,
      `dispatch-only tokens must never be in the client send-set:\n${leaked.join('\n')}`,
    ).toEqual([]);
  });

  it('COMMAND_NAMES equals the scanned dispatch universe (no missing, no extra)', () => {
    const tableMinusDispatch = [...COMMAND_NAMES].filter((cmd) => !dispatchSet.has(cmd)).sort();
    const dispatchMinusTable = [...dispatchSet]
      .filter((cmd) => !tableSet.has(cmd as CommandName))
      .sort();
    expect(
      tableMinusDispatch,
      `COMMAND_NAMES has tokens the server does not dispatch:\n${tableMinusDispatch.join('\n')}`,
    ).toEqual([]);
    expect(
      dispatchMinusTable,
      `server dispatches tokens missing from COMMAND_NAMES:\n${dispatchMinusTable.join('\n')}`,
    ).toEqual([]);
  });

  it('COMMAND_NAMES has no duplicate tokens', () => {
    expect(tableSet.size).toBe(COMMAND_NAMES.length);
    expect(COMMAND_NAMES.length).toBe(EXPECTED_DISPATCH_COUNT);
  });

  it('every send token is present in the shared COMMAND_NAMES table', () => {
    const notInTable = [...sendSet].filter((cmd) => !tableSet.has(cmd as CommandName)).sort();
    expect(notInTable).toEqual([]);
  });

  it('every dispatch-only command is a member of COMMAND_NAMES', () => {
    const notInTable = [...DISPATCH_ONLY_COMMANDS].filter((cmd) => !tableSet.has(cmd)).sort();
    expect(notInTable).toEqual([]);
  });

  it('excludes the chat sub-channel routing labels from the command universe', () => {
    for (const label of CHAT_CHANNEL_LABELS) {
      expect(dispatchSet.has(label), `chat-channel label leaked into dispatch-set: ${label}`).toBe(
        false,
      );
      expect(
        tableSet.has(label as CommandName),
        `chat-channel label in COMMAND_NAMES: ${label}`,
      ).toBe(false);
    }
  });
});
