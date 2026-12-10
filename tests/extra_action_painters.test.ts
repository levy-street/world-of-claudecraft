// @vitest-environment happy-dom
// The DOM halves of the EXTRA ACTION button and the rift duel frame: built once on the
// first visible frame, then only re-stated (a rebuild would drop focus and an in-flight
// tap); the button's click presses, unless it is the tail of a touch peek.

import { describe, expect, it, vi } from 'vitest';
import { RIFT_KIT_AURA } from '../src/sim/content/rift/rift_boss_kit_tuning';
import type { RiftBossKitView } from '../src/sim/rift/rift_boss_kit/types';
import { extraActionChatSeat } from '../src/ui/hud/extra_action/extra_action_button';
import { ExtraActionPainter } from '../src/ui/hud/extra_action/extra_action_painter';
import { extraActionState } from '../src/ui/hud/extra_action/extra_action_view';
import { RiftDuelPainter } from '../src/ui/hud/rift/rift_duel_painter';
import { riftDuelState } from '../src/ui/hud/rift/rift_duel_view';
import type { PainterHostWriters } from '../src/ui/painter_host';

// happy-dom has no 2D canvas: stand the procedural icon in with its id.
vi.mock('../src/ui/icons', () => ({
  iconDataUrl: (kind: string, id: string) => `icon:${kind}:${id}`,
}));

const writers: PainterHostWriters = {
  setText: (el, text) => {
    el.textContent = text;
  },
  setDisplay: (el, v) => {
    el.style.display = v;
  },
  setTransform: (el, v) => {
    el.style.transform = v;
  },
  setWidth: (el, v) => {
    el.style.width = v;
  },
  setAttr: (el, k, v) => {
    if (v === null) el.removeAttribute(k);
    else el.setAttribute(k, v);
  },
  toggleClass: (el, cls, on) => {
    el.classList.toggle(cls, on);
  },
  setStyleProp: (el, k, v) => {
    el.style.setProperty(k, v);
  },
};

// A clock action (the Frozen Heart's pass); Purify is a meter action.
const granted = (remaining: number, cast: string | null = null) =>
  extraActionState({
    slot: 0,
    cooldowns: new Map(),
    dead: false,
    auras: [{ id: RIFT_KIT_AURA.frozenHeart, remaining, duration: 9 }],
    castingAbility: cast,
    castRemaining: 0.75,
    castTotal: 1.5,
    keyLabel: 'Y',
  });

describe('ExtraActionPainter', () => {
  it('builds nothing while hidden, then one button that it keeps', () => {
    const root = document.createElement('div');
    const p = new ExtraActionPainter(writers, root, () => {});
    p.paint(
      extraActionState({
        slot: 0,
        cooldowns: new Map(),
        dead: false,
        auras: [],
        castingAbility: null,
        castRemaining: 0,
        castTotal: 0,
        keyLabel: '',
      }),
    );
    expect(root.style.display).toBe('none');
    expect(root.children.length).toBe(0);
    p.paint(granted(7));
    const btn = root.querySelector('button.xa-btn');
    expect(btn).not.toBeNull();
    expect(root.style.display).toBe('flex');
    p.paint(granted(2));
    expect(root.querySelector('button.xa-btn')).toBe(btn);
    expect(root.querySelectorAll('button').length).toBe(1);
  });

  it('writes the name, accessible name, keycap, countdown and urgency', () => {
    const root = document.createElement('div');
    const p = new ExtraActionPainter(writers, root, () => {});
    p.paint(granted(7));
    const btn = root.querySelector('button') as HTMLButtonElement;
    expect(btn.getAttribute('aria-label')).toBe('Pass the Heart');
    expect(btn.getAttribute('aria-keyshortcuts')).toBe('Y');
    expect(root.querySelector('.xa-name')?.textContent).toBe('Pass the Heart');
    expect(root.querySelector('.xa-count')?.textContent).toBe('7');
    expect(root.querySelector('img.xa-icon')?.getAttribute('src')).toBe(
      'icon:ability:rift_heart_pass',
    );
    expect(root.classList.contains('urgent')).toBe(false);
    p.paint(granted(1.24));
    expect(root.querySelector('.xa-count')?.textContent).toBe('1.3');
    expect(root.classList.contains('urgent')).toBe(true);
  });

  it('a meter action shows its bar and fills while its channel runs', () => {
    const root = document.createElement('div');
    const p = new ExtraActionPainter(writers, root, () => {});
    p.paint(
      extraActionState({
        slot: 0,
        cooldowns: new Map(),
        dead: false,
        auras: [{ id: RIFT_KIT_AURA.corruption, remaining: 999, duration: 999, stacks: 40 }],
        castingAbility: 'extra_action_channel:rift_purify',
        castRemaining: 0.75,
        castTotal: 1.5,
        keyLabel: 'Y',
      }),
    );
    expect(root.querySelector('.xa-name')?.textContent).toBe('Purify');
    expect(root.classList.contains('meter')).toBe(true);
    expect(root.querySelector('.xa-meter .xa-meter-fill')).not.toBeNull();
    expect(root.getAttribute('data-xa-action')).toBe('rift_purify');
    expect(root.style.getPropertyValue('--xa-remaining')).toBe('0.400');
    expect(root.classList.contains('channeling')).toBe(true);
    expect(root.style.getPropertyValue('--xa-channel')).toBe('0.500');
  });

  it('a click presses; a peek-tail click is swallowed', () => {
    const root = document.createElement('div');
    const press = vi.fn();
    let peek = false;
    const p = new ExtraActionPainter(writers, root, press, { consumePeek: () => peek });
    p.paint(granted(7));
    const btn = root.querySelector('button') as HTMLButtonElement;
    btn.click();
    expect(press).toHaveBeenCalledTimes(1);
    peek = true;
    btn.click();
    expect(press).toHaveBeenCalledTimes(1);
  });
});

describe('RiftDuelPainter', () => {
  it('paints both sides once built and hides when the bout ends', () => {
    const root = document.createElement('div');
    const p = new RiftDuelPainter(writers, root);
    const kit = {
      effects: [
        {
          kind: 'duel',
          id: 1,
          phase: 'fight',
          remaining: 4.2,
          total: 10,
          x: 0,
          z: 0,
          radius: 3,
          aId: 1,
          bId: 2,
          aStamina: 100,
          bStamina: 50,
          maxStamina: 200,
          winnerId: null,
        },
      ],
    } as unknown as RiftBossKitView;
    const names = (id: number) => (id === 1 ? 'Ayla' : 'Borin');
    p.paint(riftDuelState(kit, 2, names));
    expect(root.style.display).toBe('flex');
    const sides = root.querySelectorAll('.rd-name');
    expect([...sides].map((n) => n.textContent)).toEqual(['Borin', 'Ayla']);
    const bars = root.querySelectorAll('.rd-bar');
    expect((bars[0] as HTMLElement).style.getPropertyValue('--rd-frac')).toBe('0.250');
    expect(bars[0].getAttribute('aria-valuenow')).toBe('50');
    expect(root.querySelector('.rd-phase')?.textContent).toBe('5 sec');
    expect(root.classList.contains('spectator')).toBe(false);
    const first = root.firstChild;
    p.paint(riftDuelState(kit, 9, names));
    expect(root.firstChild).toBe(first);
    expect(root.classList.contains('spectator')).toBe(true);
    p.paint(riftDuelState(null, 2, names));
    expect(root.style.display).toBe('none');
  });
});

describe('extraActionChatSeat (the buttons sit above the chat box)', () => {
  it('measures the chat box: its left edge and its top as px off the floor', () => {
    expect(extraActionChatSeat({ left: 12, top: 680, width: 370, height: 212 }, 900)).toEqual({
      left: 12,
      top: 220,
    });
  });

  it('follows a chat the player moved or resized', () => {
    expect(extraActionChatSeat({ left: 300.4, top: 400.6, width: 500, height: 300 }, 900)).toEqual({
      left: 300,
      top: 499,
    });
  });

  it('no visible chat leaves the stylesheet fallback in charge', () => {
    expect(extraActionChatSeat(null, 900)).toBeNull();
    expect(extraActionChatSeat({ left: 0, top: 0, width: 0, height: 0 }, 900)).toBeNull();
  });
});
