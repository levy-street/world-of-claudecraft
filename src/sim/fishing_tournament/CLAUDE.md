<!-- src/sim/fishing_tournament/: the Master Baiter Invitational. Sim-wide rules
     (determinism, SimContext, the coordinator) live in ../CLAUDE.md. -->

# src/sim/fishing_tournament/ : the Master Baiter Invitational

A catch-and-release fishing contest: three one-hour heats on the first and third
Saturday of each month (10:00, 18:00 and 02:00 UTC). Data lives in
`src/sim/content/fishing_tournament.ts`; the pools are the fishing schools' own
slots (`src/sim/professions/fishing_schools.ts`), which hold tournament pools while
a heat runs. Public surface: `index.ts`.

## The one rule: the sim never decides the date
- The server writes `FishingTournamentState.hostHeat` every tick through the realm
  calendar feed (`server/sim_calendar_feed.ts`, `server/fishing_tournament_calendar.ts`).
- Offline and headless worlds feed nothing: closed unless `/dev tournament on`.
- `schedule.ts` is pure integer math on an epoch value the caller passes; it never
  reads a clock or builds a Date.

## Modules
| Module | Owns |
|--------|------|
| `schedule.ts` | which UTC instants hold a heat; weekend ids; when a weekend closes |
| `state.ts` | the open heat, entrant scores (account online, character offline), the 1 Hz open/close edge, heat announcements, restore after a restart |
| `catch.ts` | the cast gate (a Catch Basket, no rod or skill) and the landed fish: one rng draw picks species and weight; no item, no skill, no deed |
| `board.ts` | the IWorld board types, the live standings, the weekend payout ranking |
| `offline_board.ts` | the offline answer (live heat only) |
| `master.ts` | spawns the Tournament Master at the four ferry docks under reserved ids |
| `dev.ts` | `/dev tournament [on [minutes]|off|auto|basket|rodskin <id|off>]` (ALLOW_DEV_COMMANDS only) |

Persistence, payout and the REST board are server-side:
`server/fishing_tournament_{db,service}.ts` and `server/fishing_tournament.ts`.
The token shop is `server/fishing_tournament_shop{,_db}.ts`; rod skins (account
wide, a look only) are `server/fishing_rod_skins.ts`, which stamps the worn skin
onto the player entity's `rodSkinId` (identity wire `rsk`). The sim never reads it.
