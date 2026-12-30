import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  CHAT_ITEM_LINK_REF_LEN,
  CHAT_LINK_BOUND_SENTINEL,
  chatItemLinkFor,
  chatItemLinkRef,
  chatItemLinksInText,
  chatLinkInstanceView,
  clampChatText,
  MAX_CHAT_ITEM_LINKS,
  resolveChatItemLinks,
} from '../src/sim/chat_item_link';
import { ITEMS } from '../src/sim/data';
import { MAX_CHAT_MESSAGE_LEN, Sim } from '../src/sim/sim';
import { chatItemLinksFor } from '../src/sim/social/chat_item_links_field';
import type { ItemInstancePayload, SimEvent } from '../src/sim/types';
import { parseChatSegments, tryEncodeItemLink } from '../src/ui/hud/quest/quest_link';
import { treasureMapTooltipLine } from '../src/ui/treasure_map_tooltip_view';

const BLADE = 'redbrook_blade';

// A promoted, enchanted copy carrying every owner-only field too, so the
// projection tests can see each one dropped.
function legendaryCopy(): ItemInstancePayload {
  return {
    guid: '00000000-0000-4000-8000-000000000001',
    provenance: { at: 1, by: 'Aleph', source: 'craft:test' },
    name: 'Dawnsplitter',
    perfected: true,
    rolled: { quality: 'legendary', stats: { str: 7 } },
    enchant: 'enchant_weapon_might',
    signer: 'Aleph',
    locked: true,
    perfecting: 3,
    charges: { spark: 2 },
    partyTrade: { untilMs: 5, eligible: ['Bet'] },
    referralLinkId: 9,
  };
}

type ChatEvent = Extract<SimEvent, { type: 'chat' }>;

function chatEventsFor(sim: Sim, pid: number): ChatEvent[] {
  return sim.events.filter((e): e is ChatEvent => e.type === 'chat' && e.pid === pid);
}

describe('chatLinkInstanceView: what a chat link shows other players', () => {
  it('keeps the inspect allowlist plus bind state and drops every owner-only field', () => {
    const view = chatLinkInstanceView({ ...legendaryCopy(), boundTo: 12, bindOnTrade: true });
    expect(view).toEqual({
      name: 'Dawnsplitter',
      perfected: true,
      rolled: { quality: 'legendary', stats: { str: 7 } },
      enchant: 'enchant_weapon_might',
      signer: 'Aleph',
      boundTo: CHAT_LINK_BOUND_SENTINEL,
      bindOnTrade: true,
    });
  });

  it('states that a copy is bound but never whose entity it bound to', () => {
    const a = chatLinkInstanceView({ name: 'Dawnsplitter', boundTo: 12 });
    const b = chatLinkInstanceView({ name: 'Dawnsplitter', boundTo: 4077 });
    expect(a).toEqual({ name: 'Dawnsplitter', boundTo: 0 });
    expect(JSON.stringify(a)).not.toContain('12');
    // the bound holder never reaches the fingerprint either
    expect(chatItemLinkRef(BLADE, { name: 'Dawnsplitter', boundTo: 12 })).toBe(
      chatItemLinkRef(BLADE, { name: 'Dawnsplitter', boundTo: 4077 }),
    );
    expect(b).toEqual(a);
    // a re-projection on the reader keeps the sentinel
    expect(chatLinkInstanceView(a!)).toEqual(a);
  });

  it('is null for a copy with nothing public to show', () => {
    expect(chatLinkInstanceView(undefined)).toBeNull();
    expect(chatLinkInstanceView({ guid: 'x', locked: true })).toBeNull();
  });

  it('never aliases the live payload', () => {
    const copy = legendaryCopy();
    const view = chatLinkInstanceView(copy)!;
    view.rolled!.stats!.str = 999;
    expect(copy.rolled!.stats!.str).toBe(7);
  });
});

describe('chatItemLinkRef', () => {
  it('is a fixed-width hex fingerprint, independent of key order', () => {
    const a = chatItemLinkRef(BLADE, { enchant: 'enchant_weapon_might', name: 'Dawnsplitter' });
    const b = chatItemLinkRef(BLADE, { name: 'Dawnsplitter', enchant: 'enchant_weapon_might' });
    expect(a).toMatch(new RegExp(`^[0-9a-f]{${CHAT_ITEM_LINK_REF_LEN}}$`));
    expect(a).toBe(b);
  });

  it('ignores owner-only fields, so the sim and the drafting client agree', () => {
    const full = legendaryCopy();
    expect(chatItemLinkRef(BLADE, full)).toBe(chatItemLinkRef(BLADE, chatLinkInstanceView(full)!));
  });

  it('tells copies apart by what they show, and plain copies have none', () => {
    const might = chatItemLinkRef(BLADE, { enchant: 'enchant_weapon_might' });
    const intellect = chatItemLinkRef(BLADE, { enchant: 'enchant_weapon_intellect' });
    expect(might).not.toBe(intellect);
    expect(chatItemLinkRef('other_item', { enchant: 'enchant_weapon_might' })).not.toBe(might);
    expect(chatItemLinkRef(BLADE, undefined)).toBeNull();
    expect(chatItemLinkRef(BLADE, { guid: 'only-private' })).toBeNull();
  });
});

describe('resolveChatItemLinks: only copies the sender holds', () => {
  const copy = legendaryCopy();
  const ref = chatItemLinkRef(BLADE, copy)!;

  it('resolves a held copy to its public view', () => {
    const links = resolveChatItemLinks(`look [[i:${BLADE}@${ref}]]`, [
      { itemId: BLADE, instance: copy },
    ]);
    expect(links).toEqual([{ itemId: BLADE, ref, instance: chatLinkInstanceView(copy) }]);
  });

  it('resolves nothing for a forged or foreign reference', () => {
    const forged = chatItemLinkRef(BLADE, { name: 'Fake', rolled: { quality: 'legendary' } })!;
    const text = `[[i:${BLADE}@${forged}]] [[i:${BLADE}@deadbeef]]`;
    expect(resolveChatItemLinks(text, [{ itemId: BLADE, instance: copy }])).toEqual([]);
    // the right reference under the wrong item id does not match either
    expect(
      resolveChatItemLinks(`[[i:other_item@${ref}]]`, [{ itemId: BLADE, instance: copy }]),
    ).toEqual([]);
  });

  it('resolves each distinct reference once and caps the count', () => {
    const copies = Array.from({ length: MAX_CHAT_ITEM_LINKS + 2 }, (_, i) => ({
      itemId: BLADE,
      instance: { signer: `Maker${i}` },
    }));
    const tokens = copies.map((c) => `[[i:${BLADE}@${chatItemLinkRef(BLADE, c.instance)}]]`);
    const text = `${tokens[0]} ${tokens.join(' ')}`;
    const links = resolveChatItemLinks(text, copies);
    expect(links).toHaveLength(MAX_CHAT_ITEM_LINKS);
    expect(links.map((l) => l.instance.signer)).toEqual(
      copies.slice(0, MAX_CHAT_ITEM_LINKS).map((c) => c.instance.signer),
    );
  });
});

describe('chatItemLinkFor: the reader half', () => {
  const copy = legendaryCopy();
  const ref = chatItemLinkRef(BLADE, copy)!;

  it('returns the matching link re-projected through the allowlist', () => {
    const wire = [{ itemId: BLADE, ref, instance: { ...copy } }];
    expect(chatItemLinkFor(wire, BLADE, ref)).toEqual(chatLinkInstanceView(copy));
  });

  it('returns nothing without a matching sim link', () => {
    const wire = [{ itemId: BLADE, ref, instance: copy }];
    expect(chatItemLinkFor(wire, BLADE, undefined)).toBeUndefined();
    expect(chatItemLinkFor(wire, BLADE, 'deadbeef')).toBeUndefined();
    expect(chatItemLinkFor(wire, 'other_item', ref)).toBeUndefined();
    expect(chatItemLinkFor(undefined, BLADE, ref)).toBeUndefined();
    expect(chatItemLinkFor('junk', BLADE, ref)).toBeUndefined();
    expect(chatItemLinkFor([null, 3, { itemId: BLADE, ref }], BLADE, ref)).toBeUndefined();
  });
});

describe('clampChatText', () => {
  it('never leaves half a link token at the cut', () => {
    const token = `[[i:${BLADE}@0123abcd]]`;
    const text = `${'a'.repeat(20)} ${token}`;
    expect(clampChatText(text, 30)).toBe('a'.repeat(20));
    expect(clampChatText(text, text.length)).toBe(text);
    expect(clampChatText(`${token} tail`, token.length + 2)).toBe(`${token} t`);
    // a cut inside the closing brackets still backs off before the token
    expect(clampChatText(`${token} x`, token.length - 1)).toBe('');
  });

  it('cuts a stray "[[" the player typed like any other character', () => {
    const plain = `[[ ${'b'.repeat(40)}`;
    expect(clampChatText(plain, 30)).toBe(plain.slice(0, 30));
    const mid = `${'a'.repeat(20)} [[not a link ${'c'.repeat(20)}`;
    expect(clampChatText(mid, 30)).toBe(mid.slice(0, 30));
  });

  it('drops the link of a token the clamp cut, keeps one that survived', () => {
    const kept = { itemId: BLADE, ref: '0123abcd', instance: { name: 'Kept' } };
    const cut = { itemId: BLADE, ref: '89abcdef', instance: { name: 'Cut' } };
    const text = clampChatText(`[[i:${BLADE}@0123abcd]] [[i:${BLADE}@89abcdef]]`, 30);
    expect(chatItemLinksInText([kept, cut], text)).toEqual([kept]);
  });
});

describe('the client token grammar agrees with the sim', () => {
  it('encodes and parses a copy reference', () => {
    const ref = chatItemLinkRef(BLADE, legendaryCopy())!;
    const token = tryEncodeItemLink(BLADE, ref)!;
    expect(token).toBe(`[[i:${BLADE}@${ref}]]`);
    expect(parseChatSegments(`hi ${token}`)).toEqual([
      { kind: 'text', value: 'hi ' },
      { kind: 'item', itemId: BLADE, ref },
    ]);
    expect(
      resolveChatItemLinks(token, [{ itemId: BLADE, instance: legendaryCopy() }]),
    ).toHaveLength(1);
  });

  it('drops a malformed reference and links the base item', () => {
    expect(tryEncodeItemLink(BLADE, 'NOT-HEX!')).toBe(`[[i:${BLADE}]]`);
    expect(parseChatSegments(`[[i:${BLADE}]]`)).toEqual([{ kind: 'item', itemId: BLADE }]);
  });
});

describe('the sim chat router carries resolved links (offline Sim, same code as the server)', () => {
  function world() {
    const sim = new Sim({ seed: 42, playerClass: 'warrior', noPlayer: true });
    const aleph = sim.addPlayer('warrior', 'Aleph');
    const bet = sim.addPlayer('warrior', 'Bet');
    // stand them together so /say reaches Bet
    const a = sim.entities.get(aleph)!;
    const b = sim.entities.get(bet)!;
    b.pos.x = a.pos.x;
    b.pos.z = a.pos.z;
    sim.players.get(aleph)!.inventory.push({ itemId: BLADE, count: 1, instance: legendaryCopy() });
    sim.events.length = 0;
    return { sim, aleph, bet };
  }

  it('a held legendary reaches the listener as its public view', () => {
    const { sim, aleph, bet } = world();
    const ref = chatItemLinkRef(BLADE, legendaryCopy())!;
    sim.chat(`behold [[i:${BLADE}@${ref}]]`, aleph);
    const heard = chatEventsFor(sim, bet).at(-1)!;
    expect(heard.text).toBe(`behold [[i:${BLADE}@${ref}]]`);
    expect(heard.itemLinks).toEqual([
      { itemId: BLADE, ref, instance: chatLinkInstanceView(legendaryCopy()) },
    ]);
    expect(JSON.stringify(heard)).not.toContain('guid');
  });

  it('a forged legendary link carries nothing, and plain chat keeps its old shape', () => {
    const { sim, aleph, bet } = world();
    const fake = chatItemLinkRef(BLADE, { name: 'Godslayer', rolled: { quality: 'legendary' } })!;
    sim.chat(`[[i:${BLADE}@${fake}]]`, aleph);
    expect('itemLinks' in chatEventsFor(sim, bet).at(-1)!).toBe(false);
    sim.chat('just words', aleph);
    expect('itemLinks' in chatEventsFor(sim, bet).at(-1)!).toBe(false);
  });

  it('links a worn copy too, as it was when sent', () => {
    const { sim, aleph, bet } = world();
    const meta = sim.players.get(aleph)!;
    meta.inventory.pop();
    meta.equipment.mainhand = BLADE;
    meta.equipmentInstance.mainhand = { enchant: 'enchant_weapon_might' };
    const ref = chatItemLinkRef(BLADE, { enchant: 'enchant_weapon_might' })!;
    sim.chat(`/s [[i:${BLADE}@${ref}]]`, aleph);
    meta.equipmentInstance.mainhand = { enchant: 'enchant_weapon_intellect' };
    expect(chatEventsFor(sim, bet).at(-1)!.itemLinks?.[0].instance).toEqual({
      enchant: 'enchant_weapon_might',
    });
  });

  it('a long line never ends in half a token', () => {
    const { sim, aleph, bet } = world();
    const ref = chatItemLinkRef(BLADE, legendaryCopy())!;
    const pad = 'x'.repeat(MAX_CHAT_MESSAGE_LEN - 10);
    sim.chat(`${pad} [[i:${BLADE}@${ref}]]`, aleph);
    expect(chatEventsFor(sim, bet).at(-1)!.text).toBe(pad);
  });

  it('the server guild path resolves through the same field', () => {
    const { sim, aleph } = world();
    const ref = chatItemLinkRef(BLADE, legendaryCopy())!;
    expect(chatItemLinksFor(sim.players.get(aleph), `[[i:${BLADE}@${ref}]]`)).toHaveLength(1);
    expect(chatItemLinksFor(undefined, `[[i:${BLADE}@${ref}]]`)).toEqual([]);
    expect(chatItemLinksFor(null, `[[i:${BLADE}@${ref}]]`)).toEqual([]);
  });
});

describe('the copy reference is a wire contract between builds', () => {
  // A cached client drafts refs that a newer server resolves (and back), so
  // the hash is pinned to literals: a change to the seed, prime, separator or
  // serializer must fail here, not silently unlink every copy mid-deploy.
  it('pins golden fingerprints', () => {
    expect(chatItemLinkRef(BLADE, { enchant: 'enchant_weapon_might' })).toBe('3b499a55');
    expect(
      chatItemLinkRef(BLADE, {
        name: 'Dawnsplitter',
        rolled: { quality: 'legendary', stats: { str: 7, sta: 3 } },
      }),
    ).toBe('cb0ce040');
  });

  it('ignores nested key order and undefined fields', () => {
    const a = { name: 'D', rolled: { quality: 'legendary' as const, stats: { str: 7, sta: 3 } } };
    const b = { rolled: { stats: { sta: 3, str: 7 }, quality: 'legendary' as const }, name: 'D' };
    expect(chatItemLinkRef(BLADE, b)).toBe(chatItemLinkRef(BLADE, a));
    expect(chatItemLinkRef(BLADE, { ...a, signer: undefined })).toBe(chatItemLinkRef(BLADE, a));
  });
});

describe('every player-to-player channel carries the resolved link', () => {
  function party() {
    const sim = new Sim({ seed: 7, playerClass: 'warrior', noPlayer: true });
    const aleph = sim.addPlayer('warrior', 'Aleph');
    const bet = sim.addPlayer('warrior', 'Bet');
    const a = sim.entities.get(aleph)!;
    const b = sim.entities.get(bet)!;
    b.pos.x = a.pos.x;
    b.pos.z = a.pos.z;
    sim.partyInvite(bet, aleph);
    sim.partyAccept(bet);
    sim.players.get(aleph)!.inventory.push({ itemId: BLADE, count: 1, instance: legendaryCopy() });
    sim.events.length = 0;
    return { sim, aleph, bet };
  }

  it.each([
    ['/y', 'yell'],
    ['/p', 'party'],
    ['/w Bet', 'whisper'],
    ['/rw', 'raidWarning'],
    ['/general', 'general'],
  ])('%s', (prefix, channel) => {
    const { sim, aleph, bet } = party();
    const ref = chatItemLinkRef(BLADE, legendaryCopy())!;
    sim.chat(`${prefix} [[i:${BLADE}@${ref}]]`, aleph);
    const heard = sim.events.filter(
      (e): e is ChatEvent =>
        e.type === 'chat' && e.channel === channel && (e.pid === bet || e.pid === undefined),
    );
    expect(heard.length).toBeGreaterThan(0);
    for (const ev of heard) {
      expect(ev.itemLinks).toEqual([
        { itemId: BLADE, ref, instance: chatLinkInstanceView(legendaryCopy()) },
      ]);
    }
  });
});

describe('treasure map links show no viewer state', () => {
  it('the map line a link renders is the plain map tooltip', () => {
    const map = Object.values(ITEMS).find((item) => item.use?.type === 'treasureMap');
    expect(map).toBeDefined();
    const line = treasureMapTooltipLine(map!);
    expect(line.match(/<div/g)).toHaveLength(1);
  });

  // PR #4858 (treasure map improvements) adds viewer status lines that read
  // the LIVE world (followed map, set-aside marks, switch wait). itemTooltip
  // also renders chat links, which are another player's copy, so the world
  // must never reach that builder unconditionally from there. This pin fails
  // the moment a merge hands it `this.sim` with no link gate.
  it('hud.ts never feeds the live world to the map line ungated', () => {
    const hud = readFileSync(new URL('../src/ui/hud.ts', import.meta.url), 'utf8');
    expect(hud).not.toMatch(/treasureMapTooltipLine\(\s*item\s*,\s*this\.sim\s*\)/);
  });
});
