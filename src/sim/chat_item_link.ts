// Exact-copy chat item links: the shared contract between the client that
// drafts a link and the sim that delivers it.
//
// A plain item link is a name-free token, `[[i:itemId]]`, that every reader
// renders from the static item table, so it can only ever show the BASE item.
// To link one specific copy (a legendary with its chosen name, an enchanted
// or socketed piece), the drafting client appends a short reference to the
// token, `[[i:itemId@xxxxxxxx]]`: the fingerprint of the copy's public link
// view (chatItemLinkRef below). The reference is a CLAIM, never data: the sim
// resolves it against the SENDER's own bags and worn gear when the line is
// sent (resolveChatItemLinks), and only a copy the sender really holds puts a
// payload on the chat event (`itemLinks`). Readers take per-copy data from
// that event field alone, so a typed or forged reference for a copy the
// sender does not hold resolves to nothing and renders as the base item: a
// fake legendary cannot be linked.
//
// The payload is a SNAPSHOT of the copy as it was when the line was sent, and
// it is the public link view only (chatLinkInstanceView): what the inspect
// window already shows other players, plus the per-copy bind state. Owner-only
// identity (guid, provenance), the owner's own lock and party-trade window,
// mid-track Perfecting ranks and charges never leave the sender.
//
// `src/sim`-pure: no DOM, no clock, no rng (tests/architecture.test.ts).

import { publicInstanceView } from './item_instance_transfer';
import type { EquipSlot, InvSlot, ItemInstancePayload } from './types';

/** The id charset of a chat link token (quest and item ids alike). The ONE
 *  place it is written down: the client parser and its encode guard build
 *  their expressions from it (src/ui/hud/quest/quest_link.ts). */
export const CHAT_LINK_ID_CLASS = 'A-Za-z0-9_';

/** Hex length of a copy reference. 32 bits: a reference only has to tell
 *  apart the copies ONE player holds, and a collision can only ever pick
 *  another copy of the sender's own. */
export const CHAT_ITEM_LINK_REF_LEN = 8;

/** The most exact-copy links one chat line carries. Further references in
 *  the same line still render, as the base item. Bounds the event payload. */
export const MAX_CHAT_ITEM_LINKS = 5;

/** The whole chat link token grammar: kind (q | i), id, optional copy ref.
 *  Groups: 1 kind, 2 id, 3 ref. Unanchored and flagless: callers compile it
 *  with the flags they need. */
export const CHAT_LINK_TOKEN_SOURCE = `\\[\\[([qi]):([${CHAT_LINK_ID_CLASS}]+)(?:@([0-9a-f]{${CHAT_ITEM_LINK_REF_LEN}}))?\\]\\]`;

const REF_RE = new RegExp(`^[0-9a-f]{${CHAT_ITEM_LINK_REF_LEN}}$`);

/** One resolved exact-copy link, as it rides a chat event. */
export interface ChatItemLink {
  itemId: string;
  ref: string;
  instance: ItemInstancePayload;
}

/** The `boundTo` every bound copy carries in a link view: the tooltip states
 *  only that a copy is bound, never to whom. */
export const CHAT_LINK_BOUND_SENTINEL = 0;

/** The part of a copy a chat link shows to other players: the inspect
 *  allowlist (publicInstanceView: signer, enchant, rolled stats and quality,
 *  legendary name, Perfected, loot quality, Rift rank and gems) plus whether
 *  this copy is bound or binds on trade, which its tooltip states. Null when
 *  nothing per-copy is left to show, so a plain copy links as a plain token. */
export function chatLinkInstanceView(
  instance: ItemInstancePayload | undefined,
): ItemInstancePayload | null {
  if (!instance || typeof instance !== 'object') return null;
  const view = publicInstanceView(instance);
  // Only THAT the copy is bound is public; whose entity id it bound to stays
  // private, as on the inspect wire, so every bound copy shows one sentinel.
  if (typeof instance.boundTo === 'number') view.boundTo = CHAT_LINK_BOUND_SENTINEL;
  if (instance.bindOnTrade === true) view.bindOnTrade = true;
  return Object.keys(view).length > 0 ? view : null;
}

/** JSON with object keys sorted at every depth, so the same view always
 *  hashes the same whatever order its fields were written in. */
function stableJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(',')}]`;
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    const parts: string[] = [];
    for (const key of Object.keys(record).sort()) {
      if (record[key] === undefined) continue;
      parts.push(`${JSON.stringify(key)}:${stableJson(record[key])}`);
    }
    return `{${parts.join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}

/** FNV-1a, 32 bits, over UTF-16 code units: identical on every host. */
function fnv1a(text: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(CHAT_ITEM_LINK_REF_LEN, '0');
}

/** The reference a drafting client appends to link this exact copy, or null
 *  when the copy has no per-copy data to show (link it as a plain token). */
export function chatItemLinkRef(itemId: string, instance?: ItemInstancePayload): string | null {
  const view = chatLinkInstanceView(instance);
  return view ? fnv1a(`${itemId}\u0000${stableJson(view)}`) : null;
}

/** A copy the sender holds, as the resolver reads it. */
export interface ChatLinkCopy {
  itemId: string;
  instance?: ItemInstancePayload;
}

/** Every copy a player could link: bag stacks first, then worn gear. */
export function playerChatLinkCopies(player: {
  inventory: readonly InvSlot[];
  equipment: Partial<Record<EquipSlot, string>>;
  equipmentInstance: Partial<Record<EquipSlot, ItemInstancePayload>>;
}): ChatLinkCopy[] {
  const copies: ChatLinkCopy[] = [];
  for (const slot of player.inventory) {
    if (slot.instance) copies.push({ itemId: slot.itemId, instance: slot.instance });
  }
  for (const [slot, itemId] of Object.entries(player.equipment) as [EquipSlot, string][]) {
    const instance = player.equipmentInstance[slot];
    if (itemId && instance) copies.push({ itemId, instance });
  }
  return copies;
}

/** Resolve the copy references in `text` against the copies the sender holds.
 *  Each distinct (item, ref) pair resolves once, in order of appearance, up to
 *  MAX_CHAT_ITEM_LINKS; a reference no held copy matches is left unresolved.
 *  The fingerprints are hashed lazily, so a line with no references costs one
 *  regex scan. */
export function resolveChatItemLinks(text: string, copies: Iterable<ChatLinkCopy>): ChatItemLink[] {
  const wanted: { itemId: string; ref: string }[] = [];
  const seen = new Set<string>();
  const tokenRe = new RegExp(CHAT_LINK_TOKEN_SOURCE, 'g');
  for (let m = tokenRe.exec(text); m; m = tokenRe.exec(text)) {
    if (m[1] !== 'i' || !m[3]) continue;
    const key = `${m[2]}@${m[3]}`;
    if (seen.has(key)) continue;
    seen.add(key);
    wanted.push({ itemId: m[2], ref: m[3] });
    if (wanted.length >= MAX_CHAT_ITEM_LINKS) break;
  }
  if (wanted.length === 0) return [];
  const byKey = new Map<string, ItemInstancePayload>();
  for (const copy of copies) {
    if (!wanted.some((w) => w.itemId === copy.itemId)) continue;
    const ref = chatItemLinkRef(copy.itemId, copy.instance);
    if (ref === null) continue;
    const key = `${copy.itemId}@${ref}`;
    if (!seen.has(key) || byKey.has(key)) continue;
    const view = chatLinkInstanceView(copy.instance);
    if (view) byKey.set(key, view);
  }
  const links: ChatItemLink[] = [];
  for (const w of wanted) {
    const instance = byKey.get(`${w.itemId}@${w.ref}`);
    if (instance) links.push({ itemId: w.itemId, ref: w.ref, instance });
  }
  return links;
}

/** The link a reader should show for one token, or undefined for the base
 *  item. Re-checks the shape it is handed (a reader treats the event field as
 *  wire input) and re-projects the payload through the link view, so nothing
 *  outside that allowlist can reach a tooltip through a chat line. */
export function chatItemLinkFor(
  links: unknown,
  itemId: string,
  ref: string | undefined,
): ItemInstancePayload | undefined {
  if (!ref || !REF_RE.test(ref) || !Array.isArray(links)) return undefined;
  for (const link of links.slice(0, MAX_CHAT_ITEM_LINKS)) {
    if (!link || typeof link !== 'object') continue;
    const candidate = link as Partial<ChatItemLink>;
    if (candidate.itemId !== itemId || candidate.ref !== ref) continue;
    return chatLinkInstanceView(candidate.instance) ?? undefined;
  }
  return undefined;
}

const LEADING_TOKEN_RE = new RegExp(`^${CHAT_LINK_TOKEN_SOURCE}`);

/** Cut `text` to at most `max` characters without leaving half a link token
 *  at the end: a cut token would reach every reader as literal source text. */
export function clampChatText(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const open = cut.lastIndexOf('[[');
  if (open < 0 || cut.indexOf(']]', open) >= 0) return cut;
  // Only a real link token the cut would split moves the cut back; a stray
  // "[[" the player typed keeps the plain character cut.
  return LEADING_TOKEN_RE.test(text.slice(open)) ? cut.slice(0, open).trimEnd() : cut;
}

/** Keep only the links whose token still appears in `text`: a resolver that
 *  ran on the unclamped line must not attach a copy whose token the clamp
 *  then dropped. */
export function chatItemLinksInText(links: readonly ChatItemLink[], text: string): ChatItemLink[] {
  return links.filter((l) => text.includes(`[[i:${l.itemId}@${l.ref}]]`));
}
