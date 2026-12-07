// Player-adjustable game settings (camera, audio, graphics) surfaced in the
// Esc options menu. Pure + persisted to localStorage; main.ts applies each
// value to the live subsystem (Input / GameAudio / MusicDirector / Renderer).

import { parseStoredJson } from './local_storage_json';

/** The unit frame's whole-row stock width, mirroring --unit-frame-w in tokens.css. */
export const UNIT_FRAME_STOCK_WIDTH = 278;

/**
 * Widths persisted under the retired semantics (playerFrameWidth was a 612px full
 * row around a 520px bars panel, targetFrameWidth was a 190px BARS panel). Both
 * vars now drive the whole frame, so a stored legacy stock re-stamps to the new
 * stock instead of shipping a frame the player never chose; a value the player
 * actually dragged is left to the range clamp.
 */
const LEGACY_STOCK_FRAME_WIDTHS: Partial<Record<string, number>> = {
  playerFrameWidth: 612,
  targetFrameWidth: 190,
};

// Camera default is 0.7: the old fixed speed (1.0) was near the top of the
// reasonable range and drew complaints, so out of the box it's calmer while
// the slider still reaches 1.25 for players who liked it fast.
export const SETTING_RANGES = {
  cameraSpeed: { min: 0.25, max: 1.25, def: 0.7 },
  sfxVolume: { min: 0, max: 1, def: 0.8 },
  // The environment beds (wind, birds, rain, water, dungeon air, campfires,
  // forges), split off sfxVolume onto their own bus
  // (src/game/sfx_mix_bus.ts). A profile saved before the split inherits its
  // stored sfxVolume (INHERITED_NUMERIC_DEFAULTS), so nobody's mix jumps.
  ambientVolume: { min: 0, max: 1, def: 0.8 },
  musicVolume: { min: 0, max: 1, def: 0.8 },
  // Pre-rendered NPC voice-line clips (public/audio/voice). Slightly louder than
  // SFX by default so dialogue reads over ambient combat noise.
  voiceVolume: { min: 0, max: 1, def: 0.9 },
  brightness: { min: 0.6, max: 1.5, def: 1 },
  // 1 low, 2 medium, 3 high, 4 ultra, 5 advanced. The renderer reads this from
  // localStorage during startup because tier choice controls preload. def is MEDIUM (a safe
  // middle, also the Reset target): on a player's FIRST run main.ts probes the device and
  // PERSISTS a device-appropriate preset over this default when the GPU is recognized
  // (resolveDefaultGraphicsPreset in gfx.ts), so a phone is not stuck on a tier it cannot enter
  // the world at and a strong desktop is not capped below what it can drive. EVERY touch device
  // resolves to LOW there, so a phone is persisted at 1 on its first boot and never re-detected.
  // A masked/inconclusive DESKTOP stays on this medium default and keeps re-detecting on later
  // boots (see graphicsDefaultApplied).
  // An explicit player choice (stored here) is never overridden.
  // max 6: 1 low .. 4 ultra, 5 advanced, 6 insane (the everything-on showcase;
  // manual opt-in only, hardware detection never selects it).
  graphicsPreset: { min: 1, max: 6, def: 2 },
  // Adaptive browser-effects tier for the DOM/CSS layer (distinct from the WebGL
  // graphicsPreset above). 0 = Auto: detect the engine (Chromium/WebKit/Gecko),
  // version and desktop-vs-mobile and tone down the most GPU-expensive CSS
  // (backdrop-filter, big blurs/shadows, decorative background animations) so
  // weaker engines stay smooth. 1 = Full (force all effects), 2 = Reduced,
  // 3 = Minimal. Purely presentational; never touches the sim. See browser_env.ts.
  browserEffects: { min: 0, max: 3, def: 0 },
  // Advanced-only: 0 keeps terrain/foliage cheap, 1 enables high terrain.
  // Advanced-preset sub-settings (only read when graphicsPreset is 5). The
  // historical rows were binary 0/1; round 10 extended them to level ladders
  // (0 Low, 0.5 Medium, 1 High, 2 Insane; effectsQuality and shadowQuality
  // stop at 1) mapped
  // in gfx.ts settingsFor. Backward compatible by construction: a stored 0
  // still means Low and a stored 1 still means High.
  terrainDetail: { min: 0, max: 2, def: 1 },
  foliageDensity: { min: 0, max: 2, def: 1 },
  // The shader warm-up worker (src/game/shader_warm_setting.ts): 0 auto
  // (follows the GPU backend), 1 off, 2 on. Read at the next start.
  shaderWarm: { min: 0, max: 2, def: 0 },
  // The frame rate ceiling (src/game/frame_rate_cap_setting.ts): 0 auto,
  // 1 display (no ceiling), 2 about 60, 3 about 30. An intent, never a display
  // rate: the divisor is re-derived from the measured display every session.
  frameRateCap: { min: 0, max: 3, def: 0 },
  // The desktop shell's graphics backend on Linux
  // (src/game/desktop_gpu_backend_sync.ts): 0 auto (one Vulkan trial),
  // 1 Vulkan, 2 OpenGL. Mirrors the shell prefs store; next launch.
  gpuBackend: { min: 0, max: 2, def: 0 },
  effectsQuality: { min: 0, max: 1, def: 1 },
  // Capped at High (the 4096 map, above the High tier's own 2560 base): the
  // retired Insane rung's 8192x8192 shadow target was a ~256 MB-class GPU
  // allocation redrawn every frame. A stored historical 2 clamps to 1 on
  // load, and gfx.ts maps it to the same top rung.
  shadowQuality: { min: 0, max: 1, def: 1 },
  // The worn-surface triplanar layer dial (0 Off, 0.5 Basic, 1 Full, 2
  // Insane), new in round 10: the town-street frame-cost dial.
  surfaceDetail: { min: 0, max: 2, def: 1 },
  // Round-12 per-effect dials (Advanced-preset sub-settings like the block
  // above; the options panel shows them for every preset and switches to
  // Advanced when one is edited). The binaries read 0 Off / 1 On;
  // ambientOcclusion adds the 0.5 half-resolution middle; the two ladders
  // reuse the 0/0.5/1/2 level scale mapped onto whole render tiers.
  antiAliasing: { min: 0, max: 1, def: 1 },
  bloomQuality: { min: 0, max: 1, def: 1 },
  ambientOcclusion: { min: 0, max: 1, def: 1 },
  // def 0: zone fog (the classic arm) is the default view distance, the same
  // arm every preset below insane runs (gfx.ts vistaTier).
  viewDistance: { min: 0, max: 2, def: 0.5 },
  waterQuality: { min: 0, max: 2, def: 1 },
  characterDetail: { min: 0, max: 1, def: 1 },
  dynamicLights: { min: 0, max: 1, def: 1 },
  particleEffects: { min: 0, max: 1, def: 1 },
  // How a structure between the camera and the player is seen through: 0 drops
  // pixels on a fixed pattern (the material stays opaque, so it needs no second
  // shader program), 1 blends it translucent. Both show the same 20 percent.
  ghostFade: { min: 0, max: 1, def: 1 },
  // vertical camera field of view in degrees: a wider FOV shows more of the
  // world (good for situational awareness) while a narrower one zooms in. A
  // comfort/visibility preference. The default is 60 again: the painted-world
  // pass had widened it to 72 so a view took in the sky and the country beyond
  // the nearest wall, but a wide lens also shrinks everything it looks at, and
  // with the whole world in frame the world read as small. The sky and the far
  // country now come from the lower camera rest and the longer boom instead
  // (camera_pitch_range.ts CAM_PITCH_REST / CAM_DIST_REST), and at 60 a keep,
  // a ridge or a tree line 200 yards off stands about a third taller on
  // screen. A setting the player moved is kept (view_defaults_core.ts).
  cameraFov: { min: 55, max: 100, def: 60 },
  // Action Cam shoulder offset (render/action_cam_core.ts): -1 = full left,
  // 0 = centered behind the avatar, 1 = full right. Only read while the
  // actionCam boolean is on; remembered across toggles.
  actionCamShoulder: { min: -1, max: 1, def: 1 },
  // Camera zoom distance (Input.camDist), remembered across sessions like the other
  // camera settings. Range mirrors Input.zoomBy's clamp; def 17 is the starting distance
  // (CAM_DIST_REST, camera_pitch_range.ts; it was 12, which filled a sixth of the frame
  // with the character). Set by the wheel/pinch zoom (persisted debounced from main.ts),
  // applied back to Input on boot via the startup apply-all loop and on Reset (issue 1657).
  cameraZoom: { min: 3, max: 22, def: 17 },
  // First person at the closest zoom (render/first_person_core.ts): 0 off (the
  // shipped chase camera), 1 first person showing the body below the head, 2
  // first person with the whole model hidden. Display-only framing; the closest
  // zoom stays third person unless the player opts in.
  firstPersonMode: { min: 0, max: 2, def: 0 },
  renderScale: { min: 0.5, max: 1, def: 1 },
  fullscreen: { min: 0, max: 1, def: 1 },
  // Desktop-shell window mode: 1 = borderless fullscreen (what the shell opens
  // with, matching its prefs-store default), 0 = a normal resizable window.
  // Only the desktop shell can act on it, so its options row replaces the
  // browser Fullscreen toggle there and never renders anywhere else; the two
  // are separate keys because a player who leaves fullscreen in the desktop app
  // has not changed what the web build should do on the same machine.
  displayMode: { min: 0, max: 1, def: 1 },
  // on by default: post-cap players see their overflow/virtual-level bar; turn
  // off for the classic static "MAX LEVEL" text (Max-Level XP Overflow)
  showOverflowXp: { min: 0, max: 1, def: 1 },
  // off by default: always-on click-to-move would disrupt the precise melee
  // positioning the team wanted to preserve, so it's opt-in (#95)
  clickToMove: { min: 0, max: 1, def: 0 },
  // 0 = left mouse button, 2 = right mouse button. Surfaced as a two-state
  // button in Key Bindings so click-to-move's trigger is remappable without
  // pretending mouse buttons are keyboard codes.
  clickToMoveButton: { min: 0, max: 2, def: 0 },
  // Which control interface to present: 0 = Auto (detect desktop vs touch from
  // the device), 1 = Desktop (force keyboard/mouse, hide the on-screen controls),
  // 2 = Touch (force the on-screen joysticks/buttons). Lets a tablet driven by a
  // keyboard+mouse pick the desktop UI, and a touch-capable desktop opt into the
  // on-screen controls. Read by useTouchInterface in mobile_controls.ts.
  interfaceMode: { min: 0, max: 2, def: 0 },
  // touch-only: scales the camera (look) joystick turn/pitch rate. The Camera
  // Speed slider only scales mouselook, so before this phones had no way to
  // tune look sensitivity; surfaced in Graphics only on phone touch devices.
  touchLookSpeed: { min: 0.4, max: 1.8, def: 1 },
  // 1.0 (fully opaque) by default; touch-only. Lets phone players dim the
  // on-screen joysticks + buttons so they obscure less of the world.
  touchOpacity: { min: 0.3, max: 1, def: 1 },
  // on by default: biome-driven ambient snow/rain. Stored 0/1 so it reuses the
  // existing settingToggle UI; players on weak machines can switch it off.
  weather: { min: 0, max: 1, def: 1 },
  // touch-only: scales both on-screen joysticks from their anchored corner so
  // players can size the thumb pads to their hands (0.7x–1.3x). 1.0 = stock.
  joystickScale: { min: 0.7, max: 1.3, def: 1 },
  // touch only: scale the on-screen action button cluster so players with
  // larger or smaller thumbs can size the controls to taste (default 1.0x).
  // Surfaced in the Esc menu only on phone-touch devices.
  actionButtonScale: { min: 0.8, max: 1.3, def: 1 },
  // touch-only: how far the move thumbstick must travel before it registers
  // movement. Higher values resist accidental drift on a jittery thumb; lower
  // values make the stick more responsive. Default matches the old fixed 0.22.
  joystickDeadzone: { min: 0.1, max: 0.4, def: 0.22 },

  // --- Gamepad / controller pack. Applied to the GamepadManager in main.ts. ---
  // How far an analog stick must travel before it registers, killing resting
  // drift. Separate from the touch joystick deadzone above.
  gamepadStickDeadzone: { min: 0.05, max: 0.4, def: 0.18 },
  // Right-stick camera turn/pitch rate, in radians/sec at full deflection.
  gamepadCameraSpeed: { min: 0.5, max: 5, def: 2.4 },
  // Left-stick ground-reticle movement multiplier while placing an ability.
  gamepadReticleSpeed: { min: 0.5, max: 2, def: 1 },
  // Rumble intensity (0 silences haptics without disabling the pad entirely).
  gamepadVibration: { min: 0, max: 1, def: 1 },
  // Printed controller glyph family: 0 Auto, 1 Xbox, 2 PlayStation, 3 Nintendo.
  // Auto follows Gamepad.id detection and retains generic labels when anonymized.
  gamepadGlyphStyle: { min: 0, max: 3, def: 0 },
  // How much of itself the cross hotbar shows: 0 full (framed, both halves
  // labelled), 1 compact (no frame, labels only on the armed half), 2 minimal
  // (nothing until a trigger is held). A taste call, so it is a setting.
  gamepadCrossHotbarDisplay: { min: 0, max: 2, def: 0 },

  // --- Interface & Comfort pack: presentational HUD tuning, applied via CSS
  // custom properties in main.ts. Purely client-side display choices: they
  // never touch the sim. 1.0 is the stylesheet's own size; the unit frames and
  // the text scales default a step larger (the stock sizes read small beside
  // the world on a desktop window), and a returning player whose store still
  // holds the old 1.0 is moved once (game/view_defaults_core.ts). ---
  // Scales the hover tooltip's text so small-screen / low-vision players can
  // read item & ability tooltips without squinting.
  tooltipScale: { min: 0.85, max: 1.5, def: 1.1 },
  // The World Map atlas rail's width in author px, set by dragging (or keying)
  // the divider between the rail and the map so long quest titles and the
  // world-quest board stop truncating. Mirrors the range in
  // src/ui/hud/map/map_rail_width_core.ts (pinned equal by its test).
  mapAtlasRailWidth: { min: 240, max: 560, def: 300 },
  // Scales the combat-log / chat text independently of tooltips. The ceiling
  // is 2.5 (not the 1.4 the other comfort scales stop near) because chat is
  // 11px at stock: on a 4K display at 100% OS scaling, 1.4 still leaves it
  // unreadable, and 2.0 is what restores 1080p-equivalent size. 2.5 leaves
  // headroom for low-vision players and TV distances.
  chatFontScale: { min: 0.85, max: 2.5, def: 1.15 },
  // Dims the chat frame's backdrop so it obscures less of the world (1 = the
  // classic opaque frame, lower = more see-through).
  chatOpacity: { min: 0.3, max: 1, def: 1 },
  // Scales floating combat text (the damage/heal numbers over units). Bigger
  // for readability on a TV; smaller to declutter a busy fight.
  fctScale: { min: 0.7, max: 1.8, def: 1.15 },
  // How large the nameplate dot row draws, 100% to 300% of the plate-native
  // size. Plate space is small and the row's countdown is a number a player
  // reads mid-fight, so 100% is deliberately the FLOOR rather than the middle:
  // the slider only ever makes it bigger. Defaults to 150% because the native
  // size measured too small to read at a glance (owner feedback). The renderer
  // sees this multiplied by the showNameplateDots toggle, so 0 means off.
  nameplateDotScale: { min: 1, max: 3, def: 1.5 },
  // How large the enemy cooldown row draws above a hostile player's name, on the
  // dot row's scale and for the same reason (a countdown read mid-fight): 100%
  // is the floor and 150% the default. Folded with showNameplateCooldowns.
  nameplateCooldownScale: { min: 1, max: 3, def: 1.5 },
  // Fades the HUD panels & windows as a whole; lets players see more of the
  // world behind their frames without hiding them entirely.
  hudOpacity: { min: 0.5, max: 1, def: 1 },
  // Scales the ENTIRE in-game HUD layer (#ui) up or down via CSS zoom, so every
  // fixed-px frame/label/button grows together — the global "fonts too small"
  // remedy that the per-element tooltip/chat/fct scales can't cover. 1.0 = stock,
  // and the stored default: on a desktop's first boot main.ts fits it to the window
  // instead (fittedUiScale in game/view_defaults_core.ts), so the HUD fills a large
  // display the way it fills a laptop one.
  uiScale: { min: 0.75, max: 2, def: 1 },
  // Scales just the player unit frame (portrait, name, hp/resource bars, combo
  // pips) via --player-frame-scale, so it can shrink toward the target frame's
  // compact read without touching the rest of the HUD. Pairs with the frame's
  // move/lock button (MovableFrame): moved, it also adopts the target frame's
  // narrow bar width. 1.0 = stock.
  playerFrameScale: { min: 0.7, max: 1.15, def: 1.15 },
  // The target frame's twin of playerFrameScale, via --target-frame-scale.
  // Same children-zoom trick (the frame itself is drag-positioned). 1.0 = stock.
  targetFrameScale: { min: 0.7, max: 1.15, def: 1.15 },
  // Real-dimension sizing for the player/target unit frames, the raid-frame
  // model: the interface editor's edge drags write these settings, so the
  // bars RE-LAY-OUT at their crisp text size instead of transform-stretching.
  // BOTH widths are the frame's WHOLE row width (--player-frame-width /
  // --target-frame-width), stock 278 = the --unit-frame-w design stock; hud.css
  // derives each bars panel as the width minus 46px of portrait chrome. main.ts
  // writes every persisted value onto the root, so the CSS var fallback never
  // applies and these defaults ARE what desktop ships. The two heights are the
  // hp/resource BAR thickness in px (--player-frame-height /
  // --target-frame-height, stock 15).
  playerFrameWidth: { min: 200, max: 460, def: UNIT_FRAME_STOCK_WIDTH },
  playerFrameHeight: { min: 8, max: 30, def: 15 },
  targetFrameWidth: { min: 200, max: 460, def: UNIT_FRAME_STOCK_WIDTH },
  targetFrameHeight: { min: 8, max: 30, def: 15 },
  petFrameWidth: { min: 200, max: 460, def: UNIT_FRAME_STOCK_WIDTH },
  petFrameHeight: { min: 8, max: 30, def: 15 },
  focusTarget1Width: { min: 120, max: 460, def: 240 },
  focusTarget1Height: { min: 8, max: 30, def: 15 },
  focusTarget2Width: { min: 120, max: 460, def: 240 },
  focusTarget2Height: { min: 8, max: 30, def: 15 },
  focusTarget3Width: { min: 120, max: 460, def: 240 },
  focusTarget3Height: { min: 8, max: 30, def: 15 },
  // The player's resource bar (mana / energy / rage) once it is detached from
  // the player frame (playerFrameResourceDetached): its own width and bar
  // thickness in px (--player-resource-width / --player-resource-height). Read
  // only while detached; docked, the bar keeps the player frame's geometry.
  // Stock = the docked bar (the 232px bars panel, the 11px --bar-h-res).
  playerFrameResourceWidth: { min: 60, max: 460, def: 232 },
  playerFrameResourceHeight: { min: 8, max: 40, def: 11 },
  // The King of the Hill bar's BACKDROP opacity (--hill-bar-opacity): the
  // panel fill, border and shadow fade, the text never does (it is what the
  // player reads the contest from). 1 = the stock solid panel, 0 = text only.
  hillBarOpacity: { min: 0, max: 1, def: 1 },
  // Health text on the player frame and on the target (plus target-of-target)
  // frame, same mode table as partyFrameHealthText below; both default to the
  // historical always-on "current / max".
  playerFrameHealthText: { min: 0, max: 4, def: 3 },
  targetFrameHealthText: { min: 0, max: 4, def: 3 },
  // WoW-style party/raid frame profile. Width/height are CSS pixels before the
  // independent scale; columns and spacing let raids grow across rather than
  // covering the whole left edge. style: 0 automatic, 1 classic, 2 raid frames.
  // healthTextMode (party, player and target frames alike): 0 none, 1 percent,
  // 2 current, 3 current/max, 4 current/max (percent).
  // partyFrameSort: 0 group, 1 role, 2 name.
  partyFrameStyle: { min: 0, max: 2, def: 0 },
  partyFrameScale: { min: 0.7, max: 1.4, def: 1 },
  partyFrameWidth: { min: 80, max: 260, def: 170 },
  partyFrameHeight: { min: 20, max: 72, def: 42 },
  partyFrameSpacing: { min: 0, max: 12, def: 4 },
  partyFrameColumns: { min: 1, max: 5, def: 1 },
  partyFrameHealthText: { min: 0, max: 4, def: 1 },
  // The lowest item quality a vendor sale still confirms for, as a
  // QUALITY_RANK value (1 common ... 5 legendary; see
  // src/ui/vendor_sell_confirm_policy.ts). Anything below sells instantly, a
  // mis-sold item being recoverable from Buyback. def 1 keeps today's
  // behavior (everything beyond true junk confirms). Only read while the
  // confirmVendorSell master switch below is on.
  confirmVendorSellMinQuality: { min: 1, max: 5, def: 1 },
  partyFrameSort: { min: 0, max: 2, def: 0 },
} as const;

export const BOOL_SETTINGS = {
  // Optional mainland directions, independent of quest tracking and graphics quality.
  eastbrookGuidance: { def: true },
  // on by default: the ADVISORY dungeon alerts, the tip panel over the action
  // bar that names a mechanic and says what to do about it (the encounter
  // alert family, src/ui/hud/dungeon/dungeon_prompt_policy_core.ts). Off hides only
  // those tips. The prompts a player presses or steers by (the Iron Cage
  // escape, Gaoler Ossick's chain alert, the use prompt) are not governed by
  // it. A player-chosen interface preference, never a graphics-tier knob: no
  // preset, effects profile or governor reads or writes it.
  showDungeonHints: { def: true },
  // Icon flow of the standalone buff/debuff rows (the Frames Settings menu in
  // edit mode). Off = the stock right-to-left growth (the rows anchor beside
  // the minimap and fill toward the screen centre); on = left to right, via
  // --buff-bar-direction / --debuff-bar-direction in main.ts.
  buffsLeftToRight: { def: false },
  debuffsLeftToRight: { def: false },
  // Orientation flips (the Frames Settings menu): lay a desktop action bar
  // out as a COLUMN instead of a row, PER BAR so split bars mix freely
  // (owner request); the combined block follows bar 1's orientation and the
  // menu shows one toggle that drives all three while combined. The corner
  // menu rail flips to a ROW instead of its stock two stacked columns. Pure
  // CSS via element/body classes in main.ts.
  actionBar1Vertical: { def: false },
  actionBar2Vertical: { def: false },
  actionBar3Vertical: { def: false },
  menuRailHorizontal: { def: false },
  // Arrange-mode drag snapping (the editor's Snap to Grid toggle): dragged
  // frames land on the shared FRAME_SNAP_GRID so layouts align without
  // pixel hunting. Off by default: snapping surprises a player who wants
  // pixel placement, and the toggle lives beside the gesture it changes.
  frameSnapToGrid: { def: false },
  // Glue the player frame to the TOP of the action bars (the Frames Settings
  // menu): the frame gives up its own dragged spot (kept in storage for
  // switching back) and re-docks over the bars, riding along when the
  // combined block is moved and when bar 2 or 3 is added or removed. While
  // on, the frame itself is not individually movable. Hud.
  // setLockPlayerFrameToActionBar owns the mechanics.
  lockPlayerFrameToActionBar: { def: false },
  mouseCamera: { def: false },
  // on by default: while a camera drag is active, pointer-lock the canvas so the
  // OS cursor cannot leave the window during rotation (otherwise it hits the
  // screen edge and the camera freezes, or slips onto a second monitor).
  lockCursorOnRotate: { def: true },
  // on by default: request that camera-drag lock with raw (unadjusted) mouse
  // input, skipping the OS pointer speed and acceleration and the cursor
  // recentering behind sudden jumps on high polling-rate mice. Off uses the
  // OS-adjusted movement. Only acts while lockCursorOnRotate takes the lock.
  rawMouseInput: { def: true },
  // on by default: poll a connected controller for input. Off ignores the pad
  // entirely (keyboard/mouse/touch unaffected).
  gamepadEnabled: { def: true },
  // off by default: invert the vertical axis of the right-stick camera, the
  // classic console/flight-sim preference. Independent of mouse/touch invert.
  gamepadInvertY: { def: false },
  // on by default: the trigger-modifier cross hotbar. Holding a trigger lights
  // eight action-bar slots on the d-pad and face diamonds. Off restores the flat
  // one-action-per-button pad layout, triggers included.
  gamepadCrossHotbar: { def: true },
  // on by default: tapping the opposite trigger while holding swaps the cross
  // hotbar to its second set. Off pins it to the first sixteen slots.
  gamepadCrossHotbarExpand: { def: true },
  // off by default: mirrors the touch layout so the movement joystick sits on
  // the right and the camera joystick on the left, for left-thumb-dominant
  // players. CSS-only swap gated on body.mobile-left-handed; ignored on desktop.
  leftHandedTouch: { def: false },
  // off by default: shows the fixed camera joystick on touch (hidden otherwise,
  // reserving no layout space and consuming no touches). Swipe-look on open
  // gameplay space is the primary camera path; this is an opt-in alternative for
  // players who prefer a dedicated stick. Gated on body.mobile-camera-joystick-on.
  mobileCameraJoystick: { def: false },
  // on by default: touch position abilities enter ground aim before casting.
  // Turning it off casts immediately at the smart seed point instead.
  touchPreciseGroundAim: { def: true },
  // off by default: replaces every touch gesture menu (the action radial, the
  // consumables row, the menu control) with a tap-only flow. Opening a menu casts
  // nothing, a second tap on the control runs its default action, and a tap
  // outside dismisses. This is what closes WCAG 2.5.1 (Pointer Gestures) for the
  // touch HUD: without it the 16 directional actions are reachable only by a
  // path-based flick, and it is also the answer for players who cannot hold and
  // drag reliably.
  touchTapMenus: { def: false },
  // on by default: mask configured swear words in chat with ****. Purely a
  // local display choice; the server sends raw text and each client decides.
  // (Slurs are blocked server-side regardless and never reach here.)
  filterProfanity: { def: true },
  // off by default: MOBA-style "attack move". When on, one rebindable Attack
  // Move key (default A) walks the player toward the cursor, auto-attacking the
  // enemy under it or the nearest one met along the way. Other movement keys
  // keep working; only the attack-move key itself is reserved while active.
  attackMove: { def: false },
  // off by default: invert the vertical axis of the touch camera joystick (and
  // swipe-to-look) so pushing the stick up tilts the camera down — the classic
  // flight-sim / console preference some touch players reach for (#323-adjacent)
  touchInvertLook: { def: false },
  // on by default: classic-style "start auto-attack on ability use". When on,
  // using an offensive ability also engages your white-swing auto-attack (read
  // live by the HUD at cast time, see ui/attack_on_ability.ts). The sim's
  // startAutoAttack still no-ops unless a valid hostile target is in range, and
  // heals / buffs / damage-breakable CC (gouge, sap, sheep) never trigger it.
  startAttackOnAbilityUse: { def: true },
  // off by default (issue #1358): the classic MMO default is that switching
  // targets while auto-attacking carries the swing over to the new target
  // (Tab, click, nearest-enemy, assist, any method). Turning this on flips
  // that: every target switch disengages auto-attack instead. Mirrored onto
  // the authoritative sim via setStopAutoAttackOnTargetSwitch (see
  // src/sim/targeting.ts), since the sim stays authoritative for auto-attack.
  stopAutoAttackOnTargetSwitch: { def: false },
  // off by default: lock the action bar slots against drag-to-move,
  // drag-to-replace, and clear (right-click / shift+clear-key) so an
  // accidental click-and-drag mid-fight can't move or wipe a slot. Abilities
  // still fire from keybinds and clicks while locked (see ui/action_bar_lock.ts
  // and the hud.ts drag/drop/clear wiring it gates).
  lockActionBars: { def: false },
  // on by default: slot 0 shows the classic fixed Attack (auto-attack) toggle.
  // Turning it off (or right-clicking the Attack button) removes it from the bar,
  // freeing slot 0 and its keybind to hold a normal assignable action.
  showAttackButton: { def: true },
  // off by default: walk-by proximity autoloot (loot corpses just by walking
  // past them). Auto-grabbing loot can feel jarring, so it is opt-in and classic
  // deliberate looting stays the default. Gates the client AutoLoot pass in
  // main.ts; the sim's authoritative gate and the raid-instance gate are separate.
  walkByAutoloot: { def: false },
  // on by default: desktop ground-targeted spells open a terrain reticle before
  // casting. Touch keeps the instant target-feet fallback because there is no
  // persistent cursor to preview.
  groundReticle: { def: true },
  // off by default: anchor the player's own BUFF row to the movable player
  // frame instead of the classic top-right corner. hud.ts reparents the buff
  // bar into #player-frame, where it sits above the frame by default; the
  // debuff row stays put in the DOM and slides up beside the minimap (the
  // vacated top spot) so incoming debuffs keep one glanceable classic corner.
  // Desktop only; the mobile layout keeps its own aura placement.
  aurasOnPlayerFrame: { def: false },
  // off by default (buffs sit above the frame): flips the anchored buff row to
  // below the frame instead. Only visible when aurasOnPlayerFrame is on. Purely
  // presentational (main.ts toggles body.auras-below-frame; hud.css keys off
  // it), so it is a deliberate player choice, independent of whether the frame
  // has been moved: the row used to flip above/below based on the frame's
  // dragged (pf-detached) state, which meant moving the frame even once
  // silently and permanently relocated the buffs with no way back short of a
  // full frame reset. See hud.css #player-frame > #buff-bar.
  auraBarBelowFrame: { def: false },
  // off by default (the target's aura strip sits above the frame, since the
  // stock target seat is directly over the action bar): hangs the strip below
  // the frame instead, the classic layout. On the desktop stock seat the frame
  // (and the player's cast bar and swing timers) rises by one strip row
  // (--target-aura-band-lift) so the strip's first row clears the hotbar; a
  // moved frame keeps its own position. Purely presentational (main.ts toggles
  // body.target-auras-below-frame via src/ui/aura_bar_side.ts; hud.css keys
  // off it) and a deliberate player choice, never inferred from the frame's
  // move state. See hud.css #target-frame > #tf-debuffs.
  targetAurasBelowFrame: { def: false },
  // off by default: bypass the low graphics preset's buff-icon cap
  // (AURA_VISIBLE_CAP_LOW, src/game/ui_tier_knobs.ts) so every active buff
  // always renders in #buff-bar, at the cap's per-frame cost. The cap itself
  // stays the sane default for the weak-device population Low targets; this is
  // an explicit opt-in for a player who would rather pay that cost than ever
  // lose a buff icon to it (player feedback on PR #3668). Read by
  // AurasPainter's getFxTier closure (hud.ts), never by ui_tier_knobs.ts
  // itself, so no OTHER low-tier knob is affected.
  alwaysShowAllBuffs: { def: false },
  // off by default: append a "cast by <name>" line to every buff/debuff tooltip
  // (buff bar, debuff bar, target strip), resolved from the aura's sourceId (read
  // live by aura_tooltip.ts's auraTooltipFooterHtml, wired from Hud's
  // auraTooltipFooterDeps). Player
  // feature request: tell apart several casters' copies of the same buff (e.g.
  // which paladin's Blessing or druid's Briarguard is on you) without opening the
  // separate detailed target-aura panel. Off by default so the tooltip stays
  // uncluttered until a player opts in.
  showAuraCaster: { def: false },
  // Mouse hover only; keyboard focus and touch inspection stay available.
  spellTooltipOnHover: { def: true },
  // on by default: Clique-style mouseover casting. Pressing an action-bar key
  // for a friendly (heal/buff) ability while the cursor is over a party frame
  // casts it on the hovered member without touching the current target (read
  // live by Hud.castSlot). Off restores the classic target-else-self routing.
  mouseoverCast: { def: true },
  // Party/raid frame display profile. Health is always visible; these switches
  // choose the supporting information layered around it.
  partyFrameShowResource: { def: true },
  // Also gates the player / target frame shield hatch (absorb_overlay_gate.ts);
  // the key keeps its historical name so a saved preference survives.
  partyFrameShowAbsorbs: { def: true },
  partyFrameShowAuras: { def: true },
  // on by default: a thin pet health sliver on the row of any party member who has a
  // pet out (hunter / warlock / mage). The pet is read from the client's own entity
  // roster, so it appears only for pets in interest range, which is far wider than
  // any ability's reach. Clicking the sliver selects that pet.
  partyFrameShowPets: { def: true },
  partyFrameShowSelf: { def: false },

  // --- Interface & Comfort pack (booleans). ---
  // off by default: drop every HUD cross-fade / panel animation, for players
  // who get motion-sick or just want instant windows. Mirrors the built-in
  // prefers-reduced-motion handling as an explicit in-game switch.
  reduceMotion: { def: false },
  // off by default: thicken the dark outline behind HUD text so labels stay
  // legible against bright terrain (a low-vision / high-glare aid).
  highContrastText: { def: false },
  // off by default: Colorblind Mode. Recolours the Nythraxis floor hazards (the
  // Grave Eruption strike ring, the Grave Flame and Soulfire pools, the Gravefire
  // line, the Soul Rend marks) onto a colourblind-safe palette with distinct hues
  // AND brightness, so overlapping circles keep their edges for a player with a
  // colour-vision deficiency. Geometry, timing and opacity floors never change:
  // an accessibility choice, never a graphics-tier knob. Read live by the
  // renderer (setHazardPaletteMode) plus a body class hook (interface_body_classes.ts).
  colorblindMode: { def: false },
  // off by default: Classic Combat Text. The default floating combat text is the
  // vivid look (outgoing spell damage in its school's colour, a heavier outline,
  // numbers that fan out sideways, and a louder crit and big-hit emphasis). On
  // restores the shipped classic look: white auto-attacks and gold abilities
  // rising straight up. Purely presentational: both show every number; mirrored
  // onto a body class (interface_body_classes.ts) the FCT painter reads.
  classicCombatText: { def: false },
  // off by default: an opt-in frosted-glass blur behind HUD panels & windows.
  // Off keeps the classic crisp look (and zero GPU cost); on softens the world
  // showing through translucent frames.
  frostedPanels: { def: false },
  // off by default: shrink the chat frame to a compact height so it covers
  // less of the lower-left world view.
  compactChat: { def: false },
  // off by default: show a small frames-per-second readout in the corner for
  // players tuning their graphics settings.
  showFps: { def: false },
  // on by default: show the linked/connected wallet row on the character
  // selection screen. This is only a local display preference; verification and
  // holder perks remain active when the row is hidden.
  showWalletOnCharacterScreen: { def: true },
  // on by default: include verified wallet holder/balance details in newly
  // rendered player cards. The player-card modal can toggle this per device.
  showWalletOnPlayerCard: { def: true },
  // on by default: show the developer badge (nameplate glyph + name outline,
  // inspect-window block, player card, and the Developers leaderboard tab).
  // Purely a local display preference: the badge is still earned and broadcast
  // either way, this only controls whether THIS client renders it.
  showDevBadges: { def: true },
  // on by default: reveal the lifetime "Time Played" value on the character
  // sheet. The sheet's eye button flips this per device (screenshot / stream
  // privacy); the total keeps accruing either way, this only controls whether
  // THIS client displays it.
  showPlaytime: { def: true },
  // on by default: render your OWN overhead nameplate (name, level, guild, hp,
  // $WOC holder tier, dev badge, linked-Discord PFP) exactly as other players see
  // it, so Discord linking and other flair changes have immediate visual feedback.
  // Purely a local display preference; players can turn it off for the classic view.
  showOwnNameplate: { def: true },
  // on by default: render OTHER players' overhead nameplates. Off hides them
  // (the current target stays visible so a clicked player is still readable),
  // decluttering crowded hubs on short mobile viewports. Purely a local display
  // preference; mob nameplates and unit frames are unaffected.
  showPlayerNameplates: { def: true },
  // off by default: a cosmetic buddy follower (src/sim/content/buddy_mobs.ts)
  // has no health worth bar-ing (1 hp) and cannot be attacked, so its plate
  // stays hidden regardless of the general mob nameplate toggle above unless
  // this is on, in which case it shows the buddy's name only, never a health
  // bar (src/render/nameplate_view.ts's isBuddyPet branch,
  // nameplate_painter.ts's hpVisible suppression).
  showPetNames: { def: false },
  // on by default: draw the LOCAL player's own debuffs as a small icon row on an
  // enemy's overhead nameplate, between the name row and the health bar, each with
  // a cooldown swipe and a countdown. Only YOUR debuffs, on mobs only; the group's
  // stay on the target frame strip, which is the clutter this row exists to avoid.
  // Class-agnostic (ownership plus isDebuffAura, never an ability list) and never
  // graphics-tier gated: these are timers a player acts on.
  showNameplateDots: { def: true },
  // on by default: a hostile PLAYER's tracked cooldowns (src/sim/major_cooldowns.ts:
  // the PvP medallion once used, then defensives, then offensives) as an icon row
  // ABOVE their name, active buffs glowing and spent ones dimmed (never timed). PvP
  // information a player acts on (when to burst, when to save a defensive), so it
  // is never graphics-tier gated.
  showNameplateCooldowns: { def: true },
  // on by default: the Target dots frame (#target-dots), the multi-target tracker
  // listing every debuff YOU have out across every enemy in interest range, one
  // bar row each with a live countdown. Hidden entirely while you have no dots
  // out, so the default costs a player who never uses it nothing.
  showTargetDots: { def: true },
  // The six aura tracks (src/ui/hud/aura_tracks/): bars listing the player's OWN
  // beneficial auras, one frame per question. ALL OFF BY DEFAULT and opted into
  // individually: six frames on at once would put roughly twenty rows on screen
  // for a healer in a raid, on a first login, for a player who asked for none of
  // it. The options panel is the discovery surface. None is graphics-tier gated:
  // these are timers a player acts on, so the setting is the only switch.
  showDefensivesTrack: { def: false },
  showSelfBuffTrack: { def: false },
  showOffensiveTrack: { def: false },
  showUtilityTrack: { def: false },
  showFriendlyTrack: { def: false },
  showShieldTrack: { def: false },
  // A sub-option of the Movement and Stealth track, the only track that carries
  // MODE rows: the utility modes (stealth, travel form, Ghost Wolf) are steady
  // chips rather than timers, so a player who wants Dash timed may not want a
  // permanent stealth row parked in the bar. It is a plain row in the Combat
  // tab (not nested); it simply has no effect while that track is off.
  showUtilityModes: { def: true },
  // off by default: invert the vertical axis of mouselook (push mouse forward
  // to look down), the classic flight-sim preference.
  invertLookY: { def: false },
  // on by default: play an NPC's voiced line when its dialogue / quest detail
  // opens. Off mutes voice-over entirely (independent of the SFX/music toggles).
  voiceEnabled: { def: true },
  // off by default: the per-footfall step clips (self + other entities) tend to
  // read as repetitive over a long session, so they're silenced out of the box;
  // players who want them back can re-enable. Independent of the SFX volume
  // slider — jump/land/splash/swim and combat one-shots are unaffected.
  footstepSfx: { def: false },
  // on by default (no change out of the box): the discrete interface and feedback
  // cues, the loot-roll/looted "ding", level-up, quest, whisper, polymorph, death,
  // and denied-action beeps, plus the combat miss/dodge/parry avoid cues. Players
  // who find these repetitive can silence just this family without touching the SFX
  // volume slider or the spatial world sounds (impacts, casts, footsteps, ambience).
  interfaceSfx: { def: true },
  // on by default: a brief OSRS-style ground marker (an expanding ring plus a
  // crossed "X") where you left-click in the world, gold for a normal click and
  // red when the click lands on a hostile. Purely a local presentation cue; it
  // never touches sim state. Off removes the marker entirely.
  clickFeedback: { def: true },
  // off by default (the classic behavior: a left-click on empty ground clears
  // your target). When on, a ground left-click keeps the current target, so
  // click-to-move players can reposition without deselecting; the target still
  // drops by targeting something else, target death, or range/stealth as normal.
  // Read by the pick handler via shouldClearTargetOnGroundClick (target_click.ts).
  stickyTarget: { def: false },
  // off by default: swap the looping landing-page trailer for a static, dimmed,
  // high-contrast backdrop so the start-screen text stays legible (and the
  // 5.7 MB video is never fetched). Forced on regardless for phones / Save-Data /
  // prefers-reduced-motion, see shouldUseStaticBackdrop in landing_backdrop.ts.
  landingHighContrast: { def: false },
  // off by default (expanded): when on, the on-screen quest tracker is collapsed
  // to just its "Quests (N)" header. Toggled by clicking the tracker header; kept
  // here so the choice persists across sessions like the other HUD preferences.
  questTrackerCollapsed: { def: false },
  // off by default (expanded): the quest tracker's own "World Quests" section
  // collapsed to its header. Toggled by clicking that section header.
  worldQuestTrackerCollapsed: { def: false },
  // off by default (shown): when on, the map window's side rail (tracked
  // quests, the world-quest board, the layer filters) is folded away and the
  // map takes the whole window. Toggled by the map's Side panel button
  // off by default (expanded): when on, the on-screen Book of Deeds watchlist
  // tracker is collapsed to just its header. Toggled by clicking the tracker
  // header (the quest-tracker convention); kept here so the choice persists.
  deedTrackerCollapsed: { def: false },
  // off by default (expanded): when on, the on-screen Reliquary tracker is
  // collapsed to just its header. Toggled by clicking the tracker header (the
  // quest-tracker convention); kept here so the choice persists.
  reliquaryTrackerCollapsed: { def: false },
  // off by default (expanded): when on, the on-screen pinned-recipe tracker is
  // collapsed to just its header. Toggled by clicking the tracker header (the
  // quest-tracker convention); kept here so the choice persists.
  recipeTrackerCollapsed: { def: false },
  // off by default (expanded): when on, the World Map window's left atlas rail
  // (zone name, level range, layer filters, tracked/nearby quests) collapses to
  // a slim toggle strip and the window shrinks to match. Toggled by clicking
  // the rail's own collapse button (map_sidebar_controller.ts); kept here so
  // the choice persists across sessions like the tracker collapses above.
  mapAtlasSidebarCollapsed: { def: false },
  // on by default: the on-screen Reliquary tracker (pinned pages, or the
  // nearly-complete default before any pin) is shown at all. The master
  // switch above the collapse: off removes the strip entirely. Flipped from
  // The Reliquary window's eye toggle and the Interface options row; pinning
  // a page while it is off turns it back on.
  showReliquaryTracker: { def: true },
  // off by default: append an "Item Level N" (plus power score) line to every item
  // tooltip. Purely a display preference read live by the HUD; off keeps the
  // classic stat-only tooltip. See src/sim/item_level.ts for the derivation.
  showItemLevel: { def: false },
  // off by default: out of the box the HUD shows a single action bar. When on, the
  // second action bar row (#actionbar2, slots 12..22) is revealed via a body class
  // applied in main.ts. Purely a display preference; the slots stay reachable via
  // their keybinds either way, so the row being hidden never disables those abilities.
  showSecondaryActionBar: { def: false },
  // off by default: reveals the third desktop action bar row (#actionbar3, slots
  // 23..33). main.ts enforces that this row can only remain enabled while the
  // secondary row is visible. Mobile exposes the same slots through ring pages.
  showThirdActionBar: { def: false },
  // off by default: merges the three desktop action bar rows into ONE movable
  // frame (#actionbar-group) instead of three independent ones, so the whole
  // block is placed as a single piece under the "Unlock interface" option.
  // Purely a layout preference; every slot keeps its keybind either way.
  combineActionBars: { def: false },
  combineTrackerFrames: { def: false },
  combineAuraFrames: { def: false },
  // off by default (the classic look, unchanged out of the box): strips the black
  // background, border, and keybind label from desktop action-bar slots that hold
  // no ability or item, via a body class main.ts toggles (issue 2429). The fixed
  // Attack slot and any bound slot are unaffected, so the emptied-out look never
  // disturbs the deliberate slot layout the extra rows exist for (arranging buffs
  // and consumables); the slots stay in place and keybind-reachable either way.
  hideUnusedActionSlots: { def: false },
  // ON by default: the interactive water wake/ripple height-field
  // (render/water_simulation.ts) that swimmers, waders and splashes disturb.
  waterRipples: { def: true },
  // on by default: the spell visual effects players and their pets cast in
  // the 3D world (cast glows, projectiles, impacts, lingers, buff orbits and
  // shells). Off is a preference for a calmer or cheaper screen that never
  // hides a read a player acts on: every enemy effect, area telegraph rings,
  // hard crowd-control bands, windup animations, cast bars and the HUD all
  // stay. render/spell_effects_switch.ts owns the split; main.ts pushes the
  // value there (render never reads here).
  spellEffects: { def: true },
  // off by default: the over-the-shoulder Action Cam (render/action_cam_core.ts).
  // A camera framing preference like the FOV slider; it never changes zoom or
  // hides anything, and the side lives in actionCamShoulder.
  actionCam: { def: false },
  // off by default: the classic "target of target" mini-frame. When on, and you have
  // a target, a small unit frame under the target frame shows who YOUR target is
  // targeting (a mob's aggro target, a player's selected target). Purely a display
  // preference read by the HUD's target-frame update; the id it reads already rides
  // the wire, and the frame hides itself when the target-of-target is unknown.
  showTargetOfTarget: { def: false },
  moveTargetOfTargetIndependently: { def: false },
  // off by default: the target and target-of-target's own melee/ranged swing
  // timer bars, under the target frame. Purely a display preference read by
  // the HUD's per-frame update; the swingTimer/autoAttack data already rides
  // the wire (server/game.ts dynamicFields), and both bars hide themselves
  // when the target (or its own target) is unknown or not auto-attacking.
  showTargetSwingTimer: { def: false },
  // off by default (the classic reticle alone, unchanged out of the box): the
  // four "Style of Enemy Highlight" checkboxes in Options > Interface > Combat.
  // Each one independently adds a cue for a HOSTILE current target and any mix
  // works together: an arrow pinned to the screen edge while the target is off
  // camera, a larger gold-framed nameplate, a chevron above the target's head,
  // and a heavier ground reticle (wider band, tinted disc, outer dashed ring).
  // Pure display preferences; render/target_highlight_core.ts maps each key to
  // the renderer flag it drives.
  targetHighlightEdgeArrow: { def: false },
  targetHighlightNameplate: { def: false },
  targetHighlightOverhead: { def: false },
  targetHighlightReticle: { def: false },
  // on by default: the pet health strip under the player frame (hunter / warlock /
  // mage). It paints only while the player actually HAS a pet, so the six petless
  // classes never see it and the default costs them nothing. Purely a display
  // preference read by the HUD's pet-frame update; the pet already rides the wire
  // as an ordinary owned mob entity.
  showPetFrame: { def: true },
  showEmptyFocusFrames: { def: false },
  // off by default: lift the resource bar (mana / energy / rage) out of the
  // player frame into a frame of its own, placed and sized through the
  // interface editor and the frame options (playerFrameResourceWidth/Height).
  playerFrameResourceDetached: { def: false },
  // on by default: keep the Daily Rewards chest launcher visible on the HUD. Hiding
  // it only removes the shortcut; rewards, eligibility, and the panel remain available.
  showDailyRewardsChest: { def: true },
  // on by default (the safety net from the enchanted-offhand-vanishes report,
  // #3547): a vendor sale of anything beyond true junk (see vendorSellIsInstant
  // in bags_view.ts) opens a confirm prompt first, since an unhinted bag stack
  // can shift position between clicks. Off restores the classic one-click
  // instant sale for every item, for a player who would rather trade that
  // safety net for speed.
  confirmVendorSell: { def: true },
  // on by default (today's behavior, unchanged out of the box): mirrors the desktop
  // shell's GPU preference store, whose stored field is the INVERSE opt-out. The
  // shell asks the OS for the dedicated gaming GPU at launch; a MUXless laptop panel
  // cannot always drive it, so the row is an escape hatch. Desktop-only: the options
  // row renders only when the installed shell exposes the preference over the bridge
  // (see game/desktop_gpu_pref_sync.ts), and the shell store, not this key, is the
  // source of truth: this value is reflected from it at boot and takes effect on the
  // next launch, never the running one.
  forceHighPerfGpu: { def: true },
  // on by default (the phase 10 decision): publish the current zone as a Discord
  // Rich Presence activity while playing. Discord's own activity-sharing setting
  // still gates whether anyone sees it, and the desktop options row is the in-game
  // off switch. Inert outside the desktop shell: the row renders only when the
  // installed shell exposes the presence bridge (see game/discord_presence.ts),
  // and nothing else reads the key.
  discordPresence: { def: true },
  // internal, never shown in the options UI: set true once main.ts has persisted a
  // device-appropriate graphicsPreset on a player's first run (a CONCLUSIVE detection).
  // It gates firstRunGraphicsPreset so a recognized device is classified at most once and
  // an explicit later choice is never re-detected over. def MUST be false: save() writes the
  // whole values object (def-filling every key) the first time any setting is stored, so a
  // non-false def would fake "applied" and defeat detection. reset() clears it back to false,
  // so Reset to Defaults re-detects the device default on the next reload.
  graphicsDefaultApplied: { def: false },
  // internal, never shown in the options UI: set true once the player has answered the
  // first-login graphics prompt (src/ui/graphics_choice_prompt.ts) or picked an explicit
  // preset on the landing page, so the prompt asks at most once per browser. def is false for
  // a fresh store; a store persisted before this key existed loads it as TRUE instead
  // (loadedBoolDefault), so a returning player is never stopped to re-pick a preset they
  // already play on. reset() returns it to false, so Reset to Defaults asks again.
  graphicsPromptAnswered: { def: false },
  // internal, never shown in the options UI: set true once main.ts has moved this browser's
  // stored view settings onto the current defaults (game/view_defaults_core.ts): the camera
  // lens and boom, and a HUD scale fitted to the window. def MUST be false for the same
  // reason graphicsDefaultApplied's is (save() def-fills every key), and a store persisted
  // before this key existed loads it false, which is exactly what runs the one-time move
  // for a returning player. reset() clears it, so Reset to Defaults fits the HUD again.
  viewDefaultsApplied: { def: false },
  // internal, never shown in the options UI: set true once the stored View Distance has been
  // moved onto the layered haze default (game/view_defaults_core.ts movedViewDistance). Its own
  // marker because the renderer reads it at boot, before main.ts runs (gfx.ts
  // storedViewDistance). def MUST be false, for graphicsDefaultApplied's reason.
  layeredHazeDefaultApplied: { def: false },
} as const;

export type NumericSettingKey = keyof typeof SETTING_RANGES;
export type BoolSettingKey = keyof typeof BOOL_SETTINGS;
export type GameSettings = { [K in NumericSettingKey]: number } & {
  [K in BoolSettingKey]: boolean;
};

interface Range {
  min: number;
  max: number;
  def: number;
}

const STORE_KEY = 'woc_settings';
const NUMERIC_KEYS = Object.keys(SETTING_RANGES) as NumericSettingKey[];
const BOOL_KEYS = Object.keys(BOOL_SETTINGS) as BoolSettingKey[];
// Mirrors PHONE_TOUCH_QUERY in mobile_controls.ts without importing that DOM-heavy
// module into the pure settings core.
const DEFAULT_TOUCH_INTERFACE_QUERY =
  '(pointer: coarse) and (hover: none), (pointer: coarse) and (max-width: 940px), (pointer: coarse) and (max-height: 760px)';

function clampNumeric(key: NumericSettingKey, v: number): number {
  const r = SETTING_RANGES[key];
  if (!Number.isFinite(v)) return r.def;
  return Math.min(r.max, Math.max(r.min, v));
}

/**
 * Load-time only: a numeric key split off an older one starts from the stored
 * value of the key it was split from when the profile has no value of its own,
 * so the split never changes what a player already hears or sees.
 */
const INHERITED_NUMERIC_DEFAULTS: Partial<Record<NumericSettingKey, NumericSettingKey>> = {
  ambientVolume: 'sfxVolume',
};

/** Load-time only: see LEGACY_STOCK_FRAME_WIDTHS. */
function migrateStoredNumeric(key: NumericSettingKey, v: number): number {
  return LEGACY_STOCK_FRAME_WIDTHS[key] === v ? SETTING_RANGES[key].def : v;
}

function defaultTouchInterface(): boolean {
  try {
    if (typeof document !== 'undefined' && document.body.classList.contains('native-app'))
      return true;
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
    return window.matchMedia(DEFAULT_TOUCH_INTERFACE_QUERY).matches;
  } catch {
    return false;
  }
}

// Keys whose MISSING value in an already-persisted store means "answered" rather than def:
// a one-shot first-run marker added after players already had a store must not re-fire for them.
const LEGACY_STORE_ANSWERED_KEYS: readonly BoolSettingKey[] = ['graphicsPromptAnswered'];

function loadedBoolDefault(
  key: BoolSettingKey,
  values: Pick<GameSettings, 'interfaceMode'>,
  hadStore: boolean,
): boolean {
  if (hadStore && LEGACY_STORE_ANSWERED_KEYS.includes(key)) return true;
  return defaultBoolSetting(key, values);
}

function defaultBoolSetting(
  key: BoolSettingKey,
  values: Pick<GameSettings, 'interfaceMode'>,
): boolean {
  if (key !== 'showPlayerNameplates') return BOOL_SETTINGS[key].def;
  if (values.interfaceMode >= 2) return false;
  if (values.interfaceMode >= 1) return true;
  return !defaultTouchInterface();
}

export type ClickMoveMouseButton = 0 | 2;

export function normalizeClickMoveButton(value: number): ClickMoveMouseButton {
  return value >= 1 ? 2 : 0;
}

export function clickMoveButtonLabel(value: number): string {
  return normalizeClickMoveButton(value) === 2 ? 'Right Click' : 'Left Click';
}

/**
 * Fired on `window` after any settings write is persisted. It exists for readers
 * that would otherwise rebuild the whole store to answer one question on a hot
 * path (`tapMenusEnabled`), so they can cache and invalidate instead.
 */
export const SETTINGS_CHANGE_EVENT = 'woc:settingschange';

export class Settings {
  private values: GameSettings;

  constructor() {
    this.values = this.load();
  }

  private load(): GameSettings {
    const stored = parseStoredJson(STORE_KEY);
    const hadStore = !!stored && typeof stored === 'object';
    const raw = hadStore ? (stored as Record<string, unknown>) : {};
    const out = {} as GameSettings;
    for (const key of NUMERIC_KEYS) {
      const v = raw[key];
      out[key] =
        typeof v === 'number'
          ? clampNumeric(key, migrateStoredNumeric(key, v))
          : SETTING_RANGES[key].def;
    }
    for (const [key, from] of Object.entries(INHERITED_NUMERIC_DEFAULTS) as [
      NumericSettingKey,
      NumericSettingKey,
    ][]) {
      if (typeof raw[key] !== 'number' && typeof raw[from] === 'number') out[key] = out[from];
    }
    for (const key of BOOL_KEYS) {
      const v = raw[key];
      out[key] = typeof v === 'boolean' ? v : loadedBoolDefault(key, out, hadStore);
    }
    return out;
  }

  private save(): void {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(this.values));
    } catch {
      /* storage unavailable */
    }
    // Every consumer here holds its OWN Settings instance (the options panel
    // writes through one, main.ts through another), so a live reader that caches
    // a value cannot see the write any other way. One broadcast per persisted
    // write, which is a player action, never a frame.
    // Guarded on the METHOD, not on `window`: several Node suites stub a partial
    // window global, and a settings write must never throw on a host that has no
    // event target to broadcast into.
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
      window.dispatchEvent(new Event(SETTINGS_CHANGE_EVENT));
    }
  }

  get<K extends keyof GameSettings>(key: K): GameSettings[K] {
    return this.values[key];
  }

  all(): GameSettings {
    return { ...this.values };
  }

  /**
   * The nameplate dot row's drawn SIZE for the renderer: the scale slider gated
   * by the show toggle, so 0 means "draw no row at all". The two settings fold
   * here rather than at each of main.ts's three apply sites, so the toggle and
   * the slider can never disagree about whether the row is on.
   */
  nameplateDotRenderScale(): number {
    return this.values.showNameplateDots ? this.values.nameplateDotScale : 0;
  }

  /** The enemy cooldown row's drawn SIZE, folded the way nameplateDotRenderScale
   *  folds the dot row: 0 means "draw no row at all". */
  nameplateCooldownRenderScale(): number {
    return this.values.showNameplateCooldowns ? this.values.nameplateCooldownScale : 0;
  }

  /** Validate every value, apply the whole patch, then persist the settings blob once. */
  patch(patch: Partial<GameSettings>): GameSettings {
    const staged: Record<string, boolean | number> = {};
    for (const [key, value] of Object.entries(patch)) {
      if ((BOOL_KEYS as readonly string[]).includes(key)) {
        if (typeof value !== 'boolean') {
          throw new TypeError(`Invalid boolean setting: ${key}`);
        }
        staged[key] = value;
        continue;
      }
      if ((NUMERIC_KEYS as readonly string[]).includes(key)) {
        if (typeof value !== 'number' || !Number.isFinite(value)) {
          throw new TypeError(`Invalid numeric setting: ${key}`);
        }
        staged[key] = clampNumeric(key as NumericSettingKey, value);
        continue;
      }
      throw new TypeError(`Unknown setting: ${key}`);
    }

    this.values = { ...this.values, ...staged } as GameSettings;
    this.save();
    return this.all();
  }

  /** Clamp + store a value; returns the value actually applied. */
  set<K extends NumericSettingKey>(key: K, value: number): number;
  set<K extends BoolSettingKey>(key: K, value: boolean): boolean;
  set<K extends keyof GameSettings>(key: K, value: GameSettings[K]): GameSettings[K] {
    if ((BOOL_KEYS as readonly string[]).includes(key)) {
      const v = !!value;
      (this.values as Record<string, unknown>)[key] = v;
      this.save();
      return v as GameSettings[K];
    }
    const v = clampNumeric(key as NumericSettingKey, value as number);
    (this.values as Record<string, unknown>)[key] = v;
    this.save();
    return v as GameSettings[K];
  }

  /** Restore defaults. With no `keys`, every setting resets (the historical
   *  behavior). With `keys`, only those keys reset, so a caller that owns just
   *  one sub-view (e.g. the options window's per-panel footer) can offer a
   *  "Reset to Defaults" that does not silently wipe settings the player
   *  never saw (issue 2341). */
  reset(keys?: readonly (keyof GameSettings)[]): void {
    if (!keys) {
      for (const key of NUMERIC_KEYS) this.values[key] = SETTING_RANGES[key].def;
      for (const key of BOOL_KEYS) this.values[key] = defaultBoolSetting(key, this.values);
      this.save();
      return;
    }
    for (const key of keys) {
      if ((BOOL_KEYS as readonly string[]).includes(key as string)) {
        const boolKey = key as BoolSettingKey;
        this.values[boolKey] = defaultBoolSetting(boolKey, this.values);
      } else if ((NUMERIC_KEYS as readonly string[]).includes(key as string)) {
        this.values[key as NumericSettingKey] = SETTING_RANGES[key as NumericSettingKey].def;
      }
    }
    this.save();
  }
}

export type { Range };
