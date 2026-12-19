# The Book of Deeds: achievements, Renown, and the authoring contract

The achievements system. One deterministic evaluator in the sim, cosmetic-only
rewards, a server that observes but never decides. This page is the system in
brief plus the contract every new deed (and every new piece of conquerable
content) must follow.

## Vocabulary (player-facing, all rendered through t())

| Term | Meaning |
|---|---|
| Deed | One achievement. The everyday word in chat and broadcasts. |
| Book of Deeds | The achievements window (default `Shift+Z`). |
| Renown | Achievement points, quantized 5, 10, 25, 50. Zero for luck-based deeds and for all Feats. |
| Chronicle | A per-zone task set, split into Chapters, fronted by a Chronicler NPC. |
| Chronicler | The in-world NPC face of a zone's Chronicle (Saul, Osric Fenn, Zenzie). |
| Feat | A deed flagged `feat: true`: legacy or world-first records that stay earnable in principle (an era cap, a growing-catalog capstone, a quartermaster title, a seasonal event that returns). A deed nobody can earn any more is not a Feat: rule 5 removes it. Every Feat is zero-Renown, but zero Renown does not make a deed a Feat (see Zero-Renown deed). Feats sit outside the completion count entirely. |
| Zero-Renown deed | A deed authored at Renown 0 under rule 2: luck-based drops (`col_first_rare`), the `col_set_*` armor-set collections, dynamic metas, and hidden luck moments (`hid_roll_hundred`). It counts toward Book completion like any other deed; it never scores on the Renown board. The exact non-feat set is pinned by `tests/deeds_completion.test.ts`, so growing it is a conscious, reviewed act. |
| Title | A cosmetic name suffix a player can select and display (nameplate, chat, target frame, character panel, boards). |
| Border | The persisted name for a selectable Deed Heraldry reward. One can be worn at a time from the Book of Deeds: a compact forged seal and name ribbon in the world, the same seal with a quiet name-header pattern on the player frame and valid player targets, a ceremonial inspect banner, and a character-sheet badge. Portraits remain circular and gameplay bars remain standard. |

## Architecture

The catalog is data-as-code: `src/sim/content/deeds.ts` exports `DEEDS`
(id to `DeedDef`) and the append-only `DEED_ORDER`, and the same table runs
identically in the offline browser world, on the authoritative server, and in
the headless RL env. The evaluator (`src/sim/deeds.ts`, a system module behind
the `SimContext` seam) runs at the very end of the tick tail (grant
evaluation over dirty players only, plus a 1 Hz proximity sweep that sets
visit marks), draws zero rng, grants into `PlayerMeta.deedsEarned`, maintains
the `renown` sum and the persisted `deedStats` lifetime counters, and emits
the id-based `deedUnlocked` event (never English text). Meters read
already-persisted state rather than a counter: faction standing, for
example, is the `standing*` meter family over `PlayerMeta.factions`
(thresholds are the live `STANDING_THRESHOLDS` of `src/sim/factions.ts`),
marked dirty by the sites that call `awardFactionReputation`. On world join it
re-evaluates every predicate against loaded state and grants with
`retro: true`, so veterans get credit for anything their character verifiably
already did. The same join pass carries the fallback heals
(`retroFallbackGrants` in `src/sim/deeds.ts`), idempotent and re-run every
login: PROOF inferences grant a deed whose evidence predates its counter (a
positive craft skill proves the first craft; a completed single-source
ground-pickup quest proves the first sparkle, pinned by
`GROUND_PICKUP_PROVING_QUESTS`), and STRANDED heals grant a deed once it has
become permanently impossible for that character (the five-up killing blow
once no creditable mob can sit five levels above, ceiling pinned by
`MAX_CREDITABLE_MOB_LEVEL`; rested XP at the cap where the pool is frozen),
keeping rule 5 honest and `feat_book_complete` reachable. Both proof sets are
re-derived from the live content tables by `tests/deeds_content.test.ts`. The server is an observer, never the authority: it upserts
unlocks into the `character_deeds` table fire-and-forget
(`server/deeds_records.ts`), fans out marquee broadcasts, and serves rarity
percentages and the account-level Renown leaderboard (scored by
`server/deeds_board.ts`) from TTL caches in `server/main.ts`. Render and UI reach all of it only through the
`IWorldDeeds` facet of `IWorld`; the window is `src/ui/deeds_view.ts` (pure
core) plus `src/ui/deeds_window.ts` (painter), and deed names re-localize
client-side through `src/ui/deed_i18n.ts`. Steam is a dark, env-gated mirror
(`STEAM_ENABLED`, off by default): linked accounts (link, never login) get
their earned-and-mapped deeds pushed to Steam via `server/steam/`, with the
server store always canonical.

## Rules that bind every deed

1. **Cosmetic only.** Rewards are titles and borders. No deed, reward, or
   Steam surface may confer power, convenience, or actionable information.
2. **Renown scale**: 5 routine, 10 standard, 25 notable, 50 prestige. ZERO
   Renown for anything luck-dependent (rare drops), for dynamic metas whose
   requirements grow with content, and for all Feats. The account score must
   never be able to decrease on any content patch. The luck-free guarantee
   covers the Renown board's SCORE, its completion-time tie-break, and its
   entry floor (the scoring set, `server/deeds_board.ts`); a zero-Renown deed
   still counts toward Book completion through the shared predicate
   (`src/sim/deeds_completion.ts`), it simply never scores. Do not "fix" the
   board by counting zero-Renown deeds into it, and do not "fix" the Book by
   hiding them from completion: the split is the design.
   One recorded consequence of the meter kind (Bank Storage phase 11,
   maintainer-vetoable): the `bankPurchasedSlots` meter reads the one shared
   `purchasedSlots` counter, and that counter can now be moved by a Claudium
   storage purchase as well as by gold, so `soc_room_for_more` (5) and
   `soc_gilded_strongbox` (25) are the first deeds a real-money purchase can
   credit. The ruling is to ALLOW the credit: full gold parity means both
   deeds are reachable with gold alone, and suppressing the credit would
   strand a paying player's meter forever on a counter the two rails share.
   Pinned by `tests/storage_charters.test.ts` (the deed arm); revisit
   deliberately before any deed meter that a paid grant could move joins the
   registry.
   A second recorded consequence, of retiring a renown-bearing deed to a Feat
   (the seven `pvp_fiesta_*` deeds, maintainer-vetoable): converting them
   dropped their renown to 0, which this rule's own scale requires for every
   Feat, so an existing earner's account Renown total (`recomputeRenown` in
   `src/sim/deeds.ts`, which re-derives from the live catalog on every load)
   and their Renown board score (`server/deeds_board.ts`, same re-derivation)
   both fall by up to 65 on their next login. The ruling is to ALLOW the
   decrease for a genuine retirement-to-Feat conversion under rule 5: the
   never-decrease guarantee exists to stop a deed that stays live and
   obtainable from being re-balanced or nerfed out from under players still
   earning it, not to freeze a deed's score after the content it measures is
   gone. The earned RECORD is untouched regardless: the id keeps its `pvp_`
   prefix rather than moving to `feat_` (an off-prefix feat, the
   `col_reliquary_complete` precedent), so `PlayerMeta.deedsEarned` never
   drops it. Superseded 2026-12-18: the seven Fiesta deeds were removed from
   the catalog outright under rule 5 (see the removal record there). Any PR
   that removes a renown-bearing deed still records the account-side fallout
   (Renown board entry floor and completion-time tie-break,
   `server/deeds_board.ts`).
3. **Closed trigger vocabulary.** Every trigger is one of the `DeedTrigger`
   kinds in `src/sim/types.ts`: a predicate over persisted state (`level`,
   `lifetimeXp`, `quest`/`quests`, `arenaRating`, `craftSkill`, `gathering`,
   `meter`, `flag`), a lifetime counter threshold (`stat` over `deedStats`,
   `dungeonClears`, `delveClears`), a collection (`collectItems`), an
   interaction mark (`visit`/`visits`), a meta over other deeds (`meta`), or
   an explicit bespoke grant (`manual`, for encounter mechanical, perfection,
   restriction, and speed tasks). Do not invent a new kind when an existing
   one fits.
4. **Skill tasks fail only through player error, never RNG.**
5. **No deed nobody can earn.** When the content a deed measures leaves the
   game (a retired mode, minigame, zone, or drop source), the deed leaves the
   catalog in the SAME change. It is never kept as a visible Feat that no new
   player can complete: that row sits in every Book and every tab count, and
   if it carries Renown it hands its earners a permanent lead on the Renown
   board that nobody can close. Seasonal content that returns is not retired
   and keeps its deeds. `tests/deeds_content.test.ts` ("every manual deed
   still has a grant site") reds when a `manual` deed's only grant site is
   deleted without its deed.
   Removing a deed (the precedent): delete its `DEEDS` row (`DEED_ORDER`
   derives from it), its meter or counter if nothing else reads it, its
   crest under `public/ui/deeds/` and its `DEED_IMAGE_IDS` entry, its
   `deed_i18n.locales/` rows, and any Steam or Epic achievement map entry
   (the store-side achievement stays registered and its name is never
   reused); re-baseline the catalog pins in `tests/deeds_content.test.ts`
   with the reconstruction proof; and record it below. An earned copy is
   harmless by construction: the saved day loads verbatim (the Book never
   drops an earned record), `recomputeRenown` and the Renown board count live
   catalog ids only, the Book window and every count walk `DEED_ORDER` so no
   ghost row paints, and a removed title restores as none.
   Removal record:
   - 2026-12-18, twenty deeds, none earnable any more: the eleven Vale Cup
     Feats (`chr_vale_cup_debut` and the ten `pvp_vcup_*`, the minigame
     retired with the Sowfield), the seven Fiesta Feats (`pvp_fiesta_*`,
     the bracket pulled from the Arena queue), Brightwood Remembered
     (`feat_brightwood_relic`, its relics no longer drop), and The Last
     Barricade (`exp_last_barricade`, renown 5, its horde minigame removed
     in b358c6c5ac without retiring the deed). Fallout: Barricade earners lose
     5 Renown on their next load (the only renown-bearing one; the Feats were
     already at 0), a worn Boarball Legend title (`pvp_vcup_wins_25`) clears,
     the PvP tab loses 17 rows and Chronicle, Exploration and Feats one each,
     the Reliquary loses the Boarball Legend title slot (its earners lose that
     relic entry and every completion denominator drops by one), and eight
     Steam and Epic achievements stop being pushed. Those eight stay
     registered in the store portals, so hiding or retiring them there is a
     maintainer follow-up. The persisted Vale Cup standings (`vcupWins` and
     its siblings) and old `fiesta:` visit marks stay in the save, unread.
     The server still accepts an `arena_queue` frame for a Fiesta bout (no
     client path offers one); such a bout now grants no deeds.
   Earlier a retired deed became a Feat instead (the Vale Cup and Fiesta
   sets, Brightwood Remembered); those were the rows this removal cleared.
   A deed that can
   silently become permanently impossible for an individual character (an
   earning window their level has passed, a pool frozen at the cap, a counter
   whose only feed sits behind consumed one-shot quests) is healed at world
   join instead: `retroFallbackGrants` grants it from proof where persisted
   state demonstrates the action, or outright once no earn path can ever
   exist again for that character (see Architecture).
6. **Count outcomes, not attempts.** No deed may reward griefing, AFK
   attendance, or pure login. PvP uses rating thresholds and milestones that
   cannot be win-traded profitably; multiplayer deeds must be satisfiable
   only by being a better teammate. Encounter skill tasks deliberately credit
   the instance/room presence roster, so a healer or taunt tank who leaves no
   damage trace is still credited, and because instance slots are group-private
   a passenger riding the kill is the group's own choice, not open-world AFK.
   The five World PvP flag titles (`pvp_flag_1h`, `pvp_flag_3h`,
   `pvp_flag_6h`, `pvp_flag_24h`, `pvp_flag_168h`) are the explicit exception:
   they measure a continuous armed streak of played time, granting permanent
   cosmetic titles at 1, 3, 6, 24 and 168 hours. Only connected, living players
   outside sanctuary or inside a registered battleground or arena match
   accumulate time; PvE instances, death and logout pause it. Requesting
   World PvP off immediately resets the streak, including its disarm countdown.
7. **Thresholds sit where natural play lands.** Most of the catalog is
   reachable in the first two-thirds of a character's journey; sub-1%
   unlocks are deliberate prestige only.
8. **Hidden deeds are a small delight/spoiler set**, fully invisible until
   earned, and stripped from every public surface (the wiki generator, the
   rarity endpoint, third-party character sheets). Everything else shows its
   criteria and progress. A hidden deed normally takes the `hid_` prefix and
   the `hidden` category; the one exception is the top of the lifetime-XP
   ladder (`prog_mythic`, `prog_eternal`, `prog_titan`, every rung past
   1,000,000), hidden in place on 2026-12-19 so the visible ladder ends at
   Paragon and the rungs beyond it are a surprise. They keep their frozen
   ids, Progression shelf, trigger, Renown, and title, so earners lose
   nothing; hiding them drops them from The Whole Book and from the
   Reliquary titles page. The set is pinned in `tests/deeds_content.test.ts`.
9. **Never retro-edit an existing trigger.** Widening a trigger list changes
   mid-progress fractions and re-scopes what an earned deed meant; new
   coverage lands as NEW deeds. Earned records are append-only.
10. **Era feats** resolve via the `DEEDS_ERA` constant in
    `src/sim/content/deeds.ts`, bumped only by the maintainer at era
    boundaries.

## Counting rules and surfaces (one predicate, one scoring set)

Two player-facing quantities exist, and every readout names which one it
shows. **Completion** is the shared predicate `countsTowardCompletion` in
`src/sim/deeds_completion.ts`: non-feat live-catalog deeds, hidden ones
joining only once earned, zero-Renown deeds included. **The scoring set** is
the distinct renown-bearing deed ids (`server/deeds_board.ts`, mirrored by the
SQL twin `deedsBoardRanked` in `server/db.ts`), deduped once per ACCOUNT; it
drives the Renown board's score, entry floor, and completion-time tie-break,
and it surfaces as Renown, never as a count.

| Readout | Set | Scope |
|---|---|---|
| Book of Deeds header pair (earned/total) | Completion | Account (own earns unioned with the account ledger; labeled by `hudChrome.deeds.accountScopeNote`) |
| Book of Deeds category counts | Visible deeds per display bucket (the Feats shelf shows its own bucket) | Account |
| Book of Deeds Renown stat | Scoring set, summed (the evaluator's own sum plus the Renown of every deed only an alt earned) | Account |
| Character sheet `deeds.earnedCount` (JSON sheet + companion OAuth) | Completion | Character |
| Renown board score | Scoring set, summed | Account |
| Renown board tie-break | Scoring set, max over each deed's earliest earn | Account |
| Renown board entry floor | Scoring set, summed | Account |
| Wiki deed catalog | Completion universe minus hidden (structural strip) | Content |

**The ranked-surface rule** (learned from the 142-vs-129 count report): any
number shown on a ranked surface must be either recomputable by the player
from an in-game surface or explicitly labeled with its set and scope. The
Renown board therefore displays Renown alone: there is no deed-count column
and no count rides the wire (the deprecated wire-compat output was removed
by issue #2044), the account scope is stated in visible text on the tab
(`hudChrome.deeds.lbScopeNote`), and the self line carries the account's
board-scored Renown so a single-character player can verify it against their
Book. If a deed count is ever re-added to a ranked surface, it must be named
by its set (never the Book's bare word "Deeds") and derive from the same set
as the score and tie-break on that row. Cross-surface agreement is pinned by
`tests/deeds_completion.test.ts`.

## Adding a deed (the recipe)

1. Think the block through first: id (lower_snake with its category prefix:
   `prog_`, `cmb_`, `dgn_`, `dlv_`, `chr_`, `col_`, `pvp_`, `soc_`, `exp_`,
   `feat_`, `hid_`), English name and one-sentence criteria desc in the
   game's playful classic voice, Renown on the scale above, a trigger from
   the closed vocabulary, reward (most deeds: none), hidden flag, Steam
   decision.
2. Add the `DeedDef` at the END of the `DEEDS` table in
   `src/sim/content/deeds.ts`. `DEED_ORDER` derives from table order, so the
   table is append-only: never reorder or edit existing entries.
3. If no persisted state covers the trigger, add a `DeedStatKey` counter and
   bump it at the gameplay site through the append-only `SimContext`
   callbacks (`bumpDeedStat`, which also marks the player dirty; a site that
   changes trigger-relevant state without a counter calls `markDeedsDirty`),
   or call the bespoke grant helper for `manual` deeds. Never ship a counter
   no deed reads, and never ship a deed no site can satisfy (a
   visible-but-unearnable deed is worse than none; rule 5 removes one).
4. Tests: `tests/deeds_content.test.ts` pins the catalog (ids, renown
   values, trigger integrity against the real content tables);
   `tests/deeds_sites_pin.test.ts` covers grant sites. New counters and sites
   get decisive assertions in the same change.
5. Regenerate the wiki (`npm run wiki:content`, gated by
   `tests/guide.test.ts`); hidden deeds are filtered structurally and must
   never appear in the generated guide.
6. Icons: real art ships as 512px sources ingested to 128px WebP by
   `scripts/convert_deed_icons_webp.mjs` (regenerates
   `src/ui/deed_image_ids.ts`); an artless deed falls back to its procedural
   category crest, so art can trail the deed. Flag new ids to the maintainer
   for the commissioned set (a line in the PR body listing the new ids is
   enough).
7. Steam: if the deed is marquee, legible, and spoiler-safe, add its
   `ACH_<UPPER_SNAKE>` mapping in `server/steam/achievement_map.ts` (hard
   cap 100 registered names; API names are stable forever).

A deed whose reward is a TITLE carries a same-change twin: its `DeedDef` in
`src/sim/content/deeds.ts` AND a slot on the `horizons_titles` page in
`src/sim/content/reliquary.ts`. The coupling is pinned bidirectionally by
`tests/reliquary_content.test.ts` (the page must list exactly the live
non-hidden title rewards, with `col_reliquary_complete` as the one pinned
exclusion), so a title deed without its Reliquary slot reds the pin rather
than shipping unlisted.

Every new piece of conquerable content (a dungeon, delve, raid, world boss,
zone, or rare) authors its deeds in the SAME change that adds the content;
the root `CLAUDE.md` content rule points here.

One named exemption: **the Proving Shore** (`proving_shore`, the tutorial
island). It is deliberately not conquerable content: a zero-XP training
ground whose whole chain exists to be outgrown in twenty minutes, so a deed
there would either be noise (granted to everyone by the rails) or a
completionist trap that drags veterans back through the tutorial. If the
island ever gains real conquerable content (a rare, a delve), that content
authors deeds like any other.

## The account ledger (the Book is account-wide)

The Book of Deeds is shared across every character on an account, and every
earned deed remembers which characters earned it. The mechanism is the
account ledger (`src/sim/account_ledger.ts`), and its scope model is fixed:

- **The evaluator stays per character, with one account-wide family.** Every
  deed whose trigger is an accomplishment (a kill, a quest, a craft, a level)
  is decided from the acting character's own state, so its earners all did
  the thing themselves. The Reliquary-derived deeds (Curator rank bridges,
  the completion ladder, Illumination) are the exception, by maintainer
  ruling (recorded on the review thread of
  [PR #3978](https://github.com/levy-street/world-of-claudecraft/pull/3978),
  matching jgyy's PR #3933): they are decided over the ACCOUNT union
  (`accountReliquaryOwnership`, the ONE ownership read every grant path
  uses) and granted to every character on the account. The character whose
  find tipped the read earns them in its fill chain, live (the one
  celebration: its banner, guild marquee, and feed card). A live sibling
  receives them in the same tick (`syncAccountRelicGrants`, re-run by the
  server fan-out when the sibling's ledger gains a relic or a Horizons title
  deed, the only growth that can move a rank or completion read) and an
  offline alt at its next join (`retroFallbackGrants`, whose rank, ladder,
  and illumination syncs read the union); both of those grants are
  retro-flagged, so neither banners nor marquees a find another character
  made. Each recipient is recorded as an earner in its own right, so the
  card lists every character that holds the deed. A relic an alt already
  found moves no rank count when this character finds it too, so no rank
  crossing is faked (`tests/account_ledger_sim.test.ts`,
  `tests/account_ledger_wire.test.ts`, `tests/server/account_ledger_service.test.ts`).
  A sibling's first own relic on a page an alt completed mid-session does
  illuminate the page for the sibling (the join sweep folds a page completed
  before the join in silently); pinned in `tests/reliquary_state.test.ts`.
- **The display lane is account-wide.** The Book's earned state, header pair,
  category counts, Renown, recent strip, and the title and border pickers all
  read the union of `deedsEarned` and the ledger (`IWorldDeeds.accountDeeds`),
  and each card names its earners with their earn dates
  (`hudChrome.deeds.earnedBy`). The sim's title and border validators accept
  any deed on the ledger, so a cosmetic an alt earned is wearable everywhere.
- **The ledger is input, not sim truth.** The server assembles it per join
  from `character_deeds` (deeds) and `account_relic_finds` (relics, the
  Reliquary half) joined to `characters` for names (`loadAccountLedger`,
  `server/account_ledger_db.ts`), hands it to `Sim.addPlayer`, and fans a
  live earn out to the account's other sessions in the same tick
  (`server/account_ledger_service.ts`). It rides the heavy `acct` self key
  and is never serialized into `CharacterState`. Offline the one sandbox
  character fills its own ledger, so both hosts read the same shape
  (`tests/account_ledger_sim.test.ts`, `tests/account_ledger_wire.test.ts`).
- **Watching stays per character.** A deed an alt earned reads as earned in
  this character's Book, but it stays watchable here and the HUD tracker keeps
  tracking it (`watchable` and the prune read `deedsEarned`, not the union):
  this character can still earn it and be listed as an earner too.
- **The public sheets read an ids-only, cached view.** `/c/`, the public JSON
  sheet, and the owner sheet take `accountLedgerKeysFor`
  (`server/account_ledger_keys_cache.ts`, a keyed single-flight TTL cache the
  two record observers bust when a row lands), so no earner detail enters an
  anonymous handler and no request re-walks the account's rows.
- **Character deletion.** `account_relic_finds` carries no character FK and
  snapshots the finder's name and class, so a relic find outlives the
  character that made it (the account keeps its Reliquary; the idea follows
  jgyy's account-only keying in PR #3933). `character_deeds` still cascades
  on the character row, so a deleted character's DEED earns leave the
  account's Book exactly as they leave the Renown board today; lifting that
  cascade is a schema change for a maintainer.
- **Decode is catalog-bounded** (also from PR #3933): a stored row or wire
  entry for a deed or relic the live catalog no longer knows is dropped on the
  way in, so content removals can never leave a phantom entry in a book.
- **The public character sheet reads the ledger** (`/c/`, the owner and public
  JSON sheets): its Reliquary pair is the same account-wide union the window
  shows, degrading to the character's own fills when the read fails. Its
  `deeds.earnedCount` stays character-scoped (the table above).

## Deliberately deferred (do not "fix" these by shipping them)

- **Account-level GRANTS beyond the Reliquary family** (`prog_three_paths`,
  `prog_ninefold`, and the seven server-assisted `feat_*` world/realm
  firsts): the Book is account-wide for display and cosmetics through the
  account ledger above, and the Reliquary-derived deeds grant from the union,
  but the evaluator is otherwise strictly per-character and
  `server/deeds_records.ts` is observer-only; a deed whose trigger reads
  ACROSS characters' accomplishments still needs an account-level grant lane.
- **`prog_ringwright`**: every ring craft now has a live gain path (the
  Masterwrought phase 06 inscription catalog closed the last gap, and its
  milestone and Grandmaster deeds shipped with it), so the old
  engine-surface blocker is gone. The deed stays deferred on a DIFFERENT
  ground: no design for it is recorded anywhere (no trigger shape, no
  threshold, no name text, no renown), and its reserved companions
  `prog_three_paths` and `prog_ninefold` are equally unspecced, so shipping
  it means inventing design numbers. It waits on a maintainer ruling
  (queued at the phase 06 QA), not on content. Jewelcrafting is no longer a
  blocker and no longer deferred at all: its base catalog shipped the
  rare-tier milestone `prog_jewelcrafting_rare`, and the phase 05 QA ruling
  (2026-08-10) authored its skill-50 and Grandmaster pair, completing the
  craft's milestone family. The 125 cap is reachable on the base catalog
  alone for an unattuned character, and post-attunement when jewelcrafting
  is the pair or the hobby, the same reachability shape as every shipped
  craft pair (the switchHobby quest keeps it open to everyone); earnability
  is pinned by derivation in `tests/deeds_content.test.ts`. Enchanting is
  not a blocker either: it is player-wired (disenchant, apply-enchant,
  salvage) and its deeds shipped.
- **`pvp_vcup_bet_flex`**: cut; no betting-adjacent deeds ship, even at 0
  Renown.

### Farming capstone earnability

- **`prog_farming_100` (the Harvestmaster title)** is earnable. Farmer Hollis
  stocks the four tier-3 seeds and Farmer Verbena stocks the four tier-4 seeds,
  each with a positive `buyValue`, so farming teaches through the profession cap
  of 100. `feat_book_complete` therefore remains earnable too. The derivation in
  `tests/deeds_content.test.ts` fails if either high-tier seed faucet disappears.

### A recorded rule-2 exception (Masterwrought Phase 11e, `col_farm_roster`)

- **`col_farm_roster` ("Every Furrow Filled") carries Renown 5 with a DERIVED
  requirement set.** Its `markIds` are generated from `FARM_CROP_IDS`, so it is
  the catalog's first `visits` deed whose requirements grow with content, and
  rule 2 above says ZERO Renown for exactly that shape. The exception is
  deliberate and was ruled explicitly (masterwrought DECISION E), so the ruling
  stands; it is recorded HERE, beside the rule, because this file is what an
  author reads before authoring the next one.
- **Why it does not violate rule 2's stated reason.** That reason is that the
  account score must never be able to decrease on a content patch, and it
  cannot here: `deedsEarned` is sticky and `character_deeds` is insert-only, so
  a player who has closed the roster keeps the 5 when a thirteenth crop ships.
  What widens is an UNFINISHED collection, which has scored nothing yet.
- **The one-line change that would resolve it the other way** is dropping the
  row's `renown` to 0. Do not take it without re-opening DECISION E.
- **For the next author:** a growing-requirement deed is still the wrong default.
  Take this exception only where the earn is sticky and the score cannot fall.

### A recorded rule-2 reading (Masterwrought Phase 13, `prog_legendmaker`)

- **`prog_legendmaker` ("The Legendmaker") carries Renown 50 on a feeder whose
  ATTEMPTS roll.** The deed counts orange promotions, and a promotion needs a
  Perfected copy, which is reached through a four-rank fail-forward track at 0.8
  per attempt: a failed attempt spends materials and never loses a rank, so the
  OUTCOME is certain under effort and only the attempt count varies (expected
  five attempts for four ranks). The promotion itself draws nothing. Rule 2's
  "luck-dependent" set is the one whose outcome hinges on a roll with an
  unbounded expected time (`col_first_rare`, `col_golden_harvest`,
  `hid_roll_hundred`); this is luck-PACED, not luck-gated, the same reading that
  scores `prog_masterwright` (a rolled proc) at 25.
- **The honest weak clause:** rule 2 also says the luck-free guarantee covers the
  board's completion-time tie-break, and this deed's earn DATE varies with the
  rolls in week-sized units (the ember faucet is weekly), larger than a
  masterwork proc's minutes. Recorded here so the next rolled-feeder deed is
  judged against the same distinction rather than re-deriving it.
- **The storefront decision** for this deed follows the Masterwrought family:
  none of its deeds has a Steam or Epic achievement row, so its absence from
  `achievement_map.ts` is deliberate, not an omission against step 7 above.

The reviewed design blocks for all of these live in the deed catalog's
authoring history; a deferred deed stays out of `DEED_ORDER` and off Steam
until its blocker actually lands.
