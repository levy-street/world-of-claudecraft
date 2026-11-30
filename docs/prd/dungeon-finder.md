# Dungeon Finder

## Objective

Add a realm-local dungeon group finder inspired by classic MMO group tools. It supports both
automatic role matchmaking and leader-managed group listings. It creates a party or raid only.
It never teleports players, moves characters, or enters an instance for them.

The feature must cover every authored dungeon activity in the current release, including normal
and heroic five-player dungeons, the Nythraxis raid, and the solo attunement crypt. The window is
a premium dark-fantasy surface that previews encounters, boss loot, level requirements, entrance
location, difficulty, and lockouts without adding a continuous rendering cost to gameplay.

## Product rules

### Activities and level eligibility

| Activity | Difficulty | Eligible levels | Automatic composition |
| --- | --- | --- | --- |
| The Hollow Crypt | Normal | 7 to 10 | 1 tank, 1 healer, 3 DPS |
| The Sunken Bastion | Normal | 12 to 13 | 1 tank, 1 healer, 3 DPS |
| The Drowned Temple | Normal | 16 to 18 | 1 tank, 1 healer, 3 DPS |
| Gravewyrm Sanctum | Normal | 19 to 20 | 1 tank, 1 healer, 3 DPS |
| The Wildheart Basin | Normal | 20 | 1 tank, 1 healer, 3 DPS |
| Abandoned Crypt | Normal | 20 | No automatic queue |
| Nythraxis Raid Arena | Normal | 20 | 2 tanks, 2 healers, 6 DPS |
| Crucible of the Last Spring (Ignivar raid) | Normal | 20 | 2 tanks, 2 healers, 6 DPS |
| The Smith's Heart (closed until launch) | Normal | 20 | 2 tanks, 2 healers, 6 DPS |
| Every supported heroic dungeon or raid | Heroic | 20 | Same size and role split as normal |

The Smith's Heart is authored in the catalogue (`FINDER_ACTIVITY_CATALOGUE`, ONE activity for the
whole raid on each difficulty) but carries `released: SMITH_HEART_PLAYABLE`, so it stays out of
`FINDER_ACTIVITIES` (every queue, listing, window and id lookup) until the raid opens; its
encounters already count for the boss kill tally and its per-boss lockout. It locks per boss on
the weekly raid reset, so the window names a partly saved run's count ("Bosses saved this week")
and reads it as locked only once every boss is saved.

Automatic matchmaking (Quick Match) keeps the strict band: every member of a queued partial group
must sit between the activity's minimum and maximum level. Premade listings only need the minimum:
a leader, a listing member, or an applicant above an activity's maximum level may still list it,
apply, and be accepted (`finderListingLevelEligible`, `src/sim/social/finder_level_band.ts`; Quick
Match reads `finderLevelEligible` from the same leaf). Raids and heroics open at level 20, the cap,
so their rule does not change. Existing manually created groups and physical dungeon entry rules
remain unchanged.

What stops a premade listing from becoming a boost group is the anti-boost kill XP rule inside the
instance, not the board (`src/sim/progression/anti_boost_xp.ts`, pinned by
`tests/anti_boost_xp.test.ts`):

- It applies to every instance: party dungeons and raids on every difficulty, and delve runs. The
  open world is never affected.
- At each mob death it reads the players sharing the kill (every party member inside the same
  instance claim, or near the mob; members elsewhere do not count). With two or more of them, if
  the highest is more than `ANTI_BOOST_LEVEL_GAP` (4) levels above the mob, that is 5 or more,
  nobody in the group earns kill XP from it. A gap of 4 or less pays the classic amount.
- A player alone in an instance boosts nobody and keeps the classic level-difference XP.
- Quest credit, quest reward XP, loot, reputation, deed credit, and Heroic marks are unaffected.
- The first suppressed kill of a run sends each affected member one system line ("A group member
  is 5 or more levels above these enemies, so kills here give no experience."); a new claim of
  the instance is a new run.
- The gap models WoW Forever's 15 November 2026 hotfix (a member 12 levels above a dungeon mob, on
  a level 60 cap, zeroes its kill XP for the group), scaled to our level 20 cap: 12 of 60 is a
  fifth, and a fifth of 20 is 4, so the rule fires at more than 4.

The create form shows a leader above the picked activity's maximum level a one-line warning that
enemies 5 or more levels below the group's highest member give no kill experience to anyone.

### Roles

- At every level, players select roles from their class capabilities independently of their
  active specialization. Selecting a role never changes talents or equipment, and does not
  require choosing or changing a specialization first.
- Compatible roles come from a fixed class capability table:
  - Tank: warrior, paladin, druid.
  - Healer: paladin, priest, shaman, druid.
  - DPS: every class.
- A player may select multiple compatible roles. The matcher assigns one role for a proposal.
- The server-authoritative simulation validates every submitted role and never trusts the client.

### Automatic matchmaking

- A solo player or partial party may select one or more eligible activities.
- Only the party leader can enqueue or dequeue a partial party.
- Every current party member participates as one indivisible queue unit.
- Matching is deterministic and realm-local. It uses join order, activity intersection, party
  integrity, strict level eligibility, and exact role composition.
- A completed candidate opens a 30-second availability proposal for every participant.
- The party or raid is created only after every participant accepts.
- If a participant declines or times out, their premade unit leaves the queue and the offender
  receives a 60-second queue cooldown. Other accepted units return with their original join time.
- An existing partial-party leader remains leader. For all-solo matches, the longest-waiting
  participant becomes leader.
- Formation preserves normal group-loot defaults and does not change dungeon difficulty, player
  position, target, combat state, or instance state.

### Premade listings

- A party leader creates one listing for one activity and difficulty.
- A listing advertises its current roster, assigned or compatible roles, and missing role slots.
- The Finder board uses localized structured tags: first run, quest run, full clear,
  learning welcome, and fast run.
- The bell opens the single Groups board. Creating a group switches that window to a
  dedicated form with dungeon or raid category, grouped Normal and Heroic choices, one
  compatible player role, and structured tags. Open listings do not compete with Publish.
- Publishing stages the selected role and listing through the existing authoritative commands.
  Selecting or cancelling a draft does not mutate the player's roles or queue state.
- The board includes pre-entry listings and running expeditions. Publishing or accepting
  never teleports players.
- Eligible solo players choose compatible roles when applying. Acceptance revalidates role
  compatibility and preserves the assigned role in the resulting roster.
- The leader accepts or declines each application. Acceptance directly adds the applicant through
  the authoritative party machine after revalidating capacity, level, role fit, online state, and
  party state.
- A listing closes when full, when its leader closes it, when the leader disconnects, or when its
  party becomes invalid.
- The solo attunement crypt appears in the catalogue and supports manual listings with up to five
  players, but has no automatic queue.
- A bare `/lfg` chat command opens the Groups board (`/lfg <message>` still talks in the LFG
  channel). The board has a content-type filter (all, dungeons, raids) and compact listing rows.
- A Guild Party is a listing carrying the `guild_only` tag (`FINDER_GUILD_TAG`). Creating one needs
  a guild and a party whose members all share it; only players in the leader's current guild may
  apply, and acceptance rechecks it (`src/sim/social/finder_guild.ts`). The board badges Guild
  Parties, notes that they exist, and locks Apply for outsiders.
- The leader can advertise a listing with one click: the sim builds the line
  (`LFM - <content> - <difficulty> - <size>/<capacity> - <roles> needed`, see
  `src/sim/social/finder_advert.ts`) and the buttons post it to General chat (once per 5 minutes)
  or Discord as an LFG post (once per 30 minutes). Online, the server owns both cooldowns per
  account (`server/community_relay.ts`) and General posts keep the typed-chat mute and hard-word
  gates; a cooling button is greyed out with the minutes left. Offline, General posts locally and
  Discord is unavailable.
- Each applicant card has an Inspect action that opens Player Info: the live card when the
  applicant is in view, otherwise the applicant's finder snapshot (class, spec, worn gear), which
  only that listing's leader receives. Player Info names the specialization by default.
- A leader's current party joins the listing it creates. The create form and the published
  listing show the other members under "Bringing your party", each with a role picker limited to
  roles their class can fill ("Their choice" keeps the member's own finder role). The assignment
  is listing-scoped (the `party_roles` configure kind, `src/sim/social/finder_listing_edit.ts`):
  it drives the roster roles, the open-slot counts, applicant seating and the advert line, and
  never changes the member's own role selection.
- The leader can switch a published listing to the same content's other difficulty (the
  `difficulty` configure kind). The switch keeps the listing and its applicants, refuses when a
  member is below the new difficulty's minimum level, and releases any pending applicant below it
  with a notice. A running expedition's listing keeps its instance difficulty.

### Travel and entry

- Group formation never teleports anyone.
- The completion state names the activity and explains that the group must travel to its entrance.
- The detail view provides a Show on Map action using the authored overworld entrance position.
- Existing dungeon entry, heroic selection, attunement, and lockout validation remain authoritative.

## Catalogue and presentation data

Finder presentation must come from explicit declarative metadata, not name or spawn heuristics.
Each activity record identifies:

- Dungeon id and supported difficulty.
- Finder level range (strict for Quick Match; the minimum only for premade listings).
- Group size and required role counts.
- Entrance zone and map position.
- Short localized summary and structured activity type.
- Ordered encounter records.
- For each encounter: mob template id, display order, summary, notable mechanics, and portrait id.
- Normal and heroic loot sources, with item ids and authored drop chances or roll-group semantics.

The UI resolves dungeon, creature, ability, and item names through existing localization helpers.
Item details use the canonical item definitions and item-level calculation. Percentages, levels,
money, and counts use locale-aware formatters.

## Architecture

### Simulation

- Add a dedicated `src/sim/social/dungeon_finder.ts` system behind `SimContext`.
- Keep queue units, proposals, cooldowns, listings, applications, and monotonic ids as per-Sim
  state. The system draws no RNG and reads only simulation time.
- Put role compatibility, activity eligibility, role assignment, and deterministic candidate
  selection in pure exported functions with direct Vitest coverage.
- Extend `PartyMachine` with the smallest authoritative formation seam needed to merge solos and
  partial parties without synthesizing invite events.
- Clean finder state when a player disconnects, a party changes, or a proposal expires.

### World API and network

- Add a `dungeon_finder` IWorld facet containing the local finder snapshot and actions.
- Append stable command tokens for role selection, automatic queue join/leave, proposal response,
  listing create/close, application create/cancel, and application accept/decline.
- Validate every command field in `server/game.ts` before calling the Sim.
- Add one delta-encoded heavy self snapshot field. Mirror it in `ClientWorld` without defaulting an
  omitted field.
- The public listing projection contains only data needed by the window and remains realm-local.
- Offline Sim implements the same interface and can exercise matching with multiple local players.

### UI

- Add `src/ui/dungeon_finder_view.ts`, a DOM-free pure view builder registered in the UI pure-core
  guard and tested with Sim-shaped and ClientWorld-shaped inputs.
- Add `src/ui/dungeon_finder_window.ts`, a thin painter composed by `Hud`.
- Groups is the single default window for the bell, browsing, recruitment, and managing
  the player's group. There is no separate Open Expeditions browser or primary tab strip.
  Catalogue and Quick Match remain explicit secondary entry points in the window API.
- The player's group appears before other listings, with applications and current expedition
  controls. Member and applicant cards show class color and icon, exact localized specialization,
  level, and a distinct tank, healer, or DPS badge. Mobile member rows are compact.
- Activity cards use panoramic scenery rather than enlarged boss portraits. The creation form
  keeps Publish reachable while scrolling and separates dungeon and raid choices.
- The bell reports listing and application changes and opens Groups. The only exposed alert
  setting is sound. Legacy helper role/availability controls and helper rewards/shop UI are
  hidden. Helper rewards are paused in the shared simulation: no participation bookkeeping,
  new points, purchases, equips, or unequips. Existing saved reward progress and read-only
  projections remain compatible and are not erased.
- Add a desktop micro button, a mobile More button, and a rebindable `Shift+I` default action.
  Existing `I` calendar behavior remains unchanged.
- Opening traps focus and closing restores it. All controls meet mobile target sizes, support
  keyboard navigation, forced colors, reduced motion, and localized accessible names.
- The detail surface shows range, size, roles, difficulty, entrance, lockout, ordered encounters,
  static boss portraits, mechanics, and normal or heroic loot cards.

### Performance

- The finder is a cold window. Closed state performs no DOM work, catalogue building, image decode,
  timers, polling, or per-frame iteration.
- Static catalogue models are built once and reused. Boss portraits are prerendered WebP assets,
  not live Three.js scenes.
- While open, the painter rebuilds only when a stable state signature, selected activity, tab, or
  locale changes. Countdown text is the only time-driven update and is bounded to one update per
  second.
- Lists use bounded keyed reconciliation or whole-panel replacement only on signature changes.
  They never rebuild from `Hud.update()` on an unchanged snapshot.
- Portrait images use fixed dimensions, lazy decoding, and no layout shift.
- No new runtime dependency is permitted.

## Test plan

### Pure and simulation tests

- Activity level boundaries, including every minimum and maximum (Quick Match), and the
  minimum-only rule for listings, applications, and acceptance.
- The anti-boost kill XP rule: gap 4 pays, gap 5 pays nobody, the highest member decides, a solo
  player is exempt, quest credit unaffected, one notice per run.
- Class role compatibility independent of level or active specialization; unsupported roles rejected.
- Exact 1/1/3 and 2/2/6 role assignment, multi-role selection, and impossible compositions.
- FIFO deterministic activity intersection and partial-party preservation.
- Proposal accept, decline, timeout, cooldown, and original-join-time restoration.
- All-solo and premade leadership.
- Listing creation, filtering, application lifecycle, acceptance, capacity, and invalidation.
- Disconnect and party mutation cleanup.
- No teleport, automatic dungeon entry, difficulty mutation, or loot-setting mutation.

### Wire and parity tests

- Command vocabulary and dispatch validation.
- Self snapshot encode/decode delta preservation.
- Sim and ClientWorld IWorld parity.
- Offline and online finder view parity.
- Payload size regression for the listing projection.

### UI, accessibility, and performance tests

- Catalogue and detail completeness for every activity, encounter, and loot source.
- Groups browse/create/cancel transitions and secondary catalogue/queue entry points.
- Focus trap, focus return, keyboard reachability, accessible names, and mobile target floors.
- Render signature skips unchanged DOM work and closed state performs zero work.
- Desktop, mobile portrait, and mobile landscape browser screenshots.
- Reduced-motion, forced-colors, narrow-height scrolling, and long-localized-copy checks.

## Acceptance criteria

1. Eligible players can form strict-composition five-player and ten-player groups automatically.
2. Partial parties remain together and every participant confirms before formation.
3. Leaders can publish structured listings and approve eligible applicants.
4. Finder-created groups never include an out-of-range player.
5. Every release dungeon activity is discoverable with bosses, mechanics, loot, range, difficulty,
   lockout, and entrance information.
6. Formation never teleports or enters an instance.
7. Closed finder cost is effectively zero and unchanged open state causes no repeated DOM rebuild.
8. Desktop and mobile flows meet the repository accessibility and visual QA contracts.
9. Focused tests, architecture and localization guards, typecheck, builds, and `npm run gate` pass.

## Visual evidence

`docs/screenshots/dungeon-groups/README.md` identifies the current desktop/mobile captures
and the earlier intermediate UI references. Reproduce the current isolated UI fixture with
`scripts/dungeon_expeditions_shot.mjs` against Vite. These screenshots exercise the shipping
window and CSS with sample data; they are not evidence of multiplayer command delivery.
