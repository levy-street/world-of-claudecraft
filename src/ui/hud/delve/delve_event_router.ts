// The HUD's delve event presentation, MOVED out of src/ui/hud.ts's event switch
// under the monolith ratchet (the lockpick, rite, chest, completion, companion
// and lore cases verbatim; `this.X` became a port callback), plus the roguelike
// descent's events (docs/prd/delves-roguelike.md), whose strings come from the
// pure descent_view.ts core. No DOM and no browser globals here: every effect
// goes through the narrow port the Hud hands in, or the end-of-run screen and rival
// callouts it owns (descent_end_screen.ts, rival_watch.ts, descent_moments.ts, pact_forge_window.ts).

import { FORGE_OPEN } from '../../../sim/delves/pact_forge';
import type { StepResult } from '../../../sim/lockpick';
import type { SimEvent } from '../../../sim/types';
import type { IWorld } from '../../../world_api';
import { combatAbilityName, delveDisplayName, entityDisplayName } from '../../entity_display_core';
import { type TranslationKey, t } from '../../i18n';
import { DescentEndScreen, type DescentEndWorld } from './descent_end_screen';
import { DescentMoments, type MomentWorld } from './descent_moments';
import { paceLine } from './descent_peaks_view';
import { descentEventLine, votiveName } from './descent_view';
import { BET_FLIP_MS, betResultLine } from './pact_bet_view';
import { type ForgeWorld, PactForgeWindow } from './pact_forge_window';
import { RivalWatch, type RivalWorld } from './rival_watch';
import { votiveTally } from './votive_tally';

/** Log tones, supplied by the Hud from its HUD_LOG palette. */
export interface DelveEventTones {
  lockYield: string;
  companion: string;
  lore: string;
  gain: string;
  info: string;
  warn: string;
  loss: string;
}

export interface DelveEventPort {
  /** The world the end-of-run screen and rival callouts read; a host without one
   *  shows neither. */
  world?(): DescentEndWorld & RivalWorld & MomentWorld & ForgeWorld & Pick<IWorld, 'entities'>;
  /** The local player's entity id and name. */
  playerId(): number;
  playerName(): string;
  /** Any entity's display name (an ally in the descent). */
  entityName(entityId: number): string;
  affixName(affixId: string): string;
  companionEntityId(): number | null;
  tones: DelveEventTones;
  log(text: string, color: string): void;
  combatLog(text: string, color: string): void;
  banner(text: string): void;
  chatBubble(entityId: number, text: string): void;
  playUi(cue: string): void;
  /** A short celebratory chime (a Votive or Resonance), and the soft death toll. */
  chime(): void;
  toll(): void;
  random(): number;
  openLockpickAnte(objectId: number, bountiful: boolean): void;
  openLockpickBoard(): void;
  lockpickStep(result: StepResult): void;
  endLockpick(
    outcome: Extract<SimEvent, { type: 'lockpickEnd' }>['outcome'],
    tier: Extract<SimEvent, { type: 'lockpickEnd' }>['lootTier'],
    sessionId: string,
  ): void;
  openRitePanel(): void;
  closeRitePanel(restoreFocus: boolean): void;
  openDelveLoot(chestId: number, items: { itemId: string; count: number }[]): void;
}

const KNOWN_BARKS = [
  'run_start',
  'combat_start',
  'low_hp',
  'trap_spotted',
  'boss_pull',
  'ally_revive',
  'completion',
];

export class DelveEventRouter {
  /** The last 'advanced' lockpick cue, so two steps in a row never repeat it. */
  private lpAdvancedLast = -1;
  private readonly endScreen: DescentEndScreen | null;
  private readonly rivals: RivalWatch | null;
  private readonly moments: DescentMoments | null;
  private readonly forge: PactForgeWindow | null;
  /** A rival callout just took the banner: the floor's offer must not replace it (the
   *  cards show themselves). */
  private rivalBanner = false;

  constructor(private readonly port: DelveEventPort) {
    const world = port.world;
    this.endScreen = world ? new DescentEndScreen(world, delveDisplayName) : null;
    this.moments = world ? new DescentMoments(world) : null;
    this.forge = world ? new PactForgeWindow(world) : null;
    this.rivals = world
      ? new RivalWatch(world, (text) => {
          port.banner(text);
          this.rivalBanner = true;
          port.log(text, port.tones.gain);
        })
      : null;
  }

  /** Present one event; true when it was a delve event (the Hud skips its switch). */
  handle(ev: SimEvent): boolean {
    const port = this.port;
    switch (ev.type) {
      case 'damage':
        this.moments?.onDamage(ev);
        // Count what the Votives did (votive_tally.ts); the Hud still floats the number.
        votiveTally.onDamage(ev, port.playerId(), (blow) => {
          const source = port.world?.().entities.get(blow.sourceId);
          if (!source) return null;
          const ability = blow.ability ? combatAbilityName(blow.ability) : null;
          return { name: entityDisplayName(source), ability };
        });
        return false;
      case 'death':
        this.moments?.onDeath(ev.entityId);
        return false;
      case 'lockpickOffer':
        port.openLockpickAnte(ev.objectId, ev.bountiful);
        return true;
      case 'lockpickSession':
        port.openLockpickBoard();
        port.playUi('lockpick_begin');
        return true;
      case 'lockpickStep':
        port.lockpickStep(ev.result);
        this.lockpickStepCue(ev.result);
        return true;
      case 'lockpickEnd':
        port.endLockpick(ev.outcome, ev.lootTier, ev.sessionId);
        if (ev.outcome === 'success') port.playUi('lockpick_end');
        return true;
      case 'lockpickBonus': {
        const tier =
          ev.tier === 'premium'
            ? t('sim.lockpick.tierPremium')
            : ev.tier === 'medium'
              ? t('sim.lockpick.tierMedium')
              : t('sim.lockpick.tierLow');
        port.combatLog(t('sim.lockpick.lockYields', { tier }), port.tones.lockYield);
        port.playUi('lockpick_bonus');
        return true;
      }
      case 'delveRiteChoosePrompt':
        port.openRitePanel();
        return true;
      case 'delveRitePulse':
        // The chosen sequence is playing; the difficulty popup is no longer needed.
        port.closeRitePanel(false);
        return true;
      case 'delveChestLoot':
        port.openDelveLoot(ev.chestId, ev.items);
        return true;
      case 'delveComplete':
        port.banner(t('delveUi.summary.title'));
        this.votiveRecap();
        return true;
      case 'delveFailed':
        port.banner(t('delveUi.run.failed'));
        this.descentLine(ev);
        this.votiveRecap();
        return true;
      case 'companionBark':
        this.companionBark(ev);
        return true;
      case 'delveLoreUnlock': {
        const title = t(`delveUi.lore.${ev.loreId}` as TranslationKey);
        port.combatLog(t('delveUi.summary.loreUnlock', { title }), port.tones.lore);
        return true;
      }
      case 'descentEnded':
        this.forge?.close();
        this.rivals?.reset();
        this.endScreen?.show(ev, votiveTally.report());
        return true;
      case 'descentCombo':
        if (ev.playerId === port.playerId()) port.chime();
        this.descentLine(ev);
        return true;
      case 'delveFloorCleared':
        this.rivalBanner = false;
        this.rivals?.cleared(ev.floorIndex + 1);
        this.descentLine(ev);
        this.paceCall(ev);
        return true;
      case 'delveVotiveOffer':
        if (!this.rivalBanner) this.descentLine(ev);
        this.rivalBanner = false;
        return true;
      case 'descentEvolved':
        if (ev.playerId === port.playerId()) {
          this.moments?.evolve(ev.pactId, votiveName(ev.pactId));
        }
        this.descentLine(ev);
        return true;
      case 'descentBet':
        // Told once the coin lands (votive_picker_controller.ts holds the offer until then).
        setTimeout(() => {
          if (ev.won === null) this.moments?.betLost(votiveName(ev.pactId));
          port.log(
            betResultLine(ev, votiveName),
            ev.won === null ? port.tones.loss : port.tones.gain,
          );
        }, BET_FLIP_MS);
        return true;
      case 'descentRunaway':
        if (ev.phase !== 'escaped') port.chime();
        this.descentLine(ev);
        return true;
      case 'descentNemesis':
        if (ev.phase === 'met') port.toll();
        else port.chime();
        this.descentLine(ev);
        return true;
      case 'delveFloorEntered':
        this.forge?.close();
        this.moments?.floorEntered();
        this.descentLine(ev);
        return true;
      case 'delveAffixAdded':
      case 'delveShrineChosen':
      case 'delveUnlock':
      case 'delveSettled':
        this.descentLine(ev);
        return true;
      case 'delveVotiveChosen':
      case 'delveResonance':
        if (ev.playerId === port.playerId()) port.chime();
        this.descentLine(ev);
        return true;
      case 'delveCandleSpent':
        if (ev.playerId === port.playerId()) port.toll();
        this.descentLine(ev);
        return true;
      case 'delveShrineOffer':
        // The forge opens a window of its own; the picker paints every other choice
        // from the snapshot (descent_view.ts). Nothing to log.
        if (ev.choices[0] === FORGE_OPEN) this.forge?.open();
        return true;
      default:
        return false;
    }
  }

  /** How the floor just cleared compares with the best run. */
  private paceCall(ev: Extract<SimEvent, { type: 'delveFloorCleared' }>): void {
    const line = paceLine(ev);
    if (!line) return;
    this.moments?.pace(line.text, line.tone);
    this.port.log(line.text, this.port.tones[line.tone === 'behind' ? 'warn' : 'gain']);
  }

  /** The run's Votive recap in chat: what they dealt, and the top card. */
  private votiveRecap(): void {
    for (const text of votiveTally.recap(votiveName)) this.port.log(text, this.port.tones.gain);
  }

  private descentLine(ev: SimEvent): void {
    const port = this.port;
    const line = descentEventLine(ev, {
      me: port.playerId(),
      playerName: (id) => port.entityName(id),
      affixName: (id) => port.affixName(id),
    });
    if (!line) return;
    if (line.text) port.log(line.text, port.tones[line.tone]);
    if (line.banner) port.banner(line.banner);
  }

  private lockpickStepCue(result: StepResult): void {
    switch (result) {
      case 'advanced': {
        let pick = Math.floor(this.port.random() * 4);
        if (pick === this.lpAdvancedLast) pick = (pick + 1) % 4;
        this.lpAdvancedLast = pick;
        this.port.playUi(`lockpick_advanced_${pick + 1}`);
        break;
      }
      case 'slip':
      case 'bind':
      case 'trap':
      case 'retry':
      case 'success':
      case 'fail':
        this.port.playUi(`lockpick_${result}`);
        break;
      case 'pageCleared':
        this.port.playUi('lockpick_page_cleared');
        break;
    }
  }

  private companionBark(ev: Extract<SimEvent, { type: 'companionBark' }>): void {
    // The companion's voice line: overhead bubble over her (when on-screen),
    // plus an attributed combat-log line so it is never missed off-screen.
    if (!KNOWN_BARKS.includes(ev.barkId)) return;
    // The event carries the speaker: companionState can be momentarily null
    // online (event/snapshot ordering), which used to fall back to Tessa's name
    // and lines during an Edda run.
    const companionKey = ev.companionId === 'companion_edda' ? 'edda' : 'tessa';
    const line = t(`delveUi.companion.${companionKey}.${ev.barkId}` as TranslationKey, {
      playerName: this.port.playerName(),
    });
    const companionId = this.port.companionEntityId();
    if (companionId !== null) this.port.chatBubble(companionId, line);
    this.port.combatLog(
      t('delveUi.companion.barkLine', {
        name: t(`delveUi.board.companion.${companionKey}` as TranslationKey),
        line,
      }),
      this.port.tones.companion,
    );
  }
}
