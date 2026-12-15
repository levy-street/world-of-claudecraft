/**
 * The stand-in invariant for the live compile gates: NEVER LEAVE AN ENTITY
 * WITH NO REPRESENTATION.
 *
 * Every gate in the renderer hides something a driver is still linking, so the
 * reveal draw cannot stall the frame. That is only fair while something else
 * still tells the player the entity is there: a gate that hides the last thing
 * drawn takes actionable information away for an unbounded window (the link is
 * not cancellable and the gate timeout is diagnostic only). The far-bake gate
 * is the reference shape, `far_lod_reveal_core.ts`: the articulated rig keeps
 * drawing until the baked mesh links.
 *
 * This module holds the two halves that keep the rule enforceable: the named
 * stand-in per gate call site (ENTITY_GATE_STAND_INS, which the stand-in test
 * checks against the real sources, so a new gate reds until it names one), and
 * the two predicates the renderer and the nameplate painter drive it with.
 *
 * Three/DOM/i18n-free (RENDER_PURE_CORES, tests/architecture.test.ts): the rig
 * surfaces below are structural, so a plain Vitest drives them with stubs.
 */

import type { CharacterFormVisibility } from './characters/form_visual_selection_core';

/** A rig whose whole body the per-frame loop switches on or off. */
export interface ActivatableRig {
  setActive(on: boolean): void;
}

/** A rig root the painter can ask whether it is currently drawn. */
export interface DrawableRig {
  root: { visible: boolean };
}

/** The seven character rigs one entity view can own. */
export interface CharacterFormRigSlots {
  visual: ActivatableRig | null;
  sheepVisual: ActivatableRig | null;
  bearVisual: ActivatableRig | null;
  catVisual: ActivatableRig | null;
  travelVisual: ActivatableRig | null;
  metamorphVisual: ActivatableRig | null;
  sporemenderVisual: ActivatableRig | null;
}

/** The same seven, plus the one bespoke body that replaces all of them. */
export interface EntityRigSlots {
  visual: DrawableRig | null;
  sheepVisual: DrawableRig | null;
  bearVisual: DrawableRig | null;
  catVisual: DrawableRig | null;
  travelVisual: DrawableRig | null;
  metamorphVisual: DrawableRig | null;
  sporemenderVisual: DrawableRig | null;
  /** the Mage fireball travel form: a bespoke visual that takes every rig out
   *  of the frame, so its presence IS the body for that window */
  fireballTravelVisual: unknown;
}

/**
 * Push the resolved form visibility onto one view's rigs. The base body is the
 * stand-in for every gated FORM: `characterFormReadyMask` holds the resolved
 * form at 'base' until the form rig links, so no extra pending check belongs
 * here. `baseGated` is the one case where the base body itself is hidden, a
 * base-rig replacement still linking, and there the OUTGOING rig stands in
 * (renderer `updateBaseVisual` keeps it attached until the gate settles).
 */
export function applyCharacterFormVisibility(
  rigs: CharacterFormRigSlots,
  visibility: CharacterFormVisibility,
  baseGated: boolean,
): void {
  rigs.visual?.setActive(visibility.base && !baseGated);
  rigs.sheepVisual?.setActive(visibility.sheep);
  rigs.bearVisual?.setActive(visibility.bear);
  rigs.catVisual?.setActive(visibility.cat);
  rigs.travelVisual?.setActive(visibility.travel);
  rigs.metamorphVisual?.setActive(visibility.metamorph);
  rigs.sporemenderVisual?.setActive(visibility.sporemender);
}

/** Is any body of this entity actually drawn right now? */
export function anyCharacterRigDrawing(rigs: EntityRigSlots): boolean {
  if (rigs.fireballTravelVisual) return true;
  return !!(
    rigs.visual?.root.visible ||
    rigs.sheepVisual?.root.visible ||
    rigs.bearVisual?.root.visible ||
    rigs.catVisual?.root.visible ||
    rigs.travelVisual?.root.visible ||
    rigs.metamorphVisual?.root.visible ||
    rigs.sporemenderVisual?.root.visible
  );
}

/**
 * The entity has NO in-world body this frame, so its nameplate is forced on as
 * the stand-in of last resort even when the player has toggled plates off, and
 * out past the nameplate range and the plateless-object rule. An object view
 * (no rigs) only qualifies through the arrival gate, which hides its group the
 * same way. Positional booleans, not an options object: the
 * nameplate painter calls this per entity per pass and stays allocation-free.
 *
 * `viewCompilePending` is the arrival gate (gateViewOnCompile) hiding the whole
 * group; `hasCharacterRigs` is whether this view owns rigs at all (object and
 * ground-loot views do not); `anyRigDrawing` is anyCharacterRigDrawing above.
 */
export function entityHasNoBody(
  viewCompilePending: boolean,
  hasCharacterRigs: boolean,
  anyRigDrawing: boolean,
): boolean {
  return viewCompilePending || (hasCharacterRigs && !anyRigDrawing);
}

/** One live compile-gate call site and the representation that survives it. */
export interface EntityGateStandIn {
  /** the gate wrapper the call site invokes. `spiritCompileGate` is the one
   *  that is not a renderer wrapper: the puppet pool takes the host's gate
   *  through `setSpiritCompileGate` and consults it inside its own spawn.
   *  `attachSceneGroupGated` (gated_scene_attach.ts) is the world-group twin
   *  of the view gate, registered where it hides something a player acts on:
   *  the farm module, whose plots and feast tables ride the host's gate
   *  through it (the renderer's own zone-feature attach and the coach trail
   *  hide scenery and guidance built before any live frame, not entities; the
   *  Affliction familiar's first attach hides a cosmetic companion whose one
   *  state, Possess the Evil Eye, stays on the player's buff bar). */
  gate:
    | 'gateViewOnCompile'
    | 'gateSwapOnCompile'
    | 'gateSwapFlagOnCompile'
    | 'spiritCompileGate'
    | 'attachSceneGroupGated';
  /** repo-relative source file the call site lives in */
  file: string;
  /** exact call-site text, so the pin fails when the wiring moves or is dropped */
  callSite: string;
  /** what the entity is hidden behind for the gate window */
  hides: string;
  /** what the player still sees for that whole window */
  standIn: string;
}

/**
 * Every live gate call site, each with its stand-in. Adding a gate means adding
 * a row here AND a case to tests/entity_gate_stand_in.test.ts; the pin counts
 * the call sites in the real sources, so a new one reds until it is named.
 */
export const ENTITY_GATE_STAND_INS: readonly EntityGateStandIn[] = [
  {
    gate: 'gateViewOnCompile',
    file: 'src/render/renderer.ts',
    callSite: 'view.compileReady = this.gateViewOnCompile(',
    hides:
      'the arriving entity whole 3D group, for EVERY non-self view, objects included (for the Ignivar boss, once its rig exists, only that cosmetic rig hides: the group stays visible so the floor telegraphs keep drawing)',
    standIn:
      'the nameplate, forced on by entityHasNoBody: while the gate holds, the plate ignores both nameplate toggles, the 55 yd nameplate range and the plateless-object rule (nameplate_view.ts), so a gated ground-loot pile, chest or quest object is represented too, out to the view-create radius of about 80 yd. It stays hidden only where no body is being hidden from the player: a looted corpse, the deliberately label-less sealed crypt door and the Vale Cup ball',
  },
  {
    gate: 'gateSwapFlagOnCompile',
    file: 'src/render/renderer.ts',
    callSite: '(settled) => this.gateSwapFlagOnCompile(target, settled),',
    hides:
      'the freshly baked far mesh and its shadow proxy; the SAME injected gate also stages the transparent effect clones (visual.ts stageEffectSwap), which hide nothing at all, reveals the face decals of a body built with them deferred (visual.ts attachDeferredDecals), which hide only themselves, holds the first mount of the Moonwing form adornments (characters/form_adornments.ts), which also hide only themselves, and links the first merged head and merged armor of a WOC body (characters/woc_head_merge.ts, characters/woc_armor_merge.ts), which hide only themselves, and reveals a streamed WOC armor file once it is attached (characters/woc_armor_dressing.ts: on the spot for a body built directly, as one unit of the work queue for a world view), which hides only itself, and reveals a WOC head piece hung after its body was built (characters/woc_head_dressing.ts: a hairstyle or a beard whose file a world body did not wait for, or a piece picked later), which hides only itself',
    standIn:
      'the articulated rig, held by farMeshShown (characters/far_lod_reveal_core.ts), and for the shadow proxy of a WOC body the stand-in silhouette of its visual key, cast for as long as the baked proxy cannot (shadowStandInShown); for the effect-clone use, the body itself, still drawing its current opaque materials until the swap commits (Gloamveil alone mounts its own program-free stand-in clones meanwhile, effect_materials.ts createShadowformStandInMaterial, so the form reads from the frame of the shift); for the deferred decals, the same body, drawn whole from the frame it entered range with only its stubble and makeup paint arriving late; for the form adornments, the same body in its form tint, with only the cosmetic antlers, crescent and wings arriving a link later; for a merged head or merged armor, the very pieces it folds, which keep drawing until its programs link and are only then taken out of the render lists; for a streamed armor file, the same body in its own suit (or the file of the same set it replaces, which keeps drawing until the new one links), from the frame it entered range, with only the set arriving late; for a late head piece, the body and its bare head, drawn with nameplate and click target from the frame the body entered range (a world body never waits on a hairstyle or a beard file, characters/woc_head_stream_core.ts wocHeadLiveLook), with only the hair or the beard arriving a link later, and for a piece picked later the piece it replaces, held until the new one links',
  },
  {
    gate: 'gateSwapFlagOnCompile',
    file: 'src/render/renderer.ts',
    callSite: 'this.gateSwapFlagOnCompile(built.root, () => {',
    hides: 'a lazily built shapeshift form rig',
    standIn: 'the base body, held by characterFormReadyMask until the rig links',
  },
  {
    gate: 'gateSwapFlagOnCompile',
    file: 'src/render/renderer.ts',
    callSite: 'this.gateSwapFlagOnCompile(next.root, () => {',
    hides: 'the replacement base rig after a race or mech swap',
    standIn: 'the outgoing base rig, kept attached until the gate settles',
  },
  {
    gate: 'gateSwapFlagOnCompile',
    file: 'src/render/renderer.ts',
    // The gate is invoked from mount_lifecycle.ts syncMountVisual through the
    // renderer's one MountViewHost; this is the host arm that reaches the
    // wrapper, so it is the call site the scan sees.
    callSite: 'gateSwapFlagOnCompile: (root, done) => this.gateSwapFlagOnCompile(root, done),',
    hides: 'a newly summoned mount (mount_lifecycle.ts syncMountVisual, via the MountViewHost)',
    standIn: 'the rider, who keeps drawing on foot at seat lift 0',
  },
  {
    gate: 'gateSwapOnCompile',
    file: 'src/render/renderer.ts',
    callSite: 'if (changed) for (const node of changed) this.gateSwapOnCompile(node);',
    hides: 'only the swapped weapon, offhand or weapon-skin node',
    standIn: 'the whole character, which keeps animating and drawing',
  },
  {
    gate: 'gateSwapOnCompile',
    file: 'src/render/renderer.ts',
    // The gate is invoked from rift_glider.ts syncRiftGlider through the
    // renderer's one RiftGliderHost; this is the host arm the scan sees.
    callSite: 'gateSwapOnCompile: (root) => this.gateSwapOnCompile(root),',
    hides: 'only the unfolded Rift Feather Glider (canopy and frame) over a gliding body',
    standIn: 'the gliding character, which keeps falling slowly and drawing; its glide buff shows',
  },
  {
    gate: 'spiritCompileGate',
    file: 'src/render/ability_vfx/spirits.ts',
    callSite: 'if (this.compileGate && !puppet.compiled) {',
    hides:
      'the spirit apparition of ONE cast, plus the entrance beat fx.ts spiritAt plays only on a successful spawn (its dust, its ring and its light pulse) and the creature call: the gate REFUSES the spawn rather than holding it, because a spirit that pops in late is worse than one that never came, and the puppet goes to the front of the warm-up queue for the next cast',
    standIn:
      "the rest of the ability's impact sequence, which sequencer.ts runs whatever spiritAt answers: the impact flash and shake, the archetype extras, the motifs and the authored linger. The apparition is one optional beat of a spectacle, never the entity a player acts on, and the refusals are counted as gpuPrep.gates.spiritSpawnsRefused",
  },
  {
    gate: 'attachSceneGroupGated',
    file: 'src/render/farm_patches.ts',
    callSite: 'void attachSceneGroupGated(',
    hides:
      "the viewer's own plot's growth-stage mesh on its create and on every rebuild (a stage advance, a wet-band flip), and a placed feast's table on its first appearance in interest scope; both link under the host gate as the label kinds farm-plot and farm-feast, and a group retired before its gate settles (its plot replaced again or removed, its feast despawned) is never shown",
    standIn:
      'for a plot: the static bed drawn at boot by buildFarmPatchProps (never gated, drawn at every tier) and, on a rebuild, the OUTGOING stage mesh, which keeps drawing until the replacement links and is released on that settle (or at once when the plot is removed meanwhile, so a harvest still bares the bed on the row frame); for a feast: the feast ENTITY itself, whose own view (the invisible click proxy, raycastable through the hold) and nameplate (nameplate_view.ts feastNear, shown within INTERACT_RANGE + 1, exactly where the feast is actionable) never ride this gate; beyond eating range the table is decoration that shows when its programs link, bounded by GATED_ATTACH_WATCHDOG_MS, and warm in practice because the farm program anchors staged after the first-paint boundary retain every farm program',
  },
  {
    gate: 'attachSceneGroupGated',
    file: 'src/render/mobile_stations.ts',
    callSite: 'void attachSceneGroupGated(',
    hides:
      "a placed mobile crafting station's prop cluster (the town station's bonfire, cauldron or anvil with its clutter, mobile_stations_core.ts) on its first appearance in interest scope, under the label kind mobile-station; a group retired before its gate settles (the station replaced or despawned) is never shown",
    standIn:
      "the station ENTITY itself, whose own view (the invisible click proxy the feast also gets, quest_objects.ts buildGroundQuestObject with no item) and nameplate (nameplate_view.ts feastNear, which admits a mobile-station templateId within INTERACT_RANGE + 1) never ride this gate, so the owner's name and the tool read on approach whatever the link state; the crafting gate itself reads the sim slot, never the prop, so a held cluster delays decoration only, bounded by GATED_ATTACH_WATCHDOG_MS",
  },
  {
    gate: 'attachSceneGroupGated',
    file: 'src/render/courier_visual.ts',
    callSite: 'void attachSceneGroupGated(',
    hides: 'the owner-only cosmetic flying donkey while its material compiles',
    standIn:
      'the Courier window status and cargo remain available through the action bar; transport uses authoritative simulation state independently of the model',
  },
];
