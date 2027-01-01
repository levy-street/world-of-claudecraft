# Riftforged Band (Riftbound band rework)

Design for the band rework. Replaces the first-clear Riftbound band
drop (`docs/design/rift-mode.md`, "Rift gear") for NEW bands; the three legacy
`riftbound_band_of_*` shells keep loading and working, fully separate.

## Goals
1. A band that feels rewarding to build up over many rifts.
2. Secondary stats on the band.
3. Rift Essence earned mostly from rifts, with sinks that recur.
4. More headroom at the top (S band is best in slot for rings).

## Ids (frozen once shipped)
| Id | Name | Kind | Notes |
|---|---|---|---|
| `riftforged_band` | Riftforged Band | armor, ring, epic through A and legendary at S | the new band; bound, per-copy state in `instance.riftBand` |
| `rift_core` | Rift Core | quest item | rank C quest reward |
| `condensed_rift_core` / `resonating_rift_core` / `prismatic_rift_core` | Condensed / Resonating / Prismatic Rift Core | quest item | B / A / S quest rewards |
| `riftforged_band_frame` | Band Frame | reagent, rare, tradeable | Jewelcrafting craft; carries the masterwork mark and quality tier |
| `rift_setting_b` / `_a` / `_s` | Rift Setting: Rank B / A / S | tradeable consumable | Inscription craft; consumed by a rank-up |
| `bezel_clasp` | Bezel Clasp | tradeable consumable | Jewelcrafting craft; consumed by a gem insert |
| `releasing_sigil` | Releasing Sigil | tradeable consumable | Enchanting craft; consumed by a gem removal |
| `pattern_rift_transmute_<colour>` | Pattern: Transmute to <Colour> | pattern, tradeable | teaches the Jewelcrafting transmute for one colour |
| `rift_gem_<colour>_<rank>` | <Prefix> <Colour> Rift Gem | gem, tradeable, stack 20 | rank in `d c b s ss sss`; A rank has no suffix |

A-rank gems keep the plain id (`rift_gem_<colour>`). The three legacy gems
(`rift_gem_crimson`, `rift_gem_azure`, `rift_gem_verdant`) ARE the A-rank secondary gems.

## Gems
Colours. Main: amber (Strength), ivory (Agility), violet (Intellect), golden (Spirit),
onyx (Stamina). Secondary: crimson (crit rating), azure (haste rating), verdant (hit rating).

| Rank | Prefix | Str / Agi / Sta | Int / Spi | Rating | Item level step |
|---|---|---|---|---|---|
| D | Cracked | 2 | 3 | none (main only) | 1 |
| C | Clouded | 3 | 5 | none (main only) | 1 |
| B | Uncut | 4 | 6 | 9 | 1 |
| A | (none) | 5 | 8 | 12 | 2 |
| S | Exceptional | 6 | 9 | 14 | 2 |
| SS | Magnificent | 7 | 10 | 17 | 3 |
| SSS | Transcendent | 8 | 12 | 21 | 4 |

All gems trade. No class restriction on any gem.

## The band
| Rank | Base item level | Stamina | Max gem rank |
|---|---|---|---|
| C | 26 | 4 | B |
| B | 30 | 5 | A |
| A | 34 | 6 | S |
| S | 38 | 7 | SSS |

- Four sockets on every rank: two main-stat sockets and two secondary sockets.
- Stats = rank Stamina + Frame masterwork (+1 Stamina) + loot-quality Stamina (+1 per tier)
  + socketed gems + an ordinary ring enchant (as legacy bands).
- Shown item level = rank base + the item level step of every socketed gem + the standard
  loot-quality bonus (+2 per tier). A tier number, colour-blind, not derived from stats.
- Never Perfected. Bound to its owner; cannot be traded, mailed or listed.
- Gems can be inserted or removed ONLY at the Rift Forge; no other path touches them.
- Never vendor-sold (`noVendorSell`). Destroy, disenchant and salvage are allowed; every
  socketed gem returns to the owner's bags first (mail if the bags are full). Salvaging a
  Riftforged Band pays nothing extra. The Maker's Bond cannot unbind the band.
- One band per character. A player holding a band (bags, bank, worn) cannot forge another.

## Building the band
Riftwright Maelis offers a chain at level 20 in the Watch Meadow on the Farshore.
Each step needs a race win of the exact rank while the quest is active. Every eligible
winner receives personal credit. Return to Maelis to collect the soulbound Core.
Forging that rank opens the next quest. Normal first-clear loot is independent.

| Race quest | Race | Core | Crafting quest | Profession component |
|---|---|---|---|---|
| A Fracture in Reality | C | Rift Core | A Home for the Spark | Band Frame |
| Tempered by the Rift | B | Condensed | Closing the Crack | Rank B Setting |
| Beyond the Veil | A | Resonating | Bells in the Metal | Rank A Setting |
| The Heart of the Rift | S | Prismatic | The Last Setting | Rank S Setting |

Handing in a race quest opens its crafting quest: obtain the part, then work it at the
Rift Forge. A bought part counts the same as a crafted one, and the first step stays
complete once the Forge consumes the part. The crafting quests guide and never gate:
forging a rank still opens the next race on its own, and a rank already forged
completes its crafting quest as soon as it is accepted. They pay XP and money, no armor.
At login, every rank forged without its quest (all owners from before the quests) is
completed once with the same payout (`src/sim/quests/band_forge_backfill.ts`). Steps and
credit: `src/sim/rift/band_forge_quests.ts`.

1. Earn the C Core from Maelis.
2. Jewelcrafting crafts a Band Frame: 6 Fine Osmium Ore (`fine_thorium_ore`) + 10 Rift
   Essence, Jewelcrafting tier 2. The craft rolls masterwork (+1 Stamina on the band) and a
   loot-quality tier like any crafted gear; both ride the Frame copy. Frames trade.
3. At the Riftwright (Rift Forge), "Forge band" consumes the Core and one Frame and grants a
   rank C Riftforged Band carrying the Frame's masterwork mark and quality tier.

## Ranking up
- At the Forge, consumes the next rank's Core and Setting: C to B `rift_setting_b`, B to A
  `rift_setting_a`, A to S `rift_setting_s`. In order, one rank at a time.
- Settings are Inscription crafts at tier 3 / 4 / 5 (skill 75 / 100 / 125), each with
  20 / 30 / 40 Rift Essence plus ordinary Inscription reagents.
- A rank-up keeps every socketed gem. It gives +1 Stamina and the higher gem cap. Rank S also unlocks Riftwalk.

## Forge operations (all at the Riftwright, owner only, band in the bags)
| Operation | Consumes | Essence fee by gem rank D / C / B / A / S / SS / SSS |
|---|---|---|
| Insert gem | 1 Bezel Clasp + the gem | 1 / 2 / 3 / 5 / 8 / 12 / 20 |
| Remove gem (gem returns to bags) | 1 Releasing Sigil | 0 / 1 / 2 / 3 / 4 / 5 / 6 |
| Transmute gem | the gem; requires the target colour's transmute pattern learned (Jewelcrafting gates learning only; a learned pattern works forever) | 2 / 3 / 5 / 8 / 15 / 35 / 60 |

Insert rules: main gems go in main sockets, secondary gems in secondary sockets, rank at or
below the band's cap, socket must be empty. Transmute rules: the output colour must differ
from the input colour; rank is kept; a D or C gem cannot become a secondary colour.

## Replacing a Frame and recovering a band

Replace a Frame at the Forge for one new Frame and 10 Essence. The preview compares
Stamina, quality and Masterwork. Both properties come entirely from the new Frame.
Rank, enchantment, gems and item identity survive the change.

What Was Lost is a repeatable recovery quest. Win another race at the highest rank
previously forged and return to Maelis for that rank's Core. Forge with a replacement
Frame and 5 / 10 / 15 / 20 Essence at C / B / A / S. The replacement starts with
empty sockets and no enchantment. A missing earned, unspent Core is reissued at
the Forge after checking all recoverable stores. See `rift/band_quests.ts`.

## Band of Transcendence

An S band keeps its item id and becomes Legendary without a second stat multiplier.
While equipped, it grants Riftwalk, a 10-second out-of-combat cast back to Maelis.
Only success starts its independent 15-minute cooldown. The cast and arrival summon
a spectral crystal per occupied socket with the gem's colour and rank. Empty sockets
still allow travel. See `rift/riftwalk.ts` and `src/render/riftwalk_vfx.ts`.

The four deeds are Riftforged (first forge), Bound to the Beyond (S), Flawless
Resonance (four SS or better gems) and Transcendence (four SSS gems). Four SSS gems
satisfy both socket milestones. The Master of the Rift meta deed permanently unlocks
the Master of the Rift title, even after removing gems or losing the band.

## Gem disenchant (Enchanting)
Any rift gem disenchants into Rift Essence: D 1, C 1, B 2, A 3, S 6, SS 15, SSS 25.

## Rift rewards
Every rift runs 3 floors (PR #4762). The Infernal Citadel and the Buried Hoard are unchanged.

| | C | B | A | S |
|---|---|---|---|---|
| Trash: chance per kill for 1 essence | 10% | 15% | 20% | 25% |
| Boss essence (flat, on the corpse) | 1 | 1 | 2 | 2 |
| First clear: essence per winner (bags, mail if full) | 2 | 3 | 4 | 5 |

First clear, per winner (straight to bags, mail if full; never rolled):
| Gem roll (relative to the rift's rank) | Chance |
|---|---|
| One rank below (D at C) | 50% |
| Own rank | 15% |
| One rank above | 12.5% per kill / number of winners |
| Two ranks above (S rifts only: SSS) | 7.5% per kill / number of winners |

A dropped gem is main or secondary 50/50 (D and C always main), colour uniform within its
kind. Each roll is independent.

First clear, on the boss corpse (ordinary need/greed loot):
- One transmute pattern roll: one exclusive group, 2.5% for each of the 8 patterns.
- One vault-boss gear roll: 20%, one piece from the boss theme's hoard table at the rank's tier
  (C Tarnished, B and A plain, S Sovereign).

Winners are the participants online at the kill; a winner who disconnected before it gets
no first-clear reward.

Removed: the first-clear legacy band mint, its first-clear essence slots and the A/S gem.
The Dungeon Upgrader's loot multiplier no longer touches essence or gems, and its
`craftingMaterialBias` reward is dormant (its only reader was the legacy band mint); it is
still validated and saved so a later patch can give it a new use.

## Riftwright vendor
Sells each transmute pattern for 40 Rift Essence.

## Legacy bands
Unchanged except: they accept only A-rank secondary gems (the three legacy gems), as today,
and their salvage yield is halved: clamp(power + upgrades, 1, 10).

## Essence
Stack size 99. Every recipe that consumes essence charges it at full price (no
reagent-saving discount applies).

## Rollout and rollback

Drain older realm writers before activating the quest chain. The previous character
serializer drops `highestBandRank` and `bandRecoveryReady` when rewriting a save.
A held ring restores its rank from the item, but completed quests alone cannot
prove which Cores were spent. Keep a backup of character progression before a
rollback and restore those fields for affected characters before resuming recovery.
Never grant an upgrade from quest completion alone.
