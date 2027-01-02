// The target-frame unit menu's PURE half (src/ui/hud/target_frame_menu.ts):
// which menu a target opens, and the buddy menu's markup. Extracted out of
// hud.ts so exactly this can be driven without a document; before the
// extraction the routing chain was an if/else ladder inside a DOM handler and
// nothing covered it.

import { describe, expect, it } from 'vitest';
import { buddyTemplateId } from '../src/sim/content/buddy_mobs';
import type { Entity } from '../src/sim/types';
import {
  buddyMenuHtml,
  isRaidMarkable,
  targetFrameMenuKind,
} from '../src/ui/hud/target_frame_menu';

const ME = 1;

// Only the five fields the router reads; the real Entity is far wider.
function unit(partial: Partial<Entity>): Entity {
  return {
    id: 2,
    kind: 'mob',
    name: 'Unit',
    templateId: 'forest_wolf',
    ownerId: null,
    dead: false,
    hostile: true,
    ...partial,
  } as Entity;
}

describe('targetFrameMenuKind', () => {
  it('opens the social menu for another player, and nothing for yourself', () => {
    expect(targetFrameMenuKind(unit({ kind: 'player', id: 7 }), ME)).toBe('player');
    expect(targetFrameMenuKind(unit({ kind: 'player', id: ME }), ME)).toBeNull();
  });

  it('opens the pet menu for your own pet and the buddy menu for your own buddy', () => {
    const pet = unit({ ownerId: ME, templateId: 'pet_wolf', hostile: false });
    expect(targetFrameMenuKind(pet, ME)).toBe('pet');
    const buddy = unit({ ownerId: ME, templateId: buddyTemplateId('horse'), hostile: false });
    expect(targetFrameMenuKind(buddy, ME)).toBe('buddy');
  });

  it('offers nothing for someone else’s pet or buddy', () => {
    const theirPet = unit({ ownerId: 9, templateId: 'pet_wolf', hostile: false });
    expect(targetFrameMenuKind(theirPet, ME)).toBeNull();
    const theirBuddy = unit({
      ownerId: 9,
      templateId: buddyTemplateId('forgemaw'),
      hostile: false,
    });
    expect(targetFrameMenuKind(theirBuddy, ME)).toBeNull();
  });

  it('opens the mob menu for any unowned mob: live, dead or friendly', () => {
    expect(targetFrameMenuKind(unit({}), ME)).toBe('mob');
    expect(targetFrameMenuKind(unit({ dead: true }), ME)).toBe('mob');
    expect(targetFrameMenuKind(unit({ hostile: false }), ME)).toBe('mob');
    expect(targetFrameMenuKind(unit({ kind: 'npc', hostile: false }), ME)).toBeNull();
  });
});

describe('isRaidMarkable', () => {
  it('allows markers only on a live wild hostile mob, and only in a party', () => {
    expect(isRaidMarkable(unit({}), true)).toBe(true);
    expect(isRaidMarkable(unit({}), false)).toBe(false);
    expect(isRaidMarkable(unit({ dead: true }), true)).toBe(false);
    expect(isRaidMarkable(unit({ hostile: false }), true)).toBe(false);
    expect(isRaidMarkable(unit({ ownerId: 9 }), true)).toBe(false);
  });
});

describe('buddyMenuHtml', () => {
  it('offers the flip of the CURRENT armed state, and escapes the buddy name', () => {
    expect(buddyMenuHtml('Fox', false)).toContain('Enable Autoloot');
    expect(buddyMenuHtml('Fox', false)).not.toContain('Disable Autoloot');
    expect(buddyMenuHtml('Fox', true)).toContain('Disable Autoloot');
    const evil = buddyMenuHtml('<img src=x onerror=alert(1)>', false);
    expect(evil).not.toContain('<img');
    expect(evil).toContain('&lt;img');
  });

  it('carries exactly the three rows the opener binds', () => {
    const html = buddyMenuHtml('Fox', false);
    expect(html).toContain('data-act="rename"');
    expect(html).toContain('data-act="autoloot"');
    expect(html).toContain('data-act="close"');
    expect(html.match(/data-act=/g)).toHaveLength(3);
  });
});
