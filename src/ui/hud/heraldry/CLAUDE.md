# Banner Heraldry (`hud/heraldry/`)

Customization for the planted Dawn Battle Standard: right-click your own
standard in the world (`src/game/interactions.ts`) and `Hud.openStandardHeraldry`
opens this window on the design that standard wears.

- `standard_heraldry_view.ts`: pure core. Sections, option label keys (literal
  catalog keys, never template strings), `withHeraldryField`, and
  `randomHeraldry` over an injected `[0,1)` source.
- `standard_heraldry_controller.ts`: the cold window (the
  `harvest_preference_controller.ts` shape: generation counter, world-identity
  refusal, focus carried across repaints by focus key, radio groups on the
  shared `rovingTarget` core). Nothing is sent before Apply.

Two rules that are easy to break:

- **One painter.** Every banner pixel, in the window and in the world, is
  painted by `src/ui/standard_heraldry_canvas.ts`. The 3D standard
  (`src/render/dawn_standard.ts`) textures its cloth through the same
  function, so never draw a second version of an emblem or pattern here.
- **The design tables are append-only.** A saved design is a packed integer of
  indices into `src/sim/content/standard_heraldry.ts`. Add an option at the
  END of its table (and its catalog key plus the view-core key map); never
  insert, reorder or remove one.

The design itself is server-authoritative (`src/sim/standard_heraldry.ts`): a
change replants the standing standard under a new entity id, so no client
repaints a live view in place.
