// /dev tournament: open or close a Master Baiter Invitational heat by hand for a
// playtest or a capture (ALLOW_DEV_COMMANDS only: reached through the
// ctx.devCommands gate like every /dev branch). It moves only the dev override;
// the host calendar keeps feeding underneath and `auto` hands control back.
//
//   /dev tournament              what is running and why
//   /dev tournament on [minutes] open a practice heat (default 60 minutes)
//   /dev tournament off          force every heat closed
//   /dev tournament auto         follow the host calendar again
//   /dev tournament basket       put a Catch Basket in your bags
//   /dev tournament rodskin <id|off>  wear a rod skin unbought (a look check only;
//                                the server's account choice restamps it at the next join)
//
// A practice heat's weekend id is 'dev', which no server ever pays out.

import { CATCH_BASKET_ITEM_ID, isRodSkinId, ROD_SKIN_IDS } from '../content/fishing_tournament';
import type { SimContext } from '../sim_context';

export const DEV_TOURNAMENT_WEEKEND_ID = 'dev';

export function handleFishingTournamentDevChat(ctx: SimContext, raw: string, pid: number): boolean {
  const m = /^\/dev\s+tournament(?:\s+(\S+))?(?:\s+(\S+))?\s*$/i.exec(raw);
  if (!m) return false;
  const verb = (m[1] ?? '').toLowerCase();
  const log = (text: string) => ctx.emit({ type: 'log', text, pid });
  const state = ctx.fishingSchools.tournament;
  if (verb === '') {
    const heat = state.heat;
    const source = state.devOverride !== undefined ? 'the dev override' : 'the host calendar';
    log(
      heat
        ? `[dev] Tournament heat ${heat.heatId} runs (from ${source}), ${Math.max(0, Math.ceil((heat.endsAtTick - ctx.tickCount) / 20))} s left, ${state.entries.size} entrants.`
        : `[dev] No tournament heat runs (from ${source}).`,
    );
    return true;
  }
  if (verb === 'on') {
    const minutes = Math.min(240, Math.max(1, Number(m[2] ?? 60) || 60));
    state.devOverride = {
      heatId: `dev-${ctx.tickCount}`,
      weekendId: DEV_TOURNAMENT_WEEKEND_ID,
      index: 0,
      endsInSec: Math.round(minutes * 60),
    };
    log(`[dev] Practice tournament heat opens for ${minutes} min at the next sweep.`);
    return true;
  }
  if (verb === 'off') {
    state.devOverride = null;
    log('[dev] Tournament forced closed.');
    return true;
  }
  if (verb === 'auto') {
    state.devOverride = undefined;
    log('[dev] Tournament follows the host calendar again.');
    return true;
  }
  if (verb === 'basket') {
    ctx.addItem(CATCH_BASKET_ITEM_ID, 1, pid);
    return true;
  }
  if (verb === 'rodskin') {
    const e = ctx.entities.get(pid);
    const id = (m[2] ?? '').toLowerCase();
    if (e?.kind !== 'player' || (id !== 'off' && !isRodSkinId(id))) {
      ctx.error(pid, `[dev] Usage: /dev tournament rodskin <${ROD_SKIN_IDS.join('|')}|off>.`);
      return true;
    }
    if (id === 'off') delete e.rodSkinId;
    else e.rodSkinId = id;
    log(`[dev] Rod skin: ${id}.`);
    return true;
  }
  ctx.error(pid, '[dev] Usage: /dev tournament [on [minutes]|off|auto|basket|rodskin <id|off>].');
  return true;
}
