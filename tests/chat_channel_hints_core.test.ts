import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  bareChannelSwitch,
  CHANNEL_SHORTCUTS,
  channelListing,
  channelUsable,
  chatMembershipOf,
  DEFAULT_CHAT_TABS,
  earnsFirstSayHint,
  isChannelsCommand,
  parseShownHints,
  previewSendTarget,
  serializeShownHints,
  socialHintsFor,
} from '../src/ui/hud/chat/chat_channel_hints_core';
import {
  CHAT_TAB_CHANNELS,
  channelNeedsJoin,
  sentLineTargetForHost,
} from '../src/ui/hud/chat/chat_channels';

const OFFLINE = { online: false };
const ONLINE = { online: true };

describe('previewSendTarget (live channel preview while typing)', () => {
  it('shows nothing for an empty or whitespace-only input', () => {
    expect(previewSendTarget('', 'say', OFFLINE)).toBeNull();
    expect(previewSendTarget('   ', 'party', OFFLINE)).toBeNull();
  });

  it('previews the fallback (active tab or sticky) for plain text', () => {
    expect(previewSendTarget('hello', 'say', OFFLINE)).toBe('say');
    expect(previewSendTarget('hello', 'party', OFFLINE)).toBe('party');
    expect(previewSendTarget('hello', 'whisper', OFFLINE)).toBe('whisper');
  });

  it('lights up a channel once its command and a space are typed', () => {
    expect(previewSendTarget('/p', 'say', OFFLINE)).toBeNull();
    expect(previewSendTarget('/p ', 'say', OFFLINE)).toBe('party');
    expect(previewSendTarget('/p hello', 'say', OFFLINE)).toBe('party');
    expect(previewSendTarget('/party hi', 'say', OFFLINE)).toBe('party');
    expect(previewSendTarget('/1 ', 'say', OFFLINE)).toBe('general');
    expect(previewSendTarget('/general ', 'say', OFFLINE)).toBe('general');
    expect(previewSendTarget('/gu ', 'say', OFFLINE)).toBe('guild');
    expect(previewSendTarget('/y ', 'party', OFFLINE)).toBe('yell');
    expect(previewSendTarget('/s ', 'party', OFFLINE)).toBe('say');
    expect(previewSendTarget('/r ', 'say', OFFLINE)).toBe('whisper');
  });

  it('an explicit command overrides the active tab channel', () => {
    expect(previewSendTarget('/p hi', 'general', OFFLINE)).toBe('party');
  });

  it('does not preview a partial or unrelated command', () => {
    expect(previewSendTarget('/pa', 'say', OFFLINE)).toBeNull();
    expect(previewSendTarget('/dance', 'say', OFFLINE)).toBeNull();
    expect(previewSendTarget('/roll ', 'say', OFFLINE)).toBeNull();
    expect(previewSendTarget('/join world', 'say', OFFLINE)).toBeNull();
  });

  it('previews nothing for a "!" community command', () => {
    expect(previewSendTarget('!lfg tank', 'party', OFFLINE)).toBeNull();
  });

  it('previews a whisper once a name and a space follow /w', () => {
    expect(previewSendTarget('/w ', 'say', OFFLINE)).toBeNull();
    expect(previewSendTarget('/w Bob', 'say', OFFLINE)).toBeNull();
    expect(previewSendTarget('/w Bob ', 'say', OFFLINE)).toBe('whisper');
    expect(previewSendTarget('/tell Bob hi', 'say', OFFLINE)).toBe('whisper');
  });

  it('resolves bare "/g" by host: guild online, general offline', () => {
    expect(previewSendTarget('/g hi', 'say', ONLINE)).toBe('guild');
    expect(previewSendTarget('/g hi', 'say', OFFLINE)).toBe('general');
  });
});

describe('bareChannelSwitch (a channel command typed with no message)', () => {
  it('maps a bare channel command to its channel', () => {
    expect(bareChannelSwitch('/p', OFFLINE)).toBe('party');
    expect(bareChannelSwitch('/party', OFFLINE)).toBe('party');
    expect(bareChannelSwitch('  /P  ', OFFLINE)).toBe('party');
    expect(bareChannelSwitch('/1', OFFLINE)).toBe('general');
    expect(bareChannelSwitch('/general', OFFLINE)).toBe('general');
    expect(bareChannelSwitch('/gu', OFFLINE)).toBe('guild');
    expect(bareChannelSwitch('/o', OFFLINE)).toBe('officer');
    expect(bareChannelSwitch('/s', OFFLINE)).toBe('say');
    expect(bareChannelSwitch('/y', OFFLINE)).toBe('yell');
    expect(bareChannelSwitch('/bg', OFFLINE)).toBe('battleground');
  });

  it('resolves bare "/g" by host', () => {
    expect(bareChannelSwitch('/g', ONLINE)).toBe('guild');
    expect(bareChannelSwitch('/g', OFFLINE)).toBe('general');
  });

  it('leaves lines with a message, non-channel commands and plain text alone', () => {
    expect(bareChannelSwitch('/p hello', OFFLINE)).toBeNull();
    expect(bareChannelSwitch('/dance', OFFLINE)).toBeNull();
    expect(bareChannelSwitch('/r', OFFLINE)).toBeNull();
    expect(bareChannelSwitch('/w', OFFLINE)).toBeNull();
    expect(bareChannelSwitch('hello', OFFLINE)).toBeNull();
    expect(bareChannelSwitch('', OFFLINE)).toBeNull();
  });

  it('never switches to an opt-in channel that needs a /join first', () => {
    expect(bareChannelSwitch('/world', OFFLINE)).toBeNull();
    expect(bareChannelSwitch('/lfg', OFFLINE)).toBeNull();
  });
});

describe('one-shot social hints', () => {
  const none = new Set<never>();

  it('the first observation only latches the baseline', () => {
    expect(socialHintsFor(null, { inParty: true, inGuild: true }, none)).toEqual([]);
  });

  it('fires on an out-to-in transition only', () => {
    const out = { inParty: false, inGuild: false };
    expect(socialHintsFor(out, { inParty: true, inGuild: false }, none)).toEqual(['party']);
    expect(socialHintsFor(out, { inParty: false, inGuild: true }, none)).toEqual(['guild']);
    expect(socialHintsFor(out, { inParty: true, inGuild: true }, none)).toEqual(['party', 'guild']);
    const inBoth = { inParty: true, inGuild: true };
    expect(socialHintsFor(inBoth, inBoth, none)).toEqual([]);
    expect(socialHintsFor(inBoth, out, none)).toEqual([]);
  });

  it('never repeats a hint already shown on this device', () => {
    const out = { inParty: false, inGuild: false };
    const shown = new Set(['party', 'guild'] as const);
    expect(socialHintsFor(out, { inParty: true, inGuild: true }, shown)).toEqual([]);
  });

  it('first-Say hint: only a plain line headed to Say, only once', () => {
    expect(earnsFirstSayHint('hello', 'say', none)).toBe(true);
    expect(earnsFirstSayHint('hello', 'party', none)).toBe(false);
    expect(earnsFirstSayHint('/s hello', 'say', none)).toBe(false);
    expect(earnsFirstSayHint('!lfg', 'say', none)).toBe(false);
    expect(earnsFirstSayHint('   ', 'say', none)).toBe(false);
    expect(earnsFirstSayHint('hello', 'say', new Set(['firstSay'] as const))).toBe(false);
  });

  it('round-trips the shown set and drops junk without throwing', () => {
    const shown = new Set(['guild', 'party'] as const);
    expect(serializeShownHints(shown)).toBe('["party","guild"]');
    expect([...parseShownHints(serializeShownHints(shown))].sort()).toEqual(['guild', 'party']);
    expect(parseShownHints(null).size).toBe(0);
    expect(parseShownHints('not json').size).toBe(0);
    expect(parseShownHints('{"a":1}').size).toBe(0);
    expect([...parseShownHints('["party","bogus",3,"party"]')]).toEqual(['party']);
  });
});

describe('channel shortcuts and the /channels listing', () => {
  it('every shortcut routes to its own channel on BOTH hosts', () => {
    for (const channel of CHAT_TAB_CHANNELS) {
      const line = `${CHANNEL_SHORTCUTS[channel]} hello`;
      expect(sentLineTargetForHost(line, OFFLINE), line).toBe(channel);
      expect(sentLineTargetForHost(line, ONLINE), line).toBe(channel);
    }
  });

  it('teaches /general for General (as the input placeholder does), never /g', () => {
    expect(CHANNEL_SHORTCUTS.general).toBe('/general');
  });

  it('lists every channel in the tab-menu order', () => {
    expect(channelListing().map((row) => row.channel)).toEqual([...CHAT_TAB_CHANNELS]);
  });

  it('names the /join step exactly for the opt-in channels', () => {
    const joins = Object.fromEntries(channelListing().map((row) => [row.channel, row.join]));
    expect(joins.world).toBe('/join world');
    expect(joins.lfg).toBe('/join lfg');
    for (const row of channelListing()) {
      expect(row.join !== null, row.channel).toBe(channelNeedsJoin(row.channel));
    }
  });

  it('recognizes /channels with no arguments only', () => {
    expect(isChannelsCommand('/channels')).toBe(true);
    expect(isChannelsCommand(' /CHANNELS ')).toBe(true);
    expect(isChannelsCommand('/channels x')).toBe(false);
    expect(isChannelsCommand('channels')).toBe(false);
  });
});

describe('fresh-install default tabs', () => {
  it('starts with General, which needs no /join', () => {
    expect(DEFAULT_CHAT_TABS).toEqual(['general']);
    for (const channel of DEFAULT_CHAT_TABS) expect(channelNeedsJoin(channel)).toBe(false);
  });
});

describe('channelUsable (a bare switch only to a channel the player can use)', () => {
  const none = { inParty: false, guild: null, inBattleground: false };

  it('channels with no membership are always usable', () => {
    for (const channel of ['say', 'yell', 'general', 'world', 'lfg'] as const) {
      expect(channelUsable(channel, none), channel).toBe(true);
    }
  });

  it('party, guild and battleground each need their own membership', () => {
    expect(channelUsable('party', none)).toBe(false);
    expect(channelUsable('party', { ...none, inParty: true })).toBe(true);
    expect(channelUsable('guild', none)).toBe(false);
    expect(channelUsable('guild', { ...none, guild: { rank: 'member' } })).toBe(true);
    expect(channelUsable('battleground', none)).toBe(false);
    expect(channelUsable('battleground', { ...none, inBattleground: true })).toBe(true);
    // Each one needs ITS membership, not any membership.
    expect(
      channelUsable('party', { inParty: false, guild: { rank: 'leader' }, inBattleground: true }),
    ).toBe(false);
  });

  it('officer chat follows the rank ladder: officer and leader yes, member no', () => {
    expect(channelUsable('officer', none)).toBe(false);
    expect(channelUsable('officer', { ...none, guild: { rank: 'member' } })).toBe(false);
    expect(channelUsable('officer', { ...none, guild: { rank: 'officer' } })).toBe(true);
    expect(channelUsable('officer', { ...none, guild: { rank: 'leader' } })).toBe(true);
  });

  it('reads membership the same way from either world shape', () => {
    expect(chatMembershipOf({ partyInfo: null, socialInfo: null, bgInfo: null })).toEqual(none);
    const world = {
      partyInfo: {} as never,
      socialInfo: { guild: { rank: 'officer' } } as never,
      bgInfo: { match: { state: 'active' } } as never,
    };
    expect(chatMembershipOf(world)).toEqual({
      inParty: true,
      guild: { rank: 'officer' },
      inBattleground: true,
    });
    // Only an active match routes /bg: not before it, nor in the ended hold.
    for (const match of [null, { state: 'countdown' }, { state: 'ended' }]) {
      const membership = chatMembershipOf({ ...world, bgInfo: { match } as never });
      expect(membership.inBattleground, JSON.stringify(match)).toBe(false);
    }
  });
});

describe('Hud wiring of the first-Say tip', () => {
  it("Hud.chatLogFrom reports each appended line, flagging the player's own", () => {
    // The controller tests drive noteLineAppended directly; this pins the one
    // call site that feeds it, so deleting it or breaking its self check fails.
    const hud = readFileSync(fileURLToPath(new URL('../src/ui/hud.ts', import.meta.url)), 'utf8');
    const start = hud.indexOf('  private chatLogFrom(');
    expect(start).toBeGreaterThan(-1);
    const body = hud.slice(start, hud.indexOf('\n  }\n', start));
    expect(body).toContain(
      'this.chatWindow.noteLineAppended(chan, fromPid === this.sim.playerId);',
    );
    expect(body.indexOf('noteLineAppended')).toBeGreaterThan(
      body.indexOf('this.chatLogEl.appendChild(div)'),
    );
  });
});
