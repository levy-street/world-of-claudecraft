import { describe, expect, it } from 'vitest';
import { updateAuras } from '../src/sim/combat/auras';
import { applyHeal } from '../src/sim/combat/heal';
import { ITEMS } from '../src/sim/data';
import { Sim } from '../src/sim/sim';
import { ECHO_ID, ECHO_NAME, VOIDSONG_ID } from '../src/sim/voidsong';
import { abilityDisplayNameFromSource } from '../src/ui/ability_display_name';
import { auraDisplayNameForHud } from '../src/ui/aura_display_name';
import { auraEffectDescriptor } from '../src/ui/aura_effect';
import { resolveHudAuraIconId } from '../src/ui/aura_icon_runtime';
import { createAurasView } from '../src/ui/auras_view';
import { itemDisplayName } from '../src/ui/entity_i18n';
import { formatNumber, setLanguage, type TranslationKey, t } from '../src/ui/i18n';
import { localizeSimAuraName } from '../src/ui/sim_i18n';
import { voidsongTooltip } from '../src/ui/weapon_proc_text';
import { weaponTypeLabelKey } from '../src/ui/weapon_type_label';

describe('Voidsong, Grace of the Sundered Veil', () => {
  it('names the mace and describes the reserve instead of a damage proc', () => {
    setLanguage('en');
    const item = ITEMS[VOIDSONG_ID];
    expect(itemDisplayName(item)).toBe('Voidsong, Grace of the Sundered Veil');
    expect(weaponTypeLabelKey(item.id)).toBe('hudChrome.wocStore.wtype.mace');
    expect(voidsongTooltip(item.id)).toBe(
      'Echo of Grace stores 10% of the health you restore in combat, up to 500. Every 5 sec, it heals whoever has the lowest health percentage within 40 yards in your party or raid, including you. Unused healing stays stored. It cannot critically heal or trigger other effects. Leaving combat, dying or unequipping the mace clears it.',
    );
    expect(voidsongTooltip('deathless_heartwood')).toBeNull();
    expect(localizeSimAuraName(ECHO_NAME)).toBe('Echo of Grace');
    expect(abilityDisplayNameFromSource(ECHO_NAME)).toBe('Echo of Grace');
  });

  it('shows the live reserve on the buff bar, including one and zero after a pulse', () => {
    setLanguage('en');
    const sim = new Sim({ seed: 100, playerClass: 'priest', autoEquip: false });
    sim.setPlayerLevel(20);
    sim.addItem(VOIDSONG_ID, 1);
    sim.equipItem(VOIDSONG_ID);
    const healer = sim.player;
    healer.inCombat = true;
    healer.hp = healer.maxHp - 10;
    const view = createAurasView(
      'buffs',
      {
        iconId: resolveHudAuraIconId,
        auraName: (a) => auraDisplayNameForHud(a.name, null),
        formatStacks: formatNumber,
        isOwn: () => true,
        durationUnits: () => ({ s: 's', m: 'm', h: 'h', d: 'd' }),
        auraEffectHtml: (a) => {
          const effect = auraEffectDescriptor(a);
          if (!effect) throw new Error('Missing Echo tooltip');
          return t(effect.key as TranslationKey, effect.nums);
        },
      },
      { effectHtmlCacheVersion: () => 'en' },
    );
    const checkReserve = (value: number) => {
      const state = view.tick({ auras: healer.auras.filter((a) => a.kind === 'voidsong_echo') });
      expect(state.count).toBe(1);
      expect(state.slots[0]).toMatchObject({
        alwaysRender: true,
        isDebuff: false,
        cancelable: false,
        durationText: '',
        iconKey: ECHO_ID,
        name: 'Echo of Grace',
        stacksText: String(value),
        effectHtml: `${value} of 500 healing stored. Every 5 sec, heals you or the party or raid member with the lowest health percentage within 40 yards.`,
      });
    };
    applyHeal(sim.ctx, healer, healer, 10, 'Heal', null, false);
    checkReserve(1);
    for (let i = 0; i < 10; i++) {
      healer.hp = healer.maxHp - 500;
      applyHeal(sim.ctx, healer, healer, 500, 'Heal', null, false);
    }
    checkReserve(500);
    healer.hp = healer.maxHp - 468;
    for (let i = 0; i < 100; i++) updateAuras(sim.ctx, healer);
    checkReserve(32);
    healer.hp -= 32;
    for (let i = 0; i < 100; i++) updateAuras(sim.ctx, healer);
    checkReserve(0);
    expect(healer.hp).toBe(healer.maxHp);
  });
});
