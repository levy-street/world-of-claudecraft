// The descent's two big moments, drawn over the HUD: a Pact evolving, and a boss
// falling. A falling boss gets a flash, a deep toll and the player's biggest hit on it in
// large numbers; the Pact offer it pays waits until the moment has landed. Purely cosmetic: nothing here talks
// to the sim, and reduced motion drops the flash.

import { sfx } from '../../../game/sfx';
import { MOBS } from '../../../sim/data';
import type { SimEvent } from '../../../sim/types';
import type { IWorld } from '../../../world_api';
import { entityDisplayName } from '../../entity_display_core';
import { esc } from '../../esc';
import { formatNumber, t } from '../../i18n';
import { evolutionDescription, evolutionName } from './descent_peaks_view';

export type MomentWorld = Pick<IWorld, 'entities' | 'playerId'> & Partial<Pick<IWorld, 'delveRun'>>;

const EVOLVE_MS = 3600;
const BOSS_MS = 2400;
const PACE_MS = 3200;
const BET_LOST_MS = 1900;
/** How long a boss's offer waits behind its fall. */
const BOSS_HOLD_MS = 1500;

let offersHeldUntil = 0;

/** True while a moment is landing: a new Pact offer should not open over it. */
export function offersHeld(): boolean {
  return performance.now() < offersHeldUntil;
}

export class DescentMoments {
  /** The player's hardest hit on each enemy of this floor. */
  private readonly hardest = new Map<number, number>();

  constructor(private readonly world: () => MomentWorld) {}

  onDamage(ev: Extract<SimEvent, { type: 'damage' }>): void {
    const { playerId } = this.world();
    if (ev.amount <= 0 || (ev.sourceId !== playerId && ev.sourceOwnerId !== playerId)) return;
    if (ev.amount > (this.hardest.get(ev.targetId) ?? 0)) this.hardest.set(ev.targetId, ev.amount);
  }

  floorEntered(): void {
    this.hardest.clear();
  }

  /** An enemy died: a boss inside a descent gets its moment. */
  onDeath(entityId: number): void {
    const world = this.world();
    if (world.delveRun?.mode !== 'descent') return;
    const victim = world.entities.get(entityId);
    if (victim?.kind !== 'mob' || victim.ownerId !== null || !MOBS[victim.templateId]?.boss) return;
    offersHeldUntil = performance.now() + BOSS_HOLD_MS;
    sfx.bossFall();
    const hit = this.hardest.get(entityId) ?? 0;
    show(
      'dm-boss',
      `<div class="dm-kicker">${esc(t('hudChrome.descentPeaks.bossFalls', { name: entityDisplayName(victim) }))}</div>` +
        (hit > 0
          ? `<div class="dm-number">${esc(formatNumber(hit, { maximumFractionDigits: 0 }))}</div>` +
            `<div class="dm-desc">${esc(t('hudChrome.descentPeaks.bossHit'))}</div>`
          : ''),
      BOSS_MS,
      reducedMotion(),
    );
  }

  /** A cleared floor against the best run: one line at the top, gone in a moment. */
  pace(text: string, tone: 'ahead' | 'behind' | 'past'): void {
    document.querySelector('.dm-pace')?.remove();
    const line = document.createElement('div');
    line.className = `dm-pace dm-pace-${tone}`;
    line.setAttribute('role', 'status');
    line.textContent = text;
    (document.getElementById('ui') ?? document.body).append(line);
    setTimeout(() => line.remove(), PACE_MS);
  }

  /** A bet lost on Double or Nothing: what burned. */
  betLost(pactName: string): void {
    sfx.betLost();
    show(
      'dm-bet',
      `<div class="dm-kicker">${esc(t('hudChrome.descentPeaks.bet'))}</div>` +
        `<div class="dm-name">${esc(t('hudChrome.descentPeaks.betNothing'))}</div>` +
        `<div class="dm-desc">${esc(t('hudChrome.descentPeaks.betLost', { name: pactName }))}</div>`,
      BET_LOST_MS,
      true,
    );
  }

  /** The player's own Pact evolved. It replaces the claim of the copy that did it. */
  evolve(pactId: string, pactName: string): void {
    for (const old of document.querySelectorAll('.dv-lit, .dv-lit-glow, .dv-claim')) old.remove();
    sfx.pactEvolve();
    show(
      'dm-evolve',
      `<div class="dm-kicker">${esc(t('hudChrome.descentPeaks.evolveKicker'))}</div>` +
        `<div class="dm-from">${esc(pactName)}</div>` +
        `<div class="dm-name">${esc(evolutionName(pactId))}</div>` +
        `<div class="dm-desc">${esc(evolutionDescription(pactId))}</div>`,
      EVOLVE_MS,
      reducedMotion(),
    );
  }
}

function reducedMotion(): boolean {
  return (
    document.body.classList.contains('reduce-motion') ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/** One moment at a time: a new one replaces the last. */
function show(cls: string, html: string, ms: number, still: boolean): void {
  for (const old of document.querySelectorAll('.descent-moment, .dm-flash')) old.remove();
  const host = document.getElementById('ui') ?? document.body;
  const root = document.createElement('div');
  root.className = `descent-moment ${cls}`;
  root.setAttribute('role', 'status');
  root.innerHTML = html;
  host.append(root);
  // The HUD's own banner sits in the same place: it steps aside meanwhile.
  document.body.classList.add('dm-on');
  setTimeout(() => {
    root.remove();
    if (!document.querySelector('.descent-moment')) document.body.classList.remove('dm-on');
  }, ms);
  if (still) return;
  const flash = document.createElement('div');
  flash.className = `dm-flash ${cls}`;
  flash.setAttribute('aria-hidden', 'true');
  host.append(flash);
  setTimeout(() => flash.remove(), 900);
}
