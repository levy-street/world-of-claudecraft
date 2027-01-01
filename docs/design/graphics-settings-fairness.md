# Graphics and performance settings are gameplay-neutral

Status: principle adopted and FULLY enforced. The HUD effect tiers shipped in
frontend-modernization v0.16.0 (P14a + the 2026-06-26 fairness re-audit), and the one
remaining wire-fidelity gap (negative-value stat-sap auras reading as buffs online) was
closed in commit `a15c910c` (see "Resolved" below). No graphics or performance preset can
hide actionable information.

## The principle

A player's graphics / performance preset must never give them a competitive ADVANTAGE or a
DISADVANTAGE. The simulation is identical for every client (the server is authoritative; the
client is a renderer), so two players on different presets must have the same information to
act on. A graphics tier may shed COSMETIC richness; it must never change ACTIONABLE
information.

ACTIONABLE (must be identical across every tier; never tiered):
- Your own debuffs. You must see a DoT, curse, CC, or move-out mechanic to react, and there
  is no self-dispel, so the aura icon is the only read.
- Party / raid member HP. A healer reacts to it directly.
- The target / boss cast bar. Interrupt timing depends on it.
- Target HP at a usable granularity (execute thresholds, is-it-dead).
- Enemy / aggro positions a player acts on.
- The fishing bobber and its bite state. The reel window is a timed reaction; the bite
  affordance must read identically on every preset (splash richness may vary, the state
  may not).
- The minimap and zone-map gather-node markers: spotting, the per-viewer ready/cooldown
  state, and the lock strike (the non-hue lock cue), plus the node tooltip's respawn
  countdown and fine-grade preview lines. Both surfaces (`minimap_markers` /
  `minimap_painter` and `map_window_view` / `map_window_painter`) are pinned
  profile-free by `tests/professions_graphics_fairness.test.ts`.
- The node prop tier ladder in the 3D world (`nodeTierScale`): tier is actionable
  information expressed as SIZE, static on every preset.

COSMETIC (may be tiered down on lower presets):
- Floating combat text volume and lifetime (the live-floater cap and how long each number
  lingers). The damage itself is server-resolved and the HP bars and combat log carry the
  numbers too. NOTE: the numbers themselves are NOT dropped. Refusing non-crit damage numbers
  on low used to hide the player's own hits on their target, their primary combat feedback, so
  low still spawns every floater and sheds cost only through the bounded pool.
- Minimap redraw smoothness. It is a coarse overview; the 3D world and nameplates carry the
  same signal at full rate.
- Buff-icon overflow when the bar is full. A buff is active whether or not its icon is on
  screen, so hiding a buff icon removes no actionable information. (2026-08-27: a
  short-duration buff, e.g. a tank's active-mitigation cooldown, is exempted FIRST when the
  cap must shed something -- see "The 2026-08-27 short-buff priority pass" below -- and a
  player may opt fully out of the shed via the "Always Show All Buffs" interface setting,
  which pays the cap's usual per-frame cost. Neither changes the rule itself: the cap
  still only ever hides cosmetic icon information, never a mechanical effect.)
- Portrait and HP-bar redraw smoothness within human reaction tolerance (about 200 ms).
- Sun-shadow refresh cadence under budget pressure (`src/render/shadow_cadence_core.ts`).
  Under sustained over-budget readings the shadow map updates every other frame instead of
  every frame; shadows are never removed, and a one-frame-stale shadow (50 ms at 20 FPS)
  conveys nothing a player acts on. This is a GOVERNOR-driven shed by design, like the
  weapon-VFX `vfx` bucket arm below: a perf-governor output, not a UI tier knob, so the
  static-preset rule at the bottom of this doc does not apply to it. One hold overrides it:
  while a ship under way is close by (`src/render/ship_shadow_hold.ts`) every frame renders,
  because a stale map shows the moving ship's own shadows a frame behind its hull on
  alternate frames, a flicker across its sails and deck.
- Sun-shadow ortho EXTENT under the same pressure (`src/render/shadow_extent_core.ts`), the
  deeper step below that cadence. The one orthographic box the sun renders shrinks from its
  105 yd half-extent to 78.75 and then 67 (the third step's 0.6 multiplier would give 63, and
  the world-space floor below clamps it up), one step per 3 s of sustained over-budget
  readings, and widens back one step per 6 s of calm. A caster whose shadow the narrower box
  drops is STILL DRAWN, still nameplated and still clickable at exactly the same range: only
  the shadow it casts on distant ground goes, which is the same class of information the
  cadence already sheds. What makes it safe near the player is a WORLD-SPACE floor rather
  than a multiplier: `shadowExtentHalf` never returns less than `SHADOW_EXTENT_FLOOR_YARDS`
  (67), the 62 yd range past which a character stops casting a shadow at all
  (`ENTITY_PROXY_SHADOW_RANGE_SQ` in `renderer.ts`) plus the 4 yd caster margin the other
  shadow culls use plus a 1 yd rig radius. So no rig that still casts can lose its shadow to
  the shed, on either tier base: the lean 85 yd base would have floored at 51 yd on a plain
  scale, inside the proxy band, and the clamp is what stops it. Governor-driven like the
  cadence, so the static-preset rule does not apply, and the live step is on the perf
  snapshot (`shadowExtentStep` / `shadowExtentScale` / `shadowExtentHalf`) so a capture
  cannot silently compare two different extents.
  VFX-bearing weapon skin (glow, motes, aurora, shell, cast light) FADES on two inputs.
  Neither reaches zero: what removes a rig is the character LOD swap, which replaces the whole
  articulated rig with one baked mesh and is shared by the entire render path. The fade exists
  so that removal is not a pop.
  - VIEWER DISTANCE, measured against `CHARACTER_LOD_RANGE_SQ`, the articulated-rig range
    BEFORE the crowd and per-tier factors scale it. Deliberately that fixed constant and not
    the live band edge: the live edge reads a per-client, per-frame count of visible rigs, so
    a fade keyed to it would pulse as unrelated players wander past a viewer's frustum and
    would differ between two viewers standing in the same spot. Against the constant this arm
    is identical for every player on every preset.
  - The frame-budget governor's `vfx` bucket, the same lever the pooled particle cloud and the
    ability VFX already answer to, floored at `WEAPON_VFX_GOVERNOR_FLOOR`. It is the one input
    that differs between two players looking at the same wearer, and it can only dim.
  What is faded is decoration ON a weapon. The wearer, their nameplate, their cast bar, their
  auras, their position and the weapon model itself are untouched at every scale.
- The legendary-regalia forge motes (`src/render/legendary_regalia_core.ts` plus the
  `Vfx.legendaryRegalia` pooled emitter): the sparse orange drift rising off a wearer whose
  worn set includes a legendary-rolled copy. Worn-gear PRESTIGE display, not actionable
  state: the predicate reads only the eqi wire allowlist (never `perfected`, hp, auras, or
  target state), so shedding it hides nothing a player acts on (the classification is a
  recorded maintainer read in the masterwrought Phase 16 ledger). The shed's shape: gated
  at the medium effects tier by the STATIC preset stamp (`gfxTierAtLeast(GFX.effectsTier)`,
  never the FPS governor), distance-faded against the fixed `CHARACTER_LOD_RANGE_SQ` anchor
  exactly like the weapon-VFX fade above, floored above zero, and dimmed only through the
  pooled cloud's own governor quality floor. Suppressed under the viewer's
  prefers-reduced-motion setting, the lich-aura precedent (an accessibility choice by the
  viewer, not a graphics shed).
- The richness around the Shadow priest's form, Gloamveil (`src/render/gloam_field_core.ts`
  `gloamPlan`, drawn by `src/render/gloam_field.ts`). WHAT A PLAYER READS is the body: the dark
  legs with their pointed edge, the violet halo, the dark closing over the body at the shift and
  climbing while the priest casts. That is a shader layer every rig material carries
  (`src/render/characters/gloam_climb.ts`), so it draws on every tier, on the Lambert arm too,
  at the range the body itself draws, and no knob here can remove it: another player in the
  form reads as in the form everywhere. What the tiers shed is the decoration around it:
  - **high and above** draw the approved look in full: smoke off the lower body, the violet
    haze, the bubble that bursts every few seconds with its sparkles, a wake of eight stains,
    the pool draped on a twelve-cell grid, the full entry (smoke column, skirt, sparkles).
  - **medium** drops the sparkles, halves the wake, thins the smoke and the entry to seven
    tenths and drapes the pool on eight cells.
  - **low** (and every Lambert device) keeps the pool, its living rim, the entry's dark beat,
    ring and a thinned column, and a thin smoke; the haze, the bubbles and the wake go, and the
    pool is draped on six cells.
  The violet rim glow on the body is not part of this plan and follows no effects tier: it is
  the character rim every rig material carries where the device draws standard materials
  (`GFX.standardMaterials`), recoloured for the form. A device on the Lambert arm has no rim
  on any body, in or out of the form, whatever its effects tier (an iOS device can sit on the
  medium plan above and still be one). The dark legs and the halo do not depend on it.
  The pool never hides ground a player reacts to: it draws under every player and encounter
  floor effect (`docs/design/vfx-floor-layering.md`, the worked case), and the smoke under
  both too.
  The tier is the STATIC effects tier (`GFX.effectsTier`), never the FPS governor. Two further
  arms, both cosmetic: the smoke RATE thins with viewer distance against the fixed
  `CHARACTER_LOD_RANGE` anchor (never the live crowd band, so two viewers in one spot agree)
  and through the pooled cloud's own floored governor quality, the lever every continuous aura
  in `vfx.ts` answers to; past that range the pool is one flat stain under the feet instead of
  a draped grid. Under the viewer's reduced-motion setting, on any tier, the still read stays
  (dark legs on a frozen tongue shape, the pool on one still shape, the steady rim, the violet
  halo) and everything that moves goes: no entry beat, ring or column, no smoke, haze, bubbles
  or wake. The cast response stays, because it is the form answering what its wearer does.
  The setting is handed to the layer by the renderer every frame, so a pool fading out after
  its wearer left stays as still as it was.
- Ambient plant motion in the world: the foliage wind sway on canopies, bushes and grass
  cards, and the farm crops' idle lean (`src/render/farm_patches.ts`). This is the class
  boundary for the reduced-motion clause directly above, which is about a CHARACTER-borne
  identity effect and does not generalize to the scenery. The exempt class is the CONTINUOUS
  AMBIENT motion itself, the wind sway and the idle lean, and it is narrow in both
  directions. Neither is gated on `prefers-reduced-motion` and neither ever has been: the
  foliage sway reads only the STATIC `GFX.windSway` preset knob against the shared `uTime`
  clock the renderer advances every frame, and the crop lean is a per-plot phase advanced by
  `dt` and composed onto the bed's seat quaternion, so a crop always stands normal to the
  ground it grows in. The two share the class, not the clock. Note the binding time before
  reusing the knob, and note that it is NOT one story across the three wind paths: on the
  grass cards `GFX.windSway` is read inside `onBeforeCompile` and selects vertex shader
  SOURCE (`foliage.ts` `applyGrassShader`), while the cache key beside it
  (`grassCardProgramCacheKey`, `grass_cap_collapse_core.ts`) does not mention the knob, so a
  varying grass sway is a program-key change owing a prewarm story. On the impostor sprites
  (`foliage_impostor.ts`) and on the canopies and bushes (`foliage.ts` `addWind`, wherever it
  installs its hook at all, which today is every leaf material) the injected source is
  identical either way and the knob only sets the VALUE of `uWindStrength` or `uImpWind`;
  `addWind` also has an arm that installs NO hook, so on that arm the knob is a program change
  too. Even on the uniform arms it is not a live flip, which is the half a first draft of this
  paragraph got wrong in both directions: nothing retains those uniform objects, both are
  minted inside the compile hook at material-creation time, so a tier- or preference-varying
  sway means new plumbing or rebuilt materials on every path, never a uniform write. One more
  reader is easy to miss and is pinned: the renderer reports `windSway` in its quality bucket
  (`renderer.ts`), which `tests/perf_reporter.test.ts` asserts on. Price the arm you are
  actually taking. What is NOT exempt, and the two nearest examples
  are both inside the same subsystems: a camera-driven TRANSITION is a fade, not ambient
  motion, so `src/render/tree_hide_fade.ts`'s occluder ghost ramp honors the setting
  (`updateTreeHides` threads it in from `foliage.ts`); and an ability marker drawn in the
  world is not scenery, so `src/render/umbral_anchor_marker.ts` freezes its uTime to zero,
  which it can do precisely because it owns a PRIVATE `uTime` uniform rather than the shared
  clock. Gating the crops alone would make farm beds the one plant in the game that stops,
  which is a fidelity break rather than an accessibility win. The classification is a
  recorded maintainer read in the masterwrought Phase 19 ledger, ruling
  `qr-19-idle-sway-reducedmotion`.
- Terrain-detail shed under budget pressure (`src/render/terrain_detail_shed_core.ts`,
  `render_budget.ts`'s `detail` bucket). Ultra/insane's own terrain fragment knobs
  (`terrainRelief`, `surfaceDetailTaps`, `surfaceDetailClampK`, and worn-stone's matching
  parallax taps/clamp) are relief parallax steps at grazing angles and micro sun-shadow
  shading on the ground: depth CUES, never a mechanical read. A GOVERNOR-driven shed, same
  as the shadow cadence above: reading the LIVE budget governor is correct here because it is
  a perf-governor output like the grass/vfx levels, not a HUD tier knob, so the static-preset
  rule for HUD tier knobs does not apply to it. Dwell-hysteresis timed (shadow_cadence_core.ts's
  shape: sustained pressure before each shed step, sustained calm before each restore step,
  a dead band that holds the plan), and the applied level slews toward the stepped plan so a
  step is a short crossfade of the relief, never a one-frame pop at a chunk edge. The live
  0..1 level only ever pulls a knob DOWN toward high's own static profile (relief 1, taps 0,
  clamp 0, the floor every tier at or above high already ships), never past a tier's own
  request in either direction. A high TABLE session is untouched twice over: its `detail`
  band is not governable and its request equals the floor, where the mapping is a proven
  no-op (medium and low sit below it and are no-ops the same way). The governor admits the
  shed from the session's OWN request beside the band, so an Advanced session (tier high
  with the Terrain or Surface Detail dial raised above the floor) sheds like ultra does.
  What the level touches, and nothing else: the ground parallax offset, the ground micro
  sun-shadow shade term, and worn-stone's parallax offset, refinement taps and offset clamp;
  none of those shader terms carries any information a player acts on. Consumed as live
  uniform VALUES that weigh the shaders' EXISTING distance fades inside the same compiled
  branches (never a define, never a program relink, never a `.visible` or `.castShadow`
  write): the governor can only ever dim a cosmetic depth cue that already varies with
  viewing angle and distance, not remove terrain, change its collision height, or touch
  anything a player reacts to.
- Post-processing shed under budget pressure (`src/render/post_shed_core.ts`, applied by
  `post_shed.ts`, `render_budget.ts`'s `post` level). Under sustained over-budget readings the
  composer tiers shed their post chain one rung at a time, in this order: the tail SMAA gives
  way to the fused FXAA arm compiled into a twin of the output grade pass (the same arm medium
  ships), bloom drops its two smallest blur mips, bloom goes dark, and N8AO becomes a white
  passthrough (its evaluate and denoise passes skip; the scene still draws through its own
  scene pass). Edge anti-aliasing, bloom and ambient occlusion all filter or shade the
  DISPLAY-SPACE image after everything a player reads has been drawn into it: none of them
  adds, removes, hides, delays or repositions a body, a nameplate, a cast bar, an aura or a
  position, so an image with less AA, no glow or no contact shading carries the same
  information at the same time. A GOVERNOR-driven shed by design, like the shadow cadence
  above: it reads the live budget governor because it is a perf-governor output, not a HUD
  tier knob, so the static-preset rule for HUD tier knobs does not apply to it. The FLOOR of the level is still a pure function of the STATIC preset: the
  tier band (`GFX_BUCKET_BANDS[tier].post`, governable only on the composer tiers) plus which
  sheddable passes the session's own static chain built (`postShedFloor`), never a live
  reading, so two sessions on the same preset have the same rungs available. Every rung is a
  pass `enabled` flag or a one-time clear of a target the chain already allocated: never a
  program compile in a live frame (the FXAA twin compiles under the `post.initial-frame`
  prewarm), never a render-target reallocation, never a `.visible` or `.castShadow` write.
  There is no half-resolution AO rung on purpose: that switch reallocates the AO targets and
  relinks the AO program, which the scheduler contract forbids mid-fight.
- Deed Heraldry's decorative bloom (the Book of Deeds rewards worn in-world and on social
  surfaces). Heraldry is IDENTITY: it encodes no health, range, rank, or threat, so its
  forged seal, motif, material, and structural edge may never be hidden. The world seal and
  name ribbon are canvas shapes resolved from entity state on the same cadence as the title
  text. The player and valid-player-target headers, inspect banner, picker samples, and both
  picker previews consume the same canonical slug-to-palette-and-motif mapping. None accepts
  a graphics preset, tier, effects profile, or governor input. `tests/deed_border_accent.test.ts`
  pins those identity arms and the four normalized motif paths. The ONE tier-scaled quantity
  is outer box-shadow bloom, which rides `--fx-shadow` and may reach 0 on low. Structural
  borders, inset edges, seals, motifs, and material fills remain. The target reveal repaints
  on the existing low-tier target-frame body throttle (about 10 Hz, target swap bypasses), a
  redraw-smoothness shed this list already sanctions for the portrait. Party, pet,
  target-of-target, NPC, mob, and object frames receive no heraldry on any tier.

- The armour DYE of a picked outfit colorway (`src/render/characters/armor_dye.ts`,
  `outfitDye` in `modular.ts`). The colorway itself is IDENTITY the player chose in the
  creator, so it may never be dropped outright; what a tier with no shader stage may shed is
  its FIDELITY. On standard tier and above, `attachArmorDye` remaps the atlas's steel, trim,
  leather, and cloth zones independently in a fragment shader. On low tier, every rig
  material rebuilds as flat Lambert with no `onBeforeCompile` hook to run that shader in, so
  `outfitDyeFallbackHex` (`modular.ts`) stands in with a single, value-normalized multiply
  toward the colorway's own hue: a rougher, whole-armour approximation of the same colour
  rather than the atlas's undyed default. Pinned by `tests/tinted_material.test.ts`.

- Edge anti-aliasing, and WHICH edge anti-aliasing a tier gets. High and above run the SMAA
  tail; medium (and any mix that resolves to the grade-only chain) runs the FXAA arm fused
  into `OutputGradePass`; low and the memory-constrained WebKit rungs run none, because they
  have no grade pass to fuse into. All three arms filter the display-space image AFTER
  everything a player reads has been drawn into it, and none of them removes, hides, delays,
  or repositions anything: an aliased silhouette and an anti-aliased one carry the same
  information at the same time. Which arm a session gets is a pure function of the STATIC
  device policy (`gfxAaPolicy`) plus the Anti-Aliasing dial, never of the frame-budget
  governor, so it cannot vary between two players standing in the same spot.

- Not a tier knob, recorded here so it is never mistaken for one: the indoor presentation
  of a walk-in interior (`src/render/interior_camera.ts`). While a player stands inside a
  registered interior (a walk-in placed town building, or the Mirefen tavern), the plates and
  chat bubbles of bodies OUTSIDE it draw only when the camera sees them through an opening (its
  door), never through a wall (while the camera still follows the player in through the door
  from outside, the player's eye decides the same way), and the camera keeps to the room. It
  reads no preset, dial or governor: every player, on every device, standing in the same spot
  sees the same thing. The Mirefen tavern's walls are the ones the sim's line of sight already
  respects (`builtStructureColliders`), so a body behind them could not be targeted by a spell
  anyway. The unit frame of a selected target is untouched. Pinned by
  `tests/nameplate_interior_gate.test.ts` and
  `tests/interior_camera.test.ts`.

- The canvas resolution of the harbor route plates on the iOS memory profile
  (`harborRouteMarkerPlateCanvasSize` in `src/render/harbor_route_marker_core.ts`). The
  destination name a player reads to choose a ferry is ACTIONABLE, so it is painted on every
  tier and every profile; what the iOS memory profile sheds is the resolution it is painted
  at, half each side, to keep canvas and texture memory under the WebKit page ceiling. Every
  paint metric (the keyline, the lift under the ink, the fit loop's font floor and step)
  scales with the canvas (`harborRouteMarkerPlatePaint`), so the lettering fills the same
  share of the plate and a long localized name shrinks exactly as far on both sizes. On a
  phone the plate covers fewer render pixels than the half-size canvas at any ordinary
  reading distance, so what the player sees does not change; on a large iPad close up the
  name is magnified and softer, never smaller, hidden or clipped. The size is a pure function
  of the STATIC platform profile (`GFX.iosMemoryProfile`), like the anti-aliasing arm above,
  never of a preset or the frame-budget governor.

- The Spell Effects option (Graphics, Display card; `src/render/spell_effects_switch.ts`). A
  player preference rather than a tier knob, held to the same rule. Off drops the cosmetic
  spell visuals whose CASTER is on the player side (a player, or a pet with an `ownerId`),
  the viewer's own included: the ability painter's cast, travel, impact and linger
  compositions, the per-entity holds those casters caused (windup orbs, buff orbits,
  shells, ground discs, a player's DoT marks on a mob), the pooled spell particles, the
  class spell visuals outside both, and the spell light pulses. Everything a mob, boss or
  other creature casts keeps drawing on every setting, because an enemy effect is often
  the in-world read of a mechanic (a bomber's fuse flash, the beam showing which add heals
  the boss, a death-throes warning nova, a breath cone). An effect is attributed to the
  event that caused it, not the body it lands on (`enterSpellEvent` in the renderer's
  event dispatch). An effect with no attributable caster always draws, so a gap can only
  show too much: that covers events that name no caster and spell cues whose ability no
  player class owns (an encounter mechanic that names the player it resolves on, such as
  the hoard boss's soul catch, is not that player's spell). Per-frame holds are attributed
  by their own caster (`spellEffectsMutedBy`, an aura's `sourceId`), so a boss's mark on a
  raider (the Soul Rend sparkle) and an enemy's debuff on a player keep drawing. For a
  muted caster the painter takes its refused-cast arm (`refusedTelegraphs`,
  `areaTelegraph`), so the terrain-draped area ring and the rig's windup clip survive,
  including the ring on every pulse of a lingering zone, which is the footprint a player
  chooses to stand in or leave once its particles are gone; the hard-crowd-control band
  and the taunt attention mark are held over every body whoever cast them. A muted
  player's own proc, ward and queued-swing cues go too; the HUD buff icons and action bar
  carry the same state. Cast bars, nameplates, floating combat text and every HUD read never consult
  the option. The shared pooled emitters that also carry non-spell reads (a delve shrine's
  sequence pulse via `src/render/world_cue_fx.ts`, a lit wardstone, a minigame power-up,
  melee hit sparks) never consult it either; spell call sites use gated twins
  (`Vfx.spellNova` and siblings). Pinned by `tests/spell_effects_switch.test.ts`.

The test for any new tier knob: if a knob hides or delays something a player READS AND REACTS
TO, it is not allowed. If it only reduces visual richness or redraw smoothness, it is fine.

## Current implementation (frontend-modernization v0.16.0)

The HUD effect tier is the player's STATIC graphics preset (`data-fx-level`, resolved by
`src/game/ui_effects_profile.ts`), never the FPS auto-governor. Per-element knobs live in
`src/game/ui_tier_knobs.ts`. Only the `low` tier sheds; medium / high / ultra are
byte-equivalent to pre-tiering.

What each knob does, and why it is gameplay-neutral:

- FCT (floating combat text), `src/ui/fct_painter.ts`: on low, caps live floaters
  (`fctMaxConcurrent`) and shortens their lifetime (`fctTtlScale`), so a burst sheds sooner.
  Every floater is still spawned on every tier, including the player's own non-crit hits, so no
  damage number is ever hidden. The only crit knob left is the CSS crit-emphasis gate
  (`[data-fx-level="low"] .fct.crit`), which keeps the number and drops only the scale/pop.
  Cosmetic: server-authoritative damage is unchanged and the HP bars and combat log also carry
  the numbers.
- Minimap, `src/ui/minimap_painter.ts` + the hud cadence gate: on low, redraws at about 4 Hz
  instead of 10 Hz. Cosmetic: the minimap never draws enemy players (only PvE aggro mobs and
  allies), and the same aggro signal is full-rate in the 3D world and on nameplates.
- Auras, `src/ui/auras_painter.ts`: on low, the visible-count cap is DEBUFF-PRIORITY. The
  player's own buff bar (`createAurasView('buffs')`) and debuff bar (`createAurasView('debuffs')`)
  are two separate view instances; the cap sheds BUFF overflow only
  (`if (!s.isDebuff && rendered >= cap) continue`), so a debuff is never culled. Full tiers are
  byte-identical (cap is +Infinity). The player's OWN buff and debuff bars are never tier-gated:
  they repaint every frame on every preset, because your own debuffs are the ACTIONABLE read
  named above. The TARGET's (non-self) debuffs strip (`createAurasView('all')`, which
  interleaves buffs and debuffs in sim-application order) is likewise never tier-gated: it can
  carry a purgeable buff, an allied maintained buff, or a group-coordinated foreign debuff that a
  player reacts to, so it repaints every frame on every preset just like the player's own bars.
  **The 2026-08-26 buff-bar overflow badge:** the shed itself stayed a silent count for a while
  (a player on low with more than `AURA_VISIBLE_CAP_LOW` buffs simply saw fewer icons than they
  had, with nothing distinguishing "hidden" from "gone"), which read as a bug report even though
  no rule here was actually violated. The fix restores no information (the classification above
  is unchanged: a buff icon is still cosmetic, and the cap still never touches a debuff); it only
  makes the shed HONEST. `AurasPainter` now accepts an optional `overflowEl`, a static sibling
  `hud.ts` mints once into `#buff-bar` ahead of the pooled aura nodes; on a paint that actually
  sheds N buffs, the badge shows a dashed "+N" tile (`hudChrome.unitFrame.buffOverflowLabel`)
  with a native tooltip (`hudChrome.plurals.buffsHidden`) explaining that those buffs are still
  active. Full tiers never see it (the cap never bites there), and neither does the debuff bar or
  the target strip (their `overflowEl` stays null: neither can ever shed).
  **The 2026-08-27 short-buff priority pass:** player feedback on the overflow badge (PR #3668)
  pointed out that an HONEST shed is still a shed: a tank's Raised Guard (2 charges, 6 sec active
  mitigation, 12 sec recharge) applied AFTER a wall of long-lived raid buffs could still lose its
  icon to them under the flat first-N cap, hiding the one piece of timing information a tank
  actually needs from the bar. The selection itself is now priority-ordered, not just honestly
  reported: `AurasPainter.paint()` delegates the shed decision to
  `aura_overflow_priority.ts::selectShedSlots`, which keeps `cap` ordinary buffs (exempt slots
  render on top, unconditionally, exactly as before) but fills that budget with short-duration
  buffs FIRST (`AuraSlotState.shortDuration`, `auras_view.ts::isShortDurationBuff`, at or under
  `SHORT_BUFF_PRIORITY_SEC` = 60 sec, the natural gap in the content catalog's selfBuff
  durations between active-cooldown buffs and raid/world buffs) and only sheds a long-duration
  buff once every short one already fits. This restores no NEW information a full tier does not
  already show (a long buff was always the one shed on low; this only changes WHICH long buff,
  never whether a debuff or an actionable/always-visible buff sheds), so the rule above is
  unchanged. The same PR also added an opt-out: "Always Show All Buffs"
  (`game.settings.alwaysShowAllBuffs`, Interface panel, Frames tab, off by default) makes the
  buff bar's own `AurasPainter` report the 'ultra' tier to `auraVisibleCap` regardless of the
  real preset (`Hud.buffBarFxTier()`), so the cap never bites for a player who opts in, at the
  cap's usual per-frame cost. It touches only that one painter instance; every other low-tier
  knob (FCT, minimap, the debuff bar, the target strip) is unaffected, so this is a player
  PREFERENCE layered on top of the STATIC preset, never a second preset-like governor.
  **The 2026-09-01 Well Fed cosmetic-shed ratification:** the farming packet's Phase 11 QA left
  one fairness READ open against this classification. Well Fed runs 600 sec on the farm buff
  dishes and 900 sec on the apex plates, an order of magnitude past `SHORT_BUFF_PRIORITY_SEC`, so
  it sits in exactly the long-duration bucket the priority pass above sheds FIRST, on the one
  preset, taken from the player whose only cue to re-eat is that icon. RULED
  (`qr-19-aura-visible-cap-low-fairness`, under `qr-19-best-for-project`): the classification is
  RATIFIED and Well Fed stays sheddable. The icon is upkeep, not an action: the buff runs whether
  or not it is on screen, the honest plus-N badge names the shed instead of hiding it, and Always
  Show All Buffs opts a player out of the cap entirely. Exempting it would spend one of the eight
  low slots permanently and set a precedent every flask and every raid buff could claim, eroding
  the cap the low preset exists to enforce. The one part of the QA note still simply true was that
  nothing pinned the contract either way; `tests/professions_graphics_fairness.test.ts` now does,
  over the real `selectShedSlots`: a 900 sec Well Fed slot sheds, a debuff does not, an
  `ALWAYS_VISIBLE_AURA_IDS` id does not, exempt slots do not spend the cap budget, and the
  `'ultra'` override never caps at all.
- Target frame, hud + `unit_frame_painter.ts`: on low, the target frame BODY (HP / level /
  portrait) refreshes at about 10 Hz; a target SWAP bypasses the throttle
  (`nonSelfRepaintDue`), and the cast bar and the debuffs strip are both painted OUTSIDE the
  throttle (full rate, so interrupt timing and target aura reads are never degraded). Cosmetic:
  100 ms is below the reaction loop and target HP is a coarse read.
- Party frames: deliberately NOT tiered. Party-member HP is a healer's only actionable signal,
  so it stays on the 4 Hz mediumHud band for EVERY tier. (An earlier draft throttled it to
  2 Hz on low; the re-audit removed that. The perf win was illusory anyway, because
  `updatePartyFrames` already short-circuits an unchanged party via its HP-bearing signature.)

### The 2026-06-26 fairness re-audit

A senior re-audit (a five-dimension adversarial review plus a coverage reviewer) found that the
original P14a, while correct and spec-compliant, had drafted two gameplay-relevant sheds. Both
were fixed:

1. The aura cap was a flat first-N cap that could hide a player debuff past slot 8 on low while
   every other tier showed it. Now debuff-priority (never culls a debuff).
2. The party-frame 2 Hz throttle delayed a healer's HP reaction on the preset large-raid players
   pick. Removed; party HP is full-rate on every tier.

Commits on `feature/frontend-modernization-v016`: `8aba739d` (aura debuff-priority cap),
`ae619faf` (party full-rate + the `nonSelfRepaintDue` swap-bypass), `82721b18` (minimap token
cache), `119b47fa` (FCT drop-kind uniformity test), `4915b6b7` (docs).

### The world map's open-sea limit (2026-08-03)

Not a graphics-preset shed, but the same question asked of a MAP read, and the answer landed
somewhere worth recording: the map now marks the swim-fatigue limit LESS than it used to, on
purpose.

The zone map used to colour water with two palettes a stark distance apart, split by the sim's
swim-fatigue predicate (`inHollowOpenSea`): safe water light, the lethal open sea near-navy.
That predicate is a rectangle test, so the two met at a hard straight step through open water
and the map read as a lighter box pasted on a flat sea. The sea is now one shallow-to-deep ramp
that the limit's nearness walks (`src/ui/map_open_sea_edge_core.ts`, consumed by
`map_terrain.ts`), and the boundary is not drawn at all.

That is defensible because the map was never the load-bearing signal. `src/sim/fatigue.ts`
raises an on-screen error toast the moment a swimmer crosses, repeats it every 4 seconds, logs
it, and gives 8 seconds of grace before the first damage pulse: real time to turn around,
delivered to a player who is looking at the world rather than at the map. A rule drawn across
open water restated that worse, for the cost of a straight line through the sea.

The rule this leaves behind: check WHERE a signal actually reaches the player before treating a
cosmetic surface as though it carried the read. `tests/map_terrain.test.ts` pins the outcome in
both directions, including that no pixel near the limit is drawn brighter than the water inside
it, so the boundary cannot creep back in as decoration.

### Low-tier rocks with a real collider stayed invisible (2026-08-15)

Not a HUD tier this time: the same principle applies to a WORLD-scenery LOD trim, and the
answer is that a physical collision is the sharpest form of actionable information there is,
sharper than anything on this list so far.

`src/render/foliage.ts` sheds triangle count on `GFX.leanFoliage` tiers (Low, and Medium on a
weak integrated GPU) by randomly dropping a fraction of scatter decorations from rendering. That
trim treated every rock the same, with no awareness that `src/sim/colliders.ts` had already given
some of them a real physical collider (rocks at or above `ROCK_COLLIDER_MIN_SCALE`). The sim side
is correctly tier-agnostic (the server is authoritative and knows nothing about a client's
graphics preset), so the collider always existed; only the client's decision about what to draw
was missing the check. A player on Low could walk into an empty-looking patch of ground and be
stopped by a rock they could not see.

The fix is a shared predicate, `decorationHasCollider` (`src/sim/decoration_dims.ts`), consumed
by both `colliders.ts` (which already had the same check inline; it now calls the named,
shared version instead) and a new pure core, `src/render/foliage_decimation_core.ts`
(`survivesLeanDecimation`), which exempts any rock the predicate calls solid from the trim before
falling back to the previous tuned keep rates for everything else. Trees carry the identical
architectural gap (every tree/tree2 trunk gets an unconditional collider, with no size gate at
all), but a correct fix there would exempt effectively every tree from the trim, a much larger
triangle-count and frame-time tradeoff on the weak/software GPUs this tier targets than the rock
fix is, so it was tracked separately rather than folded in blind at
levy-street/world-of-claudecraft#3415: see the entry below, where its decimation-trim half is
fixed for real (the distinct bucket-culling half identified there is fixed in its own entry
below). A second,
unrelated invisible-collision gap was found in the same review, in the Evergarden's parterre
beds and garden-biome pines (a zone-curation exclusion, unconditional on every preset, not this
tier trim), tracked at levy-street/world-of-claudecraft#3417 and still open.

The rule this adds to the list at the top: ACTIONABLE now explicitly includes "the presence of
any entity a player can physically collide with", not only HUD/map reads. A render-side decision
about what to draw must never diverge from what the sim decides a player can be blocked by.
`tests/foliage_decimation_core.test.ts` pins the predicate itself, and
`tests/foliage_decimation_wiring.test.ts` source-scans `foliage.ts` so a future re-inlining of
the old hash-vs-keep-rate filter (which is exactly what caused this) fails loudly instead of
silently reopening the bug behind a green core test.

### Low-tier trees with a real collider stayed invisible too (2026-08-20)

`levy-street/world-of-claudecraft#3415` (opened alongside the rock fix above) was closed as
completed on 2026-08-17 with no linked commit or PR: the gap it tracked was never actually
closed. A player reported the live symptom again on Low graphics: a tree visible from one camera
angle, then gone after a small camera turn, while still blocking movement in a straight line.

The deliberation the issue asked for (accept the full triangle-count cost, or invent a cheaper
"kept but budget" stand-in visual) resolves the same way the graphics-fairness principle at the
top of this file already states it: a preset may shed COSMETIC richness, never ACTIONABLE
information, and there is no "unless it is expensive" clause. A collider a player cannot see is
the sharpest form of hidden actionable information there is, so the answer is the rock fix's
exemption, generalized: `survivesLeanDecimation` now exempts ANY decoration `decorationHasCollider`
calls solid, not only rocks. Since every tree/tree2 trunk carries an unconditional collider, this
removes the lean-tier trim for trees entirely; the hash-based keep rate that used to thin them
(0.68 standard materials / 0.46 otherwise) is now unreachable dead weight and was deleted along
with the tree-specific branch in `leanKeepRate` (renamed `leanRockKeepRate`, the only decoration
kind that can still lack a collider).

This is a real, accepted frame-time tradeoff on the weak/software GPUs `GFX.leanFoliage`
targets, not an oversight, and it is smaller than it first looks: the LEAN arm never had
impostors to begin with (`src/render/foliage_lod.ts`'s own header: "THE LEAN ARM HAS NO
IMPOSTORS AT ALL: past the tree-detail distance its trees simply end"), so a tree exempted
from the decimation trim does not draw at full detail out to the render horizon, only out to
the same `treeDetailDistance` every other lean-tier tree already ends at. It also still holds
every species to a single model variant per bucket and skips shadow casters entirely on
`GFX.leanFoliage` (both unconditional on this tier, collider status aside). Correction from an
earlier draft of this entry: the bark-cull and billboard-impostor sheds do NOT apply here at
all; `cullBark` requires `GFX.standardMaterials`, which is false for the plain Low preset (it
only fires on the lean-MEDIUM weak-integrated-GPU cohort), and impostors require
`!leanFoliage`. Neither was ever part of what a lean-tier tree degrades through.

`tests/foliage_decimation_core.test.ts` pins the new behavior directly (a tree at either scale
extreme survives the unluckiest possible hash draw, on both material tiers), and
`tests/decoration_dims.test.ts` already pinned `decorationHasCollider`'s tree arm before this
fix, so the only thing that changed is `survivesLeanDecimation` actually trusting it for every
decoration kind rather than only rocks.

**A second, distinct mechanism used to hide a collider-bearing rock, and every bush, fern and
mushroom around it, on this tier, found during this entry's own review and fixed in its own
change:** `bucketVisible()` (`src/render/foliage_lod.ts`) culls a whole scatter bucket by
comparing CAMERA distance to the bucket's CENTER against a numeric cap, and the shipped world's
buckets run 273-307 yards in radius (two columns splitting the world in half, times depth
bands), against an effective 106-190 yard lean-tier rock cap. A player standing right next to a
rock near a huge bucket's edge, whose content-weighted center is far away, had the rock's entire
InstancedMesh set invisible while the sim's collider (which knows nothing about camera position)
kept it solid: the same invisible-but-solid shape, through a real-time, camera-position-dependent
path. Because the probe is the camera, not the player, a third-person orbit moved it by the
camera's own offset, which is what a player saw as rocks and bushes popping in and out "at
certain angles" on Low. Tracked at levy-street/world-of-claudecraft#3525; fixed as follows.

The fix keeps the center rule for every row it was designed for (the near-fill density cull and
the early bark cull, whose measured cost of a near-edge probe was ~4.6x the foliage triangles)
and gives the lean rock and dressing rows an explicit opt-in, `maxNearEdge`: their slab survives
until its NEAREST instance crosses the cap. On its own that would keep a half-slab of live
boulders past the cap, so the same change binds those rows' vertex-shader collapse window
(`foliage_collapse.ts`, roles `rock` and `dress`, which the lean arm previously left at `plain`
and the fog wall) to the very same cap through one shared per-frame resolver,
`src/render/foliage_frame_windows_core.ts`: every instance past the cap is a vertex-shader
early-out, never a rasterized triangle. The accepted tradeoff is therefore one extra draw call
per surviving slab plus the vertex-shader cost of its collapsed instances, on the lean tier only;
the sprite arm already measured these rows radius-aware against their swap and is unchanged.
Measured with `scripts/rock_bucket_cull_visibility_shot.mjs` (Low preset, offline world, the
Willowfen pose in the fixing PR's before/after captures, foliage `perfStats()` at the
capture frame): before, 24 submitted slabs (all tree rows: at that pose the center rule had
culled EVERY rock and dressing slab, which is the bug); after, 47 slabs (24 tree, 8 rock, 15
dressing), with submitted triangles rising from ~1.71M to ~2.21M, of which the rock and dressing
share (~0.51M) is what the per-instance window collapses beyond the cap. Draw submission and
vertex-shader work are the honest cost; fragment work past the cap is zero. If a Low-tier perf
tour ever shows that vertex cost biting, the next lever is finer x-splitting of the rock and
dressing slabs (shrinking their radius), not a return to the center rule.
Near-fill trees keep the center rule: their cap carries a per-bucket reveal jitter the shared
shader window cannot express, and every tree already stays visible to the runtime detail
distance (issue #3526), which is the collider-visibility guarantee that matters for a trunk. Two
deliberate edges: a sprite-arm build whose impostor bake failed keeps its rock and dressing rows
drawing to the fog wall (they were registered expecting a sprite behind the swap, so the resolver
keys the cap binding on the BUILT far-field policy, `impostorsActive`, not just the live sprite
flag); and on the sprite arm ferns and mushrooms, which have no sprite side, still take the
center-keyed dressing cap, so a fern under the player can still drop with the orbit on Medium and
up. That residue is cosmetic only (no dressing kind carries a collider) and is left for a
follow-up rather than paid for with live triangles here.

### Low draws no grass or ground flowers (2027-01-01)

`GFX.grassRadius` is 0 on the Low preset (phones included) and on Advanced with Foliage Density
at Low, and 0 builds no grass ring: no tufts and no ground flowers. At those densities the sparse
tufts read as litter on ground that is already tinted green. It is fairness-neutral for the reason
given for `GFX.grassCardsPerTuft` below: the layer is non-occluding and carries no collider, so
removing it can only reveal slightly more ground. The Thornhollow battleground's own tufts follow
the same knob: they top out near half a yard, so they never concealed a player. The render
budget governor is deliberately unchanged: its grass rung still steps with nothing to shed, because
pinning it at the floor leaves the lighting and VFX rungs unlocked through recovery and lets them
cycle on a session hovering near budget.

What stays on Low: bushes, ferns, trees and rocks; the pink flower ring that marks the Thornpeak
cave mouth (`hollow_gates.ts`) and the Nightbloom's glowing lumen blossoms (`night_features.ts`),
which are placed landmarks rather than scatter; and any grass patch a map author placed by hand
(`placed_assets.ts`).

### The foliage tier ladder gained three knobs (2026-09-02)

Three foliage costs used to be flat across the whole tier ladder above lean, and all three are
now derived per tier. Each is cosmetic richness and none of them hides or delays anything a
player acts on, but the tree one deserves its reasoning written down rather than assumed.

- **`GFX.grassCardsPerTuft`** (`src/render/grass_tuft_cards_core.ts`): alpha-tested quads per
  grass tuft. Lean 2, medium and high 3, ultra and insane 4; the shed card is the near-horizontal
  sky-facing one. Grass is the one scatter layer the constrained profile is already allowed to
  thin, precisely because it is NON-OCCLUDING: it carries no collider, hides nothing a player
  reacts to, and `gfx.ts` deliberately keeps every tier on the full tree and rock placement set
  for exactly that contrast. Dropping a card can only reveal slightly more ground, never less.
- **`TREE_DETAIL_FAR_BY_TIER`** (`src/render/foliage_lod.ts`): how far real tree geometry reaches
  before the baked sprite impostor takes over. This one moves a REPRESENTATION per tier, so it is
  the one that needs an argument. The impostor is a picture of the same tree at the same base,
  height, tint and sway, so a tree past the handoff is neither missing nor see-through and the
  invisible-but-solid shape above cannot arise. The load-bearing fact, though, is arithmetic: the
  nearest handoff ANY tier can take in clear air is `SPRITE_SWAP_MIN` (150 yd), undercut by at
  most `IMPOSTOR_SWAP_FADE` (24 yd), and 126 yd is outside `PLAYER_INTEREST_DROP_RADIUS` (100 yd),
  the radius at which the server will even tell a client another player exists. So no tier can
  differ in how a player standing behind a tree reads, because on every tier that tree is still
  real geometry wherever a player can be.
- **`GFX.canopyDetailTaps`** (`src/render/canopy_detail_tier_core.ts`): triplanar taps per
  surviving leaf fragment, 0 below ultra, 3 on ultra (the AO half), 6 on insane. Fragment shading
  only, no displacement and no silhouette change, so it cannot move what a canopy occludes.

### Zone-feature dressing sheds by apparent size, on every profile (2026-09-08)

The bespoke biome dressing (the Willowfen's lily rafts, reeds, mushroom and log
patches) is culled per registered group against the session's cull distance, and on
several profiles that distance is far enough to draw clutter nobody can resolve: the
far-vista arm culls at the detail horizon (700 to 850 yd) with the scene fog parked past
924, and the constrained-memory profiles run the classic arm with a fog that eases out
to 700 yd. On both, a 6,000-triangle raft five yards across was drawn at 500 yd as a
blob a few pixels wide. The sweep (`src/render/zone_feature_sweep.ts` over
`zone_feature_visibility_core.ts`) now also sheds a DRESSING group once its largest
instance would span under `ZONE_FEATURE_MIN_APPARENT_PX` (8) at a fixed reference view
(720 px tall, the 60 degree base FOV), with a 10 percent hysteresis band. The reach is
derived from the group's real instance size, never a per-family distance table, so a
one-off giant model keeps its whole group to the horizon with nothing written anywhere.

It applies on EVERY profile, not only where the far vista runs, and the cull distance
still applies on top, so the stricter of the two decides. At low (fog 340 yd) the fog is
stricter for the lily rafts, whose reach is 406 yd, and the reach is stricter for the
reeds, mushrooms and logs, whose shipped models put theirs at 224 to 287 yd. Gating it
to the far-vista arm was the first shape and it was wrong: measured on an Iris Xe at
medium under the constrained-memory profile, the cells without the reach cost 19 draws
in the Eastbrook view for 2 percent fewer triangles, where the reach turns the same view
into 1 draw and 91,152 triangles against 5 and 2,335,276.

Why it is fair: the families it applies to carry no collider and no interaction (the
Willowfen's collider family, the willows, is never sized and keeps the distance rule
alone), so a shed only ever removes a few-pixel blob, never something a player walks into
or acts on; the reference view is a constant, so what is drawn never depends on the
window or on the FPS governor; and the reach for the smallest shipped scale sits far
outside the range a player acts in (past 180 yd on a unit model at the fen's smallest
scale). The cost is a pop at the reach, larger on a 1440p or 2160p client than at the reference
view; the band keeps it from flapping. Where the reach fires inside the fog (at low a
reed, mushroom or log cell goes at 224 to 287 yd against a 340 yd fog) the object was
already 48 to 76 percent blended into it, so the pop is fainter there than on the vista
tiers, where it happens in clear air.

### The Frame Rate Limit is a pacing choice, not a tier knob (2026-09-18)

The Frame Rate Limit (`src/game/frame_cadence_core.ts`, the System card's `frameRateCap`
option) renders on a divisor of the display's measured refresh rate: about 30 on a 60 Hz
display is every second refresh. It is a new class in this document. It is not a tier knob
(no ceiling is ever decided from the preset, and the preset never reads the limit; the
preset only SCOPES what the automatic mode remembers, in
`src/game/frame_cadence_auto_memory.ts`, because a verdict learned on Ultra must not be
reused on Low) and it is not a governor bucket (it removes no richness itself; while the
automatic mode is still forming a verdict it does hold the governor's RECOVERY, so
richness the governor already shed stays shed a little longer, cosmetic only and bounded:
a provisional hold ends within 300 s of readable play, a probe within 90 frames, a
probation within 120 s of readable play); it changes how often the whole picture is
redrawn, exactly as a slower display would.

Why it is fair. Nothing a player reads is hidden, thinned or delayed relative to the
picture: the cast bar, the debuff strips, target and party health are all painted on
every rendered frame, so they are as current as the world they sit on. The price is
presentation latency, and it is bounded and stated: at most one chosen interval, 33 ms
at a ceiling of 30 on a 60 Hz display, which is what a 30 Hz display costs and well
inside the redraw tolerance above (about 200 ms). The limit never paces under 24 images
per second (`MIN_CEILING_FPS`), which also keeps a rendered interval under the 50 ms
input tick. Most of what a player DOES is not frame-paced at all: keyboard and mouse
ability presses fire from the key event, and movement reaches the server as 50 ms wall-clock input ticks whatever the
frame rate, so movement speed is identical on every machine and at every limit; only
how soon a change of movement intent is noticed follows the rendered frame, which is
the same one-interval bound. A gamepad is the exception: it has no events, its buttons
are polled once per rendered frame (`gamepad.poll` in `frame()`), so a pad press is also
noticed up to one chosen interval later, again what a slower display costs. A machine the limit is meant for already runs at that
rhythm, unevenly; the limit makes it even.

The automatic mode is measurement-driven by design, like the governor's sheds: it
lowers the limit only on a machine that demonstrably misses its display's slots, and a
player's explicit choice always wins over it. Once it has settled it holds: the limit
then changes only on something the player did (a preset, the render scale, the display,
the window's size class, choosing Auto again), downward when the rhythm in force is
demonstrably missed, or through a small per-session budget of probes that last a few
frames. The one gameplay reading it takes, `player.inCombat`, only ever POSTPONES or
ABORTS a probe: a fight never changes what is drawn or when, it only keeps the automatic mode
from spending frames during one (`src/game/frame_cadence_calm_core.ts`). The static-preset rule still holds in
full for the HUD: the limit is never an input of `src/game/ui_effects_profile.ts` or
`src/game/ui_tier_knobs.ts`, so no HUD knob can ever move with it.

### The camera ghost is dithered on low and medium (2026-09-22)

A structure or a tree that stands between the chase camera and the player turns into a
see-through ghost. On the high tiers the ghost is a smooth blend: the material flips
`transparent`, which three keys as a second program per hideable material, and those twin
programs are a large share of the cold shader compile cost on Windows. On low and medium
(`GFX.ditheredGhostFade`, the Advanced "Camera Ghost" dial `ghostFade`) the ghost is a
screen-door stipple instead: the material stays opaque and drops fragments on a 4x4 ordered
pattern (`src/render/occluder_dither_fade.ts` for structures,
`src/render/instanced_dither_fade.ts` for one instance of a batch: trees, the Yumi maze
walls, the battleground placements), so no second program exists.

Why it is fair: both styles ghost the SAME occluders on the same frame test, at the same
rest level, so what a player can see through a wall or a trunk is the same information on
every tier. Two cosmetic things differ: the look of the ghost, and its shadow (a dithered
instance stays in its batch and keeps casting, where the blended stand-in casts none). The dithered style never waits on a fade
gate (there is no program to link), so its ghost is never later than the blended one, and
it moves in one step both ways where the blended one eases over a few frames (a partly
dense stipple reads as noise, so the dithered style takes the reduced-motion path). The
blended tiers therefore reach the full see-through a few frames after the dithered ones:
a cosmetic ease on the tiers that chose it, the same one the reduced-motion setting
already removes, and never a hidden entity.
The choice reads the static preset or the player's own dial, never the FPS governor.

### The dungeon mechanic hints are a player's choice, not a tier knob (2026-10-13)

`settings.showDungeonHints` (Options, Interface, Combat: "Dungeon mechanic hints", on by
default) lets a player hide the ADVISORY dungeon alerts: the tip panel in the dungeon prompts'
slot that names a mechanic and says what to do about it (the encounter alert family the
`DungeonPrompts` composer paints for the Sunken Bastion's crown, the Wildheart Basin, the
Gravewyrm Sanctum and the Hollow Crypt). It is the same class of switch as the Target dots
frame and the aura tracks: an interface preference the PLAYER sets for themselves, so it is
not a fairness question the way a preset is. What keeps it honest is that it stays one:

- No graphics preset, effects profile, tier knob or governor reads or writes it. The HUD hands
  the composer the setting's own boolean and nothing else, and the alerts themselves are still
  never tier-gated: with the setting on, they paint every frame on every preset.
- It governs advisory text only. The prompts a player presses or steers by are outside it
  (`DUNGEON_PROMPT_ADVISORY` in `src/ui/hud/dungeon/dungeon_prompt_policy_core.ts`): the Iron Cage
  escape, Gaoler Ossick's chain alert (the links left and the shackle's reach are a live gauge)
  and the use prompt. A hidden alert never holds the prompts' shared slot, so the use prompt
  shows exactly as it does with no alert up.
- It touches nothing outside that panel: ground telegraphs, cast bars, auras and nameplates
  have no read of it.

### A context restore holds the 3D view for at most 3 s (2026-09-27)

When the browser loses the WebGL context and gives it back in place, three rebuilds every
program, texture and render target at its next use. Drawn as is, the first frame after the
restore linked everything on screen at once: the whole page froze, HUD and input included
(2.3 s on an RTX 3090, 3.3 s in a traced AMD session). The restore host
(`src/render/context_restore.ts`) now withholds only the world draw while the visible scene
links off the main thread, through the same `worldDrawHeld` seam the blocking arrival uses
(`src/game/presentation_gate.ts`), with a small "Restoring graphics" note over the view.

Why it is fair: it is not a tier knob and never reads the FPS governor; a browser context
restore triggers it, identically on every preset and online or offline. The canvas was
already blank for the whole loss before it. The hold ends when the visible set is linked
or at `CONTEXT_RESTORE_HOLD_MAX_MS` (3 s, the offline arrival bound), and that bound is
read at every query (`src/render/context_restore_hold.ts`), so a release that never ran
cannot extend it. During the hold the sim, the network, input and the whole HUD stay live:
unit, party and target frames, cast bars, auras, and the nameplates, which the renderer
still updates with the world draw skipped. The alternative it replaces froze all of those.
Pinned by `tests/context_restore.test.ts` (the bound, the release on a second loss) and
`tests/presentation_gate.test.ts` (the hold as a second owner the arrival cannot release).

## Enforcing guards

- `tests/auras_painter.test.ts`: a debuff past the buff cap still renders; an all-debuff bar
  exceeds the cap; the cap is byte-identical on full tiers. The "overflow badge" block pins the
  new honesty affordance: hidden and blank under the cap or on a full tier, revealed with the
  EXACT shed count once the low-tier buff cap bites, the shed count excludes a debuff that
  rendered past the cap (only dropped buffs count), a painter built with no `overflowEl` never
  touches one, and the count clears again once the buff count drops back under the cap.
- `tests/ui_tier_knobs.test.ts`: the LOW shed constants are literal-pinned; a `Hud.fxTier()`
  source-scan proves the knobs read the static `data-fx-level` stamp and never the FPS
  governor; a source-scan pins that party frames are not tiered.
- `tests/architecture.test.ts`: `ui_tier_knobs.ts` is a registered UI_PURE_CORE (no governor,
  DOM, or render import).
- `tests/tinted_material.test.ts`: an active outfit colorway renders as a genuinely different
  colour on low tier too (never the atlas's undyed default), the low-tier fallback is
  value-normalized so it cannot crush the whole armour toward black the way a naive multiply
  of the swatch chip would, a non-armour material (skin) is proven untouched by the fallback,
  and the standard-tier shader-dyed material's own `.color` is proven unchanged by the fix
  (the shader still carries the dye there).
- `tests/professions_graphics_fairness.test.ts`: the professions actionable set (the fishing
  bobber pair, the minimap markers and painter, the node tooltip, the node prop ladder) is
  scanned profile- and governor-free with comment-stripped sources, the tier ladder is
  literal-pinned and proven applied on the built meshes, and the cosmetic set (LOW_FOG's
  scenery shed, splash richness) is named beside it.
- `scripts/perf_tour.mjs` per-tier run: `hudHotDomWrites` pinned across tiers (byte-equivalence)
  and the FCT cap engaging per tier.
- `tests/snapshots.test.ts`: a real Sim aura to `wireEntity` to `ClientWorld` round trip pins that
  a negative-value `buff_*` stat-sap carries its value over the wire (so `isAuraDebuff` agrees
  online and offline), while positive buffs, absorb shields, and negative-value non-buff auras
  (a fear angle) stay sparse and decode to 0 (no other online behavior changes); an old-server
  wire with no value decodes to 0 (backward compatible).
- `tests/auras_painter.test.ts`: a wire-faithful negative-value `buff_*` sap, driven through the
  real `createAurasView` into the low painter, renders past the buff budget (the view to painter
  cap path for the sap).
- `tests/auras_view.test.ts`: `isAuraDebuff` classifies a negative-value `buff_*` sap identically
  for the Sim aura and its `ClientWorld` mirror.
- `tests/gloam_field_core.test.ts` + `tests/gloam_field.test.ts` +
  `tests/character_gloam_form.test.ts`: Gloamveil. The plan of every tier is literal-pinned and
  proven to shed only downward, no tier or the reduced-motion plan drops the pool, the core is
  scanned for a single import (the fixed LOD anchor) and for governor and live-band tokens, the
  field keeps a pool under the feet on every tier and emits nothing that moves under the still
  cue, and a built priest shows the form on its materials on the frame of the shift whether
  or not a compile gate is holding the transparent set.
- `tests/shadow_extent_core.test.ts` + `tests/shadow_render_wiring.test.ts`: the sun-shadow
  EXTENT shed. The policy core imports nothing (same blindness as the cadence: pressure,
  enabled and dt only), the ladder is proven to walk ONE step per dwell and never to reach
  the floor on a spike, the world-space floor is proven to clear the proxy-shadow band on
  BOTH tier bases (the lean 85 yd arm included, where a plain scale would have floored
  inside it) and never to widen the box past the base, the release order against the cadence
  is pinned on one shared pressure trace rather than on prose, and the wiring scan
  cross-pins the base half-extent and the proxy range the core restates from `renderer.ts`
  and pins the perf-snapshot readout.
- `tests/shadow_cadence_core.test.ts` + `tests/shadow_render_wiring.test.ts`: the sun-shadow
  cadence shed. The policy core imports nothing (preset, tier, and profile blind; its only
  inputs are the governor's pressure/enabled plus dt), the dwell thresholds are
  literal-pinned, the shed is strictly every-other-frame (never a removal: the application
  writes only the `shadowMap.autoUpdate`/`needsUpdate` flags), and the wiring scan pins the
  renderer call sites.
- `tests/legendary_regalia.test.ts`: the legendary-regalia motes. The predicate core is
  scanned free of preset, tier, profile, and governor inputs and of every actionable token
  (`perfected` included, the host-forking read), the eqi wire allowlist is scrape-pinned in
  `server/game.ts`, the distance shed is anchored to the fixed `CHARACTER_LOD_RANGE_SQ` with
  a floored scale, the pooled emitter is proven light-, material-, and visibility-write-free,
  and the renderer wiring is pinned cached, players-only, and static-preset-gated.
- `tests/terrain_detail_shed_core.test.ts` + `tests/terrain_detail_shed_wiring.test.ts`: the
  terrain-detail shed. `terrainDetailKnobs` never sheds a knob past its own tier request in
  either direction, and a tier whose own request already sits at or below the floor (high,
  medium) is proven untouched at every level; the dwell thresholds and the slew rate are
  literal-pinned, each step needs SUSTAINED pressure/calm (never a single-frame spike) and
  the applied level is proven to crossfade at the pinned rate rather than jump. The wiring
  scan pins that the core imports nothing, that the renderer applies the level through
  `applyTerrainDetailShed` in the one budget-application path with no `.visible` or
  `.castShadow` write, that the applied level reaches the telemetry bucket readout, and that
  the compiled tap count and program cache key still read the STATIC request.
  `tests/render_budget.test.ts` pins the governor integration: ultra walks the rungs to the
  floor under sustained pressure and back up under sustained calm, a high TABLE session stays
  at level 1 under the SAME sustained pressure, an Advanced session on tier high is admitted
  by its own request, the `?terraindetail=` pin overrides live pressure with the governor on or
  off, and a
  disabled governor without a pin holds level 1. `tests/terrain_fragment_shader.test.ts` and
  `tests/worn_stone_shader.test.ts` prove the live uniforms are shared by reference with
  `sharedUniforms`, weigh the existing fades inside the existing gates (worn-stone's marginal
  tap by its fractional weight, the average by the live weight sum), that the program cache
  key is byte-identical across levels, and that writing the uniforms changes nothing about
  the compiled source (no relink).
- `tests/post_shed_core.test.ts` + `tests/post_shed.test.ts` + `tests/post_shed_wiring.test.ts`:
  the post-processing shed. The core imports nothing and is scanned free of any tier, preset,
  profile or governor input (the level is its only input); the rung order, the step and the
  bloom mip count are literal-pinned; the floor is proven a pure function of the chain (an
  Advanced mix with bloom and AO dialed off floors at the SMAA rung, a chain with no post pass
  is not governable); and the plan never enables a pass the chain did not build. The painter
  tests drive the real three passes through `buildComposer` and pin every rung to its pass
  flags and its one-time clear (bloom to transparent black, AO to white), that holding a rung
  re-clears nothing, that restoring re-enables every pass with no clear, that a resize re-runs
  the clears the rung relies on, that every clear restores the render target and clear colour
  it found, that the SMAA rung is refused (the tail keeps running) until the twin's one prewarm
  draw has linked it and that a draw that throws leaves it refused, and that a disposed painter
  touches neither a pass nor WebGL on a late level, resize or prewarm.
  The wiring scan pins the renderer's one application path (no pass flag or target write of
  its own), the twin's boot compile under the presentation prewarm, the perfStats/overlay/fleet
  readouts, that the painter compiles nothing, resizes nothing and hides nothing, and that the
  governor steps the level with its existing ladder machinery and no timer of its own.
  `tests/render_budget.test.ts` pins the governor integration: one rung per over-budget step
  in the pinned order, the chain held until every density bucket is floored (except under
  severe frame pressure), restored after the density buckets and before render scale, the
  grade-only tiers held at 1 under the same pressure, the ladder walking only the rungs the
  session's OWN chain carries (a chain with only AO steps 1 to 0 in one step, spending no
  cooldown on a dead rung; a governor handed no chain holds 1 until the built pipeline hands
  it one), the `?postshed=off` kill switch and the `?postshed=` pin with the governor on or off.
- `tests/zone_feature_sweep.test.ts` and `tests/fen_features_cells.test.ts`: the
  apparent-size reach. The reach formula and its 8 px threshold are pinned to literals at
  the fixed reference view, a missing extent fails open, both hysteresis edges hold, the
  sweep shows only what is inside the fog AND the reach; on the fen build the willow
  (collider) group carries no extent while every dressing cell carries its largest
  instance's on every profile while the willow (collider) group carries none on any, and
  the smallest reach the shipped models and placement scales can produce stays outside
  the radius at which the server will even tell a client another player exists
  (PLAYER_INTEREST_DROP_RADIUS, 100 yd; the real minimum is about 183 yd, the mushroom
  clump at its smallest authored scale).
- `tests/weapon_vfx_shed.test.ts`: the weapon-skin fade. Neither arm reaches zero and the
  lever's floor is proven to stay clear of the multiplier at which a part would stop drawing,
  so the fade can never be mistaken for a cull; the distance arm is anchored to the fixed
  `CHARACTER_LOD_RANGE_SQ` rather than the live band edge, and the policy is scanned free of
  any tier, preset or device-profile input and pinned to its two arguments; the applied fade is
  proven to dim the rig light WITHOUT clearing its `visible` flag, because three counts visible
  point lights into every lit material's program cache key and dropping one is the open-world
  recompile freeze; and the far-LOD skip is pinned to require a baked stand-in mesh, since
  `setFar` leaves the rig drawing when there is none.
- `tests/drape_lod_core.test.ts`: the ground-VFX drape LOD reads viewer distance and the mark's
  own geometry only (pinned to its two arguments), every sample it takes is one the exact drape
  would also have taken, and the marks it is allowed to thin at all are bounded by a world-space
  sample-spacing cap, so no mark's footprint, radius or position can move with it.
- `tests/ability_vfx_cc_bands.test.ts`: the held crowd-control bands (the "why can't I act"
  tell: yellow stars over a stunned victim, violet wisps over a feared one, green shards at a
  rooted one's ankles, each keyed off what the SIM says the victim wears so every source reads,
  mob stomps and ensnare affixes included) occupy the FIRST overlay slots, draw identically at
  vfx quality 0, hold an alpha floor for the aura's whole life, and are bounded by a band cap
  instead of a tier shed. One band per victim, the most severe worn, and ONE shared cap across
  all three types (`MAX_CC_BANDS`), so adding types never widens the batch claim. The cap ranks
  by severity first, then bands in front of the camera ahead of ones behind it, which is a
  fairness rule and not just polish: character self-culling is enabled only on the tier that
  casts no sun shadow (`GFX.dynamicShadows` -> `cullCharacters`), so on medium and above every
  controlled entity in interest range competes for a slot, behind-camera ones included, while
  on low the offscreen non-actionable ones are slept first. Ranking on raw camera distance
  would let a medium-tier player lose an on-screen CC read that a low-tier player keeps. A band
  that still loses its slot is not dark: the cast-moment sequence stands down only for bands
  that WON a slot, so a dropped one keeps reading through the burst. Pinned skips: a dead body,
  a frustum-culled non-actionable rig, and a cast-moment sequence for a band that is actually
  being drawn.
- `tests/ability_vfx_cast_gate.test.ts`: the cast-readiness gate (the painter draws no cast
  until every cast program is linked) never holds the hard-CC band, the area ring, or a windup
  clip. The band is the one per-frame read that survives the closed gate: the gate sleeps the
  entity to release its cosmetic pools, which deletes the band, so `holdWornCcBand` re-holds it
  immediately after. Pinned skips stay a frustum-culled non-actionable rig and a dead body.
- `tests/decoration_dims.test.ts`: `decorationHasCollider` classifies a rock at or above
  `ROCK_COLLIDER_MIN_SCALE` as solid, one below it as dressing, and every tree/tree2 as solid
  (colliders.ts gives every trunk a collider unconditionally).
- `tests/foliage_decimation_core.test.ts`: `survivesLeanDecimation` never drops a solid rock or
  any tree/tree2 regardless of its hash draw, and still decimates sub-floor dressing rocks (the
  one decoration kind that can lack a collider) at the tuned keep rate.
- `tests/foliage_lod.test.ts` ("the lean rock/dressing caps measure from the near edge"): the
  center rule hid a slab whose near edge is under the player; a camera orbit no longer flips it;
  the slab still culls once its nearest instance is past the cap; the budget still shrinks the
  cap; and a sweep of the shipped world's real rock slabs proves most out-radius the lean cap.
- `tests/foliage_frame_windows_core.test.ts`: the lean rock and dress shader collapse windows
  EQUAL the bucket caps at every governor level (never the fog wall), the sprite arm is unchanged,
  and a sprite-arm build whose bake failed keeps those rows to the fog wall.
- `tests/foliage_lean_cull_wiring.test.ts`: source-scans `foliage.ts` to prove the lean rock and
  dressing rows register with `nearEdge`, the rock material takes the `rock` window on both arms,
  every lean dressing kind takes the `dress` window, and the windows resolve through the core.
- `tests/foliage_decimation_wiring.test.ts`: source-scans `foliage.ts` to prove the leanFoliage
  decoration filter actually calls `survivesLeanDecimation` and that the old bare
  `hashAt(d.x, d.z, 83) < keep` shape has not been re-inlined.
- `tests/foliage_impostor_core.test.ts`: the per-tier real-model radius, and the fairness floor
  itself, that `SPRITE_SWAP_MIN - IMPOSTOR_SWAP_FADE` stays outside
  `PLAYER_INTEREST_DROP_RADIUS` on every shipped tier, so no tier's billboard band can reach a
  distance at which another player exists to be occluded differently.
- `tests/grass_tuft_cards_core.test.ts`: the per-tier card and triangle ladder, tier
  monotonicity, that the Advanced Foliage Density dial can never hand a lean session extra
  cards, and that the knob and the geometry the build actually merges agree.
- `tests/canopy_detail_tier_core.test.ts`: the per-tier tap ladder and its monotonicity, that
  the taps knob and the `canopyDetail` flag can never disagree, and that the two arms key
  distinct programs.
  The band's TYPE is itself actionable, not decoration, which is why the cast-moment stand-down
  answers on any band type rather than stun alone: the `cc` archetype flashes the same yellow
  stars for every control ability, so a rooted victim would otherwise read as stunned for the
  burst's length. Each band is also separated from the others on two axes at once, colour and
  motion signature (ring position, sprite shape, and the fear band's vertical bob), so the
  distinction survives for a colourblind player rather than resting on hue alone.

- `tests/dungeon_hints_setting.test.ts`: the dungeon mechanic hints setting holds its value
  across every graphics preset and moves none; the policy and the composer are scanned
  profile- and governor-free; the client source names the setting in exactly three places (the
  settings table, the options row, the HUD pass-through), and the HUD passes it uncombined.
  `tests/dungeon_prompt_policy.test.ts`: the advisory set is literal-pinned, and with the
  hints off the cage escape, the chain alert and the use prompt still show and still take
  their press.
- `tests/frame_cadence.test.ts`: the divisor tables, the 24 images per second floor and the
  one-input-tick bound on every display rate, and that the limit yields to a loading cover,
  a held world draw and a hidden desktop shell. `tests/frame_cadence_fairness.test.ts`: the
  limit is never an input of the HUD tier resolvers, and the tier resolvers are never an
  input of the limit.
- `tests/harbor_route_marker_core.test.ts` + `tests/harbor_route_marker_render.test.ts`: the
  harbor route plate canvas per memory profile, read from the real per-tier profile settings
  (full size with the authored metrics off the iOS profile, half size with every metric
  halved on it and on its tight rung), the fit loop equal to the pre-profile loop at full
  size, and, through the painter's recorded 2D calls, the destination name painted on every
  tier on both sizes.

## Resolved: negative-value stat-sap auras now classify as debuffs in both worlds

The one residual gap (it predated P14a) is closed as of commit `a15c910c`. A negative-value
`buff_*` stat-sap aura (an attack-power or intellect drain that rides a `buff_*` kind with a
negative value) used to be classified as a debuff by `src/ui/auras_view.ts` `isAuraDebuff` only
OFFLINE: the online wire did not send the aura value (`WireAura` omitted it and the client decode
hardcoded `value: 0`), so `isAuraDebuff`'s `value < 0` branch never fired online. The sap read as
a buff, and on the LOW preset it could ride the buff budget and be hidden past the debuff-priority
cap. The same gap also made the debuff BORDER on such a sap offline-only.

The fix gives the UI the input it was missing, keeping the classification in the UI (the wire only
carries the data):

- `server/game.ts`: `WireAura` gained an optional `value`, emitted SPARSELY by the aura serializer
  for exactly the case the classification reads it, `a.value < 0 && a.kind.startsWith('buff_')`,
  sent raw so the sign survives the wire. Positive buffs, absorb shields, and negative-value
  non-buff auras (a fear's random facing angle) stay off the wire.
- `src/net/online.ts`: the aura decode reads `a.value ?? 0` (was hardcoded `0`), so a missing
  value still decodes to `0` (an old server, or any sparse case) and the field is backward
  compatible in both directions.
- `src/ui/auras_view.ts` and `src/ui/auras_painter.ts`: doc-only updates; the `value < 0` branch
  now fires identically in both worlds, so the debuff-priority cap can never hide such a sap.

Every other allowlisted debuff KIND (dot, stun, silence, sunder, and the rest of
`DEBUFF_AURA_KINDS`) was already value-independent and classified correctly online, because the
kind is on the wire. With this change the graphics-fairness invariant is fully enforced: no
graphics or performance preset can hide any actionable information.
