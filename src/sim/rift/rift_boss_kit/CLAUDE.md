# src/sim/rift/rift_boss_kit/ : ranked-rift boss kits

New mechanics for the procedural rift bosses in RANKED rifts (C/B/A/S portals
and /dev rifts). The same eight templates also run the Buried Hoard vaults
(`inst.vault`), where `hoard_boss.ts` owns them; this kit NEVER runs in a vault
(`riftKitFor` returns null there), and a vault boss keeps its old name.

Phase 1 bosses: Tholaris (`rift_boss_arcane`, `arcane.ts`), Ixavor
(`rift_boss_storm`, `storm.ts`), Krellun (`rift_boss_tide`, `tide.ts`), Durgan
(`rift_boss_brute`, `brute.ts`; slot (b) reserved and empty). The other four keep
the old template kit until phase 2.

## Map
- `kit.ts`: the per-tick driver (`tickRiftBossKits`, called from `rift/runs.ts`
  right after the hoard ticks), the mechanic table `RIFT_KIT_MECHANICS`, the busy
  gate + spacing, the S soft enrage, teardown (`clearRiftBossKit`), and the
  per-player `riftBossKit` wire event.
- `rules.ts`: PURE rules (chain hops, tether break, duel stamina/winner, ring
  clamp, purify/rupture timing, mirror anchors and "found" test, shard count,
  undertow step, soft enrage stacks, rank slots). Pinned by
  `tests/rift_boss_kit_rules.test.ts`.
- `hit_hook.ts`: the ONE `combat/damage.ts` hook (copies, Void Mirror reflect,
  duel stamina, Rift Fury, Champion's Fury). Returns null when a hit is consumed.
- `view.ts` + `types.ts`: the wire-safe view both worlds hand render/ui
  (`IWorld.riftBossKit`, online mirror `src/net/rift_boss_kit_mirror.ts`).
- `shared.ts`: room roster, the kit hit (rank `mechanicDamageMult` x fury,
  non-lethal cap for unavoidable hits), effect list, boss cast bar.

## Rules
- Tunables live in `content/rift/rift_boss_kit_tuning.ts` ONLY. Damage bands are
  in the old template units and multiplied by the boss's own rank multiplier.
- Rank gating rides `RIFT_RANK_MECHANIC_BUDGET` through the template's
  `rankMechanics` = `RIFT_KIT_RANK_KEYS` (a, b, tempo, enrage). Listing only those
  keys suppresses the template's old gated drivers at every rank.
- All randomness through `ctx.rng`, drawn only when a mechanic starts or lands,
  in roster (sorted id) order. Entity flags (`riftKitBoss`, `riftKitHold`,
  `riftKitCopyOf`, `riftKitDuel`) are server-local: never on a snapshot or save.
- Durgan's duel rides `social/duel.ts` (hostility, countdown, lethal clamp,
  aura cleanup); hits between duelists land on duel stamina in `hit_hook.ts`.
- Krellun's Purify is the reusable EXTRA ACTION button (`src/sim/extra_action.ts`
  + `extra_action_run.ts`): a new consumer adds an `EXTRA_ACTIONS` row and a
  handler, nothing else.
- Every English string here (bar names, yells, log lines) has a client matcher
  row (`src/ui/sim_i18n.ts`) in the same change (S3 guard).
