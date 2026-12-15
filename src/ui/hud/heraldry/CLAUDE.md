# Heraldry window (`hud/heraldry/`)

One window, two player heraldries:

- **Dawn Battle Standard banner.** Right-click your own planted standard
  (`src/game/interactions.ts`, `Hud.openStandardHeraldry`) or choose Customize
  Heraldry in the standard's bag menu.
- **Rift Feather Glider canopy.** Choose Customize Glider in the glider's bag
  menu. The canopy is drawn over the player while the glider aura is up
  (`src/render/rift_glider.ts`).

Files:

- `heraldry_window_controller.ts`: the cold window (the
  `harvest_preference_controller.ts` shape: generation counter, world-identity
  refusal, focus carried across repaints by focus key, radio groups on the
  shared `rovingTarget` core). Each open names a spec; nothing is sent before
  Apply. It never names either item.
- `heraldry_specs.ts`: one spec per heraldry: codec, view-core, painters, and
  the IWorld call Apply makes. A new heraldry is a new spec, never a branch in
  the controller.
- `standard_heraldry_view.ts` / `glider_heraldry_view.ts`: pure cores. Sections,
  option label keys (literal catalog keys, never template strings), randomize
  over an injected `[0,1)` source. The glider reuses the standard's tincture,
  division and emblem option lists (`HERALDRY_*_OPTIONS`).

Rules that are easy to break:

- **One painter per surface.** Every banner pixel, in the window and in the
  world, is painted by `src/ui/standard_heraldry_canvas.ts`; every canopy pixel
  by `src/ui/glider_heraldry_canvas.ts`, which cuts the SAME heraldic cloth
  (`paintHeraldryCloth`) to a glider silhouette. Never draw a second version of
  an emblem or division.
- **The design tables are append-only.** A saved design is a packed integer of
  indices (`src/sim/heraldry_codec.ts`) into `src/sim/content/standard_heraldry.ts`
  and `src/sim/content/glider_heraldry.ts`. Add an option at the END of its
  table (plus its catalog key and the view-core key map); never insert,
  reorder or remove one.
- **Glider shapes stay mirror-symmetric** (author the right half through
  `mirrorWing`), so every shape still reads as a glider.

Both designs are server-authoritative (`src/sim/standard_heraldry.ts`,
`src/sim/glider_heraldry.ts`). A standard change replants the standing standard
under a new entity id; a canopy change rides the player's identity wire (`gdn`).
