# src/ui/hud/fishing_tournament/ - the Tournament Master's shop window

Hollis Reedwater's "Tournament rewards" gossip row opens `#ft-shop-window`: what
Master Baiter Invitational tokens buy (rods by tier, the Sunglint Lure, the Master
Baiter title writ, the five rod skins).

- `tournament_shop_view.ts` is the pure core (`UI_PURE_CORES`): the shelves and
  each offer's state from the board (`IWorld.fishingTournamentBoard`) and the
  worn rod skin. It mirrors the server's verdict (tokens, a master in reach,
  once per account); the server still decides.
- `tournament_shop_window.ts` is the thin painter on the vendor window family's
  tiles, with the rod skins as picture cards (`src/ui/fishing_tournament_rod_skins.ts`).
  Buying takes two presses (arm, then confirm): tokens are never refunded.
- Every balance it learns goes to the shared purse (`src/ui/fishing_tournament_purse.ts`),
  which the Currencies tab and the Cosmetics window's Rod Skins tab read.
