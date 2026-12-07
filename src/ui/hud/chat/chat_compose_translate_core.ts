// Pure decisions for translating what the player WRITES before it is sent (the
// composer side of chat translation; chat_compose_translate.ts paints it). Reading
// other players' lines is chat_translate_control.ts. Both go through the same
// realm translator and quotas.
//
// Only the message part of a line is translated. A channel or whisper command in
// front of it ("/p ", "/w Thrainn ") is kept byte for byte, so the translated line
// still goes where the player aimed it; any other slash command, and the "!"
// community commands, carry no message and are never sent to the translator.

/** The part of a composer line to keep as typed, and the message to translate. */
export interface ComposerParts {
  prefix: string;
  body: string;
}

// Slash commands whose remaining text is a chat message (src/sim/social/chat.ts
// and the server's guild/officer intercepts): say, yell, party, battleground,
// guild (both spellings), officer, general (and its "/1" shortcut), world, lfg,
// raid, the whisper reply, and the /me emote.
const MESSAGE_COMMAND_RE =
  /^(\/(?:s|say|y|yell|p|party|bg|g|gu|guild|o|officer|general|1|world|lfg|ra|raid|r|reply|me|emote|e)\s+)(\S[\s\S]*)$/i;
// A whisper names its recipient first; the name is kept, not translated.
const WHISPER_COMMAND_RE = /^(\/(?:w|whisper|t|tell)\s+\S+\s+)(\S[\s\S]*)$/i;

/**
 * Split a composer line into the part to keep and the message to translate, or
 * null when there is no message (empty, a "!" command, or a slash command that
 * is not a chat message, like /who or /join world).
 */
export function splitComposerLine(raw: string): ComposerParts | null {
  const text = raw.trim();
  if (!text || text.startsWith('!')) return null;
  if (!text.startsWith('/')) return { prefix: '', body: text };
  const match = WHISPER_COMMAND_RE.exec(text) ?? MESSAGE_COMMAND_RE.exec(text);
  if (!match) return null;
  return { prefix: match[1], body: match[2] };
}

// An item or quest link the player dropped into the composer shows as its name in
// square brackets ("[Cord of the Thunzharr]") and becomes a link token only at send
// time, by an exact text match on that name. A translation that alters the name
// would quietly send plain text instead of the link.
const BRACKETED_RE = /\[[^[\]\n]+\]/g;

/** Whether every bracketed name in the original survived the translation unchanged. */
export function keepsBracketedNames(original: string, translation: string): boolean {
  for (const name of original.match(BRACKETED_RE) ?? []) {
    if (!translation.includes(name)) return false;
  }
  return true;
}

/**
 * The short tag the composer shows for a target language: the language code in
 * capitals ("EN", "PT", "TR"), with the region only where two interface locales
 * share a language ("ES-ES" next to "ES", "ZH-TW" next to "ZH-CN").
 */
export function targetTag(target: string, all: readonly string[]): string {
  const language = target.split('_')[0];
  const siblings = all.filter((code) => code.split('_')[0] === language);
  return (siblings.length > 1 ? target.replace('_', '-') : language).toUpperCase();
}

/** The composer's default target: English, the realm's common language. */
export const DEFAULT_COMPOSE_TARGET = 'en';

/** Read a stored target, falling back to the default for anything unknown. */
export function parseComposeTarget(stored: string | null, all: readonly string[]): string {
  return stored && all.includes(stored) ? stored : DEFAULT_COMPOSE_TARGET;
}
