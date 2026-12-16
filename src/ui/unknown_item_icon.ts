// The item-icon fallback for an id this bundle cannot resolve (stale-client
// guard, R34: a client one deploy behind the server keeps rendering, never
// throws). Server-truth surfaces (trade offers, bag and bank contents, loot
// rolls) receive item ids minted by whatever content the SERVER runs, so every
// future item addition reaches old bundles as an id with no ItemDef. The icon
// itself never needs the def: iconDataUrl resolves an unknown item id to the
// procedural fallback recipe (UNKNOWN_RECIPE in icons.ts), so this helper only
// exists to keep call sites from dereferencing the missing def on the way there.
//
// The markup is byte-identical to the shared itemIcon painter (hud.ts) minus
// the def-derived quality class, so a fallback cell styles exactly like a real
// one. `quality` accepts a plain string because its one non-default source is
// the wire (a loot-roll event's server-sent quality), which a stale bundle
// must render even for a rung it has never heard of; an unranked class simply
// takes the default styling. Both interpolations are esc()'d per the repo's
// unconditional HTML-interpolation rule: today's values cannot carry a quote
// (the quality is a sim union member and iconDataUrl emits only manifest URLs
// for bundle-known ids or base64 data URLs), but this helper is exactly where
// a future caller would hand a wider wire string.
import { esc } from './esc';
import { iconDataUrl } from './icons';

// The src of last resort: a transparent pixel, for a host with no working 2d
// canvas (the procedural fallback icon is canvas-composited). The quality
// frame and count badge still render, so the cell stays visible; only the
// icon art goes blank. Real browsers always have a canvas; this is what keeps
// the "never a throw" contract true even where they do not (jsdom, a context
// lost to memory pressure).
export const BLANK_PIXEL =
  'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

/** The `<img>` for a KNOWN item def: the same markup and the same canvas
 *  swallow as the unknown arm below, because every guarded surface paints at
 *  least one known item, and without this a canvas-exhausted host threw on
 *  the known arm first and the fallback family's never-a-throw contract was
 *  unreachable in practice. `effectiveQuality` (Masterwrought phase 13) lets
 *  an instance-aware surface drive the q-<quality> class off the COPY (the
 *  tooltipEffectiveQuality read: a promoted legendary paints the orange rim
 *  its name and glow already claim); omitted, the def's own quality rules,
 *  byte for byte the old markup. The class rides itemIconImgHtml's rung
 *  guard, so a wire-borne rolled quality can never inject a second class
 *  token (the def union is bundle-local and always passes it unchanged). */
export function knownItemIconHtml(
  item: { id: string; quality?: string; iconId?: string },
  effectiveQuality?: string,
): string {
  const q = effectiveQuality ?? item.quality ?? 'common';
  let src = BLANK_PIXEL;
  try {
    src = iconDataUrl('item', item.iconId ?? item.id);
  } catch {
    // Canvas-less host: blank art, never a throw.
  }
  return itemIconImgHtml(src, q);
}

/** The `<img>` for an item id with no local ItemDef: the procedural fallback
 *  icon, quality-classed, never a throw. */
export function unknownItemIconHtml(itemId: string, quality: string = 'common'): string {
  let src = BLANK_PIXEL;
  try {
    src = iconDataUrl('item', itemId);
  } catch {
    // Canvas-less host: keep the blank pixel. The swallow is unconditional,
    // so a genuine icon-pipeline regression also degrades to blank art on
    // these surfaces rather than surfacing; the never-a-throw contract is
    // worth that trade here.
  }
  return itemIconImgHtml(src, quality);
}

/** The item-cell `<img>` for art that comes from OUTSIDE the item pipeline:
 *  a committed public file or an authored data URL the caller already resolved
 *  (The Reliquary paints mount reins, Armory skin thumbnails, deed crests, and
 *  profession marks this way). It must land in exactly this shape, because the
 *  `.item-icon` class is what every owned-cell grid sizes and what the missing
 *  state silhouettes; art emitted any other way blows out of its cell.
 *
 *  An optional fallback src rides a data attribute for a mounted consumer to
 *  arm; both sources are escaped here so that consumer never has to rebuild
 *  trusted markup. The quality rides a CLASS attribute: esc() stops quote
 *  breakout but not token injection (a space would append a second class).
 *  The rung is constrained to a lowercase-alpha charset; anything else paints common
 *  (an unranked lowercase rung passes and takes default styling). */
export function itemIconImgHtml(src: string, quality: string, fallbackSrc?: string): string {
  const rung = /^[a-z]+$/.test(quality) ? quality : 'common';
  const fallback = fallbackSrc === undefined ? '' : ` data-icon-fallback-src="${esc(fallbackSrc)}"`;
  return `<img class="item-icon q-${rung}" src="${esc(src)}"${fallback} alt="" draggable="false">`;
}
