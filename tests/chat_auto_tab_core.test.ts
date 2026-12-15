import { describe, expect, it } from 'vitest';
import {
  isAutoTabChannel,
  isOwnChatLine,
  parseSettledAutoTabs,
  serializeSettledAutoTabs,
} from '../src/ui/hud/chat/chat_auto_tab_core';

describe('chat auto tab rules', () => {
  it('covers guild and officer chat only', () => {
    expect(isAutoTabChannel('guild')).toBe(true);
    expect(isAutoTabChannel('officer')).toBe(true);
    for (const other of ['say', 'party', 'general', 'whisper', 'raidWarning', 'system']) {
      expect(isAutoTabChannel(other), other).toBe(false);
    }
  });

  it('round-trips the settled set and drops junk', () => {
    const settled = parseSettledAutoTabs('["officer","guild","party",7]');
    expect(serializeSettledAutoTabs(settled)).toBe('["guild","officer"]');
    for (const raw of [null, '', '{', '{}', '"guild"', 'null']) {
      expect(parseSettledAutoTabs(raw).size, String(raw)).toBe(0);
    }
  });

  it("recognizes the player's own line by pid, or by name on the pid-less guild relay", () => {
    const world = { playerId: 7, player: { name: 'Zyx' } } as Parameters<typeof isOwnChatLine>[0];
    expect(isOwnChatLine(world, 'Zyx', undefined)).toBe(true);
    expect(isOwnChatLine(world, 'Abe', undefined)).toBe(false);
    expect(isOwnChatLine(world, 'Abe', 7)).toBe(true);
    // A pid decides alone: an NPC sharing the player's name is not the player.
    expect(isOwnChatLine(world, 'Zyx', 8)).toBe(false);
  });
});
