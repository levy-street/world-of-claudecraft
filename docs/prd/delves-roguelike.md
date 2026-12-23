# PRD: Roguelike Delves (the Descent)

Status: implemented. Supersedes the run-structure sections of `docs/prd/delves.md`
(module picking, the two-death rule, the reward flow); that PRD still owns the
spatial band, pet stow, companions, lockpick and rite finales, and the Marks shop.

## 1. Summary

A delve run is a seeded **descent**. Each floor is one authored room staged as a
plain fight, an elite fight, a quiet shrine, or the delve's finale boss. After
every fight floor each player lights one of three **Votives** (run-scoped boons).
Holding three Votives of one **Vow** wakes its **Resonance**. The shrine offers
**Rest** or, for seasoned delvers, an **Omen** (a curse that pays out at the
finish). Each player carries **Candles** (spare lives). Every fight floor banks
XP and copper on the spot and the elite banks Delve Marks, so a failed run still
progresses; the finale chest or rite needs a finish. A per-character **unlock
ladder** widens the descent's options as a player goes deeper.

Everything resolves in the authoritative `Sim`; the client mirrors it through the
`IWorldDelves` facet. Every descent draw is a run-local `Rng` stream derived from
the run seed, so the floors, affixes, offers and shrine choices replay exactly
and never move the shared sim draw order.

## 2. Roguelike design principles applied

| Principle | How the descent meets it |
|---|---|
| Procedural variety from authored pieces | Seeded floor plan dealt from a deck of the delve's rooms (every room before any repeat, never twice in a row), elite drawn per run, affixes woken by depth. |
| Meaningful choice every few minutes | Pick one of three Votives after each fight, Rest or Omen at the shrine, the finale ante or rite intensity. |
| Build identity and synergy | Three Vows (Ember offense, Ward survival, Grace sustain and fortune), a Resonance at three of one Vow, and offers that lead with the Vow the player leans into so a build can actually reach its Resonance. |
| Risk for reward | Omens (curse now, Marks at the finish), Gilded Wick and Golden Censer (trade power for reward), the lockpick ante. |
| Readable escalation | Enemy level climbs every few floors and a small health and damage step per floor; the tracker shows the descent map, the next floor, the depth and pending affixes. |
| Fair, visible failure | Candles are visible for you and your partner; a death with none left ends the run, and the summary names the floor it ended on. |
| Failure still progresses | Floor XP and copper bank immediately; elite Marks settle on a wipe or abandon (inside the daily window). |
| Meta progression widens options, never raw power | Unlock rungs add a reroll, the Omens, a starting offer, and two extra Hallowed Votives. No permanent stat gains. |
| No timers, no lost choices | Offers queue and never expire; "Decide later" folds the picker into a pill. |

## 3. The run

Floor schedules (`DESCENT_FLOOR_SCHEDULE`, `src/sim/content/delves/escalation.ts`):

| Tier | Floors |
|---|---|
| Normal | Fight, Fight, Elite, Shrine, Fight, Finale |
| Heroic | Fight, Fight, Elite, Fight, Shrine, Fight, Finale |

- **Fight:** the room's weighted spawn set. Clear the trash and every room puzzle
  to open the passage. Banks `floorXpPct` of the tier's repeat-clear XP and half a
  copper roll, restores any floor-heal Votives, and queues a Votive offer.
- **Elite:** the room's first two mobs as escort plus an elite from the delve's
  `elitePool`, standing where the room's last pack stood. Banks Marks
  (`DESCENT_TUNING.eliteMarks`, doubled at the Drowned Litany), wakes the next
  planned affix, and grants the elite's deed.
- **Shrine:** no enemies, no puzzle, no water hazard. The Wayside Shrine offers
  each player Rest (full restore, and a Candle relit if all went out) or, after
  First Light, one of two Omens. The passage is open from the start.
- **Finale:** the delve's authored boss and finale, unchanged (the Tumbler's Path
  chest or the Drowned Reliquary Rite).

Escalation (`src/sim/delves/floor_plan.ts`): enemy level is
`template + tier bonus + floor(index / levelEvery)` and health and weapon damage
grow by `scalePerFloor` per floor below the first (`applyDelveFloorScaling`).
Affixes: the tier's starting count, plus `affixesAfterElite` more once the elite
falls, all pre-rolled at claim (`buildDelveAffixPlan`) from the theme's
implemented affixes; a Heroic run's first affix equals the pre-descent roll.

Death (`releaseSpiritInDelve`, `src/sim/entity_roster.ts`): a death with a
Candle left spends it and respawns at the floor entry (half health and mana, full
with Last Light); a death with none fails the run for the party. Votives survive a
Candle respawn.

Abandon (`leaveDelve`, the tracker's Abandon button behind a confirm): the
leaver's elite Marks settle, their Votives fall away, and a solo run is freed on
the spot (a re-entry is a fresh descent).

## 4. Votives, Resonance and Omens

Catalog: `src/sim/content/delves/votives.ts`. Effects are restricted to the flat
`stats` and `global` modifier groups plus a small `special` bag the descent reads
itself (leech, floor heal, Candles, full respawn, finish Marks, copper and XP).
That keeps every Votive invisible to the known-ability resolver and to the client
movement predictor (pinned by `tests/delve_votives.test.ts`).

Tiers by depth (`delveVotiveTierForFloor`): Tallow on floors 1 and 2, Beeswax on
3 and 4, Hallowed from 5. Offers (`drawVotiveChoices`, `src/sim/delves/votive_core.ts`)
draw three distinct eligible cards for the player's class and role, one from
their leading Vow when it has a card left; a thin tier tops up from its neighbor.

Application: `Sim.playerMods` folds the held effects over `talentMods` through
`delveBoonMods`, cached on the boon state and keyed on the identity of
`talentMods` plus a pick revision, so a talent or gear recompute rebuilds it.
`PlayerMeta.delveBoons` is a pointer into `DelveRun.boons`; every exit path
clears it and a once-a-second sweep (`sweepStaleDelveBoons`) catches any path
that does not.

Resonance (`DELVE_RESONANCES`): Ember adds crit damage, Ward adds max health and
a Candle, Grace adds healing and a bigger floor heal. Each wakes once per run.

Omens (`DELVE_OMENS`): Thin Blood, Rusted Mail, Heavy Hands, Snuffed Wick. The
payoff lands only on a finish, inside the daily window.

## 5. Rewards and the daily window

- Floor XP and copper: paid as each fight floor falls (`onDelveFloorCleared`).
- Finish (`grantDelveClearTo` then `grantDescentFinish`): the shipped clear payout
  plus banked elite Marks (Endless floors past the finish bank none) and Votive or Omen finish Marks (inside the window, the
  `delveBonusMarksFor` rule), and the finish XP and copper multipliers.
- Wipe, abandon or an idle-out (`settleDescentForPlayer`, also run by
  `freeDelveRun` for anyone never settled): banked elite Marks pay only inside
  the window and spend one window slot, so an abandon loop never out-earns
  finishing. Elite Marks pay once (`DelveRun.settled`) and the finish extras pay
  once (`DelveRun.finished`), so a player who abandons and later returns to
  finish still collects the rest of their finish.

## 6. The unlock ladder

Derived from persisted facts only (`descentUnlocksFor`): `PlayerMeta.delveDeepest`
(new, optional JSONB, omitted at 0, load-hardened by `sanitizeDelveDeepest`) and
the existing `delveClears`. Veterans keep the rungs they have earned.

| Rung | Requirement | Grants |
|---|---|---|
| Kindling | Clear an elite floor (or any finish) | One Rekindle (offer reroll) per descent |
| First Light | Finish a descent | Cursed Altars on some rest floors (an S Pact for a curse) |
| Candlewatch | Finish 5 descents | A Tallow offer before the first fight |
| Hallowed Ground | Finish a Heroic descent | Ember Tithe and Last Light join the pool |

## 6b. High points

- **Pact Evolutions** (`content/delves/pact_evolutions.ts`): three copies of a Pact
  with an evolution turn it into a named Pact with one extra effect, counted once.
  Read from the copies held, so saves need nothing. Offers draw a started Pact more
  often: twice at one copy, three times at two.
- **Perilous passage** (`content/delves/perilous_paths.ts`, `delves/perilous_path.ts`):
  on the rest floor after a boss, a second door puts every fight until the next boss
  under one harsher rule. The offer of the last of them always holds an S Pact and a copy
  of a held Pact.
  The choice travels as a shrine choice, so there is no new command.
- **Runaway** (`delves/runaway.ts`): one fight floor in five hides a Coinsack Scurrier
  that breaks cover once the first enemy falls and is gone twenty seconds later. Killing it
  pays every player one more offer. It never gates the passage.
- **Boss kill moment** (`ui/hud/delve/descent_moments.ts`): client only. A flash, a
  toll and the player's biggest hit; the offer waits.
- **Pact Forge** (`delves/pact_forge.ts`): on every rest floor but the first, once per
  player, burn three held Pacts for one more copy of a held one. Burned Pacts give heat
  by tier (1 to 5) and a copy costs heat by tier (3, 4, 5, 7, 9), so an S copy takes
  three B Pacts. The deal is a shrine choice made of catalog positions.
- **Nemesis** (`delves/nemesis.ts`): the enemy whose blow ends a descent is kept in the
  character's journal and waits in the next one, half as big again and wrapped in a red
  aura, with 50% more health and 20% more damage: in the second plain fight, on the first boss floor (a Rift boss), or at
  the finale (a delve boss). Beating it pays an offer with a card of A tier or better.
  Never staged in a Daily or a Weekly.
- **Race against your best run** (`delves/descent_pace.ts`): the seconds spent in fights,
  read at each depth against the character's deepest descent in that delve and rank.
- **Prismatic Pacts** (`delves/pact_bet.ts`): each card of an offer has a 1 in 50 chance to
  come up Prismatic, on a stream of its own. It counts as two copies in every way: effect,
  Resonance, evolution and the cards it adds to later offers (at most 8).
- **Double or Nothing** (`delves/pact_bet.ts`): any card of an offer but a gift can be bet on a
  coin flip. Won, the offer becomes one card a tier higher (an S card turns Prismatic), to
  take or bet again; lost, the offer is gone. It rides on the pick command ("bet:<pact>").
- **Leveling characters** (`delves/descent_levels.ts`): a descent opens at level 1 on ranks D,
  C and B and at level 9 on A and S, in both delves; Standard runs, the Daily and the Weekly
  keep the delve's own level. Enemies follow the party's highest level, read again on each
  rest floor. A rift boss pays the purse of the delve's own boss, not a level 20 rift's. Until two levels short of the delve's own (5 in the Reliquary, 10 in the Litany)
  plain fights hold no elite, no Nemesis comes, and elites and bosses are up to 40% weaker.
  Below an enemy's authored level its abilities shrink with its weapon.
- **Endless pays the leveling only**: below level 20 an Endless floor gives the usual XP,
  level-matched gear, starter bags and copper; at 20 it gives nothing. A run entered below 20
  stays off the Endless board.
- **The Reliquary's Descent tab** (`ui/hud/delve/pact_shelf_view.ts`): the Pacts and combos
  this character has found, spelled out. For information only: the Reliquary's count, its
  percentage and the Curator ranks never read it.
- **Luck** runs to 40, and each point is worth half of what it was worth under the old cap
  of 20: card odds, gear odds and every Pact that reads Luck. A card rolls S 15% of the time at
  most (`VOTIVE_RARITY.maxS`); what Luck and depth add past that goes to A.
- **The companion** (`delves/companion.ts`): Tessa and Edda stand at their owner's level at every
  rank and grow with it, mend themselves beside their ally, and throw bolts from range at
  enemies the owner has already attacked. Selecting an enemy sends them nowhere.
- **Deacon Vandric** calls one Funeral Ringer per wave below level 10 in a descent, two from then on.
- **The way in** (`q_hub_the_way_down`, `content/practice_dummies.ts`): from level 1, Drillmaster
  Hale at Eastbrook's docks sends a character to Brother Halven for 60 XP and nothing else.
- **The rest floor merchant** (`content/delves/rest_merchant.ts`): the Suspicious Man buys
  anything and sells low-level food, water and potions, two yards beside the Pact Forge and facing it. He borrows the Rift Watch
  quartermaster's NPC row; his entity name is what tells the client who he is.
- Dev: `/dev pact <id> [copies]`, `/dev prismatic`, `/dev runaway` and `/dev nemesis <mob id>`.

## 7. Architecture

| Piece | Home |
|---|---|
| Floor plan, affix plan, depth math (pure) | `src/sim/delves/floor_plan.ts` |
| Votive draw, fold, unlocks (pure) | `src/sim/delves/votive_core.ts` |
| Descent system (offers, picks, shrine, Candles, banking, settlement, wire) | `src/sim/delves/descent.ts` |
| Daily Marks window (moved out of runs.ts) | `src/sim/delves/daily_window.ts` |
| Content | `src/sim/content/delves/{escalation,votives}.ts`, elites in `mobs.ts` |
| Server commands (moved out of game.ts) | `server/delve_commands.ts` |
| Client lockpick mirror (moved out of online.ts) | `src/net/delve_mirror.ts` |
| HUD view core, picker, event router | `src/ui/hud/delve/{descent_view,votive_picker_controller,delve_event_router}.ts` |

Space: a slot holds two **bays**. `DelveRun.modules` is the physical bay chain
(`delveBayWindow`): the current floor's module in bay `floorIndex % 2` and the
next floor's module pre-staged in the other bay, so its interior and colliders
exist before the party arrives; the bay just left is re-staged on every descent.
Stacked positions sit a fixed pitch apart (`delveModulePitch`: the deepest
module's footprint plus the gap), so re-staging one bay never moves the other
even though Drowned Litany rooms differ in depth.
The renderer's per-position interior cache rebuilds a bay whose module changes,
so no renderer change was needed. `stageDelveFloors` stages an exact chain for
tests and dev tooling.

Wire: `delveRunWire` spreads `descentWire` into the existing `drun` self field;
the new `ddeep` self key mirrors the deepest descent. New commands:
`delve_votive_pick`, `delve_votive_reroll`, `delve_shrine_choose`. New events:
`delveFloorCleared`, `delveFloorEntered`, `delveVotiveOffer`, `delveVotiveChosen`,
`delveResonance`, `descentEvolved`, `descentRunaway`, `descentNemesis`, `delveAffixAdded`,
`delveCandleSpent`, `delveShrineOffer`,
`delveShrineChosen`, `delveUnlock`, `delveSettled`; `delveFailed` gained the floor.

## 8. Testing

`tests/delve_descent.test.ts` (plan, escalation, a live descent, Candles,
settlement, Votives, Resonance, Omens, unlocks, persistence),
`tests/delve_votives.test.ts` (catalog safety, offer fullness for every class,
catalog mirror, draw core), `tests/delve_descent_client.test.ts` (view core,
server command validation, ClientWorld mirror). The six delve parity goldens
were re-recorded once for the floor plan; every later draw is run-local.

## 9. Content obligations

Four elites (`reliquary_ossuary_castellan`, `reliquary_gravecall_hierophant`,
`litany_silt_colossus`, `litany_drowned_precentor`) with world-entity names and
character-manifest rigs; eight delve deeds; the guide's descent sections and
per-tier floor shape; every new proper noun web-checked
(`docs/design/naming-audit.md`). No new items, so no Reliquary pages or item art.
