import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { GUILD_CREATION_FEE_COPPER } from '../src/sim/guild_bank';
import { ensureLocaleLoaded, formatMoney, setLanguage, supportedLanguages } from '../src/ui/i18n';
import { localizeServerText, parseEnglishCompactMoney, tServer } from '../src/ui/server_i18n';

// Messages the authoritative server emits as plain English; the client must
// re-render them in the active locale (friends/guild/world/who/moderation).
describe('server-sent message localization', () => {
  const samples: string[] = [
    // The two chat-suppression tiers. These are emitted from server/social.ts and
    // server/game.ts, which the S3 drift guard only partially scans, so pin every
    // one of them here: a drift between the emit literal and the server_i18n regex
    // ships English to all 22 locales with an otherwise green gate.
    // IGNORE tier (chat-only)
    'Mira is now ignored.',
    'Mira is no longer ignored.',
    'Mira is already ignored.',
    'Your ignore list is full.',
    'You cannot ignore yourself.',
    "No character named 'Zzz' on your ignore list.",
    'Mira is not on your ignore list.',
    'Your ignore list is empty.',
    'Ignored (2): Mira, Bob',
    'Usage: /ignore <name>, /unignore <name>, /ignorelist.',
    // BLOCK tier (the heavy tool)
    'Mira is now blocked.',
    'Mira is no longer blocked.',
    'Mira is already blocked.',
    'Your block list is full.',
    'You cannot block yourself.',
    "No character named 'Zzz' on your block list.",
    'Mira is not on your block list.',
    'Your block list is empty.',
    'Blocked (1): Mira',
    'Usage: /block <name>, /unblock <name>, /blocklist.',
    'You are blocking Mira. Remove them from your block list first.',
    'Your block list is still loading. Try /who again in a moment.',
    'Mira added to friends.',
    'You cannot add Mira as a friend.',
    'Your friends list is full.',
    "No character named 'Zzz' exists.",
    'Bob has joined the guild.',
    'Bob is now Officer.',
    'Bob is already Guild Master.',
    // Guild custom ranks (server/social.ts rankLabel): a guild-titled or
    // untitled custom rank rides in [brackets], plus the three new refusals /
    // notices, all emitted from server/social.ts (an S3 blind spot for the
    // bracketed arm, so pinned here byte for byte).
    'Bob is now [Veteran].',
    'Bob is now [Rank 3].',
    'Bob is already [Rank 2].',
    'You can only do that to members below your own rank.',
    'That rank title is not allowed.',
    'The guild ranks have been updated.',
    'You found the guild <Knights>! You are its Guild Master.',
    // Guild Bank Phase 3 refusals, emitted from server/game.ts (the creation
    // fee gate) and server/social.ts (the disband guard): byte-bound pins,
    // because both files are S3 blind spots and a drift between the emit
    // literal and these matchers ships English to every locale.
    'You need 1 gold to found a guild.',
    // Guild bank gold movement notices (server/guild_bank_gold_notice.ts), an
    // S3 blind spot like the two above; the money token covers every unit mix.
    'Ada deposited 5g 20s 3c into the guild bank.',
    'Ada deposited 5g 0s into the guild bank.',
    'Bob withdrew 25s from the guild bank.',
    'Bob withdrew 7c from the guild bank.',
    'The guild bank must be emptied before the guild can be disbanded.',
    'You are busy. Try again in a moment.',
    'The guild bank is still saving a recent change. Try again in a moment.',
    // guildCreate's screened-name refusal (guild.nameNotAllowed): emitted from
    // server/social.ts, which the S3 guard does not scan, so the emit literal
    // is pinned to the EXACT matcher here like the tiers above.
    'That guild name is not allowed.',
    'You have been removed from <Knights>.',
    'Mira has been removed from the guild by Bob.',
    'Mira has entered World of ClaudeCraft.',
    'Bob has left the world. (disconnected)',
    'Who: 3 players online on Stormforge.',
    'Who: 1 player online on Stormforge.',
    '...and 5 more.',
    'Enclose the character name in double quotes.',
    "You can't moderate that player.",
    'Usage: /mute "<name>" <minutes> [reason]',
    'Usage: /suspend "<name>" <minutes> [reason]',
    'Usage: /spectate <name>',
    "No online player named 'Zephyr'.",
    "You don't have permission to do that.",
    'You are not spectating anyone.',
    'Now spectating Zephyr.',
    'Stopped spectating.',
    'Zephyr is no longer online; spectate ended.',
    'Local chat is unavailable while spectating.',
    'Usage: /jail ["<name>" <minutes> [reason]]',
    'Usage: /unjail ["<name>"]',
    'A moderator has moved you to jail for 10 minutes.',
    'Your jail sentence has ended.',
    'A moderator has released you from jail.',
    'Moved to jail visitor area.',
    'Returned from jail visitor area.',
    'You are not visiting jail.',
    'Kicked Bob.',
    'Killed Bob.',
    'Jailed Bob.',
    'Jailed Bob for 10 minutes.',
    'Released Bob from jail.',
    'Bob is already jailed.',
    'Bob is not jailed.',
    'You cannot do that while jailed.',
    'Required Bob to rename.',
    'Muted Bob for 5 minutes.',
    'Suspended Bob for 30 minutes.',
    'Banned Bob.',
    'This account has been banned.',
    'Server restart in 30 minutes.',
    'Server restart in 20 minutes.',
    'Server restart in 15 minutes.',
    'Server restart in 10 minutes.',
    'Server restart in 5 minutes.',
    'Server restart in 2 minutes.',
    'Server restart in 1 minute.',
    'Server restart in 30 seconds.',
    'Server restart in 10 seconds.',
    'Server restarting now.',
  ];

  it('recognizes and localizes every sample in every non-English locale', async () => {
    for (const lang of supportedLanguages) {
      // The /who header now resolves through the main catalog's CLDR plural keys
      // (tPlural), so its locale slice must be resident - exactly as the app does
      // (the HUD bootstrap awaits ensureLocaleLoaded before any server text paints).
      await ensureLocaleLoaded(lang);
      setLanguage(lang);
      for (const s of samples) {
        const out = localizeServerText(s);
        expect(out, `${lang}: "${s}" should be recognized`).not.toBeNull();
        if (lang !== 'en' && lang !== 'en_CA') {
          expect(out, `${lang}: "${s}" should not stay English`).not.toBe(s);
        }
      }
    }
    setLanguage('en');
  });

  it('preserves player names, guild names and counts verbatim', () => {
    for (const lang of supportedLanguages) {
      setLanguage(lang);
      expect(localizeServerText('Mira added to friends.')).toContain('Mira');
      expect(localizeServerText('You have been removed from <Knights>.')).toContain('Knights');
      expect(localizeServerText('...and 5 more.')).toContain('5');
      // /who row localizes class + zone but keeps the player name and level number
      const who = localizeServerText('Carl - level 12 warrior - Eastbrook Vale');
      if (!who) throw new Error(`${lang}: /who row should be recognized`);
      expect(who).toContain('Carl');
      expect(who).toContain('12');
    }
    setLanguage('en');
  });

  it('parses the guild bank notice money back to copper and re-renders it per locale', async () => {
    expect(parseEnglishCompactMoney('5g 20s 3c')).toBe(52_003);
    expect(parseEnglishCompactMoney('5g 0s')).toBe(50_000);
    expect(parseEnglishCompactMoney('25s')).toBe(2_500);
    expect(parseEnglishCompactMoney('7c')).toBe(7);
    expect(parseEnglishCompactMoney('')).toBe(0);
    await ensureLocaleLoaded('de_DE');
    setLanguage('de_DE');
    const out = localizeServerText('Ada deposited 5g 20s 3c into the guild bank.');
    expect(out).toBe(
      tServer('guild.bankGoldDeposited', { name: 'Ada', amount: formatMoney(52_003) }),
    );
    expect(out).toContain('Ada');
    expect(out).toContain('Gildenbank');
    setLanguage('en');
  });

  it('returns null for text that is not a server message', () => {
    setLanguage('es');
    expect(localizeServerText('This is an ordinary chat line.')).toBeNull();
    expect(localizeServerText('')).toBeNull();
    setLanguage('en');
  });

  it('keeps every interpolation placeholder intact across all locales', () => {
    const keys = [
      'friends.added',
      'guild.alreadyRank',
      'guild.newMaster',
      'world.left',
      'who.header',
      'who.row',
      'who.more',
      'moderation.spectateNotOnline',
      'moderation.spectateStart',
      'moderation.spectateEnded',
    ];
    const expected: Record<string, string> = {
      'friends.added': 'name',
      'guild.alreadyRank': 'name,rank',
      'guild.newMaster': 'guild,name',
      'world.left': 'name,reason',
      'who.header': 'count,realm',
      'who.row': 'className,level,name,status,zone',
      'who.more': 'count',
      'moderation.spectateNotOnline': 'name',
      'moderation.spectateStart': 'name',
      'moderation.spectateEnded': 'name',
    };
    for (const lang of supportedLanguages) {
      setLanguage(lang);
      for (const key of keys) {
        const raw = tServer(key); // no params -> placeholders survive verbatim
        const found = [...raw.matchAll(/\{([A-Za-z]+)\}/g)]
          .map((m) => m[1])
          .sort()
          .join(',');
        expect(found, `${lang}.${key} placeholders`).toBe(expected[key]);
      }
    }
    setLanguage('en');
  });
});

describe('the guild creation fee line stays matchable', () => {
  it('the fee is whole gold, so the integer-splicing RULE keeps matching it', async () => {
    // The matcher splices `(\d+)`: a fee that stopped being whole gold would
    // emit "You need 1.5 gold..." and ship raw English to every locale with
    // nothing else reddening. Driven from the REAL content constant, not a
    // literal, so changing the price is what fails this.
    const gold = GUILD_CREATION_FEE_COPPER / 10_000;
    expect(Number.isInteger(gold), `fee must be whole gold, got ${gold}`).toBe(true);
    expect(gold).toBeGreaterThan(0);
    await ensureLocaleLoaded('es');
    setLanguage('es');
    const line = `You need ${gold} gold to found a guild.`;
    const localized = localizeServerText(line);
    expect(localized).not.toBe(line); // it really matched
    expect(localized).toContain(String(gold)); // ...and kept the amount
    setLanguage('en');
  });
});

describe('in-game moderation strings round-trip through localizeServerText', () => {
  const cases: { input: string; es: string; de: string }[] = [
    {
      input: 'Enclose the character name in double quotes.',
      es: 'Escribe el nombre del personaje entre comillas dobles.',
      de: 'Setzt den Charakternamen in doppelte Anführungszeichen.',
    },
    {
      input: "You can't moderate that player.",
      es: 'No puedes moderar a ese jugador.',
      de: 'Diesen Spieler könnt ihr nicht moderieren.',
    },
    {
      input: 'Usage: /spectate <name>',
      es: 'Uso: /spectate <nombre>',
      de: 'Verwendung: /spectate <Name>',
    },
    {
      input: "No online player named 'Bob'.",
      es: "No hay ningún jugador conectado llamado 'Bob'.",
      de: "Kein Spieler namens 'Bob' ist online.",
    },
    {
      input: 'Now spectating Bob.',
      es: 'Ahora estás observando a Bob.',
      de: 'Ihr beobachtet jetzt Bob.',
    },
    {
      input: 'Bob is no longer online; spectate ended.',
      es: 'Bob ya no está conectado; la observación ha terminado.',
      de: 'Bob ist nicht mehr online; die Beobachtung wurde beendet.',
    },
    { input: 'Kicked Bob.', es: 'Has expulsado a Bob.', de: 'Bob wurde entfernt.' },
    { input: 'Killed Bob.', es: 'Has matado a Bob.', de: 'Bob wurde getötet.' },
    { input: 'Jailed Bob.', es: 'Has encarcelado a Bob.', de: 'Bob wurde eingesperrt.' },
    {
      input: 'Released Bob from jail.',
      es: 'Has liberado a Bob de la cárcel.',
      de: 'Bob wurde aus dem Gefängnis entlassen.',
    },
    {
      input: 'Muted Bob for 5 minutes.',
      es: 'Has silenciado a Bob durante 5 minutos.',
      de: 'Bob wurde für 5 Minuten stummgeschaltet.',
    },
  ];

  it('renders the exact localized form in es and de_DE', () => {
    for (const c of cases) {
      setLanguage('es');
      expect(localizeServerText(c.input), `es: ${c.input}`).toBe(c.es);
      setLanguage('de_DE');
      expect(localizeServerText(c.input), `de_DE: ${c.input}`).toBe(c.de);
    }
    setLanguage('en');
  });

  it('keeps affected player names verbatim in every locale', () => {
    for (const lang of supportedLanguages) {
      setLanguage(lang);
      expect(localizeServerText('Kicked Zephyr.')).toContain('Zephyr');
      expect(localizeServerText('Jailed Zephyr.')).toContain('Zephyr');
      expect(localizeServerText('Released Zephyr from jail.')).toContain('Zephyr');
      expect(localizeServerText('Now spectating Zephyr.')).toContain('Zephyr');
      expect(localizeServerText('Zephyr is no longer online; spectate ended.')).toContain('Zephyr');
    }
    setLanguage('en');
  });
});

// Concrete round-trips for the chat-moderation RULES (the strings the server emits at
// runtime after substituting the count). Pinned to es + de_DE so a RULE that stops
// matching, stops interpolating, or loses a dialect bites with an exact mismatch.
describe('chat-moderation strings round-trip through localizeServerText', () => {
  const cases: { input: string; es: string; de: string }[] = [
    {
      input: 'You are muted from chat for 5 more minutes.',
      es: 'Estás silenciado en el chat durante 5 minutos más.',
      de: 'Ihr seid noch 5 Minuten lang vom Chat stummgeschaltet.',
    },
    {
      input: 'You are muted from chat for 1 more minute.',
      es: 'Estás silenciado en el chat durante 1 minuto más.',
      de: 'Ihr seid noch 1 Minute lang vom Chat stummgeschaltet.',
    },
    {
      input: "That language isn't allowed here. You're muted for 5 minutes.",
      es: 'Ese lenguaje no está permitido aquí. Estás silenciado durante 5 minutos.',
      de: 'Diese Sprache ist hier nicht erlaubt. Ihr seid für 5 Minuten stummgeschaltet.',
    },
    {
      input: 'Chat is on cooldown for 5s.',
      es: 'El chat está en recarga durante 5s.',
      de: 'Chat hat noch 5s Abklingzeit.',
    },
  ];

  it('renders the exact localized form in es and de_DE', () => {
    for (const c of cases) {
      setLanguage('es');
      expect(localizeServerText(c.input), `es: ${c.input}`).toBe(c.es);
      setLanguage('de_DE');
      expect(localizeServerText(c.input), `de_DE: ${c.input}`).toBe(c.de);
    }
    setLanguage('en');
  });

  it('recognizes but does not alter the English source under en / en_CA', () => {
    for (const c of cases) {
      for (const lang of ['en', 'en_CA'] as const) {
        setLanguage(lang);
        expect(localizeServerText(c.input), `${lang}: ${c.input}`).toBe(c.input);
      }
    }
    setLanguage('en');
  });
});

// localizeServerDuration is module-private; exercise it through the filter-mute RULE
// whose build() calls it. These duration strings are exactly what server/game.ts's
// formatDuration emits ("1 minute" / "5 minutes" / "1 hour" / "3 days").
describe('localizeServerDuration maps formatDuration output (via the filter-mute RULE)', () => {
  const cases: { duration: string; es: string }[] = [
    { duration: '1 minute', es: '1 minuto' },
    { duration: '5 minutes', es: '5 minutos' },
    { duration: '1 hour', es: '1 hora' },
    { duration: '3 days', es: '3 días' },
  ];

  it('localizes each duration unit inside the filter-mute notice (es)', () => {
    setLanguage('es');
    for (const c of cases) {
      const input = `You are muted and can't chat for another ${c.duration}.`;
      expect(localizeServerText(input), `es duration ${c.duration}`).toBe(
        `Estás silenciado y no puedes chatear durante ${c.es} más.`,
      );
    }
    setLanguage('en');
  });
});

// The S3 emit scanner (tests/localization_fixes.test.ts) reads server/game.ts
// only, and the guild bank op coordinator emits its own player notices
// (host.sendPlayerNotice literals) from a sibling module, so those literals
// would drift from the matcher unguarded. Pin them here: every literal the
// coordinator emits must be recognized and must not stay English.
describe('guild bank op coordinator notices stay matchable', () => {
  const src = fs.readFileSync(
    path.resolve(process.cwd(), 'server/guild_bank_op_coordinator.ts'),
    'utf8',
  );
  const literals = [...src.matchAll(/sendPlayerNotice\(\s*'((?:[^'\\]|\\.)*)'/g)].map((m) => m[1]);

  it('finds the coordinator notices, the unsettled gate refusal included', () => {
    expect(literals).toContain(
      'The guild bank is still saving a recent change. Try again in a moment.',
    );
    expect(literals).toContain('The guild bank is closing. Try again in a moment.');
    expect(literals).toContain('You are busy. Try again in a moment.');
  });

  it('localizes every coordinator notice in every non-English locale', async () => {
    for (const lang of supportedLanguages) {
      await ensureLocaleLoaded(lang);
      setLanguage(lang);
      for (const text of literals) {
        const out = localizeServerText(text);
        expect(out, `${lang}: "${text}" should be recognized`).not.toBeNull();
        if (lang !== 'en' && lang !== 'en_CA') {
          expect(out, `${lang}: "${text}" should not stay English`).not.toBe(text);
        }
      }
    }
    setLanguage('en');
  });
});

describe('guild custom rank lines (docs/prd/guild-custom-ranks.md)', () => {
  it('splices a guild title verbatim and re-localizes an untitled Rank N', async () => {
    setLanguage('en');
    expect(localizeServerText('Bob is now [Veteran].')).toBe('Bob is now Veteran.');
    expect(localizeServerText('Bob is now [Rank 3].')).toBe('Bob is now Rank 3.');
    await ensureLocaleLoaded('es');
    setLanguage('es');
    expect(localizeServerText('Bob is now [Veteran].')).toBe('Bob ahora es Veteran.');
    expect(localizeServerText('Bob is already [Rank 2].')).toBe('Bob ya es Rango 2.');
    setLanguage('en');
  });

  it('never captures the sim lines that share the "is now / is already" shape', () => {
    setLanguage('en');
    // These belong to sim_i18n (it runs AFTER this matcher): a catch-all rank
    // rule here would swallow them, which is why custom titles are bracketed.
    for (const simLine of [
      'Your group listing is now full.',
      'Master Looter is now Bob.',
      'Your pet is already alive.',
      'The door is already open.',
    ]) {
      expect(localizeServerText(simLine), simLine).toBeNull();
    }
  });
});

// The GM tool notices (server/moderation_service.ts) are English on the wire and
// re-rendered client-side. Every one must be recognized, and staff-authored free
// text (announcements, watch notes) must pass through untouched even when it
// happens to look like another server message.
describe('GM tool strings round-trip through localizeServerText', () => {
  const lines = [
    'Usage: /visible on|off',
    'You are already visible.',
    'You are already invisible.',
    'You are now visible.',
    'You are now invisible. Players and creatures can no longer see or target you.',
    'Usage: /watch ["<name>" [note]]',
    'Usage: /unwatch "<name>"',
    "No character named 'Bob'.",
    'Added Bob to the watchlist.',
    'Removed Bob from the watchlist.',
    'Bob is not on the watchlist.',
    'The watchlist is empty.',
    'Watchlist (3):',
    'Watched: Bob',
    'Watched: Bob (gold seller)',
    '...and 4 more.',
    'Watchlist: Bob just logged in.',
    'Watchlist: Alt just logged in (watched as Bob).',
    'Watch note: Bob is not jailed.',
    'Usage: /announce <message>',
    '[Announcement] Fury: Bob is not jailed. Restart at 10:00.',
  ];

  it('recognizes every line and renders the English source exactly', () => {
    setLanguage('en');
    for (const line of lines) expect(localizeServerText(line), line).toBe(line);
  });

  it('keeps names and staff-authored text verbatim in every locale', () => {
    for (const lang of supportedLanguages) {
      setLanguage(lang);
      expect(
        localizeServerText('[Announcement] Fury: Bob is not jailed. Restart at 10:00.'),
      ).toContain('Bob is not jailed. Restart at 10:00.');
      expect(localizeServerText('Watch note: Bob is not jailed.')).toContain('Bob is not jailed.');
      expect(localizeServerText('Watchlist: Alt just logged in (watched as Bob).')).toContain(
        'Alt',
      );
      expect(localizeServerText('Watched: Bob (gold seller)')).toContain('gold seller');
    }
    setLanguage('en');
  });
});
