# src/sim/rift/rift_boss_kit/ : ranked-rift boss kits

New mechanics for the procedural rift bosses in RANKED rifts (C/B/A/S portals
and /dev rifts). The same eight templates also run the Buried Hoard vaults
(`inst.vault`), where `hoard_boss.ts` owns them; this kit NEVER runs in a vault
(`riftKitFor` returns null there), and a vault boss keeps its old name.

Bosses: Tholaris (`rift_boss_arcane`, `arcane.ts`: void shards + Mirror of the
Self, a void reflection of every player in `reflections.ts`), Ixavor
(`rift_boss_storm`, `storm.ts`: chain + Skyfall sky strikes), Krellun
(`rift_boss_tide`, `tide.ts`: undertow + a per-player Abyssal Corruption bar the
player purifies at will, leaving a pool, + Abyssal Tentacles), Durgan
(`rift_boss_brute`, `brute.ts`: duel + stone pillars and Riftsunder Charge; a charge
into a pillar dazes him), Kaelvyr (`rift_boss_frost`, `frost.ts`: Frozen Heart pass,
solo throw into an echo or at him, + Frozen Echoes he blinks away from), Zhyra
(`rift_boss_venom`, `venom.ts`: Ceiling Ambush + Silken Snare), Ossenth
(`rift_boss_necro`, `necro.ts`: Skeletal Curse bone bar + Grave Divide) and Mavrok
(`rift_boss_ember`, `ember.ts`: personal Forge Heat + Forge Eruption fissures).

## Map
- `kit.ts`: the per-tick driver (`tickRiftBossKits`, called from `rift/runs.ts`
  right after the hoard ticks), the mechanic table `RIFT_KIT_MECHANICS`, the busy
  gate + spacing, the S soft enrage, teardown (`clearRiftBossKit`), and the
  per-player `riftBossKit` wire event.
- `rules.ts`: PURE rules (chain hops, tether break, duel stamina/winner, ring
  clamp, purify/rupture timing, shard count,
  undertow step, soft enrage stacks, rank slots). Pinned by
  `tests/rift_boss_kit_rules.test.ts`.
- `reflection_rules.ts`: PURE rules for Tholaris's reflections (which of the
  player's own attacks a reflection copies, melee or ranged, the own-damage
  multiplier, the step toward its player). `reflections.ts` drives the bodies.
  Pinned by `tests/rift_boss_kit_reflections.test.ts`.
- `hit_hook.ts`: the `combat/damage.ts` hooks. `riftKitHitHook` runs early
  (a reflection's own-player damage cut, duel stamina, Rift Fury, Champion's
  Fury; null when a hit is consumed); `riftKitFinalHitCap` runs late, after
  every target-side amp and before absorbs, and caps a reflection's collapse
  on its FINAL amount (Spell Vulnerability never lifts it past the cap).
- Reflections walk through the shared mob mover (`ctx.moveToward`), never
  through walls or props; one pinned with no way round for `stuckSec`
  rejoins its player through a void rift at a `reflectionSpot`.
- `view.ts` + `types.ts`: the wire-safe view both worlds hand render/ui
  (`IWorld.riftBossKit`, online mirror `src/net/rift_boss_kit_mirror.ts`).
- `shared.ts`: room roster, the kit hit (rank `mechanicDamageMult` x fury,
  non-lethal cap for unavoidable hits), effect list, boss cast bar, and
  `kitFloorProbe` (the room's collision + floor lift for placement).
- `placement.ts`: PURE placement rules (spaced telegraph spots, strands on flat
  floor only, fissure lines trimmed to the floor, the charge lane and the pillar it
  hits, the spot beside a player where Tholaris's reflection steps out). Pinned by `tests/rift_boss_kit_feedback.test.ts`.

## Rules
- Tunables live in `content/rift/rift_boss_kit_tuning.ts` ONLY. Damage bands are
  in the old template units and multiplied by the boss's own rank multiplier.
- Rank gating rides `RIFT_RANK_MECHANIC_BUDGET` through the template's
  `rankMechanics` = `RIFT_KIT_RANK_KEYS` (a, b, tempo, enrage). Listing only those
  keys suppresses the template's old gated drivers at every rank.
- Anything placed on the floor (circles, strands, fissures, pillars, a blink)
  goes through `placement.ts` with `kitFloorProbe`: open floor on the boss's own
  tier, reachable in a straight line, never across stairs, walls or props.
- All randomness through `ctx.rng`, drawn only when a mechanic starts or lands,
  in roster (sorted id) order. Entity flags (`riftKitBoss`, `riftKitHold`,
  `riftKitReflectionOf`, `riftKitDuel`) are server-local: never on a snapshot or save.
- Durgan's duel rides `social/duel.ts` (hostility, countdown, lethal clamp,
  aura cleanup); hits between duelists land on duel stamina in `hit_hook.ts`.
- The EXTRA ACTION buttons (`src/sim/extra_action.ts` + `extra_action_run.ts`)
  are reusable: a new consumer adds an `EXTRA_ACTIONS` row (granting auras, slot
  0 to 2, channel, cooldown, optional meter) and a handler, nothing else. A
  channel rides a per-action cast id; cooldowns ride `p.cooldowns`.
- Durgan's bout is a QUIET duel (`social/duel.ts markQuietDuel`): the kit frame
  owns its countdown and verdict, the generic banners stay silent, and once one
  stamina pool empties no further hit scores (no same-tick draw).
- Entity flags `riftKitShade` (a Grave Shade, value = boss id) and
  `riftKitForm` (a skeleton player) are server-local like the others; the hit
  hook reads them before anything else.
- FIVE-PLAYER CAP. Every kit is tuned for a five-player group. A ranked rift can
  still hold more (a raid-size party gets in), so any count that scales with the
  room reads `rules.ts kitGroupSize(players.length)` (never `players.length`
  directly), which stops at `RIFT_KIT_MAX_PLAYERS` (5, in the tuning file). That
  covers Tholaris's reflections (five at most, rng-picked), the void shards, Skyfall circles, tentacle cap and the Grave Divide
  split (its swap never walks more than `divideMaxBones()` bones, so the shades
  stop growing too); Krellun keeps at most five corruption pools standing (the
  oldest dries first). Fixed-size picks stay fixed (one duel pair, one tether
  pair, one curse, one charge, chain at most five hits).
  Boss health and kit damage never read the group size (flat per rank,
  `rift/ranks.ts`). Pinned for 5 and 10 players by
  `tests/rift_boss_kit_feedback6.test.ts`.
- Durgan's duel settles through `rules.ts duelVerdict`: a clean win ends it at
  once; at the timeout the bigger stamina damage wins. Throwing is judged by
  ACTIVITY, never damage (healer against damage dealer stays fair): a duelist
  busy (casting, on the GCD, or within `hitCreditSec` of a landed hit) for
  under `fightActiveShare` of the elapsed fight did not fight (`duelFought`),
  and then BOTH are Humbled and Durgan gains Scorn. A loser who fought pays
  nothing. Both duelists always heal `endHealShare` of max health.
- The rift chat lines announce the mechanics from `content/rift/rift_boss_mechanics.ts`
  (names only, rank-gated). A mechanic added to or moved in `RIFT_KIT_MECHANICS` changes
  its row there too (`tests/rift_boss_announcement.test.ts`); a newly announced template
  ability or boss family also needs a row in `src/ui/rift_announce_i18n.ts`.
- Every English string here (bar names, yells, log lines) has a client matcher
  row (`src/ui/sim_i18n.ts`) in the same change (S3 guard).
