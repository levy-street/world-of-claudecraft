import { DRUID_FORM_ENTRY } from '../../../sim/combat/druid_form_entry';
import { NATURES_BOON_ABILITIES } from '../../../sim/combat/druid_natures_boon';
import { abilityBelongsToForm, hasFormRequirement } from '../../../sim/combat/form_requirement';
import { MOUNT_SPELL_ID } from '../../../sim/content/mount_spell';
import {
  classTalentChoiceAbilityGroups,
  type TalentAllocation,
} from '../../../sim/content/talents';
import { ABILITIES, ITEMS } from '../../../sim/data';
import type { PlayerClass } from '../../../sim/types';
import {
  ACTION_BAR_LAYOUT_LEGACY_PROFILE,
  ACTION_BAR_LAYOUT_PROFILES,
  type ActionBarLayout,
  type ActionBarLayoutProfile,
  type ActionBarLayoutRestore,
  actionBarLayoutIsEmpty,
  withActionBarLayoutProfile,
} from '../../../world_api/action_bar';
import { knownItemDef } from '../../known_item';
import { isStanceBarAbilityGroup } from '../../stance_bar_view';
import { isActionBarItem } from './action_bar_item_core';
import { ACTION_BAR_ABILITY_SLOTS } from './action_bar_layout_core';
import {
  actionBarFormSeededKey,
  actionBarSlotMapKey,
  actionBarStealthInitializedKey,
  applyActionBarLayout,
  captureActionBarLayout,
  planActionBarRestore,
} from './action_bar_layout_sync';
import {
  actionForAttackSlot,
  applyLoadoutBar,
  attackSlotStorageKey,
  buildDefaultFormBar,
  clearHotbarSlot,
  type HotbarAction,
  isAbilityActionBarEligible,
  loadoutGrantedAbilityIds,
  loadoutKnownAbilityIds,
  parseHotbarActions,
  placeAbilityOnSlot,
  classHasFormBars as playerClassHasFormBars,
  loadAttackSlotAction as readAttackSlotAction,
  sanitizeHotbarAction,
  sanitizeHotbarActions,
  shouldSeedFormBar,
  storedHotbarHasIneligibleAbility,
  syncHotbarActions,
  saveAttackSlotAction as writeAttackSlotAction,
} from './hotbar';
import {
  convertMountPage,
  type LayoutsByProfile,
  type MountShortcutPlan,
  pageHasReins,
  planMountShortcuts,
} from './mount_shortcut_core';
import {
  ownedClassSpecDefaultAbilityIds,
  ownedDruidFormDefaultAbilityIds,
  shouldSeedOwnedSpecDefault,
} from './owned_class_spec_defaults';
import { isPetSlotCommand } from './pet_slot_core';

export { ACTION_BAR_ABILITY_SLOTS } from './action_bar_layout_core';

export type HotbarForm = 'normal' | 'bear' | 'cat' | 'cat_stealth' | 'stealth';

const FORM_TOGGLE_IDS = new Set(['bear_form', 'cat_form', 'travel_form']);
// Buttons that seed onto EVERY form kit bar:
//   - the three form toggles,
//   - the form-entry buttons (Stalk, Lunge, Bruin Rush), which since v0.43
//     enter their form from any form and so are reachable (and wanted) on
//     every form bar, even though none of them is a toggle,
//   - the two spells an armed Nature's Boon pays for (sim/combat/
//     druid_natures_boon.ts). The window's whole point is that they are
//     castable without leaving the form, which is unreachable on a default
//     bar if the form kit never seeds a button for them.
const FORM_BAR_ALWAYS_IDS = new Set([
  ...FORM_TOGGLE_IDS,
  ...Object.keys(DRUID_FORM_ENTRY),
  ...NATURES_BOON_ABILITIES,
]);

export interface ActionBarControllerDeps {
  storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
  playerClass: PlayerClass;
  playerName: string;
  playerLevel(): number;
  talentSpec(): string | null;
  // The live talent allocation (IWorld `talents`): what the active spec and its
  // choice rows GRANT, read when a per-spec bar is first seeded so the spec's
  // own spells land on it. Required on purpose: the heal only reaches players
  // through the HUD supplying it, and a required dep makes tsc pin that wiring.
  talentAllocation(): TalentAllocation;
  knownAbilityIds(): readonly string[];
  hasAura(kind: string): boolean;
  showAttackButton(): boolean;
  // A broader owner-presentation hold, including the first snapshot after reconnect.
  readOnly?(): boolean;
  // The input-surface profile this controller arranges (the desktop keyboard
  // row or the touch ring), read LIVE like every sibling dep because the
  // Interface Mode setting can flip the surface mid-session (syncProfile follows
  // it). It scopes every localStorage key and every upload, so a phone's
  // arrangement never overwrites a PC's. Absent means the legacy (desktop) keys,
  // which is what every pre-profile device already holds.
  profile?(): ActionBarLayoutProfile;
  // The persistence seam: called after a user-driven layout change (never during
  // initial load) with the profile and its FULL captured layout. Offline it is a
  // no-op (localStorage is the store); online the ClientWorld debounces a wire
  // save. Optional so an offline/test controller with no server persistence just
  // skips it and keeps its byte-identical localStorage behavior.
  persistLayout?(profile: ActionBarLayoutProfile, layout: ActionBarLayout): void;
  // True while this session views ANOTHER character (a moderator's /spectate):
  // the live deps above (spec, level, known abilities) then describe the
  // watched character, not the owner of this bar. Every per-frame sync AND every
  // user-driven mutator (drop, spellbook add/remove, reset, loadout apply, the
  // saves behind them) freezes until the view returns, so a foreign kit never
  // prunes, re-seeds, or uploads the moderator's own layout. The ClientWorld
  // holds the flag through the exit frame until its own presentation is
  // rebuilt, so "not spectating" always means the deps describe this bar's
  // owner. Absent means never spectating (offline, tests).
  spectating?(): boolean;
}

/** Owns action-bar pages, migrations, persistence, and attack-slot assignment. */
export class ActionBarController {
  private activeFormState: HotbarForm = 'normal';
  private activeSpecState: string | null = null;
  private actionState: HotbarAction[] = Array.from(
    { length: ACTION_BAR_ABILITY_SLOTS },
    () => null,
  );
  private loadedFromStorage = false;
  private knownAbilityIdsAtLastSync: Set<string> | null = null;
  private talentSpecAtLastSync: string | null | undefined;
  private playerLevelAtLastSync: number | null = null;
  private pendingLoadoutKnownAbilityIds: Set<string> | null = null;
  // True from a load that seeded the active spec's bar from the unsuffixed
  // (pre-spec) key until the next sync consumes it: that copy is another
  // context's arrangement and has never held this spec's own granted spells.
  private specBarSeededFromLegacy = false;
  private attackActionState: HotbarAction = null;
  // Suppresses the persistence seam while the controller is loading/seeding from
  // storage: only user-driven changes after init should upload. Flipped true at
  // the end of init()/reload().
  private ready = false;
  // The profile whose keys are loaded; every key and upload uses it, and
  // syncProfile moves it when the live surface changes.
  private activeProfile: ActionBarLayoutProfile;
  // The world-entry restore signal, kept so a profile activated for the first
  // time mid-session reconciles against the same login document.
  private loginRestore: ActionBarLayoutRestore | null = null;
  // Profiles already reconciled with the login document this session. The
  // FIRST activation of a profile reconciles it (its server copy as of login
  // beats stale local keys from an older session); later activations keep local
  // precedence, since only this device edits the character during the session.
  private readonly reconciledProfiles = new Set<ActionBarLayoutProfile>();
  // True while the in-memory bar or attack slot differs from storage (a
  // replace* call not yet followed by a save). A surface switch uploads the
  // outgoing profile only then, so an untouched fallback never becomes a server
  // profile of its own (every ordinary edit already uploaded when it saved).
  private unsavedChanges = false;
  // The one-time reins-to-Summon-Mount conversion (mount_shortcut_core.ts):
  // settled for this character, and the cached decision while it is not.
  private mountShortcutsDone = false;
  private mountShortcutPlan: MountShortcutPlan | undefined;
  // Profiles the server holds a copy of (the login document's, plus every one
  // uploaded since). A profile only seeded from another is not here.
  private readonly serverProfiles = new Set<ActionBarLayoutProfile>();

  constructor(private readonly deps: ActionBarControllerDeps) {
    // A reconnect can be read-only after the spectate label has cleared.
    // Compose both live signals without changing the caller's dependency bag.
    if (deps.readOnly) {
      this.deps = {
        ...deps,
        spectating: () => deps.readOnly?.() === true || deps.spectating?.() === true,
      };
    }
    this.activeProfile = this.resolveProfile();
    this.activeSpecState = this.deps.talentSpec();
  }

  init(): void {
    this.activeSpecState = this.deps.talentSpec();
    this.loadActions();
    this.loadAttackAction();
    this.ready = true;
  }

  /** Re-seed every bar/attack slot from storage (after the server layout has
   *  overwritten the local mirror at login). Persistence stays suppressed while
   *  reloading so restoring a server copy never bounces straight back up. */
  reload(): void {
    this.ready = false;
    this.activeSpecState = this.deps.talentSpec();
    this.loadActions();
    this.loadAttackAction();
    this.unsavedChanges = false;
    this.ready = true;
  }

  /** World-entry reconciliation of this profile's local mirror with the server
   *  restore signal (planActionBarRestore owns the rule). A server copy or a
   *  fallback seed is written into the mirror and the bars re-seed from it;
   *  a first server copy is uploaded through the persistence seam. Returns true
   *  when the bars were re-seeded, so the caller can refresh any slot views. */
  restoreLayout(restore: ActionBarLayoutRestore): boolean {
    this.loginRestore = restore;
    if (restore.source === 'server') {
      const held = Object.entries(restore.profiles.profiles);
      for (const [profile] of held) this.serverProfiles.add(profile as ActionBarLayoutProfile);
      this.mountShortcutsDone = held.some(([, layout]) => layout?.mountSpell === true);
    } else {
      this.mountShortcutsDone = this.readMountShortcutMarker();
    }
    this.reconciledProfiles.add(this.profile);
    if (!this.reconcile(this.profile, null)) return false;
    this.reload();
    return true;
  }

  /** Reconcile `profile`'s local keys with the login document
   *  (planActionBarRestore owns the rule) and write the outcome into storage.
   *  `inView` is the bar the player is looking at during a surface flip: a
   *  fallback seed then copies it (it is at least as new as the login copy of
   *  that profile) and is never uploaded, since a flip is not an edit. Returns
   *  true when the keys were written, so the caller reloads the bars. */
  private reconcile(profile: ActionBarLayoutProfile, inView: ActionBarLayout | null): boolean {
    const plan = planActionBarRestore(this.loginRestore ?? undefined, profile, (target) =>
      this.captureLayout(target),
    );
    if (plan.action === 'none') {
      // No server copy, no local keys, no legacy seed: the profile would load
      // empty and the next ability sync would generate defaults. On a surface
      // flip the bar in view is still the right seed (a phone-first character
      // reaching a keyboard for the first time), so copy it, never uploaded.
      if (inView === null || actionBarLayoutIsEmpty(inView)) return false;
      if (!actionBarLayoutIsEmpty(this.captureLayout(profile))) return false;
      applyActionBarLayout(
        this.deps.storage,
        this.deps.playerClass,
        this.deps.playerName,
        profile,
        inView,
      );
      return true;
    }
    if (plan.action === 'seed-local') {
      // persist() re-captures the same keys the plan just read, so it uploads
      // exactly plan.layout under this profile.
      this.persist();
      return false;
    }
    const fromView =
      plan.action === 'seed-profile' && inView !== null && !actionBarLayoutIsEmpty(inView);
    applyActionBarLayout(
      this.deps.storage,
      this.deps.playerClass,
      this.deps.playerName,
      profile,
      fromView ? inView : plan.layout,
    );
    if (plan.action === 'seed-profile' && plan.upload && !fromView) this.persist();
    return true;
  }

  get profile(): ActionBarLayoutProfile {
    return this.activeProfile;
  }

  /** Per-frame: follow a mid-session surface flip (the Interface Mode setting)
   *  onto that profile's keys. The outgoing profile is written to storage first
   *  (and uploaded only if it holds unsaved in-memory changes). The first
   *  activation of a profile this session reconciles it with the login
   *  document: its server copy as of login wins, else it starts as a copy of
   *  the bar in view, never uploaded (the "follow until edited" rule). Later
   *  activations reload the profile's own keys. Returns true on a switch. */
  syncProfile(): boolean {
    if (this.isSpectating()) return false;
    const next = this.resolveProfile();
    if (next === this.activeProfile) return false;
    // Flush the outgoing profile to storage, as a form swap does, so an
    // in-memory bar (a loadout swap resolved this frame) is never stranded.
    this.writeActions();
    this.writeAttackAction();
    if (this.unsavedChanges) {
      this.persist();
      this.unsavedChanges = false;
    }
    const previous = this.activeProfile;
    this.activeProfile = next;
    if (!this.reconciledProfiles.has(next)) {
      this.reconciledProfiles.add(next);
      this.reconcile(next, this.captureLayout(previous));
    }
    this.reload();
    return true;
  }

  private resolveProfile(): ActionBarLayoutProfile {
    return this.deps.profile?.() ?? ACTION_BAR_LAYOUT_LEGACY_PROFILE;
  }

  private captureLayout(profile: ActionBarLayoutProfile): ActionBarLayout {
    const layout = captureActionBarLayout(
      this.deps.storage,
      this.deps.playerClass,
      this.deps.playerName,
      profile,
    );
    return this.mountShortcutsDone ? { ...layout, mountSpell: true } : layout;
  }

  private persist(): void {
    if (!this.ready || !this.deps.persistLayout) return;
    this.serverProfiles.add(this.profile);
    this.deps.persistLayout(this.profile, this.captureLayout(this.profile));
  }

  get activeForm(): HotbarForm {
    return this.activeFormState;
  }

  get actions(): HotbarAction[] {
    return this.actionState;
  }

  replaceActions(actions: HotbarAction[]): void {
    if (this.isSpectating()) return;
    this.actionState = sanitizeHotbarActions(actions, (id) => this.isAbilityPlacementAllowed(id));
    this.unsavedChanges = true;
  }

  /** Install a saved build's bar. `targetKnownAbilityIds` is the build's own
   *  ability set (it may not have landed in the live known list yet), and every
   *  id in it counts as already synced so the next sync does not dump the
   *  build's spells onto the first empty slots; the saved bar owns placement.
   *  The one exception is `grantedAbilityIds` (what the build itself grants):
   *  a granted spell the bar LACKS is left unsynced, so the next sync
   *  auto-places it. A build saved while its spec's bar was still a legacy
   *  copy (see specBarSeededFromLegacy) recorded no granted spell at all, and
   *  they vanished on every switch back to it; this repairs such builds in
   *  place. The stated price: a granted spell a player took OFF a build's bar
   *  returns on the next apply (pinned in tests/action_bar_controller.test.ts).
   *  Base spells taken off a build's bar stay off. */
  replaceActionsForLoadout(
    actions: HotbarAction[],
    targetKnownAbilityIds: ReadonlySet<string>,
    grantedAbilityIds: ReadonlySet<string> = new Set(),
  ): void {
    if (this.isSpectating()) return;
    this.activeSpecState = this.deps.talentSpec();
    this.actionState = sanitizeHotbarActions(actions, (id) => this.isAbilityPlacementAllowed(id));
    this.unsavedChanges = true;
    this.pendingLoadoutKnownAbilityIds = new Set(targetKnownAbilityIds);
    const synced = new Set([...this.deps.knownAbilityIds(), ...targetKnownAbilityIds]);
    for (const id of grantedAbilityIds) {
      if (!this.actionState.some((action) => action?.type === 'ability' && action.id === id)) {
        synced.delete(id);
      }
    }
    this.knownAbilityIdsAtLastSync = synced;
  }

  /** Apply a saved build's bar for its allocation (formerly Hud.applyLoadoutBar).
   *  Only ids the TARGET allocation grants land, resolved from `alloc` rather
   *  than the live known list: two builds on one class can grant disjoint sets,
   *  and the server round trip of the switch has not necessarily landed yet. A
   *  SavedLoadout carries ability ids only, so an item shortcut in a slot the
   *  build leaves blank is kept (#1889). The caller saves. */
  applyLoadout(bar: readonly (string | null)[], alloc: TalentAllocation): void {
    const cls = this.deps.playerClass;
    const level = this.deps.playerLevel();
    // Riding is character state, never part of a build: the live known list says
    // whether Summon Mount stays on the bar across the switch.
    const riding = this.deps.knownAbilityIds().includes(MOUNT_SPELL_ID);
    const known = loadoutKnownAbilityIds(cls, alloc, level, riding);
    this.replaceActionsForLoadout(
      applyLoadoutBar(this.actionState, bar, ACTION_BAR_ABILITY_SLOTS, (id) => known.has(id)),
      known,
      loadoutGrantedAbilityIds(cls, alloc, level),
    );
  }

  /** Turn a reins button into the Summon Mount spell, once per character
   *  (mount_shortcut_core.ts owns the rule). It waits for the world-entry restore
   *  (the stored bars must be the real ones), for the spell, and for `wearLook` to
   *  put the reins' look on. Runs after syncKnownAbilities, whose last known set it
   *  reads, and edits the loaded bar in place: a reload would make the next ability
   *  sync forget what it still has to auto-place. Returns whether bars converted. */
  replaceMountShortcut(wearLook: (look: string, inView: boolean) => boolean): boolean {
    if (this.mountShortcutsDone || this.loginRestore === null || this.isSpectating()) return false;
    if (!this.knownAbilityIdsAtLastSync?.has(MOUNT_SPELL_ID)) return false;
    this.mountShortcutPlan ??= planMountShortcuts(this.layoutsByProfile(), this.activeSpecState);
    const plan = this.mountShortcutPlan;
    if (plan.kind === 'none') {
      // Reins the player drags on from now on are deliberate.
      this.settleMountShortcuts();
      return false;
    }
    if (plan.kind === 'several') return false;
    const inView = pageHasReins({
      bar: this.actionState,
      attack: this.isAttackSlotFixed() ? null : this.attackActionState,
    });
    if (!wearLook(plan.look, inView)) return false;
    this.settleMountShortcuts();
    for (const profile of ACTION_BAR_LAYOUT_PROFILES) {
      const layout = plan.layouts[profile];
      if (layout) this.storeConvertedLayout(profile, layout);
    }
    const page = convertMountPage({ bar: this.actionState, attack: this.attackActionState });
    this.actionState = page.bar as HotbarAction[];
    this.attackActionState = (page.attack ?? null) as HotbarAction;
    return true;
  }

  /** Every arrangement the character has: the local keys where this session owns
   *  them, else the login document's copy. */
  private layoutsByProfile(): LayoutsByProfile {
    const restore = this.loginRestore;
    const out: LayoutsByProfile = {};
    for (const profile of ACTION_BAR_LAYOUT_PROFILES) {
      out[profile] =
        restore?.source === 'server' && !this.reconciledProfiles.has(profile)
          ? restore.profiles.profiles[profile]
          : this.captureLayout(profile);
    }
    return out;
  }

  private storeConvertedLayout(profile: ActionBarLayoutProfile, layout: ActionBarLayout): void {
    const restore = this.loginRestore;
    if (restore?.source === 'server' && !this.reconciledProfiles.has(profile)) {
      // Not opened yet this session: its first activation reads the login document.
      this.loginRestore = {
        source: 'server',
        profiles: withActionBarLayoutProfile(restore.profiles, profile, layout),
      };
    } else {
      applyActionBarLayout(
        this.deps.storage,
        this.deps.playerClass,
        this.deps.playerName,
        profile,
        layout,
      );
    }
    // A profile that only follows another one stays that way: never upload it.
    if (this.serverProfiles.has(profile)) this.deps.persistLayout?.(profile, layout);
  }

  private mountShortcutKey(): string {
    const { playerClass, playerName } = this.deps;
    const key = actionBarSlotMapKey(
      playerClass,
      playerName,
      ACTION_BAR_LAYOUT_LEGACY_PROFILE,
      'normal',
    );
    return `${key}_mount_spell_v1`;
  }

  private readMountShortcutMarker(): boolean {
    try {
      return this.deps.storage.getItem(this.mountShortcutKey()) === '1';
    } catch {
      return true; // No storage: never rewrite a bar whose marker cannot stick.
    }
  }

  private settleMountShortcuts(): void {
    this.mountShortcutsDone = true;
    try {
      this.deps.storage.setItem(this.mountShortcutKey(), '1');
    } catch {
      // Storage can be unavailable in private browsing modes.
    }
  }

  /** An edit while the conversion waits re-decides it over the edited bar. Several
   *  mounts stays decided for the session: removing one must not
   *  rewrite the bar mid-play. */
  private dropPendingMountShortcut(): void {
    if (this.mountShortcutPlan?.kind === 'replace') this.mountShortcutPlan = undefined;
  }

  get attackAction(): HotbarAction {
    return this.attackActionState;
  }

  replaceAttackAction(action: HotbarAction): void {
    if (this.isSpectating()) return;
    this.attackActionState = sanitizeHotbarAction(action, (id) =>
      this.isAbilityPlacementAllowed(id),
    );
    this.unsavedChanges = true;
  }

  resolveActiveForm(): HotbarForm {
    if (this.deps.playerClass === 'druid') {
      if (this.deps.hasAura('form_bear')) return 'bear';
      if (this.deps.hasAura('form_cat')) {
        if (this.deps.hasAura('stealth')) return 'cat_stealth';
        return 'cat';
      }
    }
    if (this.deps.playerClass === 'rogue' && this.deps.hasAura('stealth')) return 'stealth';
    return 'normal';
  }

  syncActiveForm(): boolean {
    if (this.isSpectating()) return false;
    const next = this.resolveActiveForm();
    if (next === this.activeFormState) return false;
    this.saveActions();
    this.saveAttackAction();
    this.activeFormState = next;
    this.loadActions();
    this.loadAttackAction();
    return true;
  }

  get activeSpec(): string | null {
    return this.activeSpecState;
  }

  syncSpec(): boolean {
    if (this.isSpectating()) return false;
    const next = this.deps.talentSpec();
    if (next === this.activeSpecState) return false;
    this.saveActions();
    this.saveAttackAction();
    this.activeSpecState = next;
    this.loadActions();
    this.loadAttackAction();
    this.knownAbilityIdsAtLastSync = null;
    return true;
  }

  syncKnownAbilities(): void {
    if (this.isSpectating()) return;
    // Consumed here whichever branch runs below (an owned-class reseed returns
    // early and replaces the whole bar, so the flag must not survive it).
    const seededFromLegacy = this.specBarSeededFromLegacy;
    this.specBarSeededFromLegacy = false;
    const liveKnownAbilityIds = [...this.deps.knownAbilityIds()];
    if (
      this.pendingLoadoutKnownAbilityIds &&
      [...this.pendingLoadoutKnownAbilityIds].every((id) => liveKnownAbilityIds.includes(id))
    ) {
      this.pendingLoadoutKnownAbilityIds = null;
    }
    const knownAbilityIds = this.pendingLoadoutKnownAbilityIds
      ? [...new Set([...liveKnownAbilityIds, ...this.pendingLoadoutKnownAbilityIds])]
      : liveKnownAbilityIds;
    const talentSpec = this.deps.talentSpec();
    const playerLevel = this.deps.playerLevel();
    if (this.trySeedOwnedSpecDefault(knownAbilityIds, talentSpec, playerLevel)) {
      this.knownAbilityIdsAtLastSync = new Set(knownAbilityIds);
      this.talentSpecAtLastSync = talentSpec;
      this.playerLevelAtLastSync = playerLevel;
      return;
    }
    const knownAbilityIdSet = new Set(knownAbilityIds);
    const autoPlaceAbilityIds = new Set<string>();
    const consider = (id: string): void => {
      // A passive (Measured Fury) is known but never castable, so it never
      // auto-places on the action bar (a manual drag would be a dead slot too).
      if (!this.isAbilityPlacementAllowed(id)) return;
      // Warrior stances and Paladin auras live on the dedicated #stancebar,
      // never the action bar, so learning one must not consume an action slot.
      if (isStanceBarAbilityGroup(ABILITIES[id]?.exclusiveGroup)) return;
      if (this.shouldAutoPlaceOnForm(id, this.activeFormState)) autoPlaceAbilityIds.add(id);
    };
    if (this.knownAbilityIdsAtLastSync === null) {
      const loadedWarlockBarNeedsOverhaulRepair =
        this.loadedFromStorage &&
        this.deps.playerClass === 'warlock' &&
        this.actionState.some(
          (action) =>
            action?.type === 'ability' &&
            ABILITIES[action.id]?.class === 'warlock' &&
            !knownAbilityIdSet.has(action.id),
        );
      if (!this.loadedFromStorage || loadedWarlockBarNeedsOverhaulRepair) {
        for (const id of knownAbilityIds) consider(id);
      } else if (seededFromLegacy) {
        // A per-spec bar just seeded from the unsuffixed key is a copy of
        // another context's arrangement, and reads as "stored" above, so the
        // spec's OWN spells (its signature, its choice-row grants) would never
        // auto-place: the reported "spec spells missing" after a spec switch.
        // Place exactly those, once; every other spell stays as the copy had
        // it (a base spell taken off the bar stays off).
        for (const id of this.activeGrantedAbilityIds()) consider(id);
      }
    } else {
      for (const id of knownAbilityIds) {
        if (!this.knownAbilityIdsAtLastSync.has(id)) consider(id);
      }
    }
    const formToggle = this.formToggleAbilityId();
    if (formToggle && knownAbilityIds.includes(formToggle)) autoPlaceAbilityIds.add(formToggle);
    const choiceGroups = classTalentChoiceAbilityGroups(this.deps.playerClass);
    const synced = syncHotbarActions(
      this.actionState,
      knownAbilityIds,
      autoPlaceAbilityIds,
      (id) => !this.isAbilityPlacementAllowed(id),
      choiceGroups,
    );
    this.actionState = synced.actions;
    if (synced.changed) this.saveActions();
    this.knownAbilityIdsAtLastSync = knownAbilityIdSet;
    this.talentSpecAtLastSync = talentSpec;
    this.playerLevelAtLastSync = playerLevel;
  }

  private isSpectating(): boolean {
    return this.deps.spectating?.() === true;
  }

  /** What the live allocation grants (its signature plus its choice rows). */
  private activeGrantedAbilityIds(): ReadonlySet<string> {
    return loadoutGrantedAbilityIds(
      this.deps.playerClass,
      this.deps.talentAllocation(),
      this.deps.playerLevel(),
    );
  }

  private trySeedOwnedSpecDefault(
    knownAbilityIds: readonly string[],
    talentSpec: string | null,
    playerLevel: number,
  ): boolean {
    if (this.activeFormState !== 'normal') return false;
    const currentIds = ownedClassSpecDefaultAbilityIds(
      this.deps.playerClass,
      talentSpec,
      playerLevel,
      new Set(knownAbilityIds),
    );
    if (!currentIds) return false;

    const firstSync = this.talentSpecAtLastSync === undefined;
    const specChanged = !firstSync && this.talentSpecAtLastSync !== talentSpec;
    const reachedLevel20 =
      !firstSync && (this.playerLevelAtLastSync ?? playerLevel) < 20 && playerLevel >= 20;
    if (!firstSync && !specChanged && !reachedLevel20) return false;

    let previousGenerated: HotbarAction[] | null = null;
    if (!firstSync && this.knownAbilityIdsAtLastSync) {
      const previousIds = ownedClassSpecDefaultAbilityIds(
        this.deps.playerClass,
        this.talentSpecAtLastSync ?? null,
        this.playerLevelAtLastSync ?? playerLevel,
        this.knownAbilityIdsAtLastSync,
      );
      const fallbackIds = [...this.knownAbilityIdsAtLastSync].filter((id) =>
        this.shouldAutoPlaceOnForm(id, 'normal'),
      );
      previousGenerated = buildDefaultFormBar(previousIds ?? fallbackIds, ACTION_BAR_ABILITY_SLOTS);
    }
    if (!shouldSeedOwnedSpecDefault(this.actionState, previousGenerated, this.loadedFromStorage)) {
      return false;
    }

    this.actionState = buildDefaultFormBar(currentIds, ACTION_BAR_ABILITY_SLOTS);
    this.saveActions();
    return true;
  }

  addAbility(abilityId: string): boolean {
    if (this.isSpectating()) return false;
    // A passive is never castable: reject a manual drag/spellbook add so it
    // cannot occupy a dead action slot (auto-place already skips passives).
    if (!this.isAbilityPlacementAllowed(abilityId)) return false;
    if (this.actionState.some((action) => action?.type === 'ability' && action.id === abilityId)) {
      return false;
    }
    const target = this.actionState.indexOf(null);
    if (target === -1) return false;
    this.actionState = placeAbilityOnSlot(this.actionState, abilityId, target);
    this.saveActions();
    return true;
  }

  hasFreeSlot(): boolean {
    return this.actionState.includes(null);
  }

  removeAbility(abilityId: string): boolean {
    if (this.isSpectating()) return false;
    const target = this.actionState.findIndex(
      (action) => action?.type === 'ability' && action.id === abilityId,
    );
    if (target === -1) return false;
    this.actionState = clearHotbarSlot(this.actionState, target);
    this.saveActions();
    return true;
  }

  resetActiveBar(): void {
    if (this.isSpectating()) return;
    const knownAbilityIds = [...this.deps.knownAbilityIds()];
    const ownedSpecDefault =
      this.activeFormState === 'normal'
        ? ownedClassSpecDefaultAbilityIds(
            this.deps.playerClass,
            this.activeSpecState,
            this.deps.playerLevel(),
            new Set(knownAbilityIds),
          )
        : null;
    this.actionState = buildDefaultFormBar(
      ownedSpecDefault ?? this.formKitAbilityIds(this.activeFormState),
      ACTION_BAR_ABILITY_SLOTS,
    );
    this.knownAbilityIdsAtLastSync = new Set(knownAbilityIds);
    this.markFormBarSeeded();
    this.saveActions();
  }

  formKitAbilityIds(form: HotbarForm): string[] {
    const known = this.deps.knownAbilityIds();
    const curated = ownedDruidFormDefaultAbilityIds(this.deps.playerClass, form, new Set(known));
    return curated ?? known.filter((id) => this.shouldAutoPlaceOnForm(id, form));
  }

  classHasFormBars(): boolean {
    return playerClassHasFormBars(this.deps.playerClass);
  }

  isHotbarItemId(itemId: string): boolean {
    return isActionBarItem(knownItemDef(ITEMS, itemId));
  }

  /**
   * The STORED-layout keep predicate (stale-client guard, R34), distinct from
   * isAssignableAction's strict placement gate: the layout is per-character
   * SERVER state and the save path is a wholesale overwrite, so an id this
   * bundle predates must ride through parse and save as an INERT slot (its
   * press arms already no-op on an unresolvable def) rather than be nulled
   * and silently destroyed for every other device. Known-but-ineligible ids
   * (a kind that stopped being placeable) keep today's strip.
   */
  keepsStoredItemId(itemId: string): boolean {
    return this.isHotbarItemId(itemId) || knownItemDef(ITEMS, itemId) === undefined;
  }

  isAssignableAction(action: Exclude<HotbarAction, null>): boolean {
    if (action.type === 'item') return this.isHotbarItemId(action.id);
    if (action.type === 'pet') return isPetSlotCommand(action.id);
    return (
      this.deps.knownAbilityIds().includes(action.id) && this.isAbilityPlacementAllowed(action.id)
    );
  }

  isAttackSlotFixed(): boolean {
    return this.deps.showAttackButton();
  }

  actionForSlot(barSlot: number): HotbarAction {
    if (barSlot === 0) {
      return actionForAttackSlot(this.isAttackSlotFixed(), this.attackActionState);
    }
    return this.actionState[barSlot - 1] ?? null;
  }

  saveActions(): void {
    if (this.isSpectating()) return;
    this.writeActions();
    this.persist();
    this.unsavedChanges = false;
  }

  saveAttackAction(): void {
    if (this.isSpectating()) return;
    this.writeAttackAction();
    this.persist();
    this.unsavedChanges = false;
  }

  private writeActions(): void {
    this.dropPendingMountShortcut();
    try {
      this.deps.storage.setItem(this.slotMapKey(), JSON.stringify(this.actionState));
    } catch {
      // Storage can be unavailable in private browsing modes.
    }
  }

  private writeAttackAction(): void {
    this.dropPendingMountShortcut();
    try {
      writeAttackSlotAction(
        this.deps.storage,
        attackSlotStorageKey(this.slotMapKey()),
        this.attackActionState,
      );
    } catch {
      // Storage can be unavailable in private browsing modes.
    }
  }

  private slotMapKey(
    form: HotbarForm = this.activeFormState,
    spec: string | null = this.activeSpecState,
  ): string {
    return actionBarSlotMapKey(
      this.deps.playerClass,
      this.deps.playerName,
      this.profile,
      form,
      spec,
    );
  }

  private shouldAutoPlaceOnForm(id: string, form: HotbarForm): boolean {
    // Passives never castable: keep them off every seeded/form kit bar too.
    if (!this.isAbilityPlacementAllowed(id)) return false;
    if (this.isStealthForm(form)) return false;
    const def = ABILITIES[id];
    if (form === 'bear' || form === 'cat') {
      return (def !== undefined && abilityBelongsToForm(def, form)) || FORM_BAR_ALWAYS_IDS.has(id);
    }
    return def === undefined || !hasFormRequirement(def);
  }

  private isFormKitBar(form: HotbarForm = this.activeFormState): boolean {
    return this.deps.playerClass === 'druid' && (form === 'bear' || form === 'cat');
  }

  private isStealthForm(form: HotbarForm = this.activeFormState): boolean {
    return form === 'stealth' || form === 'cat_stealth';
  }

  private abilityDef(id: string) {
    return ABILITIES[id];
  }

  private isAbilityPlacementAllowed(id: string): boolean {
    const ability = this.abilityDef(id);
    // Direct setter compatibility for host-provided known ids that are not in the
    // static client table; every real AbilityDef still follows the passive rule.
    return ability === undefined || isAbilityActionBarEligible(ability);
  }

  private isStoredAbilityEligible(id: string): boolean {
    return isAbilityActionBarEligible(this.abilityDef(id));
  }

  private isAttackSlotStoredAbilityEligible(id: string): boolean {
    const ability = this.abilityDef(id);
    if (ability === undefined) return this.deps.knownAbilityIds().includes(id);
    return isAbilityActionBarEligible(ability);
  }

  private formBarSeededKey(form: HotbarForm = this.activeFormState): string {
    return actionBarFormSeededKey(this.slotMapKey(form));
  }

  private markFormBarSeeded(form: HotbarForm = this.activeFormState): void {
    try {
      this.deps.storage.setItem(this.formBarSeededKey(form), '1');
    } catch {
      // Storage can be unavailable in private browsing modes.
    }
  }

  private stealthBarInitializedKey(form: HotbarForm = this.activeFormState): string {
    return actionBarStealthInitializedKey(this.slotMapKey(form));
  }

  private loadStealthActions(
    parsed: HotbarAction[],
    stored: boolean,
    storedRaw: string | null,
  ): void {
    let initialized = false;
    try {
      initialized = this.deps.storage.getItem(this.stealthBarInitializedKey()) === '1';
    } catch {
      // Storage can be unavailable in private browsing modes.
    }

    let actions = parsed;
    let shouldPersist = !stored;
    if (!initialized) {
      const parentForm: HotbarForm = this.activeFormState === 'cat_stealth' ? 'cat' : 'normal';
      let parentStoredRaw: string | null = null;
      try {
        parentStoredRaw = this.deps.storage.getItem(this.slotMapKey(parentForm));
      } catch {
        // Storage can be unavailable in private browsing modes.
      }
      if (!stored || (storedRaw !== null && storedRaw === parentStoredRaw)) {
        actions = Array.from({ length: ACTION_BAR_ABILITY_SLOTS }, () => null);
        shouldPersist = true;
      }
    }

    this.loadedFromStorage = true;
    this.actionState = actions;
    this.knownAbilityIdsAtLastSync = null;
    try {
      if (shouldPersist) this.deps.storage.setItem(this.slotMapKey(), JSON.stringify(actions));
      if (!initialized) this.deps.storage.setItem(this.stealthBarInitializedKey(), '1');
    } catch {
      // Persisting the page must succeed before its migration marker is written.
    }
  }

  private seedFormBarIfNeeded(parsed: HotbarAction[]): boolean {
    let alreadySeeded = false;
    try {
      alreadySeeded = this.deps.storage.getItem(this.formBarSeededKey()) === '1';
    } catch {
      // Storage can be unavailable in private browsing modes.
    }
    if (alreadySeeded) return false;

    let normalRaw: unknown = null;
    try {
      normalRaw = JSON.parse(this.deps.storage.getItem(this.slotMapKey('normal')) ?? 'null');
    } catch {
      // Corrupt state is treated as an empty bar.
    }
    const normalActions = parseHotbarActions(
      normalRaw,
      ACTION_BAR_ABILITY_SLOTS,
      (id) => !!ABILITIES[id],
      // The stored-layout keep predicate here too: a normal bar holding an
      // unknown-id slot must still read as occupied, or the seeding decision
      // treats it as emptier than it is.
      (id) => this.keepsStoredItemId(id),
    );

    this.markFormBarSeeded();
    if (!shouldSeedFormBar(parsed, normalActions, false)) return false;

    this.actionState = buildDefaultFormBar(
      this.formKitAbilityIds(this.activeFormState),
      ACTION_BAR_ABILITY_SLOTS,
    );
    this.loadedFromStorage = true;
    this.knownAbilityIdsAtLastSync = null;
    this.saveActions();
    return true;
  }

  private loadActions(): void {
    const currentKey = this.slotMapKey();
    this.specBarSeededFromLegacy = false;
    let raw: unknown = null;
    let stored = false;
    let storedRaw: string | null = null;
    try {
      storedRaw = this.deps.storage.getItem(currentKey);
      raw = JSON.parse(storedRaw ?? 'null');
      stored = Array.isArray(raw);
    } catch {
      // Corrupt state is treated as an empty bar.
    }
    if (!stored && this.activeFormState === 'normal' && this.activeSpecState !== null) {
      const legacyKey = this.slotMapKey(this.activeFormState, null);
      try {
        const legacyRaw = this.deps.storage.getItem(legacyKey);
        const parsedLegacy = JSON.parse(legacyRaw ?? 'null');
        if (Array.isArray(parsedLegacy) && legacyRaw !== null) {
          storedRaw = legacyRaw;
          raw = parsedLegacy;
          stored = true;
          this.specBarSeededFromLegacy = true;
          this.deps.storage.setItem(currentKey, legacyRaw);
        }
      } catch {
        // Fall through
      }
    }
    const parsed = parseHotbarActions(
      raw,
      ACTION_BAR_ABILITY_SLOTS,
      (id) => this.isStoredAbilityEligible(id),
      (id) => this.keepsStoredItemId(id),
    );
    if (stored && storedHotbarHasIneligibleAbility(raw, (id) => this.isStoredAbilityEligible(id))) {
      try {
        this.deps.storage.setItem(currentKey, JSON.stringify(parsed));
      } catch {
        // Storage can be unavailable in private browsing modes.
      }
    }
    if (this.isStealthForm()) {
      this.loadStealthActions(parsed, stored, storedRaw);
      return;
    }
    if (this.isFormKitBar()) {
      if (this.seedFormBarIfNeeded(parsed)) return;
      this.loadedFromStorage = stored;
      this.actionState = parsed;
      this.knownAbilityIdsAtLastSync = null;
      return;
    }
    this.loadedFromStorage = stored;
    this.actionState = parsed;
    this.knownAbilityIdsAtLastSync = null;
  }

  private formToggleAbilityId(): string | null {
    if (this.activeFormState === 'bear') return 'bear_form';
    if (this.activeFormState === 'cat') return 'cat_form';
    return null;
  }

  private loadAttackAction(): void {
    const key = attackSlotStorageKey(this.slotMapKey());
    let storedRaw: string | null = null;
    try {
      storedRaw = this.deps.storage.getItem(key);
      if (
        storedRaw === null &&
        this.activeFormState === 'normal' &&
        this.activeSpecState !== null
      ) {
        const legacyKey = attackSlotStorageKey(this.slotMapKey(this.activeFormState, null));
        const legacyRaw = this.deps.storage.getItem(legacyKey);
        if (legacyRaw !== null) {
          storedRaw = legacyRaw;
          this.deps.storage.setItem(key, legacyRaw);
        }
      }
      // The freed attack slot is not scoped to any one build (unlike the 33
      // configurable slots, a SavedLoadout never captures it), so its
      // eligibility check must not require the ability to be granted by the
      // CURRENTLY active build: only that it is a real, placeable ability.
      // Requiring current-known-ness here (like isAssignableAction's strict
      // placement gate) meant switching to a build that does not grant the
      // assigned ability read the stored value back as garbage and deleted
      // it outright, so switching back to the granting build could never
      // restore it. Unknown host-provided ids are still allowed only when the
      // current host says they are known; stale/corrupt unknown ids are dropped.
      this.attackActionState = readAttackSlotAction(
        this.deps.storage,
        key,
        (id) => this.isAttackSlotStoredAbilityEligible(id),
        (id) => this.keepsStoredItemId(id),
      );
      if (storedRaw !== null && this.attackActionState === null) this.deps.storage.removeItem(key);
    } catch {
      this.attackActionState = null;
    }
  }
}
