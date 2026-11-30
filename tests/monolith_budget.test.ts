import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// The line-count RATCHET for the repo's known monolith files. Module-first is the
// doctrine (root CLAUDE.md, Modularity): new logic lands as its own sibling module
// behind an existing seam, and the coordinator files below must never GROW. Between
// v0.30.0 and v0.36.0 every sanctioned coordinator grew anyway and several new
// monoliths formed, so the doctrine gets a deterministic gate: each named file has a
// ceiling a little above its size when this gate landed. Exceeding the ceiling fails
// the suite.
//
// How to respond to a failure here:
// - The fix is EXTRACTION, not raising the ceiling: move the new logic into a sibling
//   module behind the file's seam (listed per row below; recipe in the
//   extract-and-test skill, .claude/skills/extract-and-test/) and import it.
// - After a real extraction shrinks a file, LOWER its ceiling to the new size plus a
//   small margin in the same change; the ratchet only works if it tightens.
// - Raising a ceiling is a maintainer decision: do it only when a change genuinely
//   cannot land behind a seam, keep the raise small, and justify it in the PR body.
// - WHEN A RELEASE SYNC PUSHES A ZERO-SLACK ROW OVER, which is a different case and
//   the one this branch will meet most often (added 2026-08-21 by the Phase 11d QA
//   fix-round review). Most rows sit at zero slack, and a long-lived
//   feature branch keeps merging release/**, so a routine upstream change can grow a
//   file this branch does not own and land red on the sync. Do NOT extract upstream's
//   code to buy the lines back, and do not raise the ceiling silently: re-pin at the
//   exact merged count with a comment naming the sync, the release tip, and the
//   parent pins, exactly as the hud.ts row does for its two syncs. That keeps the
//   ratchet honest (the pin still equals the file) while recording that the growth
//   was inherited rather than authored. If the growth is large enough that the merged
//   file is materially worse, that is a maintainer conversation, not a quiet re-pin.
// - A missing file usually means it was split or renamed: update or remove its row in
//   the same change so the gate tracks the real tree.
//
// Data-as-code is exempt by design (src/sim/content/, the i18n catalogs and matcher
// DICTs, generated artifacts): those tables are correctly large. This gate names only
// LOGIC files.

const repoRoot = fileURLToPath(new URL('..', import.meta.url));

interface MonolithRow {
  file: string;
  ceiling: number;
  seam: string;
}

// Ceilings set 2026-08-10 at roughly current size + 200 lines of headroom.
const MONOLITHS: MonolithRow[] = [
  {
    // The Exchange window, ratcheted at its exact size with ZERO headroom the
    // moment it became the largest unpinned UI module (2201 -> 2623 lines
    // across the polish pass: markup, copy and six small private helpers, none
    // of it added to a coordinator). It is its own module, so the prime
    // directive was never broken, but nothing stopped it growing either. The
    // next line added here fails, and the fix is a sibling module behind the
    // window's own seam (a pure view-core plus this thin consumer, the
    // unit_portrait recipe), never a raise.
    // Re-pinned DOWN from 2623 in the same change that set it: the status
    // chrome (spinner, loading line, error line, the exact end time a countdown
    // cell carries) moved to src/ui/woc_market_chrome.ts, which is the seam
    // named below. The ratchet only works if it tightens after an extraction.
    // Down 2621 -> 2618 when the browse control row followed the chrome out
    // (the 15 sign-off round: sort leads the row), paying for the price
    // cells' token-equivalence tooltips with room to spare.
    // Down 2618 -> 2614 when the recent-sales list and the empty-sell caption
    // followed (wocSalesHistoryHtml / wocSellEmptyHtml), paying for the
    // resolved bond disclosures and the select-scroll command.
    // Down 2614 -> 2612 at the Exchange UX round: the banners, the foot, the
    // bid disclosures well and the buy-now face followed the chrome out
    // (wocMarketBannersHtml / wocMarketFootHtml / wocBidDisclosuresHtml /
    // wocBuyNowHtml), paying for the collapsed Bid terms toggle and the
    // banner's connect shortcut. This also cleared the 36 lines the file had
    // drifted over its own ceiling before this round.
    // Down 2612 -> 2438 at the second Exchange UX round: the whole My
    // Activities tab moved verbatim to src/ui/woc_market_activity_html.ts and
    // the quote face to the chrome (wocQuoteFaceHtml), paying for the Browse
    // filters, the seller click-through pane, and the hot-path review's
    // poll-skip and click-dedupe guards, with room to spare.
    // Up 2438 -> 2487 at the third round (a maintainer-requested feature
    // pair): the category/subcategory filter axes and the seller pane's
    // profile line, whose markup all landed in the chrome builders; the
    // window carries only state, handler arms and passthroughs. Exact
    // count, zero headroom; the sell-tab combobox block is the next
    // standing extraction candidate.
    // Held at 2487 for the Solana wallet card (the Claudium card above the
    // Browse filters): the card's markup landed in the chrome builder, and
    // the window's gated wallet fan-out arm was paid for by moving the quote
    // countdown key's arithmetic to the view core (wocQuoteCountdownSig).
    // Exact count, zero headroom.
    file: 'src/ui/woc_market_window.ts',
    // Down 2487 -> 2475 at the desktop-signing round: the WocMarketHooks
    // contract moved to src/ui/woc_market_hooks.ts (wiring, window, and the
    // trade arm all consume it), paying for the signer-reference plumbing.
    // Held at 2475 through the Browse scroll/filter fix: the scroll-keeper
    // keying moved to the view core (WocMarketScrollKeys and friends) and the
    // dropdown-hold heuristic landed as its own module
    // (src/ui/native_select_hold.ts), together paying exactly for the hold
    // wiring, the wallet re-arm, and the scroll-after-focus ordering. The
    // review round (the hold's lazy first-render attach, the no-rung scroll
    // carve-out) fits inside the same count. Exact count, zero slack.
    // Down 2475 -> 2419 at the Sales History tab: the browse detail pane
    // (detailPaneHtml/bidFormHtml/confirmFieldsHtml) moved to
    // src/ui/woc_market_detail_html.ts (the activity-html precedent), and the
    // new tab's own table markup lives in src/ui/woc_market_sales_html.ts, so
    // the fourth tab's window glue landed under the old ceiling (net of the
    // v0.43.0 sync merge, which trimmed overlapping browse markup). Exact
    // count, zero slack.
    // LOWERED for permanent loot quality: item-cell markup moved into
    // woc_market_chrome.ts, keeping tooltip registration in the window.
    ceiling: 2414,
    seam: 'a pure view-core module beside it (src/ui/woc_market_view.ts) that this window renders from',
  },
  {
    // Deliberately ZERO headroom (the woc marketplace baseline ratchet): the
    // next line added here fails, and the fix is extraction behind the seam,
    // never a raise. A raise stays a maintainer decision, per the header.
    // Re-pinned down from 19338 after the error-text matcher moved out to
    // src/ui/error_text_i18n_core.ts, then from 19190 after the craft-deny
    // message table moved to src/ui/hud/professions/crafting_deny_core.ts (the v0.37.0 sync
    // merge had pushed the file over), keeping the zero-headroom posture.
    // Re-pinned from 19177 after the v0.38.0 sync merge: the release's map
    // overhaul extracted marker interaction out of the coordinator, so the
    // merged file landed SMALLER and the ratchet follows it down.
    // Re-pinned DOWN from 18472 by the aura watchlist change: standing the
    // feature up inline would have added 14 lines here, so the controller
    // build and the Options > Auras projection both moved out to
    // src/ui/aura_overlay_wiring.ts. The coordinator ends 9 lines SMALLER
    // than it started, and the pin follows it down. Extract, then lower.
    file: 'src/ui/hud.ts',
    // Lowered from 19600 at the Phase 07 review round (craft-denial key
    // ternary out to craft_denial_line_view), then from 19500 at the Phase 07
    // QA release sync: the v0.37.0 chat-quota wiring pushed the merged union
    // 3 lines over, so the display-name resolver family moved out to
    // entity_display_core (the ratchet: extract, then lower).
    // Upstream meanwhile extracted the ability description prose (the
    // placeholder values, the over-time string and the talent-conditional
    // field choice) into src/ui/ability_description.ts and re-pinned its own
    // row at the exact count through the desktop-client-update, castle, and
    // moved-base v0.39 wrapper merges (ending at its own zero-slack 19387).
    // Re-pinned for the merge of release/v0.40.0 into this branch: both
    // parents' deletions land together (the release's extractions plus the
    // branch SUNDER_ARMOR_PCT_PER_STACK import the release's extraction
    // orphaned), so the merged file shrank below both prior pins (19337).
    // Re-pinned again when release/v0.40.0 moved (the controller cross-hotbar
    // and cast-fallback work): upstream raised its own row to a zero-slack
    // 19490 for thin-consumer wiring to the extracted src/ui/hud/cross_hotbar/
    // domain (a maintainer decision recorded on that side), while the branch's
    // entity_display_core extraction still holds, so the merged union lands
    // between the two parent pins. Exact merged count per this row's
    // zero-slack rule: any further growth reds again.
    // LOWERED at the farming absorb (masterwrought Phase 11d, decision 4 as
    // amended 2026-08-20): both packets' independent extractions STACK, so
    // the merged file lands under all three parent pins (ours 19445,
    // farming 19186 measured against its own smaller file, and the
    // release's 19487, itself lowered by the makeReliquaryTrackerInput
    // extraction this branch absorbed at the Phase 11d sync). No raise, so
    // the Phase 14 payback target of 19445-or-lower (ruling 11d-U6-PAYBACK)
    // is already met at this pin; Phase 14 may not grow the file back, and
    // the professions-module migration counts for nothing toward any future
    // target (a file move relocates zero lines). Exact merged count, zero
    // slack: any further growth reds again.
    // LOWERED again 19248 -> 19235 at the Phase 11d QA release sync (release
    // tip 35a6481825, prior synced tip f50b30de29): the stale-focus Space fix
    // (PR #3506) extracted the tracker drops and the panel key-guard loop into
    // src/ui/chrome_focus_wiring.ts, lowering the release's own row 19487 ->
    // 19476, and this branch takes the same extraction. The merged fall is 13,
    // two lines deeper than the release's own 11, because the branch's guarded
    // panel list carried two roots the release never had (#harvest-journal-window
    // and #plant-sheet-window, from the Phase 11b farming absorb); they moved
    // into CHROME_GUARDED_PANELS with the rest rather than being dropped. No
    // raise. Exact merged count, zero slack: any further growth reds again.
    //
    // UPSTREAM'S OWN HALF of this span, kept so the merge drops neither parent's
    // record. The touch UI rework lowered the release's row five times by
    // extraction and twice more in its review round, ending at a zero-slack
    // 19031:
    // LOWERED 19490 -> 19386 by the touch radial ring: buildMobileActionRing's
    // whole body (the markup lookup, the slot-element minting, the attack /
    // slot / page-toggle wiring and both view constructions) moved behind the
    // action_bar seam into hud/action_bar/mobile_action_ring_controller.ts, and
    // Hud kept only the page state, the callback bag and the per-frame paint.
    // The ratchet's own rule: an extraction lowers the ceiling in the same
    // change. Exact count, zero slack.
    // LOWERED 19386 -> 19263 by the touch consumables seat: buildMobileConsumableBar
    // and useConsumableSlot (the markup lookup, the slot-element minting, the
    // toggle/slot wiring, the tooltip binding and the view construction) moved
    // behind the action_bar seam into hud/action_bar/consumable_seat_controller.ts,
    // and Hud kept only the item-use callback and one per-frame paint. Same rule
    // as the ring above: an extraction lowers the ceiling in the same change.
    // Exact count, zero slack.
    // LOWERED 19263 -> 19078 by the touch bar editor: the mobile long-press
    // rearrange (the MobileHotbarDrag type, the field, clearMobileHotbarDrag,
    // bindMobileActionDrag, bindMobileRingDrag and the two point-to-slot hit
    // tests) is DELETED, and the overlay that replaces it lives in
    // hud/action_bar/bar_editor/. Hud kept only the window construction, its two
    // mutation callbacks and the public opener, so the file lands 185 lines
    // below its old pin even after the wiring. Exact count, zero slack.
    // LOWERED 19078 -> 19076 by the bar editor's Clear control: the desktop
    // slot's two shift-clear listeners moved behind action_bar_clear.ts's own
    // bindShiftClear, and the editor's three mutation callbacks now share ONE
    // tooltip hide inside the window, which pays for the new clearSlot callback
    // with two lines to spare. Exact count, zero slack.
    // LOWERED 19076 -> 19052 by the touch stance radial: renderStanceBar's whole
    // body (the row's markup, its per-button tooltip and click wiring, and the
    // signature latch) moved behind a new hud/stance seam, and Hud kept the
    // one-line frame call plus the callback bag the module is built with. The
    // ratchet's own rule: an extraction lowers the ceiling in the same change.
    // Upstream lowered the SAME pin twice on its own arm: the Reliquary-tracker
    // input construction moved into makeReliquaryTrackerInput
    // (reliquary_tracker_view.ts), and the stale-focus Space fix (PR #3506)
    // moved the chrome focus wiring (the tracker drops plus the panel key-guard
    // loop) into src/ui/chrome_focus_wiring.ts, leaving hud.ts a one-line
    // consumer (wireChromeFocus($)). The pin below is the MERGED reality of both
    // arms of extraction. Exact count, zero slack: any further growth reds again.
    // LOWERED 19038 -> 19032 by the touch review fixes: the action-bar tooltip's
    // in-bags sub-line moved into hud/action_bar/item_bags_line_core.ts, which
    // the consumables row's restored item tooltip shares, and paid for its own
    // two callback lines with nine to spare. Exact count, zero slack.
    // LOWERED 19032 -> 19031: the bar editor's swapSlots/clearSlot callbacks now
    // share placeAbility's spellbook-refresh through one commitHotbarActions
    // helper, fixing a stale assign toggle when a bound spell is cleared or
    // swapped with the spellbook open behind the editor. Exact count, zero slack.
    // RE-PINNED 19235 -> 18792 at the Phase 11i QA release sync (release tip
    // 14ab2e8630, prior synced release parent 50462dda83). BOTH parent pins for
    // the record: ours 19235 against a 19235 file, the release 19031 against a
    // 19031 file, and the base 19476 both descend from. The union composes
    // exactly: 19476 - 241 (ours) - 445 (theirs) = 18790, plus 2 for the one
    // conflict resolved by hand in hud.ts itself (the consumables block, where
    // the release's extracted buildMobileConsumableSeat is taken and this
    // branch's factual comment correction, elixirs AND scrolls, is carried onto
    // it, rewrapping one comment line into two and restoring the blank line
    // between methods). Measured at 18792. Both parents' extractions STACK, so
    // the merged file lands under both pins and the ratchet TIGHTENS rather than
    // inheriting slack: the release's own 19031 is NOT taken, since it sits 239
    // lines above the merged file. Exact merged count, zero slack: any further
    // growth reds again.
    // RE-PINNED at the Phase 11k QA release sync (the FOURTEENTH sync,
    // release/v0.40.0 b39b16022e to efb1220e85): the merged file lands
    // UNDER both parent pins (ours 18792, the release's 18694) because both
    // parents' extractions land together and the two deleted the same ability
    // tooltip helpers, so the ratchet follows it down. Exact merged count, zero
    // MEASURED AGAIN AT THE 11k QA FIX ROUND and lowered by three: the number
    // above was taken mid-resolution, and the conflict work then removed the
    // twin display-name import block and the merge's own unused
    // window_stack_state_core import. A row whose comment says zero slack and
    // whose pin sits above the file is the defect this packet's sim.ts row
    // already named, so it is re-measured rather than left green.
    // UPSTREAM'S OWN HALF over the release/v0.41.0 span, kept so the merge drops
    // neither parent's record:
    // Lowered after extracting the ability description prose (the placeholder
    // values, the over-time string and the talent-conditional field choice) into
    // src/ui/ability_description.ts (the ratchet's own rule: an extraction lowers
    // the ceiling, never raises it).
    // Raised 19420 -> 19432 (+12) for the desktop-client-update packet, a
    // maintainer decision prepared for PR review: the branch's additions are
    // thin-consumer wiring to extracted modules (presentation_gate,
    // instance_music) riding on top of upstream's near-zero-slack re-pins, so
    // no clean branch-owned extraction exists. Exact merged count: any
    // further growth reds again.
    // Re-pinned 19432 -> 19433: the release/v0.38.0 merge into this branch
    // grew hud.ts by one line at HEAD without updating the row, so the gate
    // arrived red. Same exact-count, zero-slack intent as above.
    // Raised 19433 -> 19442 (+9) for the login preview-prewarm trim: thin-consumer
    // wiring (a `looksModular` read plus three flag args to the pure
    // buildPostEntryPreviewPrewarmUnits) that has no clean branch-owned
    // extraction, landing on upstream's zero-slack re-pin. Maintainer decision,
    // exact merged count: any further growth reds again.
    // Re-pinned 19433 -> 19488 when the castle branch merged main: the castle
    // additions are thin-consumer wiring to extracted modules (the two
    // LastKeepMapPainter declarations and the two walk-in map branches on the
    // clearMapHitState pattern), riding on main's zero-slack pin. Exact merged
    // count: any further growth reds again.
    // Re-pinned to the integration merge of the latest v0.40.0 (the touch UI
    // rework); exact merged count.
    // Re-pinned for the tutorial mobile-coach fixes that followed that merge
    // (SCOPED_POPUP_IDS + the greeting-close window-state resync); exact count.
    // Re-pinned to the exact merged count of the v0.40.0 sync merge that
    // brings in the OSSBrain v0.40 batch: the merged file lands below both
    // parent pins, so the ratchet follows it down. Exact count, zero slack.
    // Plus 1 for the board-note soft mask: the ONE line is the leaderboard
    // deps' maskPlayerText wiring onto the existing maskChat. Exact count.
    // Re-pinned for the signpost guild board window: the construction bag,
    // the openGuildBoard seam, the noticeboard-event arm, and the close and
    // relocalize wiring (the window itself lives in
    // src/ui/hud/guild_board/). Then down one at the controller-tutorial
    // merge. Exact count, zero slack.
    // RE-PINNED at the merge of release/v0.41.0 (tip ff2837da1f) into
    // feature/masterwrought (base 9a89e3483e). BOTH parent pins for the record: ours
    // 18480, the release 18488. Set to the exact merged count measured on the
    // merged working tree (wc -l < src/ui/hud.ts), neither parent's literal. Exact
    // merged count, zero slack: any further growth reds again.
    // LOWERED 18274 -> 18263 at Masterwrought phase 12 (2026-08-26): the
    // unbindResult arm's reason-to-key ternary chain moved into the total
    // UNBIND_DENY_KEY record in src/ui/hud/vendor/unbind_view.ts (the
    // unbind_perfecting deny joined the vocabulary there, never here). Exact
    // count, zero slack.
    // RE-PINNED at the merge of release/v0.41.0 (tip b02da096dd) into
    // feature/masterwrought. BOTH parent pins for the record: ours 18263, the
    // release 18488. The release side's wallet-card fan-out and refresh hook
    // (+2) land against its own comment shrink (-2), so the merged file
    // measures the same 18263 (wc -l < src/ui/hud.ts). Exact merged count,
    // zero slack.
    // Masterwrought phase 13 landed NET ZERO at 18263: the celebration text
    // moved out to craft_celebration_text_view.ts while the two legendary
    // event cases and their imports moved in.
    // LOWERED 18263 -> 18245 at the phase 13 review round: the item-comparison
    // card (itemCompareBlock plus its per-slot body) moved into the
    // item_compare_view.ts pure core so the compare card's worn-instance
    // threading is unit-testable, and Hud keeps a thin consumer; the round's
    // own additions (the log plainText opt-out, the celebration playCue
    // consumption, the compare-card wiring) land inside that extraction.
    // LOWERED 18245 -> 18242 at the Masterwrought Phase 13 QA (2026-08-27):
    // the masterwork and tier-up toast lines' color moved into the
    // craft_celebration_text_view bundle (craftToastLogLines: the pure core
    // decides the color, the hud case cannot recolor a shared moment), and
    // the itemIcon dep widened in place. Exact count, zero slack.
    // LOWERED 18242 -> 18230 at Masterwrought phase 14 (2026-08-28): the
    // whole Hud.inputDialog body moved out to src/ui/input_controller.ts (Hud
    // keeps a thin delegator lending the confirm-trap slot and the pending
    // no-choice cancel through a deps bag), which pays for the phase's own
    // wiring (the PerfectingWindow construction, its closeAll case,
    // relocalize arm, error-toast forward, open/togglePerfecting, and the
    // crafting deps' onOpenPerfecting line) plus the 7 lines the
    // hud/professions migration commit had landed over the pin. Exact count,
    // LOWERED 18230 -> 18220 in the same phase: the sunder completion cue's
    // log arm landed as predicates in the registered pure cores instead of
    // inline dispatch code (isSunderCompletionLog in
    // profession_event_lines_core.ts; the chat-bubble decision and the
    // Nythraxis vision line set moved verbatim to log_event_route.ts
    // chatBubbleKind), so the case 'log' body shrank while gaining the cue.
    // LOWERED 18220 -> 18217 wiring the same phase's cap-visibility and
    // catalyst-readout arms: the masterwrought tooltip block collapsed onto
    // masterwrought_cap_view.ts masterwroughtTooltipLines (which also brings
    // the at-cap line), paying for the denial params thread
    // (craftDenyMessage's retryAfterSeconds pass-through). Exact count, zero
    // slack.
    // Release arm, carried for the record: raised to 19002 at the PR #3284
    // v0.41.0 sync merge (the interface-unlock live hooks: dimension-mode
    // mover wiring, the edit-preview painter closure, the player-frame bar
    // lock), after that PR's review-round extraction moved the frames-menu
    // toggle/select tables, the reset-key table, and the party-sample roster
    // builder to the pure core interface_unlock_menu_core.ts.
    // RE-PINNED at the merge of release/v0.41.0 (tip 8592df3866) into
    // feature/masterwrought (base cb10309ba6). BOTH parent pins for the
    // record: ours 18217, the release 19002. Set to the exact merged count
    // measured on the merged working tree (wc -l < src/ui/hud.ts), neither
    // parent's literal. Exact merged count, zero slack: any further growth
    // reds again.
    // UPSTREAM'S OWN HALF over the remainder of the v0.41.0 span, kept so the
    // merge drops neither parent's record (the release row rode the
    // bank-storage branch; its full ledger lives in git on that arm):
    // Re-pinned at the fifth release/v0.41.0 sync (release tip ddc8988185,
    // the gamepad empower-hold batch). The release arm lowered its own pin
    // by 2 when the charge state and the XHB slot lookup moved to
    // src/ui/empower_hold_core.ts; the bank-storage arm stays its +3 store
    // and vault chrome. Exact count, zero slack.
    // Re-pinned at the sixth release/v0.41.0 sync, now on the PR 3676 arm: the
    // ground-aim branch had down-ratcheted its own row via the quickAimPoint
    // and reticle-sync-closure extractions (one under the empower-hold base),
    // and the release arm carries the bank-storage +3 above. Exact count,
    // RE-PINNED at the merge of release/v0.41.0 (tip e19d832b47) into
    // feature/masterwrought (base d3f8bae369). BOTH parent pins for the
    // record: ours 18731, the release 19002. The release arm nets zero lines
    // on this file over the span (its adds land against equal sheds), so the
    // merged file measures exactly ours' pin (wc -l < src/ui/hud.ts). Exact
    // THE RELEASE PARENT'S OWN HALF over the v0.41.0 span (tip 3e801dc925),
    // kept so the merge drops neither parent's record:
    // and the release arm carries the bank-storage +3 above. Measured on the
    // merged tree, never reconciled by arithmetic. Exact count, zero slack.
    // the Ignivar raid consolidation paid its callout/yell additions by moving the pure entity display-label resolver family to entity_display_labels.ts; exact count.
    // (Since the eighth-sync trim that module keeps only combatAbilityName and
    // parseSimMoney; the family's live homes are the branch's
    // entity_display_core.ts, entity_display_name.ts and
    // ability_tooltip_lines.ts, which won every consumer at the merge.)
    // Re-pinned to the exact count of the ignivar-raid-complete base merge
    // into the Phase B branch: the base's fork landed its own extractions
    // while this branch's healPower seam, sigil-shop progression views, and
    // biome import strip lowered the file; the merge lands both arms and the
    // ratchet pins the merged reality. Exact count, zero slack.
    // Plus 2 for the item-affix tooltip wiring: the import and one composed
    // call into item_affix_tooltip.ts (the Spell Power / Healing Power lines
    // themselves live in that sibling, gather_tool_tooltip pattern). Exact
    // count, zero slack; maintainer-review item.
    // RE-PINNED at the merge of release/v0.41.0 (tip 3e801dc925, the Ignivar
    // raid span, 294 commits) into feature/masterwrought (base e19d832b47).
    // BOTH parent pins for the record: ours 18731, the release 18863. Measured on
    // the merged tree, never reconciled by arithmetic. Exact merged count,
    // zero slack: any further growth reds again.
    // LOWERED 18731 -> 18718 at Masterwrought Phase 18 (2026-08-31, the hud.ts
    // frontend unit): the toolEffectResult reason ternary moved into
    // src/ui/hud/professions/tool_effect_result_view.ts, the tooltip
    // placement math into src/ui/tooltip_clamp_core.ts (gaining the bottom
    // clamp, the height cap and the mousemove left floor), and the
    // battleground finish-line colour record into src/ui/hud_tones.ts, which
    // also names every former inline hex literal (125 of them) by role.
    // Those pay for the unit's own wiring: the Perfecting and Harvest Journal
    // rail tiles (click + keycap rows), the commission board's focus pair, and
    // the three tone imports. Exact count, zero slack.
    // LOWERED AGAIN 18718 -> 18711 at the same phase's frontend review round,
    // which is a net -11 from the review unit plus a +4 that is not its own.
    // THE REVIEW UNIT'S -11, both findings paying for themselves and then some:
    // the entity_display re-point folded three import statements into one
    // against entity_display_core.ts and deleted the two re-export shims
    // (entity_display_name.ts, entity_display_labels.ts), which the row above
    // still names as live homes: they are gone, and this file's import surface
    // was the last thing keeping them. The mob-tooltip cap fix took the corner
    // placement math and its four margin constants into
    // src/ui/tooltip_clamp_core.ts as mobTooltipCornerPlacement, so the two
    // paint paths now share one core and the mob path writes the same height
    // cap the cursor path does (it never wrote one, so it painted under
    // whatever cap the last cursor tooltip left on the shared box).
    // THE +4 IS THE CONCURRENT masterwrought-quality wiring landing in the same
    // phase: masterwroughtTooltipLines gained its tooltipEffectiveQuality
    // argument, which wrapped one call onto five lines. Recorded rather than
    // folded in, so the next measure knows which half moved. Measured on the
    // working tree (wc -l < src/ui/hud.ts), never reconciled by arithmetic.
    // LOWERED 18711 -> 18686 at Phase 18 (U-FE-HUD, 2026-08-31), and it had to
    // be: the row carried ZERO slack while the phase added two arms here, the
    // farming press affordance (+13) and the flair line's language key. The
    // extraction that paid for both is src/ui/target_flair_line_view.ts, which
    // took the WHOLE of updateTargetDiscordLine's decision surface (is there
    // anything to show, has anything changed, what markup) out of the
    // coordinator and left it the element handling. That is the seam this row
    // names, and it was also the fix's enabler: the stale-locale bug was in the
    // signature, and a signature buried in a 60-line method inside an 18k-line
    // file had no unit that could drive it across two locales. It has one now
    // (tests/target_flair_line_view.test.ts). Net -25 after the two arms, with
    // four import statements going with the move. Measured with
    // wc -l < src/ui/hud.ts after biome. Exact count, zero slack.
    // Re-pinned to the exact merged count of the OSSBrain v0.41.0 base
    // merge: both parents had already ratcheted for their own work, so
    // the composite is the honest size. Exact count, zero slack.
    // RESOLVED for the merge of dca7476e0e (PR #3917,
    // feature/v042-class-rebalance) into this branch (merge-base 7bc787780f,
    // base ceiling 18851). Our own arm had re-pinned to 18716 across the
    // release/v0.42.0 sync (compass-strip and rest-indicator painter
    // extractions, the commission-order feedback move, and the
    // professions-merge-crucible integration). The incoming arm lowered its
    // own copy to 18723 via the on-bar key-binding mode extraction
    // (action_bar_bind_controller.ts / action_bar_bind_banner.ts) and the
    // Nythraxis-redo sync trim. Neither parent pin fits the resolved tree:
    // `wc -l < src/ui/hud.ts` on the reconciled file measures 18577, below
    // both arms, so the ceiling follows it down. Exact merged count, zero
    // The aura-tracks release sync (186dd8fe7f) composes its system-text
    // extraction with the OSSBrain long-press and tooltip modules. The
    // measured combined count is below both parent pins (18574 / 18489).
    // Re-measured at the release/v0.43.0 sync: the review-fix batches
    // and the release's own extractions both landed; wc -l on the merged tree.
    // LOWERED 18352 -> 18350 in the review-fix round: the prompt countdown bar
    // moved to createPromptTimeoutBar in src/ui/prompt_dialog.ts alongside the
    // PROMPT_TIMEOUT_MS the sheet's --prompt-timeout-dur mirrors.
    // Re-measured at the second release/v0.43.0 sync of the account-wide Book
    // of Deeds / Reliquary change: the release's interface-redesign merge and
    // this branch's charSheetRefreshSigFor extraction compose to 18343 by
    // wc -l, below both parent pins (18455 / 18350). Exact count, zero slack.
    // Re-measured at the release/v0.43.0 sync of the aura Watched Spells
    // change: the branch had already moved the overlay wiring out to
    // src/ui/aura_overlay_wiring.ts (its own arm re-pinned 18472 -> 18463), and
    // the release's extractions compose with it to 18334 by wc -l on the
    // merged tree, below both parent pins (18463 / 18343). Exact count, zero slack.
    // Re-measured while reconciling the latest v0.43.0 base: the release-side
    // screenshot and HUD extractions compose with aura overlay wiring and the
    // account-wide Book of Deeds / Reliquary work to 18309 by wc -l on the
    // merged tree. Exact count, zero slack.
    // LOWERED 18309 -> 18284 by the composed player portraits change: the
    // "which body does this player's frame show" rule moved out to
    // src/ui/player_portrait_core.ts, so the three frame draws and the
    // portrait update listener each became one call. Exact count, zero slack.
    // Re-measured at the release/v0.44.0 sync of that change (the release's
    // frame-rate-limit wiring plus the per-call portrait lookups compose to
    // 18291 by wc -l on the merged tree, still under the 18309 the branch
    // started from). Exact count, zero slack.
    // LOWERED 18291 -> 18289 at the PR 4100 review round: the Inspect look now
    // travels as an openInspect parameter (no InspectEntity cast dep), and
    // the target-of-target key reads targetPortraitKey. Exact count, zero slack.
    // LOWERED 18289 -> 18286 at the trade quantity prompt sync: the merge queue
    // measured that branch at 18291 against this pin, so its tradeOfferHeadroom
    // wrapper folded into the bags binding (the trade-open gate plus the pure
    // core read on one dependency line). Exact count, zero slack.
    // LOWERED 18286 -> 18276 at the release/v0.44.0 sync of the Pale Keeper
    // revive change: the Keeper dialog copy moved out to
    // src/ui/keeper_revive_dialog_core.ts and the ghost prompt lost its
    // per-frame healer-range scan (the Keeper is talked to). wc -l on the
    // LOWERED 18276 -> 18263 with the character-select raid lockouts: the
    // lockout-id -> raid-name rule moved out of raidLockoutPanelView into
    // src/ui/raid_lockout_format.ts (raidLockoutDisplayName) so the roster
    // and the minimap badge name a lockout identically. Exact count, zero slack.
    // LOWERED 18263 -> 18253 at the permanent loot quality (PR 4054) sync
    // on top of the character-select lockouts landing: the item tooltip column
    // composition moved to item_combat_tooltip_view.ts and the loot receipt
    // body decision to loot_quality_receipt.ts (the loot arm keeps its one
    // guarded log() call through a thin lootReceiptBody adapter), composed
    // with the trade quantity prompt fold (18263 - 10). wc -l on the merged
    // tree. Exact count, zero slack.
    // LOWERED 18253 -> 18235 at the Warrior presentation (PR 4139) base sync:
    // the heal audio policy (potion cue, HoT silence, the Frenzied
    // Regeneration exemption) moved out of the heal2 arm into
    // combat_sfx.healAudioPlan (18253 - 18). wc -l on the merged tree. Exact
    // RE-MEASURED at the release/v0.44.0 base merge into
    // integration/world-quests-v0440: the branch's own extractions (map zone
    // focus, faction tier celebration, noticeboard dispatch; ours 18286
    // against the base 18309) compose with the release chain above.
    // wc -l on the merged tree. Exact count, zero slack.
    // Then the usable trinkets (PR 4173): the action-bar drag payload moved to
    // hotbar.ts, paying for the trinket tooltip, slot-state and fortune-notice
    // wiring (ours 18231 against the base 18235). wc -l on the merged tree.
    // Re-pinned at the second release/v0.44.0 base merge into
    // integration/world-quests-v0440 (World PvP, King of the Hill, the Cooldown
    // Manager and the release's later extractions compose with the branch's):
    // exact count measured on the MERGED working tree (wc -l after biome),
    // never reconciled by arithmetic. Zero slack.
    // Re-pinned at the third release/v0.44.0 base merge into
    // integration/world-quests-v0440 (the 2026-09-26 release batch's
    // extractions compose with the branch's): exact count measured on the
    // MERGED working tree (wc -l after biome), never reconciled by arithmetic.
    // Zero slack.
    // Re-pinned at the fourth release/v0.44.0 base merge into
    // integration/world-quests-v0440 (the Eastbrook ferry, PR 4225, composes
    // with the branch's): exact count measured on the MERGED working tree
    // (wc -l after biome), never reconciled by arithmetic. Zero slack.
    // RE-PINNED at the 2026-09-28 release/v0.44.0 merge into feature/buried-hoards
    // (Reuben's call): both parent pins for the record, the release 18081 and the
    // branch 18235; the two sides' additions compose to 18093 by wc -l on the merged
    // tree (after biome). Exact count, zero slack.
    // RE-PINNED at the release/v0.45.0 sync into the character branch (2026-10-02): both
    // parent pins for the record, the release 18093 and the branch 18201 (shared
    // turntable subject orchestration moved to preview_subject.ts); wc -l on the merged
    // LOWERED 18059 -> 18054 with the NPC face portraits: the "what does a
    // non-player frame show" rule (authored face, committed mob art or crest)
    // moved out of drawNonPlayerPortrait into src/ui/nonplayer_portrait_core.ts,
    // paying for the listener arm that repaints a landed face. Exact count,
    // LOWERED to 18083 by the Sunken Bastion fifth pass: the chat line templates
    // (chat_template_keys.ts) and the emote wheel defaults (emote_wheel_defaults.ts)
    // moved out, buying the Iron Cage escape prompt's composition (hud/dungeon).
    // LOWERED to 18082 when Ossick's chain alert joined it: both prompts now
    // compose behind one DungeonPrompts member and one frame call (hud/dungeon).
    // LOWERED 18073 -> 18069 by the Drowned Temple encounter pass: the log
    // line's raw-English cues (the Cheat Death and Sundering sounds, now with
    // the Moonbridge banner) moved into log_event_route.ts logEventCue.
    // v0.45.0 integration: 18025 on the merged tree (wc -l); the lower of the two
    // parent pins (18054 and PR 4352's 18069) stands.
    // LOWERED 18043 -> 18038: the promo card's advert list (Armory, membership,
    // Refer a Friend) and its locale copy live in store_promo_card.ts storePromoSlides.
    // wc -l, exact count.
    // LOWERED to 18043 at the v0.45.0 integration merge of #4479's head that moved
    // Deepglass and the Tidehold city out of the Studio import: the integration pin
    // 18054 minus that removal. Exact merged count (wc -l), zero slack.
    // LOWERED 18093 -> 18089 at the release/v0.45.0 merge into feature/mirefen-tavern:
    // the tavern's rest badge read (rest_indicator.ts restStateOf) pays for the tavern's wiring.
    // wc -l on the merged tree. Exact count.
    // Combined guild extractions and integration changes, measured with wc -l.
    // v0.45.2 recovery: reuse the Warfare confirmation formatter for gold,
    // Honor and companions. Measured after recovery integration, zero slack.
    // Main ce21c7a66f5 sync: parent pins 18043 (Halloween) and 17733 (main).
    // Exact combined count; the three seasonal wiring lines are preserved.
    // LOWERED 17736 -> 17726: the spell ground aim's construction moved to
    // hud/action_bar/hud_player_ground_aim.ts, paying for the world markers'
    // seam (hud/world_markers/), with the slack banked.
    // LOWERED 17726 -> 17709: the raid target icon picker moved to
    // hud/raid_target_menu.ts, paying for the ally marks' menu rows and the
    // party / target-of-target frame wiring.
    // LOWERED 17709 -> 17704 by the party pings: four dead imports went, paying
    // for the hud/pings/ field, its import and its fast-band tick.
    // LOWERED 17704 -> 17671: the target cast bar's element refs, options and
    // reused paint input moved to target_cast_bar.ts with the boss ability icon.
    ceiling: 17671,
    seam: 'pure view core + thin painter on PainterHost (src/ui/CLAUDE.md)',
  },
  {
    // The Esc options window: joined the ratchet at the keyboard-overview /
    // import-export round (review request on PR #3926) so the next feature
    // there lands as a sibling module the window composes, not another
    // inline sub-panel. Exact count at the time of joining.
    // Re-pinned at the second v0.42.0 release-base reconcile after the
    // release-side import/export panel composed with the batch settings rows.
    // Measured with wc -l on the merged tree. Exact count, zero headroom.
    file: 'src/ui/options_window.ts',
    // LOWERED 2955 -> 2840 on the redesign review: the Interface panel's three
    // bespoke rows (the chat timestamp pair, the chat-window reset, the Unlock
    // Interface action) moved to src/ui/options_interface_rows.ts. Exact count,
    // zero slack.
    // LOWERED 2840 -> 2831 when the main menu's button list (and the Unlock
    // Interface entry that joined it) moved to
    // src/ui/options_main_menu_controller.ts; the window keeps only the
    // routing and the touch gate. Exact count, zero slack.
    // LOWERED 2831 -> 2830 when the placeholder resolver the choice status line
    // and the notes both carried moved to src/ui/options_text_values.ts (the
    // Frame Rate Limit row and its numeric status line arrived in the same
    // change). Exact count, zero slack.
    // LOWERED 2830 -> 2821 when the bug report's server-message ladder moved
    // to src/ui/bug_report_error_text.ts. System Report adds nothing here: it
    // is a section of the Performance panel module
    // (src/ui/host_diag_section_controller.ts over the pure
    // src/ui/host_diag_view.ts), not a sub-view of this window. Exact count,
    // zero slack.
    // LOWERED 2830 -> 2829 by extracting shared frame settings and reset-key scope.
    // LOWERED 2829 -> 2827 by extracting menu placement into OptionsWindowLayout.

    // Release/v0.44.0 sync at ee8883fa4f: compose parent pins 2827 / 2821.
    // Exact merged line count, preserving both extraction sets.
    // LOWERED 2818 -> 2813 when Options > Cooldown Manager and the Overlays
    // sub-view landed: the Auras render method and its placement/teardown lines
    // moved out with them to src/ui/options_overlay_panels.ts. Measured with
    // wc -l on the tree merged with release/v0.44.0. Exact count, zero slack.
    // Lowered when Deepglass and the Tidehold city left the Studio merge for
    // their own PR (v0.45.0); wc -l on the tree. Exact count, zero slack.
    ceiling: 2807,
    seam: 'a pure view model (src/ui/options_view.ts) painted with the shared settings_controls.ts builders; sub-panels as sibling modules',
  },
  {
    file: 'src/render/renderer.ts',
    // Lowered after extracting the fire-light adopter, the budget pass, the
    // stranded-light reparent and the registry prune into
    // src/render/fire_light_registry.ts (the ratchet's own rule: an extraction
    // lowers the ceiling, never raises it).
    // Lowered again after extracting the secondary-context preview warming
    // policy into src/render/preview_prewarm_lane.ts. Earlier steps down: the
    // per-status manifest rollup to summarizePrewarmManifest
    // (prewarm_compile_lifecycle.ts, beside the interface it fills) and the
    // resume-lane bookkeeping to prewarm_resume_ledger_core.ts.
    // Raised for the desktop-client-update packet (thin-consumer wiring to the
    // extracted modules: frame_present, dpr_watch, static_matrix, shadow cadence
    // hookup), then lowered by that branch's rig_visibility_freeze.ts extraction.
    // Merging release/v0.38.0 again: upstream lowered its own pin twice more
    // (zone_prewarm_templates_core.ts, the buildFormVisual fold), and the merged
    // file lands between the two pins, so the ceiling is the exact merged count
    // per the ratchet's rule: any further growth reds again.
    // Lowered again after extracting the delve interior build-cache scheduling
    // (the position-keyed rebuild/retire decision plus the async build loop)
    // into src/render/delve_interior_tracker.ts.
    // Extracted the shadow-depth material factory into
    // src/render/prewarm_depth_material.ts so the self-spirit prewarm could add
    // Renderer.warmSelfSpirit + the per-frame observe without growing the file.
    // Merging the delve tracker and prewarm work plus the release-owned
    // weapon-skin identity repair leaves renderer.ts at the exact count below;
    // any further growth reds again.
    // Raised +38 for the vfx.mount-programs manifest entry (#2571: mounts had
    // ZERO prewarm coverage, so the first sighting of any mount could freeze a
    // live frame, worse on hardware without KHR_parallel_shader_compile where
    // the runtime fallback gate is a no-op). The rig-building logic itself was
    // extracted to src/render/mount_prewarm.ts; this was the coordinator's
    // unavoidable thin-wiring cost (the manifest entry, its group bookkeeping,
    // and cleanup/hide registration).
    // Raised a further +34 (13792 -> 13826) in review response: the group-
    // staging/scene-bookkeeping logic that first cut left inline here (and
    // that inline copy is what hid the bug, an `Object3D.add` reparent that
    // silently detached every staged rig from its group) moved into
    // mount_prewarm.ts's stageMountPrewarmVisual too, but run() also grew
    // real synchronous-desktop-path work plus an honest progress() (the
    // entry's run() was previously a no-op that still reported 'completed'),
    // and resumeUnits now links the shadow-depth program half it was missing.
    // What remains is the manifest entry itself, the shared
    // mountPrewarmGroup/mountPrewarmWarmed variables, and cleanup/hide
    // registration: exactly the seam this ratchet exists to bound, not grow
    // unchecked.
    // Merging PR #3447 onto the corrected PR #3446 v0.39 wrapper leaves the
    // renderer below this bound; any further growth reds again.
    // Lowered again by the castle branch's interior_light_rig.ts extraction;
    // after merging main the merged file lands below both prior pins, so the
    // ceiling is the exact merged count.
    // Merging approved PRs #3425 and #3447 into the moved-base v0.39 wrapper
    // keeps the delve tracker and mount prewarm extractions while preserving
    // the wrapper's later renderer wiring, so the ceiling is the exact
    // resolved count.
    // PR #3468 changes the shadow-depth prewarm material contract, but this
    // wrapper's combined renderer remains at the same resolved count.
    // Lowered again on the integration branch, which combines three extractions
    // out of the renderer: the shadow-depth prewarm material factory
    // (src/render/prewarm_depth_material.ts, PR #3468), the character-visual
    // pool take/store halves (src/render/characters/pooled_visual_lifecycle.ts,
    // PR #3473) and the material texture-slot walk
    // (src/render/material_texture_slots.ts, the streamed-decor reveal gate).
    // The merged file lands below all three branches' own pins, so the ceiling
    // is the exact merged count per the ratchet's rule: any growth reds again.
    // Lowered again by the foliage reveal-gate wiring, which paid for its four
    // lines by extracting the millisecond rollup into
    // src/render/frame_ms_stats_core.ts (net -15).
    // Lowered again by the GPU-preparation admission wiring, which paid for its
    // lines by extracting the perfStats return-type literal and the renderer's
    // frame/phase stat shapes into src/render/renderer_perf_stats.ts, so the
    // report's contract is nameable instead of inline (net -32).
    // The compile-gate stand-in wiring paid for itself in place: the form/base
    // visibility fan-out moved to src/render/entity_gate_stand_in_core.ts, which
    // covers the lines the shapeshift and base-swap stand-ins added (net 0).
    // Lowered again by the piecewise reveal-gate wiring, which paid for its
    // soft-deadline binding by extracting the shared reveal compile host
    // (link, shadow arm, touch tail, learned soft deadline) into
    // src/render/reveal_compile_host.ts (net -15).
    // Lowered again by the prewarm slot generalization: the landmark and
    // weather manifest entries became createPrewarmGroupSlot bindings and the
    // impact-site prewarm clone moved to its own subsystem module,
    // buildImpactSitePrewarmGroup in src/render/impact_site.ts (net -2).
    // Lowered again by the GPU-preparation pacing fixes: three dead type
    // imports went, and moving the budget's frame boundary into the sync
    // prologue traded a five-line rationale in the governor for the one that
    // now sits beside the queue's own noteFrame (net -3).
    // Lowered again by the live-program telemetry, which paid for its arm by
    // extracting the renderer's info.programs readouts into
    // src/render/live_program_watch.ts; the per-draw bracket lives in
    // frame_present.ts, where the draw is (net -5).
    // Lowered again when the watch moved onto the injected present host: the
    // host's placeholder fields went with it (net -1 with the zero-env
    // prefilter size comment).
    // Lowered again by the production-named coverage fixes, which paid their
    // wiring by moving the empty phase-ms fixtures into
    // renderer_frame_telemetry_core.ts and canvasDataUrlAsync into
    // canvas_data_url.ts (net -26); the post-effect prewarm lane was then
    // removed after the bench (its entry never ran inside the boot budget and
    // resumed live), keeping the extraction (net -24).
    // The touch tail's readiness threading (the gate result down to
    // src/render/linked_program_readiness.ts) paid for itself in place: the
    // single-use compilePriorityFor wrapper folded into the one gate that
    // called it, the core it delegated to being its whole body (net 0).
    // Lowered again by the build-ledger instrumentation, which paid for its
    // producers (timed view and zone feature builds, the arrival mark, the
    // hitch sample's two new fields) by moving the zone prepare report and its
    // stat shapes into src/render/zone_prepare_stats.ts and the hitch scratch
    // factory into scene_census_core.ts (net -1).
    // Lowered again by the composed-look pieces hold (the live candidate path
    // consults characters/look_pieces.ts), which paid for its wiring by moving
    // the zero foliage readout into renderer_frame_telemetry_core.ts beside
    // the other zero fixtures and the created-view type sampler into
    // view_candidate_pool_core.ts (net -16).
    // Lowered again by the gc hitch cause, whose heap read (heap_sample.ts)
    // paid for its import and sample line by folding the key-light follow
    // beside it onto its single statement (net -1).
    // Lowered again by the deferred-decal stand-in (the live candidate path
    // builds the body without its face decals and attaches them on the
    // pieces' arrival), which paid for its wiring by moving the mobile
    // opening render scale into dynamic_resolution_core.ts (net -1).
    // Lowered again by the compile gate's piece cut (one queue unit per
    // material group of the target, compile_gate_pieces.ts): the enumeration
    // and the per-piece work live in that module, and the gate's rationale
    // comment was rewritten to the design that ships (net -10).
    // Lowered again by the hitch sample alignment (hitch_frame_align_core.ts:
    // the start-of-sync reading and the aligned end-of-sync sample), which
    // paid for its wiring by extracting the perfStats last-frame deep copy
    // into src/render/renderer_frame_stats_snapshot.ts (net -21).
    // Lowered again by the compile gate's variant settle
    // (program_variant_settle.ts, the third piece arm both gates bind), which
    // paid for its wiring by moving the open-air fog predicate beside the
    // FogSceneState it classifies (interior_light_rig.ts isOpenAirFogState),
    // landing with the shadow arm's every-mesh twin swap in the same change
    // (net -3).
    // Lowered again when the world gates' touch tail moved behind
    // linked_program_touch_lane.ts runWorldGateTouchLane (no walk mark, the
    // unproven walk recorded as a touch-unproven event) (net -2).
    // The upstream/main merge landed upstream's own growth (the mount-program
    // prewarm entry, the delve tracker extraction) on top of this branch's
    // extractions, so the pin is the exact merged count, still lower than
    // upstream main's own (13744), and any growth reds again.
    // RECORDED RAISE at the farming absorb (masterwrought Phase 11d,
    // decision 4 as amended 2026-08-20): the merge of
    // origin/feature/farming-plan composes farming's 30 lines of
    // farm-visual wiring (its own deviation (an) raise, confirmed thin
    // wiring at the correct seam by the 11b frontend reviewer) into ours'
    // smaller file, a two-packet union where neither side's extractions
    // cover the other side's additions. Both parent pins for the record:
    // ours 13546, farming 13774 (base 13744), so this is +30 against ours
    // and a FALL of 198 against farming's own row; 13546 + (13774 - 13744)
    // composes to the exact merged count. Payback: Phase 16 (the packet's
    // polish phase), scoped to the merge-attributable growth only.
    //
    // The release side of that same history, kept because it is the reason
    // this row moves again below. Upstream RAISED 13546 -> 13548 (+2) on the
    // streamed-prewarm branch, and stated it as a raise: it extracts the
    // compile SUBMIT LOOP with its deadline rule and never-drop contract
    // (runPrewarmCompileSubmission, src/render/prewarm_compile_submission_core.ts,
    // beside the per-unit submit that module already owned) and the weapon-skin
    // resume unit PLAN (weaponVfxPrewarmUnits, src/render/weapon_vfx_prewarm.ts,
    // beside the stage whose failure boundary shares its unit ids), and those
    // two extractions still do not quite cover what it adds. That history
    // matters because it is the failure mode this ratchet exists to catch: an
    // earlier revision of that branch reported a NET REDUCTION while deleting
    // 41 lines of load-bearing comments, 11 blank lines and folding three `let`
    // declarations into one comma statement. Every comment was restored before
    // it landed, so upstream's +2 is what its extractions alone earn.
    // RE-PINNED 13576 -> 13578 at the Phase 11e QA release sync (release tip
    // fd705304ee, PR #3531's shader-memory probes; prior synced release parent
    // 2df374a074), under the MONOLITHS header rule for a release sync that
    // pushes a zero-slack row over. BOTH parent pins for the record: ours
    // 13576 against a 13576 file, the release 13548 against a 13548 file, and
    // the base 13546 both descend from. The union composes exactly, which is
    // why this is a re-pin and not a judgement call: 13546 + 30 (ours, the
    // farm-visual wiring) + 2 (theirs, the submit-loop residue) = 13578, and
    // the merged file measures 13578. INHERITED growth, not authored here: the
    // branch added nothing to renderer.ts in this sync. Per that rule upstream's
    // code is NOT extracted to buy the two lines back and the ceiling is NOT
    // raised for headroom.
    // UPSTREAM'S OWN HISTORY over the same span, kept because this row's value
    // is the record of who grew it and why, and the merge must not drop either
    // parent's half. The release re-pinned 13548 -> 13563 (+15) when the
    // fast-loading-screen-variety branch merged release/v0.40.0 (its rebase
    // onto the release had already paid this row's zero-slack pin once, at
    // 13561 over the pre-streamed-prewarm base): thin-consumer wiring to
    // extracted seams, the onCharacterAssetReady subscription plus its handler,
    // which only enqueues a re-apply for views whose weapon skin GLB just
    // landed, with the substance in src/render/characters/assets.ts (the ready
    // registry) and src/render/characters/visual.ts (refreshWeaponSkin). Then
    // 13563 -> 13573 (+10) for that branch's review-fix round: the nearby-view
    // floor on the shared prewarm budget (the decision lives in
    // src/render/prewarm_policy.ts portalPrewarmViewBudget and
    // nearbyPrewarmViewBudget; the renderer carries the two call sites and the
    // rationale comment) and the weapon-skin early-out in onCharacterAssetReady
    // (the predicate lives in src/render/characters/assets.ts).
    // RE-PINNED AGAIN 13578 -> 13603 at the Phase 11f release sync (release tip
    // 098372138a, PR #3232's fast loading screens; prior synced release parent
    // fd705304ee), the FIFTH sync and the fourth consecutive one to touch this
    // file. BOTH parent pins for the record: ours 13578 against a 13578 file,
    // the release 13573 against a 13573 file, and the base 13548 both descend
    // from. The union composes exactly, so this is a re-pin and not a
    // judgement call: 13548 + 30 (ours) + 25 (theirs) = 13603, and the merged
    // file measures 13603. PREDICTED at 13603 before the merge ran and observed
    // at 13603. INHERITED growth on both sides: the branch added nothing to
    // renderer.ts in this sync either. Upstream's code is NOT extracted to buy
    // the lines back and the ceiling is NOT raised for headroom. Exact merged
    // count, zero slack: any further growth reds again.
    // RE-PINNED AGAIN 13603 -> 13614 at the Phase 11g QA release sync (release
    // tip 3e49dc11b3, PR #3566's rift long-session perf work; prior synced
    // release parent 098372138a), the SIXTH sync and the fifth consecutive one
    // to touch this file. BOTH parent pins for the record: ours 13603 against a
    // 13603 file, the release 13584 against a 13584 file, and the base 13573
    // both descend from. The union composes exactly, so this is a re-pin and
    // not a judgement call: 13573 + 30 (ours) + 11 (theirs) = 13614, and the
    // merged file measures 13614. INHERITED growth on both sides again: Phase
    // 11g is a content-table phase and added nothing to renderer.ts. Upstream's
    // code is NOT extracted to buy the lines back and the ceiling is NOT raised
    // for headroom. Exact merged count, zero slack: any further growth reds
    // again.
    // UPSTREAM'S OWN HISTORY over this span, kept so the merge drops neither
    // parent's half. The release re-pinned 13548 -> 13551 when its rift
    // long-session perf branch merged this base (both parents grew the file
    // independently: the base's interior resource registry wiring, that
    // branch's object-view material disposal, sparkle tags and rift build-key
    // cooldown, all thin consumers of extracted modules), then +8 in its own
    // review round when the rift build-failure cooldown swapped an untracked
    // setTimeout (a handle that outlives teardown and can fire into a recycled
    // renderer) for a timestamp gate, the gate logic living in
    // src/render/build_retry_gate.ts and the renderer keeping only the
    // coordinator's thin wiring. It then re-pinned to the exact count of its
    // own merged file at 13584.
    // RE-PINNED AGAIN 13614 -> 13571 at the Phase 11h release sync (release tip
    // 50462dda83, PR #3582's entry-admission perf work; prior synced release
    // parent 3e49dc11b3), the SEVENTH sync and the sixth consecutive one to
    // touch this file. IT LOWERS, which is the first time this row has moved
    // DOWN at a sync, and the ratchet takes the lower number without argument.
    // BOTH parent pins for the record: ours 13614 against a 13614 file, the
    // release 13541 against a 13541 file, and the base 13584 both descend from.
    // The union composes exactly, so this is a re-pin and not a judgement call:
    // 13584 + 30 (ours) - 43 (theirs) = 13571, and the merged file measures
    // 13571. PREDICTED at 13571 before the merge ran and observed at 13571.
    // Phase 11h is a content-table phase and added nothing to renderer.ts.
    // Exact merged count, zero slack: any further growth reds again.
    // parent's half, and it is why the number fell: entry-detail admission
    // moved the settle step ahead of compile and texture collection while
    // deleting the old reveal-time arm; the initial-scene texture collection
    // and shared admission cursor were extracted into
    // src/render/initial_scene_texture_admission.ts; the compile-root
    // collection, near-first ordering and program-content dedupe were extracted
    // into src/render/initial_scene_compile_units.ts; the release's rift
    // lifecycle wiring landed on top of that; and its review hardening restored
    // the measured residency rationale at its live call site and added only
    // thin wiring for rebuild reveal-gate installation, entry-barrier cleanup
    // and observed display pacing, with the policy and timer ownership left in
    // sibling modules. The release re-pinned to its own exact 13541.
    // LOWERED 13571 -> 13569 at the 11l QA's sixteenth sync
    // (release/v0.40.0 efb1220e85 -> 9a89e3483e, merge 7553c795): the
    // release's far-LOD repair (ec5e9e9afa, 13549 -> 13539, under the
    // release's own ceiling of 13541) had already
    // landed through the sync that merged efb1220e85 (57b1a09d43, the 11k
    // QA's), whose re-measure covered the hud/sim/main/game/online/db rows
    // but not this one, so the branch parent carried two lines of unbanked
    // slack under a zero-slack comment; the merge audit measured the merged
    // file at 13569 (base 13539 + 30 ours). Exact merged count, zero slack:
    // UPSTREAM'S OWN HALF over the release/v0.41.0 span, kept so the merge drops
    // neither parent's record:
    // Re-pinned to the integration merge of the latest v0.40.0 (the touch UI
    // rework); exact merged count.
    // RE-PINNED at the merge of release/v0.41.0 (tip ff2837da1f) into
    // feature/masterwrought (base 9a89e3483e). BOTH parent pins for the record: ours
    // 13569, the release 13329. Set to the exact merged count measured on the
    // merged working tree (wc -l < src/render/renderer.ts), neither parent's
    // literal. Exact
    // merged count, zero slack: any further growth reds again.
    // UPSTREAM'S OWN HALF over the remainder of the v0.41.0 span, kept so the
    // merge drops neither parent's record:
    // +1 for the entry horizon's scenery cull far at the live frame (one local
    // the four reveal-gated painters share); the prewarm frame inlines it.
    // Re-pinned at the v0.41.0 sync merge: the release arm's battleground
    // compile-gate wiring (net +1 after its comment rewording) lands beside
    // the branch's +1 above, so the merged file is 13331. Exact merged count,
    // zero headroom.
    // Re-pinned again after PR 3670 (bank storage) merged: its arm carried the
    // exact release-side count 13328 (it never touches renderer.ts), while
    // that branch's renderer edits still land the merged file at 13331.
    // Re-pinned at the PR 3676 sync after PR 3645 (entry fade gate) merged:
    // that arm's entry-horizon cull and the ground-aim reticle pass-through
    // both land in the merged file. Exact merged count, zero headroom.
    // RE-PINNED at the merge of release/v0.41.0 (tip e19d832b47) into
    // feature/masterwrought (base d3f8bae369). BOTH parent pins for the
    // record: ours 13357, the release 13333. Both arms grew the file over the
    // base and the union composes (ours +30, the release +6), so the merged
    // file measures 13363 (wc -l < src/render/renderer.ts). INHERITED growth
    // on the release arm (the entry-horizon cull and the compile gate). Exact
    // LOWERED at Phase 16 (2026-08-29): the farming absorb's recorded +30
    // raise is PAID (rulings 11d-D-4 and 11d-U6-FIFTH; target 13333 by the
    // moved-baseline arithmetic) by extracting the zone/archetype
    // prewarm-group builder family into src/render/zone_prewarm_groups.ts
    // (the mount_prewarm/great_tree_prewarm sibling shape). The file
    // measured 13116 at the extraction commit (wc -l < src/render/renderer.ts).
    // Adjusted in the same phase: Arm 1's orange-identity emit call and
    // cached predicate, plus the visualPoolKeyFor cross-pointer comment from
    // the review round (2026-08-29, +2), add the lines between 13116 and this
    // count. Exact count, zero slack: any further growth reds again; the paid
    // target 13333 stays cleared by exactly 200 lines.
    // THE RELEASE PARENT'S OWN HALF over the v0.41.0 span (tip 3e801dc925),
    // kept so the merge drops neither parent's record:
    // that arm's entry-horizon cull and this branch's ground-aim reticle
    // pass-through both land in the merged file. Measured on the merged tree,
    // never reconciled by arithmetic. Exact merged count, zero headroom.
    // LOWERED at the 2026-08-29 v0.41.0 sync: this branch's extractions
    // (compile_arms.ts, prewarm_resume_runner.ts, self_spirit_warm.ts,
    // corpse_beacon.ts, battleground_views.ts) pay for the release arm's
    // battleground compile-gate wiring and then some, and the field
    // construction PR 3706 added inline left the file with the view module.
    // Measured on the merged tree. Exact merged count, zero headroom.
    // Lowered by the unused import the cast_vfx_prewarm.ts extraction left
    // behind (its removal collapsed the import block). Exact count.
    // Re-pinned at the 2026-08-31 v0.41.0 sync: the release arm's raid
    // consolidation and set-proc extraction (set_proc_fx.ts) land alongside
    // this branch's extractions; neither parent pin fits the combined file.
    // Lowered again after the battleground view drive (the per-frame ward-state
    // push, and the release of a copy the session is done with) moved into
    // src/render/battleground_views.ts beside the build it belongs to.
    // Lowered again after the scene census's child adapter (the renderCategory
    // read and the visibility accessors) moved to sceneCensusChild in
    // src/render/scene_census_core.ts, which paid for the census burst's new
    // shader-warm-audit hook. Exact count.
    // the raid consolidation paid its additions by moving the fog scene chain (fog_scene_state.ts), the spellfxAt dispatch arms, the boss facing lock, and the raid anchor/rig syncs out; exact count.
    // Lowered 13265 -> 13243: the set-proc swirl table and both resolution
    // walks moved to src/render/set_proc_fx.ts (the Crucible engine-proc arm
    // landed there, not here); the ratchet follows the file down. Exact
    // count, zero slack.
    // Re-pinned at the PR 3685 base sync (release v0.41.0 through the raid
    // branch): both arms edited the renderer and the union lands at the count
    // below. Measured on the merged tree. Exact merged count, zero headroom.
    // RE-PINNED at the merge of release/v0.41.0 (tip 3e801dc925, the Ignivar
    // raid span, 294 commits) into feature/masterwrought (base e19d832b47).
    // BOTH parent pins for the record: ours 13133, the release 13249. Measured on
    // the merged tree, never reconciled by arithmetic. Exact merged count,
    // zero slack: any further growth reds again.
    // Lowered 13049 -> 13023 at the Masterwrought phase 18 farm producer unit:
    // the compile gate's shadow arm moved to src/render/shadow_depth_compile.ts
    // (a thin wrapper stays), which paid for the farm gate closure, the gate
    // label parameter, the zone-prewarm host weld and the single-sited farm
    // drive.
    // Re-pinned at the release/v0.42.0 sync of the Chimeglass Tortoise PR
    // (#3439, carrying the Lanternback Troll of #3399): the rideable-mount
    // lifecycle (build, live swap, teardown, rider seating, carried lamps
    // and glows, the summon/dismount FX) moved to src/render/mount_lifecycle.ts,
    // RESOLVED for the merge of dca7476e0e (PR #3917,
    // feature/v042-class-rebalance) into this branch (merge-base 7bc787780f,
    // base ceiling 13085). Our own arm had re-pinned to 12917 after the PR
    // 3872 farm compile-gate cleanup, on top of the release/v0.42.0 mount
    // lifecycle and Realm Builder monument merges. The incoming arm lowered
    // its own copy to 13073 via the Drakelands map-improvements sync (Last
    // Keep castle assembly build/attach). Neither parent pin fits the
    // resolved tree: `wc -l < src/render/renderer.ts` on the reconciled file
    // measures 12903, below both arms, so the ceiling follows it down. Exact
    // OSSBrain integration: Fiesta effects moved to render/fiesta_effects.ts.
    // Measured after formatting; lower the ratchet with the extraction.
    // Mount skins: bank the coordinator extraction at its measured size.
    // Restored per-ability resurrection school lookup removes one line.
    // CPU-hygiene review: the ranked and required view candidates share the
    // scan module's liveViewCandidate check (present, view-less, admitted),
    // which drops the coordinator's own admission call. Exact count.
    // Warrior integration moves painter wiring and prewarm types to sibling modules.
    // PR 4139 review-fix round: endDraw gained the matching
    // refreshFrozenWorldMatrix guard (one line), paid for by moving the Fiesta
    // shake math into camera_impact_core.ts (fiestaShakeX/Y); then LOWERED
    // 12790 -> 12789 when the Warrior kit textures moved to demand loading
    // (the boot-time sheet upload loop and its comment went, the kit host
    // gained its assets line). LOWERED 12789 -> 12788 by Colorblind Mode: the
    // setHazardPaletteMode forwarder came in, paid for by moving the travel-form
    // speed sampling (groundSpeedFromFrame, trackLocalPos, hasTravelFormAura)
    // into travel_speed_fx.ts and the hazard-painter rebuild into
    // NythraxisMechanicVisuals.setPaletteMode. Exact count.
    // LOWERED 12789 -> 12761 when the point-light pads and the bounded prewarm
    // pad re-pin went: the carriers (src/render/point_light_carriers.ts) pin
    // the count now; then 12761 -> 12758 when the fx and placed-GLB lights
    // shared one registration seam object. Measured at 12757 after the
    // PR #4177 release-line merge kept both the Colorblind Mode extraction and
    // the packed point-light carrier seam. Exact count.
    // LOWERED 12789 -> 12771: a started prewarm entry's run, progress and
    // partial remainder moved into runStartedPrewarmEntry (prewarm_entry.ts),
    // one fail-soft unit so a throwing progress() cannot end the manifest.
    // LOWERED 12771 -> 12765: the lazy cast stand-ins' boot slot moved into
    // castVfxStandInSlot (cast_vfx_prewarm.ts), whose resume link records the
    // settle the cast gate reads.
    // Lowered 12765 -> 12696: PR #4220's AoE ring slot builder and cast-gate
    // predicate wiring landed with the candidate's release-line extractions.
    // Exact count, zero slack.
    // LOWERED 12696 -> 12684 at the merge of release/v0.44.0 into the
    // Eastbrook ferry branch (PR 4225): the release's own extractions plus the
    // ferry's wiring, measured with wc -l on the merged tree. Exact count, zero slack.
    // RE-PINNED at the 2026-09-28 release/v0.44.0 merge into feature/buried-hoards
    // (Reuben's call): both parent pins for the record, the release 12684 and the
    // branch 12782; the two sides' additions compose to 12687 by wc -l on the merged
    // tree (after biome). Exact count, zero slack.
    // RE-PINNED 12687 -> 12688 at the second release merge into the same branch,
    // after PR 3847 landed on the release (its renderer.ts wiring adds one line;
    // the release pin stays 12684): wc -l on the merged tree. Exact count, zero slack.
    // RE-PINNED at the release/v0.45.0 sync into the character branch (2026-10-02): both
    // parent pins for the record, the release 12688 and the branch 12707 (live look
    // diffs in live_look_diff.ts, the target-cone debug mesh in
    // target_cone_debug_mesh.ts, the melee blade-contact presentation in
    // contact_queue.ts + melee_contact_present.ts, net of the contact timing and
    // streamed WOC body wiring); wc -l on the merged tree. Exact count, zero slack.
    // LOWERED 12606 -> 12598 at the PR 4360 review round: the required pair of views (the
    // player, its target) moved into required_views_core.ts, which counts a view only when
    // its build made one; the world-entry head start of the player bodies
    // (characters/woc_entry_prepare.ts) came in as one awaited, announced call. Exact count.
    // LOWERED 12688 -> 12687 with the Hollow Crypt rework: the gate object
    // views (the Ignivar gates plus the in-dungeon gates) route through one
    // plan and builder in src/render/gate_objects.ts. wc -l. Exact count.
    // Lowered to 12673 when the frost- and fire-cone spellfx branches were
    // folded into one (the Hollow Crypt drake paints its own breath).
    // Lowered after extracting the per-view far-mesh decision (the moving
    // holdout and the hysteresis latch) into src/render/far_lod_latch.ts.
    // LOWERED 12663 -> 12661: the boot-attached static dressing list (lake
    // flora, the Farshore strand, now the Sanctum's Seal Gate) moved into
    // src/render/static_world_features.ts. wc -l. Exact count.
    // LOWERED 12661 -> 12659: the five lazy form-rig builds became one call
    // into src/render/characters/form_rig_sync.ts (which also keeps the shared
    // polymorph slot on the right animal: the Toad Hex's toad). wc -l.
    // v0.45.0 integration: 12583 on the merged tree (wc -l); the lower of the two
    // parent pins (12598 and PR 4352's 12659) stands.
    // Lowered after the ClaudeCraft Studio merge moved its inline code into
    // sibling modules (v0.45.0); exact count.
    // Studio merge into the v0.45.0 integration: the integration pin 12598 plus
    // the Studio's own delta (12675 - 12688 = -13) gives 12585; re-measure with wc -l.
    // Integration merge of #4479 (ClaudeCraft Studio): exact merged count, within
    // the release/v0.45.0 ceiling both merged PRs were held to.
    // LOWERED to 12425 at the v0.45.0 integration merge of #4479's head that moved
    // Deepglass and the Tidehold city out of the Studio import: the integration pin
    // 12671 minus that removal. Exact merged count (wc -l), zero slack.
    // Merge of the four dungeon entrances (#4478): both parents' additions combine
    // (ours is the one updateSetPieceOccluders call), exact merged count, within
    // the release/v0.45.0 ceiling the branch was held to.
    // LOWERED to 12395 when the rebuilt towns became one list (the painted
    // Highwatch, placed_town_buildings.ts): Eastbrook's and Fenbridge's mount,
    // reveal-gate and two per-frame update blocks folded into loops over
    // townViews, which paid for the third town and 31 lines more. wc -l.
    // LOWERED 12395 -> 12393 when the chase camera's floor (ground, rift tier, maze
    // hedges) moved into chase_camera_floor_core.ts, net of the indoor camera clamp's
    // wiring (interior_camera.ts) and the turned-room camera fix. wc -l at the
    // integration merge of #4525. Exact count.
    // LOWERED 12688 -> 12686 at the release/v0.45.0 merge into feature/mirefen-tavern:
    // the tavern's indoor camera clamp and seat pose extractions (interior_camera.ts,
    // chase_camera_floor_core.ts, seated_pose.ts) pays for the tavern's wiring. wc -l on the
    // merged tree. Exact count.
    // LOWERED 12405 -> 12400 with the torched mudfin hut fire: the burn cue's two
    // inline bursts moved into hut_fire_fx.ts (the particle cloud owns and ticks it),
    // leaving a one-line hand-off plus the light-pool hook. Same headroom as before.
    // LOWERED 12405 -> 12381 at the merge of feature/lantern-hall-steed into
    // feature/highwatch-adventurers-guild: Lantern Hall's steed and sword folded the three
    // fiesta wrappers into one per-frame call (one host instead of three), net of the
    // weapon-skin swing trail's one-line hook (weapon_skin_trail_core.ts). wc -l on the
    // merged tree. Exact count.
    // RE-PINNED at the merge of Lantern Hall (#4530) onto feature/v045-integration
    // (46f0679547): both parent pins for the record, the integration 12400 and the guild
    // 12381; the two sides' extractions compose to 12354 by wc -l on the merged tree.
    // Exact count.
    // First-person camera integration extracts the spatial-audio listener.
    // Keep the release branch ceiling ratcheted down by the same eight lines.
    // LOWERED to 12188: the editor's free camera moved into src/render/scripted_camera.ts
    // beside the scripted cinematic's shot. wc -l.
    // LOWERED to 12182: the player aura rings' floor-follow moved into
    // src/render/player_aura_rings.ts (followView), paying for the cinematic
    // cast pass (src/render/cinematic_cast_core.ts) with lines to spare. wc -l.
    ceiling: 12182,
    seam: 'a new src/render/<thing>.ts module the renderer calls (src/render/CLAUDE.md)',
  },
  {
    // Zero headroom, ratcheted down from 12660 after the broker custody pair
    // moved to src/sim/broker_custody.ts and the offline daily-rewards readout
    // to src/sim/daily_rewards_stub.ts (which also took sim.ts off the $WOC
    // firewall allowlist in tests/architecture.test.ts). Re-pinned to the
    // merged size after the v0.38.0 sync merge landed the release's civic
    // service placements in the sim; still under the release's own 12660.
    // Re-pinned again to the exact merged size after the v0.39.0 sync merge
    // (release-side growth only; the branch's own delegates are unchanged).
    // Re-pinned 12508 -> 12527 at the third v0.39.0 sync merge (release tip
    // b650d9d7d2): release-side growth only again (the practice dummies'
    // vitals, the quest-gated aggro/taunt gate, the worn mech-chroma
    // reconcile, the clearAurasFromSource predicate); the branch's delegates
    // are unchanged and the merged file stays under the release's own 12660
    // row. Exact merged count.
    // Re-pinned 12527 -> 12531 at the fourth v0.39.0 sync merge (release tip
    // ea9377db8e): release-side growth only (the druid auto-unshift strip at
    // cast commit and the aggro/taunt boolean gates); the branch's delegates
    // are unchanged. Exact merged count, still under the release's own 12660.
    // Re-pinned 12531 -> 12560 at the third v0.40.0 sync merge (release tip
    // b39b16022e): release-side growth only (the bot-meta welcome-mail gate
    // from issue #3560, the inert instance-corpse skip in the mob update
    // loop, and the delve-band guard on combat sight checks); the branch's
    // delegates are unchanged. Exact merged count, still under the release's
    // own 12660.
    // Re-pinned 12560 -> 12570 for the fear wall guard: the steering unit
    // lives in src/sim/combat/fear_steering.ts; the residual here is the
    // import plus the player-only redirect delegation in updateFearMovement.
    // Exact merged count against release/v0.40.0 (tip eb20752e9e), still
    // far under the pre-marketplace 12660 row.
    file: 'src/sim/sim.ts',
    // Re-pinned at the farming absorb (masterwrought Phase 11d, the
    // 11b-qa-B8 second-arm row): the pin previously sat 309 lines above the
    // file with no comment, un-banked slack. The merged file FALLS under
    // ours' pin because both packets extracted independently: farming's own
    // row comment (verbatim at 8cd964d599) records its three extractions,
    // the M5 boss support kit to src/sim/mob/boss_mechanics.ts, the retired
    // mobMeleeRange / mobCombatProfile delegates, and countItem thinned
    // over the shared countRawInSlots walk, landing its file at 12229 under
    // its 12232 pin (all live at the absorbed tip: the delegate pair stayed
    // retired), while this branch's pin stood at 12650. The merged count
    // composes as base 12518 plus ours' +111 minus farming's -289, plus the
    // one comment line the 11c QA trued. ALL THREE parent pins for the record
    // (hud.ts sets the precedent of naming its third): ours 12650, farming
    // 12232, and the release 12660 against a 12518 file at both f50b30de29 and
    // 35a6481825. 12341 lands under all three. Exact merged count, zero slack:
    // any further growth reds again.
    //
    // RE-PINNED 12341 -> 12370 at the Phase 11g QA release sync (release tip
    // 3e49dc11b3). This row did not CONFLICT, which is exactly why it needed
    // measuring rather than reading: the release grew src/sim/sim.ts by 29
    // lines (the rift long-session work, whose substance lives in
    // src/sim/collider_cells.ts and src/sim/mob/locomotion.ts) while never
    // touching this row, because its own ceiling still sat at 12660 over a
    // 12518 file. Ours had ratcheted the ceiling down to the extracted file's
    // exact 12341, so the merged file lands 29 over a pin neither parent's
    // diff mentions. BOTH parent pins for the record: ours 12341 against a
    // 12341 file, the release 12660 against a 12547 file, base 12518. The
    // union composes exactly: 12341 + 29 (theirs) = 12370, and the merged file
    // measures 12370. INHERITED growth: Phase 11g is a content-table phase and
    // added nothing to sim.ts. Upstream's code is NOT extracted to buy the
    // lines back and the ceiling is NOT raised for headroom. Exact merged
    // count, zero slack: any further growth reds again.
    // RE-PINNED at the Phase 11k QA release sync (the FOURTEENTH sync,
    // release/v0.40.0 b39b16022e to efb1220e85): RECORDED RAISE of exactly the
    // release's own growth. This row did not CONFLICT, which is why it was
    // measured rather than read (the ratchet rows that break without
    // conflicting). Base 12547, ours 12370 against a 12370 file, the release
    // 12565 against its own 12565 file: the union composes exactly as
    // 12370 + 18 (theirs) = 12388, and the merged file measures 12388. INHERITED
    // growth: Phase 11k authored nothing in sim.ts. Exact merged count, zero
    // slack.
    // UPSTREAM'S OWN HALF over the release/v0.41.0 span, kept so the merge drops
    // neither parent's record:
    // Re-pinned to the eastbrook-plus-tutorial integration merge output:
    // both parents' additions combine, so keep the exact merged count.
    // Re-pinned for the local tutorial-tweaks merge (the staged first death and
    // the ability drill hook into the coordinator); exact merged count.
    // Re-pinned +14 for the guild pledge board: setPlayerPledge (the server's
    // nameplate stamp entry) and the four IWorld facet no-op stubs, the
    // sanctioned both-worlds implementation seam. Exact count.
    // Re-pinned to the exact merged count of the v0.40.0 sync merge (the
    // OSSBrain v0.40 batch on the release arm). Exact count, zero slack.
    // Plus 7 for the guildRoster IWorld stub (guilds are online-only, so the
    // offline arm resolves null; the sanctioned both-worlds seam). Exact
    // count, zero slack.
    // Plus 7 at the v0.39.3 main back-merge: the Double Honor port grew the
    // sim arm on main while the release pin sat at zero slack (the known
    // both-arms compound). Exact merged count, zero slack.
    // AT THE MERGE OF release/v0.41.0 (tip ff2837da1f) into feature/masterwrought
    // (base 9a89e3483e): BOTH parent pins for the record, ours 12388, the
    // release 12538. The release's value stood in as a placeholder while
    // src/sim/sim.ts was still mid-resolution, then the row was re-measured on
    // the fully resolved merged tree (wc -l < src/sim/sim.ts):
    // the merged file lands below both parent pins (the release retired the
    // Vale Cup arms this branch had kept), so the ratchet follows it down.
    // Exact merged count, zero slack.
    // RE-PINNED 12361 -> 12326 at Masterwrought Phase 12 (the Perfecting
    // stage): the commission-order command emit bodies (the four verbs plus
    // their two private board lookups) moved to
    // src/sim/professions/commission_order_commands.ts, leaving four one-line
    // delegates; the phase's own additions here are the two thin Perfecting
    // delegates (perfectItem/perfectingInfo onto professions/perfecting.ts).
    // Extraction first, then the phase's lines, netting 35 UNDER the old
    // ceiling; the ceiling follows the file down. Exact count, zero slack.
    // RE-PINNED 12326 -> 12324 at Masterwrought phase 14 (the daily-gate
    // refusal countdown): the craftItem craftResult emit block moved into
    // professions/crafting.ts emitCraftResult (the fourth copy of that emit;
    // rule of three), paying for the host-fed dailyResetRemainingSec field,
    // its buildSimContext getter, and the import. Exact count, zero slack.
    // UPSTREAM'S OWN HALF over the remainder of the v0.41.0 span, kept so the
    // merge drops neither parent's record:
    // Lowered after CharacterState and PetState moved to the type-only
    // character_state.ts leaf. Persistence callers keep the sim.ts re-export,
    // while the coordinator no longer owns the JSONB schema declaration.
    // LOWERED again at the PR #3670 review-fix round: the named-slot target
    // fold moved to item_copy_ref.ts, paying for the bankWireRev field and its
    // delegate plus the corrected vault-load comments. Exact count, zero slack.
    // Raised +3 at the third-round fixes for craftVaultDrawBlockedFor, the
    // cvault wire signature's gate-only probe: a one-line delegate to the
    // materials_vault module (which owns the logic), the same thin-consumer
    // shape as its craftVaultStockFor neighbor.
    // Plus 4 for the groundAimPlacementPreview IWorld member (the placement
    // reticle's true-landing preview; the sanctioned both-worlds seam, a
    // one-line delegate into combat/heroic_leap.ts). Exact count, zero slack.
    // RE-PINNED at the merge of release/v0.41.0 (tip e19d832b47) into
    // feature/masterwrought (base d3f8bae369). BOTH parent pins for the
    // record: ours 12324, the release 12359. The release's character_state
    // extraction lands on top of the packet's own extractions, so the merged
    // file falls BELOW both parent pins and the ratchet follows it down:
    // measured 12128 (wc -l < src/sim/sim.ts), never reconciled by
    // arithmetic. Exact merged count, zero slack: any further growth reds
    // again.
    // THE RELEASE PARENT'S OWN HALF over the v0.41.0 span (tip 3e801dc925),
    // kept so the merge drops neither parent's record:
    // Re-pinned at the sixth release/v0.41.0 sync: the release arm's own row
    // moved down across the bank-storage and entry-fade merges while this
    // branch keeps its +4 above. Measured on the merged tree, never
    // reconciled by arithmetic. Exact count, zero slack.
    // the raid consolidation moved the raid readout getter bodies (ignivar_raid_readouts.ts) plus the same-family ground-AoE and partyInfo projections out; exact count.
    // Re-pinned 12473 -> 12451 for the PR 3684 raid restoration: the authored
    // pack-aggro call paid for itself by moving the legacy same-template
    // social pull (and its per-family radius table) to mob/social_aggro.ts.
    // Plus 7 on top for the Crucible sigil shop: the import plus the thin
    // buyCrucibleVendorItem delegation to instances/crucible_vendor.ts (the
    // buyHeroicVendorItem shape exactly); the logic itself lives in the
    // instances module. Exact merged count, zero slack.
    // Plus 5 for the partyTradeMsRemaining IWorld facet delegate (the BoP
    // party trade window countdown): a one-line clock read against
    // lockoutNowMs; the window logic itself lives in loot/bop_trade_window.ts.
    // Thin facet wiring with no clean extraction. Exact count, zero slack.
    // Plus 2 for the Phase B set-bonus seam: the set_bonus_mods import and
    // the setPlayerLevel writer routing through computeCharacterModifiers
    // (the resolver itself is the extracted module). Exact count, zero slack.
    // RESOLVED for the merge of dca7476e0e (PR #3917,
    // feature/v042-class-rebalance) into this branch (merge-base 7bc787780f,
    // base ceiling 12465). Our own arm had re-pinned to 11983 across the
    // release/v0.42.0 syncs (auto-equip gate extraction, the Perfecting
    // adapter move, the Intentional Gathering save-fragment move, and the
    // professions-merge-crucible integration). The incoming arm lowered its
    // own copy to 12212 by moving the ability cost tail into
    // applyAbilityCostTail (combat/ability_resolution.ts) and threat
    // calculation into combat/threat_modifiers.ts. Neither parent pin fits
    // the resolved tree: `wc -l < src/sim/sim.ts` on the reconciled file
    // measures 11923, below both arms, so the ceiling follows it down. Exact
    // merged count, zero slack: any further growth reds again.
    // Main hotfix integration: combined extractions, exact merged count.
    // Down 11879 -> 11843: the CPU-hygiene lot moved the rift floor descriptor
    // builder to src/sim/rift/rift_floor_view.ts, the Wildfang kit pass 2 moved
    // the charge route constants to combat/charge_route.ts (11856 together), and
    // the account-wide Book of Deeds / Reliquary change moved the deeds restore
    // and join-retro passes into src/sim/deeds_restore.ts and the ownership
    // union into accountReliquaryOwnershipOpts (src/sim/reliquary.ts). Exact
    // Down 11843 -> 11822 at the v0.42.2 hotfix line forward merge: the
    // Crucible binding restore moved the per-slot payload-bound blocks to
    // item_instance_load.ts's sanitizeSlotInstanceOnLoad and the party-trade
    // retire hooks to src/sim/loot/bop_trade_persistence.ts (main, v0.42.1),
    // composed with the release's own extractions above. Exact merged count,
    // zero slack.
    // Down 11822 -> 11792 at the feral Wildfang pass fix round: the per-cast
    // ResolvedAbility interface moved to src/sim/resolved_ability.ts (a new
    // cast-scoped marker, naturesBoonPower, would otherwise have grown this
    // file); sim.ts keeps the type import and the barrel re-export. Exact
    // Permanent loot quality (PR 4054) base merge: the loot identity receipt
    // and projection helpers moved to dedicated siblings, composed with the
    // release extractions above. Exact merged count, zero slack.
    // Weekly Vault (PR 4052) integration on the world-quests branch: the
    // character storage load/save moved to src/sim/character_storage.ts and
    // isQuestInteractionEntity to interaction.ts (ours 11805 against the base
    // 11822), composed at the release/v0.44.0 base merge. Exact merged count.
    // Re-pinned at the second release/v0.44.0 base merge into
    // integration/world-quests-v0440 (World PvP, King of the Hill, the Cooldown
    // Manager and the release's later extractions compose with the branch's):
    // exact count measured on the MERGED working tree (wc -l after biome),
    // never reconciled by arithmetic. Zero slack.
    // Re-pinned at the third release/v0.44.0 base merge into
    // integration/world-quests-v0440 (the 2026-09-26 release batch's
    // extractions compose with the branch's): exact count measured on the
    // MERGED working tree (wc -l after biome), never reconciled by arithmetic.
    // Zero slack.
    // Re-pinned at the fourth release/v0.44.0 base merge into
    // integration/world-quests-v0440 (the Eastbrook ferry, PR 4225, composes
    // with the branch's): exact count measured on the MERGED working tree
    // (wc -l after biome), never reconciled by arithmetic. Zero slack.
    // Membership host facades replace the extracted progression/level.ts body.
    // Referral armour authority fields live in the sibling host-authority type.
    // INTEGRATION-ONLY (feature/membership-integration): 11637 is PR 4281's own
    // count; the open-world mob curve (PR 4382) adds its spawn import and the
    // respawn selector line, 11639 merged. Not a release re-pin: whichever of
    // 4281 and 4382 lands second needs a two-line extraction or a maintainer raise.
    // Lowered when the Stormbrass Foundry was parked: the Lift Warden's spawn
    // call and its import left the coordinator (11636, measured).
    // v0.45.0 integration: 11611 on the merged tree (wc -l); the lower of the two
    // parent pins (11639 and PR 4352's 11636) stands.
    // Composes the existing buddy PR additions with integration extractions.
    // Exact merged size; no additional coordinator logic introduced by resolution.
    // Referral save projections extracted into quest_progress_save and deeds_restore.
    // Lowered after the ClaudeCraft Studio merge moved its inline code into
    // sibling modules (v0.45.0); exact count.
    // Studio merge into the v0.45.0 integration: the integration pin 11700 plus
    // the Studio's own delta (11570 - 11642 = -72) gives 11628; re-measure with wc -l.
    // Integration merge of #4479 (ClaudeCraft Studio): exact merged count, within
    // the release/v0.45.0 ceiling both merged PRs were held to.
    // LOWERED by four more lines with the dungeon objectives tracker: its IWorld
    // read (the dungeonRun getter, a one-line delegate to
    // instances/dungeon_run.ts) is paid for by moving riftEventMsRemaining's
    // body and its comment to rift/rift_floor_view.ts, beside the floor view it
    // reads. Exact count (wc -l after biome), zero slack.
    // LOWERED to 11598 at the v0.45.0 integration merge of #4479's head that moved
    // Deepglass and the Tidehold city out of the Studio import: the integration pin
    // 11634 minus that removal. Exact merged count (wc -l), zero slack.
    // LOWERED to 11594 by the Studio movable gameplay objects change: the
    // dev-only healer practice dummy spawn moved to hub_practice.ts, paying for
    // the moved-objects ctx view and farm-bed resolver. Exact count, zero slack.
    // LOWERED 11642 -> 11639 by the tavern's seats: standUp moved whole into seating.ts
    // (bound straight into the context and the motion deps), paying for the sitOnSeat and
    // resting delegates. Exact count.
    // LOWERED to 11587 by /unstuck on custom maps: the world's graveyards and
    // player start became ctx views spirit.ts defaults to, so both
    // releasePlayerSpirit call sites dropped their explicit arguments. Exact count.
    // LOWERED to 11582 by Lantern Hall, merged over the v0.45.0 integration: the quest half
    // of a plain NPC talk moved to quests/npc_quest_talk.ts, paying for the guild's talk
    // route and two IWorld members. wc -l on the merged tree, exact count.
    // RE-PINNED at the merge of Lantern Hall (#4530) onto feature/v045-integration
    // (46f0679547): both parent pins for the record, the integration 11587 and the guild
    // 11582; the two sides' extractions compose to 11578 by wc -l on the merged tree.
    // Exact count.
    // LOWERED to 11487 at the merge of PR 4390 (riding ranks) over release/v0.45.0:
    // riding progression lives in riding_training.ts. wc -l on the merged tree.
    // 11485 after the courier full-bank sync (PR 4598). wc -l.
    // 11490 with the difficulty menu fix (PR 4625) merged ahead of its landing. wc -l.
    // LOWERED 11410 -> 11398 by the party pings: the dead partyIncomingHeals (the party
    // frames read party_frame_info.ts partyFrameIncomingHeals) went, paying for the
    // three ping delegates over social/party_pings.ts. wc -l, exact count.
    // LOWERED 11398 -> 11391 by the Adventure Journal's raidRun: the rift
    // lockpick resolver and the death-zone read moved to rift/runs.ts
    // (riftInstanceForPid, riftBossDeathZonesFor), paying for the raidRun
    // getter over instances/raid_run.ts. wc -l, exact count.
    // LOWERED 11391 -> 11390 by the per-boss save's corpse cue: the raidLockouts
    // countdown loop moved to raid_lockout_state.ts (raidLockoutCountdowns),
    // paying for the corpseBossLootDenied delegate over interaction.ts. wc -l.
    ceiling: 11390,
    seam: 'a sim system module behind SimContext (src/sim/CLAUDE.md)',
  },
  {
    // Lowered to the exact size after the Claudium checkout error ladder
    // moved into src/ui/wallet_bridge_reason_text.ts (the ratchet only works
    // if it tightens with every real extraction).
    // Re-pinned 11486 -> 11493 at the third v0.39.0 sync merge (release tip
    // b650d9d7d2): release-side growth only (its own row went to 11490); the
    // branch's main.ts lines are unchanged. Exact merged count, zero headroom.
    file: 'src/main.ts',
    // Pinned at the exact merged count. This branch's extractions (the blocking
    // arrival chain into src/game/arrival_warmup.ts, the world-entry settle
    // cover joining it) net against the base's pad-selection extraction plus
    // controller-config growth (src/game/pad_target_pick.ts, ceiling 11552),
    // landing below both parents' pins. Any further growth reds again.
    // Re-pinned at the farming absorb (masterwrought Phase 11d, decision 4
    // as amended): the merged file FALLS under both parent pins (ours
    // 11516, farming 11460), composing exactly as base 11490 plus ours'
    // +26 minus farming's -36.
    //
    // UPSTREAM'S OWN HISTORY over the same span, kept so the merge drops
    // neither parent's half of the record. The release re-pinned 11516 ->
    // 11522 (+6) for the fast-loading-screen-variety rebase onto
    // release/v0.40.0: net-extractive there, MOVING the eager mob-body stream,
    // far-vista settle and background preload lane out of the entry path into
    // src/game/post_entry_warmups_core.ts and the backdrop rotation into
    // src/ui/loading_backdrop.ts, leaving main.ts the call wiring for both
    // (the controller construction and the runPostEntryWarmups options
    // object), which is the firewall's job. Then 11522 -> 11534 (+12) for that
    // branch's review-fix round: the mob-body stream kick moved from the
    // post-fade callback to the first-paint checkpoint
    // (kickCharacterPreloadStream, the seam stays in
    // src/game/post_entry_warmups_core.ts), costing the call wiring plus the
    // placement rationale where the reader needs it.
    //
    // RE-PINNED 11480 -> 11498 at the Phase 11f release sync (release tip
    // 098372138a, prior synced release parent fd705304ee). BOTH parent pins for
    // the record: ours 11480 against an 11480 file, the release 11534 against
    // an 11534 file, and the base 11516 both descend from. The union composes
    // exactly: 11516 - 36 (ours, the arrival-chain extractions) + 18 (theirs,
    // the loading-screen wiring) = 11498, and the merged file measures 11498.
    // PREDICTED at 11498 before the merge ran and observed at 11498. The
    // release's own 11534 is NOT taken: it sits 36 lines above the merged file
    // and would hand this row free slack it never earned, which is exactly the
    // silent-raise the ratchet exists to prevent. INHERITED growth, so
    // upstream's code is NOT extracted to buy the lines back. Exact merged
    // count, zero slack: any further growth reds again.
    //
    // RE-PINNED 11498 -> 11500 at the Phase 11h release sync (release tip
    // 50462dda83, prior synced release parent 3e49dc11b3). THIS ROW DID NOT
    // CONFLICT IN src/main.ts ITSELF: the file auto-merged cleanly and only
    // this ceiling broke, which is the exact class the Phase 11g QA recorded
    // against src/sim/sim.ts and the reason a release sync MEASURES every
    // ceiling whose file the release touched rather than only the ones git
    // marked. A conflict marks disagreement about TEXT; the ratchet is about
    // SIZE. BOTH parent pins for the record: ours 11498 against an 11498 file,
    // the release 11536 against an 11536 file, and the base 11534 both descend
    // from. The union composes exactly: 11534 - 36 (ours, the arrival-chain
    // extractions, already banked) + 2 (theirs) = 11500, and the merged file
    // measures 11500. The release's own 11536 is NOT taken: it sits 36 lines
    // above the merged file and would hand this row free slack it never
    // earned. INHERITED growth, so upstream's code is NOT extracted to buy the
    // two lines back and the ceiling is NOT raised for headroom.
    //
    // UPSTREAM'S OWN HALF of this span, kept so the merge drops neither
    // parent's record: the bounded first-paint gate is now owned per startGame
    // invocation rather than by a mutable render-core singleton, its browser
    // timer living in the sibling adapter, so main pays only factory and arm
    // wiring. Exact merged count, zero slack: any further growth reds again.
    //
    // UPSTREAM'S OWN HALF of this span, kept so the merge drops neither parent's
    // record. The touch UI rework moved this row twice on its own arm, ending at
    // a zero-slack 11519:
    // Raised 11516 -> 11517 (+1) for the touch bar editor: the More tray's Edit
    // control routes through MobileControlCallbacks, whose bag is wired here and
    // nowhere else, so the ONE line is `onBarEditor: () => hud.toggleBarEditor()`.
    // Everything with substance (the grid model, the tap state machine, the
    // window) lives in src/ui/hud/action_bar/bar_editor/, and the same change
    // LOWERS hud.ts by 185. Maintainer decision, exact merged count: any further
    // growth reds again.
    // RESTORED and LOWERED 11517 -> 11499 by tap mode: raising a ceiling is a
    // maintainer decision, so that +1 is paid back with an extraction rather than
    // kept. main.ts carried a private escapeHtml duplicating src/ui/esc.ts, the
    // canonical escaper the repo already mandates for every interpolation, so the
    // copy is deleted and its 36 call sites use esc(). Exact count, zero slack.
    //
    // RE-PINNED 11500 -> 11483 at the Phase 11i QA release sync (release tip
    // 14ab2e8630, prior synced release parent 50462dda83). BOTH parent pins for
    // the record: ours 11500 against an 11500 file, the release 11519 against an
    // 11519 file, and the base 11536 both descend from. The union composes
    // exactly: 11536 - 36 (ours, the arrival-chain extractions, already banked)
    // - 17 (theirs, the escapeHtml to esc() extraction net of the bar editor's
    // +1) = 11483, and the merged file measures 11483. PREDICTED at 11483 from
    // the two deltas before the file was measured, observed at 11483. The
    // release's own 11519 is NOT taken: it sits 36 lines above the merged file
    // and would hand this row free slack it never earned. Exact merged count,
    // zero slack: any further growth reds again.
    // RE-PINNED at the Phase 11k QA release sync (the FOURTEENTH sync,
    // release/v0.40.0 b39b16022e to efb1220e85): the merged file FALLS under both
    // parent pins (ours 11483, the release 11497), composing exactly as base
    // 11519 - 36 (ours) - 22 (theirs) = 11461. Exact merged count, zero slack.
    //
    // UPSTREAM'S OWN HALF over the release/v0.41.0 span, kept so the merge drops
    // neither parent's record:
    // Re-pinned to the integration merge of the latest v0.40.0 (the touch UI
    // rework); exact merged count.
    // Re-pinned to the exact merged count of the v0.40.0 sync merge (the
    // OSSBrain v0.40 batch on the release arm). Exact count, zero slack.
    // Re-pinned to the exact merged count after the controller-tutorial
    // merge (its controller-setting dispatch extraction shrinks main.ts;
    // the ratchet follows the merged file down). Exact count, zero slack.
    // Re-pinned to the exact merged count of the v0.39.3 main back-merge
    // (the utc_day import consolidation shed one line).
    // RE-PINNED at the merge of release/v0.41.0 (tip ff2837da1f) into
    // feature/masterwrought (base 9a89e3483e). BOTH parent pins for the record: ours
    // 11461, the release 11566. Set to the exact merged count measured on the
    // merged working tree (wc -l < src/main.ts), neither parent's literal. Exact
    // merged count, zero slack: any further growth reds again.
    // RE-PINNED at the merge of release/v0.41.0 (tip b02da096dd) into
    // feature/masterwrought. BOTH parent pins for the record: ours 11530, the
    // release 11564. The release span's balance-refresh rework sheds comment
    // lines against its additions, so the merged file measures 11528
    // (wc -l < src/main.ts), under both parents; the ratchet follows it down.
    // Exact merged count, zero slack.
    // Release arm, carried for the record: down 11564 -> 11563 at the
    // desktop-signing round: the wallet-handoff availability probe and browser
    // authorizer moved to src/net/desktop_wallet_handoff.ts (thin hoisted
    // delegators remain), paying for the Exchange desktop-signer wiring at the
    // attach site.
    // RE-PINNED at the merge of release/v0.41.0 (tip cb10309ba6) into
    // feature/masterwrought (base b02da096dd). BOTH parent pins for the record:
    // ours 11528, the release 11563. The release span's one-line shed lands on
    // top of ours, so the merged file measures 11527 (wc -l < src/main.ts), under
    // both parents; the ratchet follows it down. Exact merged count, zero slack.
    // Release arm, carried for the record: raised to 11629 at the PR #3284
    // v0.41.0 sync merge (the applySetting arms for the interface-editor
    // settings: frame dimensions, aura direction vars, the player-frame bar
    // lock; folding them behind a src/game/ settings-application seam is
    // flagged follow-up work on the release side).
    // RE-PINNED at the merge of release/v0.41.0 (tip 8592df3866) into
    // feature/masterwrought (base cb10309ba6). BOTH parent pins for the
    // record: ours 11527, the release 11629. Set to the exact merged count
    // measured on the merged working tree (wc -l < src/main.ts), neither
    // parent's literal. Exact merged count, zero slack: any further growth
    // reds again.
    // UPSTREAM'S OWN HALF over the remainder of the v0.41.0 span, kept so the
    // merge drops neither parent's record:
    // Re-pinned across the v0.41.0 sync merges after the first-spawn intro's
    // seen-marker persistence moved out into src/game/spawn_intro_seen.ts
    // (the establishing-shot entry wait needed one line here, and the ratchet
    // pays for it by extraction).
    // The empower-hold sync merge lowered the release row by 1 (the pad cast
    // routing lives in src/game/pad_cast_routing.ts), and the PR 3676 sync's
    // reticle-sync closure extraction paid 2 more under the entry-fade row.
    // RE-PINNED at the merge of release/v0.41.0 (tip e19d832b47) into
    // feature/masterwrought (base d3f8bae369). BOTH parent pins for the
    // record: ours 11593, the release 11623. Both arms shed lines over the
    // base (ours -6, the release -6 via the extractions above), so the merged
    // file falls BELOW both parent pins and the ratchet follows it down:
    // measured 11587 (wc -l < src/main.ts). Exact merged count, zero slack:
    // any further growth reds again.
    // THE RELEASE PARENT'S OWN HALF over the v0.41.0 span (tip 3e801dc925),
    // kept so the merge drops neither parent's record:
    // Down 11564 -> 11563 at the desktop-signing round: the wallet-handoff
    // availability probe and browser authorizer moved to
    // src/net/desktop_wallet_handoff.ts (thin hoisted delegators remain),
    // paying for the Exchange desktop-signer wiring at the attach site.
    // Raised at the PR #3284 v0.41.0 sync merge: the applySetting arms for
    // the interface-editor settings (frame dimensions, aura direction vars,
    // the player-frame bar lock) predate this ratchet; folding them behind a
    // src/game/ settings-application seam is flagged follow-up work.
    // The branch's spawn_intro_seen extraction still pays for its own line at
    // the entry wait (3 under the release row), and the empower-hold sync
    // merge lowered the release row by 1 (the pad cast routing lives in
    // src/game/pad_cast_routing.ts), so the merged file lands at 11625.
    // Exact merged count, zero headroom.
    // Re-pinned at the PR 3676 sync: this branch's reticle-sync closure
    // extraction pays 2 more under the entry-fade row above. Measured on the
    // merged tree, never reconciled by arithmetic. Exact merged count, zero
    // headroom.
    // RESOLVED for the merge of dca7476e0e (PR #3917,
    // feature/v042-class-rebalance) into this branch (merge-base 7bc787780f,
    // base ceiling 11462). Our own arm had re-pinned to 11399 after the
    // /daynight dev-command and sheathe-toggle extractions, the
    // trackMetaPixel dedup, and the release/v0.42.0 $WOC contract-box
    // removal. The incoming arm lowered its own copy to 11448 via the
    // Drakelands sync's dev-chat-hooks extraction. Neither parent pin fits
    // the resolved tree: `wc -l < src/main.ts` on the reconciled file
    // measures 11385, below both arms, so the ceiling follows it down. Exact
    // merged count, zero slack: any further growth reds again.
    // OSSBrain integration: mobile preflight detection and copy moved to game/mobile_preflight.ts.
    // Measured after formatting; lower the ratchet with the extraction.
    // Compose the mount cosmetics and practice lesson extractions.
    // Measured combined size; retain zero headroom after the release merge.
    // Weapon-coat amounts now share src/ui/ability_imbue_text.ts with live tooltips.
    // Re-measured at the release/v0.43.0 sync that brought PR 3778 in: the
    // release count 11327 minus the redesign's own 6 extracted lines = 11321
    // (exact wc -l on the merged tree, zero headroom).
    // Renderer construction and rebuild validation now share game/game_renderer.ts.
    // Down 11317 -> 11281 at the v0.42.2 hotfix line forward merge: the
    // interact-key gather extraction (src/game/interact_key_gather.ts took the
    // R40 confirm gate and the node bundle out of interactKey, main v0.42.1)
    // composed with the release's game_renderer.ts extraction. Exact merged
    // count, zero slack.
    // LOWERED 11281 -> 11280 with the character-select lockout disclosure:
    // the roster row hint markup call is inlined into its template and the
    // disclosure event isolation lives in src/ui/charselect_hints.ts.
    // LOWERED 11280 -> 11276 at the PR 4137 review round: the roster row's
    // click / Enter-Space / double-click wiring moved into wireCharselectRow
    // (src/ui/charselect_hints.ts), which skips activations from inside the
    // lockout disclosure instead of stopping propagation there.
    // LOWERED 11276 -> 11176 at this release-line reconcile: the Discord
    // OAuth flow and delve self-motion wiring compose with the character-select
    // lockout extraction below both parent pins. wc -l on the merged tree.
    // Exact count, zero slack.
    // LOWERED 11176 -> 11166 after #4158's target-aura placement merge:
    // the buff/debuff row direction cases moved out to src/ui/aura_bar_side.ts
    // (with the targetAurasBelowFrame side case riding the same helper), so
    // the coordinator ends smaller. wc -l on the merged tree. Exact count,
    // zero slack.
    // Colorblind Mode's interface body-class extraction also composes with
    // those release-line extractions. Release reconciliation: measured merged
    // tree at 11140 lines, preserving both extraction sets.
    // RE-PINNED at the release/v0.45.0 sync into the character branch (2026-10-02): both
    // parent pins for the record, the release 11140 and the branch 11258 (roster
    // preview mapping in preview_appearance.ts); wc -l on the merged tree. Exact count,
    // zero slack.
    // LOWERED 10961 -> 10958: the modular look provider answers for players only now
    // (every world NPC rides a WOC class body, characters/npc_looks.ts), which took
    // the NPC arm and its import out of the coordinator. Exact count, zero slack.
    // v0.45.0 integration: the five-dungeon rework's two lines of main.ts wiring on top of
    // the character pack's 10958 make 10960 (wc -l), still under the release's 11140.
    // INTEGRATION-ONLY pin; neither parent PR carries it.
    // Composes the existing buddy PR additions with integration extractions.
    // Exact merged size; no additional coordinator logic introduced by resolution.
    // Lowered after the ClaudeCraft Studio merge moved its inline code into
    // sibling modules (v0.45.0); exact count.
    // Studio merge into the v0.45.0 integration: the integration pin 10966 plus
    // the Studio's own delta (11036 - 11140 = -104) gives 10862; re-measure with wc -l.
    // Integration merge of #4479 (ClaudeCraft Studio): exact merged count, within
    // the release/v0.45.0 ceiling both merged PRs were held to.
    // LOWERED to 11003 at the v0.45.0 integration merge of #4479's head that moved
    // Deepglass and the Tidehold city out of the Studio import: the integration pin
    // 11037 minus that removal. Exact merged count (wc -l), zero slack.
    // LOWERED to 11001 when the offline Play click (its audio start and its world
    // choice) moved into src/game/studio_boot.ts bootOfflinePlay.
    // LOWERED to 10958 when the launcher's 3D stage build (and its panel-to-container
    // map) moved into src/game/launcher_preview_stage.ts, which builds it at once
    // instead of behind charactersReady(). Exact count (wc -l), zero slack.
    // LOWERED 10958 -> 10924 at the integration merge of #4525 (grand painted towns +
    // the Mirefen tavern): the world hover cursor and its tooltip moved whole into
    // src/game/hover_cursor.ts, paying for the tavern's seat wiring. wc -l. Exact count.
    // Re-pinned at the merge of origin/feature/v045-integration (tip 43f0cfd0c04) into
    // feature/genshin-artstyle: both parents' non-overlapping additions compose to 10934
    // (wc -l < src/main.ts). Exact merged count, zero slack.
    // Landing-first integration extracts the project counter and community tracking.
    // Re-pin the combined release entrypoint at its measured size, with zero slack.
    // LOWERED to 10773 at the merge of PR 4390 (riding ranks) over release/v0.45.0. wc -l.
    // LOWERED to 10761: the entry's paint wait moved into src/game/next_paint.ts. wc -l.
    // LOWERED to 10751: the island arrival fall's frame step moved into
    // src/game/arrival_cinematic.ts (the scripted cinematic's hold rides beside it). wc -l.
    // LOWERED to 10744: the cinematic hold's deps moved into
    // src/game/cinematic_hold.ts (cinematicHoldDeps). wc -l.
    ceiling: 10744,
    seam: 'a src/game/ or src/ui/ sibling module; main.ts is a firewall, not a home',
  },
  {
    // Held at the exact pre-existing size: the character-save FIFO, the
    // save-fixups, and the depth-warn extractions (serial_writer.ts,
    // character_save_fixups.ts) paid line for line for the marketplace
    // escrow-persist host seam (enqueueCharacterWrite,
    // serializeCharacterForPersist, escrowSessionLost, the guild-book flush
    // pair). Zero headroom on purpose, the standing posture here.
    // Re-pinned 10818 -> 10807 at the third v0.39.0 sync merge (release tip
    // b650d9d7d2): the release moved the mech-chroma reconcile out to
    // server/mech_chroma_reconcile.ts, so the merged file landed SMALLER and
    // the ratchet follows it down (exact merged count, zero headroom).
    // Re-pinned 10807 -> 10813 at the fourth v0.39.0 sync merge (release tip
    // ea9377db8e): release-side growth only (the druid parked-mana sm field
    // in the self-snapshot build plus its wireParkedMana import); the
    // branch's own surface is unchanged (exact merged count, zero headroom).
    file: 'server/game.ts',
    // LOWERED 10890 -> 10761 at the Phase 11d QA, banking un-banked slack the
    // way the same packet already treated sim.ts (whose row called a pin
    // sitting above its file "with no comment" a defect, not a licence). The
    // merged file composes exactly: base 10894 - 32 (ours) - 101 (farming) =
    // 10761. Ours' pin was 10890 against a 10862 file, so 28 lines of slack
    // pre-dated the merge and the merge added 101 more; left alone, the two
    // server monoliths a crafting and farming packet is most likely to grow
    // could take 129 more lines with the ratchet green. Parent pins for the
    // record: ours 10890, farming and release 10900. Exact merged count, zero
    // slack: any further growth reds again, and the fix is extraction.
    // RE-PINNED at the Phase 11k QA release sync (the FOURTEENTH sync,
    // release/v0.40.0 b39b16022e to efb1220e85): the merged file FALLS under both
    // parent pins (ours 10761, the release 10837), composing exactly as base
    // 10894 - 136 (ours) - 61 (theirs) = 10697. Exact merged count, zero slack.
    //
    // UPSTREAM'S OWN HALF over the release/v0.41.0 span, kept so the merge drops
    // neither parent's record:
    // Re-pinned 10900 -> 10909 for the Proving Shore branch's now-retired
    // ferry command and account-fact plumbing; the island greeting logic
    // itself lives in a sim module. Exact merged count.
    // Re-pinned to the eastbrook-plus-tutorial integration merge output: the
    // combined tree lands below the branch ceilings, so keep the exact merged
    // count.
    // Re-pinned +43 for the guild pledge board: four dispatch cases (thin
    // validated delegates onto SocialService), the applyPledge transport arm,
    // and the join-time pledge stamp in sendSocialSnapshot; the service logic
    // itself lives in server/social.ts. Exact count.
    // Re-pinned to the exact merged count of the v0.40.0 sync merge (the
    // OSSBrain v0.40 batch on the release arm). Exact count, zero slack.
    // Raised +11 for the guild-signpost fill: the noticeboardGuilds provider
    // field and the one routeEvents call into server/noticeboard_guilds.ts
    // (thin-consumer wiring; the mapping and fill logic live in that
    // module). Exact count, zero slack. Plus 4 for the board-note hard-tier
    // screen: the SocialService construction wires ChatFilter.findHardHit
    // (the screening logic lives in chat_filter.ts and social.ts). Then
    // LOWERED to the exact count again when the signpost fill moved out of
    // routeEvents into the guild board window's live REST read (the
    // noticeboard_guilds event transform is deleted). Exact count, zero
    // slack.
    // AT THE MERGE OF release/v0.41.0 (tip ff2837da1f) into feature/masterwrought
    // (base 9a89e3483e): BOTH parent pins for the record, ours 10697, the
    // release 10645. The release's value stood in as a placeholder while
    // server/game.ts was still mid-resolution, then the row was re-measured on
    // the fully resolved merged tree (wc -l < server/game.ts):
    // below both parent pins (the Vale Cup dispatch arms left with the
    // release, the heavy-self sets live in server/heavy_self.ts), so the
    // ratchet follows the file down. Exact merged count, zero slack.
    // RE-PINNED 10509 -> 10501 at Masterwrought Phase 12 (the Perfecting
    // stage, 2026-08-26): the three pure self-snapshot social rows
    // (markersWire/tradeWire/duelWire, plain Sim readers) moved whole to
    // server/self_social_wire.ts (-31 incl. their comments, +1 import, +1
    // call-site note); the phase's own addition is the perfect_item dispatch
    // case (+22 incl. its validation comment). Extraction first, then the
    // phase's lines, netting 8 UNDER the old ceiling; the ceiling follows the
    // file down. Exact count, zero slack.
    // LOWERED 10501 -> 10492 in the phase 12 review round (2026-08-26): the
    // perfect_item ref parse (its slot/bag/item validation and the XOR drop)
    // moved into the pure core server/perfect_item_ref.ts, leaving the case a
    // one-line parse and a one-line dispatch. Exact count, zero slack.
    // LOWERED 10492 -> 10491 at Masterwrought Phase 13 (the orange promotion,
    // 2026-08-27): the masterwork activity-card emit body (dedupe claim,
    // opt-out read, R60 release) moved whole to server/craft_activity.ts,
    // parameterized by kind; the phase's own additions are the legendary
    // observer arm (a second thin call), the perfect_item name parse and
    // content screen, and the eqi `name` allowlist line. Extraction first,
    // then the phase's lines, netting 1 under the old ceiling; the ceiling
    // follows the file down. Exact count, zero slack.
    // LOWERED 10491 -> 10475 at the Masterwrought Phase 13 QA (2026-08-27):
    // the name-screen lane (server/msg_lanes.ts) costs the dispatch one line
    // (the classified lane is consumed instead of a hard-wired 'command'),
    // paid for by the two biome correctness findings the QA's cleanup lane
    // named (the unused bgOriginAt import and the never-called private
    // replaceLiveAccountCosmetics member). Extraction first, then the line;
    // the ceiling follows the file down. Exact count, zero slack.
    // LOWERED 10475 -> 10473 at the phase 13 QA second fix round: the two
    // name-screen refusal frames ride the existing sendChatNotice helper,
    // paying for the cleanPetName import and the shape-first pet_rename arm.
    // LOWERED 10473 -> 10465 at Masterwrought phase 14: the loop's calendar
    // feed block (utcDay/resetDay/eventLeadDay plus its rationale comment)
    // moved into server/sim_calendar_feed.ts, which also feeds the new
    // dailyResetRemainingSec countdown; the ceiling follows the file down.
    // UPSTREAM'S OWN HALF over the remainder of the v0.41.0 span, kept so the
    // merge drops neither parent's record:
    // LOWERED 10644 -> 10632 after the paid guild creation, bounded lazy-load,
    // guild mutation, ledger-prefix, and activity-log delivery coordinators
    // moved behind narrow sibling seams. Exact count, zero slack.
    // LOWERED again at the PR #3670 review-fix round: the interest-candidate
    // helpers moved to server/interest_candidates.ts and the sweep dueness
    // logic landed in storage_purchases.ts, paying for the ledger breach-hook
    // wiring and the event-relay filter. Exact count, zero slack.
    // RE-PINNED at the merge of release/v0.41.0 (tip e19d832b47) into
    // feature/masterwrought (base d3f8bae369). BOTH parent pins for the
    // record: ours 10465, the release 10617. The resolution keeps the
    // packet's heavy_self and interest_policy extractions (the release's five
    // new heavy-self members were relocated into server/heavy_self.ts, and
    // its inline interest helpers gave way to the packet's module), so the
    // merged file falls BELOW both parent pins and the ratchet follows it
    // down: measured 10462 (wc -l < server/game.ts). Exact merged count, zero
    // slack: any further growth reds again.
    // LOWERED at Phase 16 (2026-08-29): the activity-detection chain
    // (detectActivity's else-if body) moved to server/activity_detect.ts
    // behind a deps bag, which also pays for the golden_harvest arm the N10
    // Discord card added there. The file measures 10329
    // (wc -l < server/game.ts). Exact count, zero slack: any further growth
    // reds again.
    // THE RELEASE PARENT'S OWN HALF over the v0.41.0 span (tip 3e801dc925),
    // kept so the merge drops neither parent's record:
    // the raid consolidation moved the ground-telegraph snapshot unit, the forge-portal replay lifecycle, eventAnchor, and the door gate out; exact count.
    // Plus 1 for the Healing Power wire field: the ONE line is maybe('hpw')
    // beside maybe('sp') in the delta-guarded self record; no clean extraction
    // exists for a single serializer line. Exact count.
    // Plus 7 for the crucible_buy command arm: the dispatch case is the
    // heroic_buy shape exactly; validation lives sim-side. Exact count.
    // RE-PINNED at the merge of release/v0.41.0 (tip 3e801dc925, the Ignivar
    // raid span, 294 commits) into feature/masterwrought (base e19d832b47).
    // BOTH parent pins for the record: ours 10329, the release 10612. Measured on
    // the merged tree, never reconciled by arithmetic. Exact merged count,
    // zero slack: any further growth reds again.
    // LOWERED 10298 -> 10294 at Phase 18 (U-SRV-HOT, 2026-08-31): the PERF_TICK_LOG
    // heartbeat's three line formatters and the mob-zone phase-name cluster moved
    // whole to server/tick_perf_log.ts, and the unequipAccountMechChroma hand-roll
    // was deleted for the sim's own unequipWornMechChroma at its one call site;
    // together those paid for the arm-marked heavy-self lines in the perfect_item
    // and farming cases and the blobP99 heartbeat input. Extraction first, then
    // the phase's lines, netting 4 under (wc -l < server/game.ts after biome);
    // LOWERED 10294 -> 10282 at Phase 18 (U-NET-WIRE addendum C, 2026-08-31):
    // routeEvents' once-per-batch chat-flair prologue moved whole to
    // server/chat_flair_stamp.ts (a pure function behind a two-call deps bag,
    // paired suite tests/chat_flair_stamp.test.ts) and the private round2 copy
    // was deleted for the one server/tick_perf_log.ts now exports. That paid
    // for the per-pid routing index's wiring (server/event_pid_index.ts: the
    // build call plus the merged per-session walk) with 12 lines to spare.
    // Extraction first, then the phase's lines; measured with
    // wc -l < server/game.ts after biome. Exact count, zero slack.
    // RE-MEASURED 10282 -> 10294 in the same unit, after the wire half landed:
    // the per-pid index's build call and merged walk, the three discard-class
    // dispatch arms' copy-anchor parse, and the placed feast's crafter-mark
    // wire line. The chat_flair_stamp and round2 extractions above paid the
    // first 12 of those; the rest is the phase's own new surface, so the row
    // sits back at its pre-unit value rather than below it. Exact count.
    // LOWERED 10294 -> 10286 in the same unit, for the perfect_item name screen's
    // narrowing (an offensive name now refuses the frame only on a copy the sim
    // would route to the promotion ladder, and is stripped otherwise). The
    // private chatChannelHint helper moved whole to server/chat_channel_hint.ts,
    // narrowed from the whole ClientSession to the one field it read, which is
    // what let its seven prefix rules get a paired suite at all
    // (tests/chat_channel_hint.test.ts; nothing covered them before). That paid
    // for the dispatch's promoting thunk with 8 lines to spare, so the ceiling
    // follows the file down. Measured with wc -l < server/game.ts after biome.
    // Exact count, zero slack.
    // Re-pinned to the exact merged count of the OSSBrain v0.41.0 base
    // merge: both parents had already ratcheted for their own work, so
    // the composite is the honest size. Exact count, zero slack.
    // RE-PINNED at the TENTH release sync, the merge of release/v0.42.0 (tip
    // 22e909839f, 380 commits) into feature/masterwrought (base e6b8edb375).
    // BOTH parent pins for the record: ours 10286, the release 10641. Measured on
    // the merged tree with wc -l < server/game.ts after the phase-close
    // regeneration, never reconciled by arithmetic: the two arms' extractions
    // compose, so the merged file is BELOW the higher parent. Exact merged
    // count, zero slack: any further growth reds again.
    // LOWERED 10350 -> 10347 at the Masterwrought Phase 19C (D147, the market
    // sold-volume wiring): the dispatch swap to buyWithSoldVolume added one
    // import, and inlining the one-use `delay` helper (a setTimeout promise) and
    // dropping its definition paid for it and then some. Exact count, zero slack.
    // Lowered 10347 -> 10336 in PR 3872 cleanup after removing the unused
    // feast signer wire field plus the retired tutorial dispatch and account-fact
    // plumbing. Measured after formatting; exact count.
    // Perfecting command parsing and naming dispatch now live in
    // server/perfect_item_command.ts; rank exchange remains a thin adapter.
    // LOWERED 10330 -> 10327 at the professions-merge-crucible integration:
    // both this extraction and the Intentional Gathering dispatch trimming
    // (whose own arm read 10333) land together and their savings compose.
    // Measured with wc -l < server/game.ts after biome. Exact count, zero slack.
    // THE RELEASE PARENT'S OWN HALF over this same release/v0.42.0 span, kept
    // so the merge drops neither parent's record: chatChannelHint and
    // chatSenderFlair moved to their own server/ modules; the guild roster
    // purchase rework moved the post-COMMIT save acknowledgement to
    // server/character_save_acknowledge.ts; the Riftbound band item-level
    // ladder collapsed the retired forge enchant arm to a tombstone; the
    // guild roster pages sync re-measured the ladder's 10613 plus theirs' -9;
    // the per-surface action-bar profiles moved the join read, per-profile
    // merge and FIFO write to server/hotbar_layout.ts (HotbarLayoutStore),
    // ratcheting theirs down to 10587.
    // RE-PINNED at this merge of release/v0.42.0 into feature/masterwrought.
    // BOTH parent pins for the record: ours 10327, the release 10587 (base
    // 10641). server/game.ts's own conflicts (owned by a different
    // conflict-resolution unit) are now resolved; the earlier provisional
    // arithmetic estimate (10273) undershot the real merged file, so this is
    // the exact `wc -l < server/game.ts` measurement on the resolved tree.
    // RE-CONFIRMED at the final line-budget reconciliation: still 10291,
    // below both parent pins. Exact merged count, zero slack.
    // Mount skins: bank the coordinator extraction at its measured size.
    // Main hotfix integration: combined extractions, exact merged count.
    // LOWERED 10095 -> 10082 at the account-wide Book of Deeds / Reliquary change:
    // the Book heavy keys moved into server/deeds_wire.ts and the Curator
    // standing stamp into server/curator_standing.ts.
    // Guild board categories: the guild_pledge_settings dispatch arm's field
    // validation moved to server/guild_pledge_settings_cmd.ts. Merged with the
    // account-wide books extraction above; exact merged count, zero slack.
    // LOWERED 10076 -> 9993 at the target-echo fix: the input seq fold (the R9
    // gap booking plus the ack high-water) moved to server/input_seq.ts, now
    // shared by the input frame and the seq-bearing 'target' command. Measured
    // with wc -l < server/game.ts after biome. Exact count, zero slack.
    // Permanent loot quality (PR 4054) base merge: the equipped-instance wire
    // projection moved to server/equipped_instance_wire.ts, composed with the
    // release extractions above. Exact merged count, zero slack.
    // LOWERED 9979 -> 9934 at this release-line reconcile: the guild-bank
    // autosave stall and release loot-quality reductions compose below both
    // parent pins. wc -l on the merged tree. Exact count, zero slack.
    // Release reconciliation: measured merged tree, preserving both extraction sets.
    // LOWERED 9979 -> 9965 by the craft_roll_events change: the ftue_events
    // quest/death record arms of the event drain moved to
    // server/event_record_observers.ts (which also hosts the new craftRoll
    // arm), so the audit landed as a net shrink. Exact count, zero slack.
    // Weekly Vault (PR 4052) integration on the world-quests branch: the
    // guild/weekly bank snapshot emitter moved to its own module (ours 9990
    // against the base 10076), composed at the release/v0.44.0 base merge.
    // Exact merged count, zero slack.
    // Re-pinned at the second release/v0.44.0 base merge into
    // integration/world-quests-v0440 (World PvP, King of the Hill, the Cooldown
    // Manager and the release's later extractions compose with the branch's):
    // exact count measured on the MERGED working tree (wc -l after biome),
    // never reconciled by arithmetic. Zero slack.
    // Re-pinned at the third release/v0.44.0 base merge into
    // integration/world-quests-v0440 (the 2026-09-26 release batch's
    // extractions compose with the branch's): exact count measured on the
    // MERGED working tree (wc -l after biome), never reconciled by arithmetic.
    // Zero slack.
    // Re-pinned at the fourth release/v0.44.0 base merge into
    // integration/world-quests-v0440 (the Eastbrook ferry, PR 4225, composes
    // with the branch's): exact count measured on the MERGED working tree
    // (wc -l after biome), never reconciled by arithmetic. Zero slack.
    // RE-PINNED at the 2026-09-28 release/v0.44.0 merge into feature/buried-hoards
    // (Reuben's call): both parent pins for the record, the release 9827 and the
    // branch 9965; the two sides' additions compose to 9840 by wc -l on the merged
    // tree (after biome). Exact count, zero slack.
    // Referral admission extracts account-bound addPlayer into account_player_join.ts.
    // LOWERED to 9803 by the Drowned Temple lore guide: the nine Dungeon
    // Finder command bodies moved whole to server/dungeon_finder_commands.ts
    // (the farming_commands.ts precedent), buying the guide's answer case and
    // its `gds` wire field (measured).
    // v0.45.0 integration: 9676 on the merged tree (wc -l); the lower of the two
    // parent pins (9769 and PR 4352's 9803) stands.
    // Lowered after the ClaudeCraft Studio merge moved its inline code into
    // sibling modules (v0.45.0); exact count.
    // Studio merge into the v0.45.0 integration: the integration pin 9769 plus
    // the Studio's own delta (9836 - 9840 = -4) gives 9765; re-measure with wc -l.
    // The run readouts of the self record (drun, dgrun, dcompanion, dmarks) moved to
    // dungeon_run_wire.ts with the dungeon objectives tracker. Exact count.
    // LOWERED to 9758 at the v0.45.0 integration merge of #4479's head that moved
    // Deepglass and the Tidehold city out of the Studio import: the integration pin
    // 9764 minus that removal. Exact merged count (wc -l), zero slack.
    // LOWERED 9840 -> 9835 at the release/v0.45.0 merge into feature/mirefen-tavern:
    // the tavern's tick_perf_log.ts mobZonePhase extraction pays for the tavern's wiring. wc -l
    // on the merged tree. Exact count.
    // Guild purchase wiring is paid for by moving quest/delve resync to quest_snapshot_wire.
    // Measured after formatting: 9751, below both merged parent ceilings.
    // LOWERED to 9687 at the merge of PR 4390 (riding ranks) over release/v0.45.0: the
    // identity encoder and account mount items live in sibling modules. wc -l.
    // RE-PINNED to 9690 at the sync with the courier full-bank change (PR 4598): its
    // wiring composes with the extractions above, still under the release 9751. wc -l.
    // 9694 with the difficulty menu fix (PR 4625) merged ahead of its landing. wc -l.
    // Membership boot wiring lives with its service factory.
    // Main ce21c7a66f5 sync: parent pins 9758 (Halloween) and 9693 (main).
    // Exact combined count; the three seasonal wiring lines are preserved.
    // LOWERED to 9694: the raid-marker cases and the social self rows moved to
    // server/marker_commands.ts and server/self_social_wire.ts. wc -l.
    // LOWERED 9694 -> 9684: the corpse-loot wire bits (tap, hcb, ffa, cd) moved
    // to server/corpse_loot_wire.ts with the per-boss lock's new bll. wc -l.
    ceiling: 9684,
    seam: 'a sibling server module; see the hot-path seams in server/CLAUDE.md',
  },
  {
    file: 'src/net/online.ts',
    // RECORDED RAISE at the farming absorb (masterwrought Phase 11d, the
    // fifth-monolith case under ruling 11d-U6-FIFTH): BOTH parents grew the
    // online mirror under one shared 5950 pin (ours +47 for the
    // masterwrought client surface, farming +65 for its farm facet mirror),
    // and the union composes exactly as base 5855 + 47 + 65. Both parent
    // pins for the record: ours 5950, farming 5950. The raise is scoped to
    // this merge-attributable growth, never to growth a phase authors.
    // Payback: Phase 16 (the packet's polish phase). Exact merged count,
    // zero slack: any further growth reds again.
    // RE-PINNED at the Phase 11k QA release sync (the FOURTEENTH sync,
    // release/v0.40.0 b39b16022e to efb1220e85): RECORDED RAISE of exactly the
    // release's own growth, on a row that did not conflict. Base 5855, ours
    // 5967, the release 5877: the union composes exactly as 5967 + 22 (theirs)
    // = 5989, and the merged file measures 5989. Phase 11k authored nothing in
    // the online mirror. Payback stays Phase 16. Exact merged count, zero slack.
    //
    // UPSTREAM'S OWN HALF over the release/v0.41.0 span, kept so the merge drops
    // neither parent's record:
    // Re-pinned to the eastbrook-plus-tutorial integration merge output:
    // both parents' additions combine, so keep the exact merged count.
    // Re-pinned +29 for the guild pledge board: the four one-line command
    // senders, the entity pg/gt decode, and the social-frame pledge-field
    // normalization (wire mirror code that must live on ClientWorld). Exact
    // count.
    // Re-pinned to the exact merged count of the v0.40.0 sync merge: both
    // arms added wire-mirror code, so the merged file lands above either
    // parent pin. Exact count, zero slack.
    // Plus 18 for the guildRoster REST mirror (the signpost guild board's
    // roster drill-in; the cached read lives in server/guild_roster.ts),
    // then re-pinned when the mirror gained the trust-boundary row
    // validation and the 404-vs-transport-failure split, plus the roster
    // class field. Exact count, zero slack.
    // RE-PINNED at the merge of release/v0.41.0 (tip ff2837da1f) into
    // feature/masterwrought (base 9a89e3483e). BOTH parent pins for the record: ours
    // 5989, the release 5855. Set to the exact merged count measured on the
    // merged working tree (wc -l < src/net/online.ts), neither parent's literal. Exact
    // merged count, zero slack: any further growth reds again.
    // RE-PINNED 5967 -> 5926 at Masterwrought Phase 12 (the Perfecting stage,
    // 2026-08-26): the show-jumping race mirror (its shape, the `mntRace`
    // self-snapshot decode, and the four-event fold) moved whole to
    // src/net/mount_race_wire.ts (-73 incl. comments, +5 import and one-line
    // delegates); the phase's own additions are the two IWorldProfessions
    // members perfectItem/perfectingInfo (+27 incl. comments and the two type
    // imports). Extraction first, then the phase's lines, netting 41 UNDER the
    // old ceiling; the ceiling follows the file down. Exact count, zero slack.
    // Release arm, carried for the record: down 5855 -> 5817 at the
    // desktop-signing round: the handoff result validation moved to
    // src/net/desktop_wallet_handoff.ts (parseDesktopWalletHandoffStatus),
    // paying for the stepup action kind.
    // RE-PINNED at the merge of release/v0.41.0 (tip cb10309ba6) into
    // feature/masterwrought (base b02da096dd). BOTH parent pins for the record:
    // ours 5926, the release 5817. The release span's 38-line net shed lands on
    // top of ours (5926 - 38), so the merged file measures 5888
    // (wc -l < src/net/online.ts), neither parent's literal; the ratchet follows
    // it down. Exact merged count, zero slack.
    // UPSTREAM'S OWN HALF over the remainder of the v0.41.0 span, kept so the
    // merge drops neither parent's record:
    // Re-derived at the PR #3670 review-fix round. Against the release/v0.41.0
    // base (5855) the bank-storage file is +66: the ClientWorld half of the
    // new bank/vault IWorld members, thin wiring by design. The review round
    // then LOWERED it from 5939 by folding the four self-key decode blocks
    // into the bank_snapshot_wire sibling.
    // Plus 5 for the groundAimPlacementPreview IWorld member (the placement
    // reticle's true-landing preview; the sanctioned both-worlds seam, a
    // one-line delegate into the shared sim gate). Exact merged count, zero
    // slack.
    // RE-PINNED at the merge of release/v0.41.0 (tip e19d832b47) into
    // feature/masterwrought (base d3f8bae369). BOTH parent pins for the
    // record: ours 5888, the release 5888 (the same literal over different
    // files). Both arms grew the mirror by 71 lines over the base 5817 (the
    // packet's masterwrought client surface; the release's bank/vault mirror
    // plus the ground-aim preview) and the union composes exactly: the merged
    // file measures 5959 (wc -l < src/net/online.ts). INHERITED growth on the
    // release arm; the known both-arms compound. Payback stays Phase 16.
    // Exact merged count, zero slack: any further growth reds again.
    // LOWERED at Phase 16 (2026-08-29): the absorb's recorded +17 raise is
    // PAID (target 5942 by the moved-baseline arithmetic) by folding the mst
    // and cprof self-key decodes into src/net/crafting_wire.ts (the
    // bank_snapshot_wire/mount_race_wire fold shape the row's own history
    // records). The file measures 5922 (wc -l < src/net/online.ts). Exact
    // count, zero slack: any further growth reds again.
    // THE RELEASE PARENT'S OWN HALF over the v0.41.0 span (tip 3e801dc925),
    // kept so the merge drops neither parent's record:
    // Re-pinned at the PR 3676 sixth v0.41.0 sync: the bank-storage arm's +66
    // and this branch's +5 above compose. Measured on the merged tree, never
    // reconciled by arithmetic. Exact count, zero slack.
    // the raid consolidation moved the ground-telegraph wire decoders (ground_telegraph_wire.ts) out; exact count.
    // Plus 2 for the Healing Power mirror: the blankEntity default and the
    // s.hpw ?? fallback beside the existing sp lines; thin wire wiring with no
    // clean extraction. Exact count.
    // Plus 3 for the buyCrucibleVendorItem command mirror (the
    // buyHeroicVendorItem shape exactly). Exact count, zero slack.
    // Plus 4 for the partyTradeMsRemaining IWorld facet delegate (the BoP
    // party trade window countdown vs Date.now(), riftEventMsRemaining's
    // clock). Thin facet wiring with no clean extraction. Exact count.
    // Plus 5 for the Phase B set-bonus mirror: the snapshot decode resolves
    // talent mods through computeCharacterModifiers with the equipment
    // mirror, so worn Crucible tiers read identically in both hosts. Thin
    // wiring to the extracted set_bonus_mods seam. Exact count.
    // Re-pinned to the exact merged count of the ignivar-raid-complete base
    // merge: the base's raid consolidation extracted decoders while this
    // branch added its mirrors; the merge lands both arms. Exact count.
    // Re-pinned again at the PR 3685 base sync: the release arm's Bank
    // Storage wiring and this branch's mirrors both grew the file; the
    // union lands at the count below. Exact merged count, zero headroom.
    // RE-PINNED at the merge of release/v0.41.0 (tip 3e801dc925, the Ignivar
    // raid span, 294 commits) into feature/masterwrought (base e19d832b47).
    // BOTH parent pins for the record: ours 5922, the release 5856. Measured on
    // the merged tree, never reconciled by arithmetic. Exact merged count,
    // LOWERED 5890 -> 5823 at Phase 18 (U-NET-WIRE, 2026-08-31): the whole aura
    // half of applySnapshot moved to src/net/aura_wire_decode.ts, the
    // directory's own "a new decode block is a new sibling" shape (the deadline
    // clock, the in-place fast path that keeps a steady aura set
    // allocation-free at 20 Hz, and every presence-only marker's decode, which
    // had been written out twice inside one method). That paid for the phase's
    // own additions here (the flask marker's mirror, the feast crafter mark,
    // the place_feast slot, the discard-class anchor fields and their sender
    // helper) with 67 lines to spare, so the row follows the file down.
    // Measured with wc -l < src/net/online.ts after biome. Exact count.
    // Re-pinned to the exact merged count of the OSSBrain v0.41.0 base
    // merge: both parents had already ratcheted for their own work, so
    // the composite is the honest size. Exact count, zero slack.
    // RESOLVED for the merge of dca7476e0e (PR #3917,
    // feature/v042-class-rebalance) into this branch (merge-base 7bc787780f,
    // base ceiling 5856). Our own arm had re-pinned to 5802 across the
    // release/v0.42.0 syncs (interp_math, action_bar_upload, and
    // guild_bank_log_mirror extractions) plus the Intentional Gathering
    // professions_self_mirror move. The incoming arm's own copy landed at
    // 5842 via the class-balance ability presentation and Nythraxis ground
    // telegraph extractions. Neither parent pin fits the resolved tree:
    // `wc -l < src/net/online.ts` on the reconciled file measures 5788,
    // below both arms, so the ceiling follows it down. Exact merged count,
    // OSSBrain integration: entity flair decoding moved to net/entity_flair_wire.ts.
    // Measured after formatting; lower the ratchet with the extraction.
    // Main hotfix integration: combined extractions, exact merged count.
    // Down 5540 -> 5506: the CPU-hygiene lot moved the interest-boundary despawn
    // grace to src/net/despawn_grace.ts (5523), and the account-wide Book of Deeds /
    // Reliquary change moved the deeds / Reliquary / account-ledger self-decode
    // into src/net/book_wire.ts. Exact count, zero slack.
    // Guild board categories: the board path builder, the page decode and the
    // pledge-settings frame decode moved to src/net/guild_board_wire.ts. Merged
    // with the book_wire extraction above; exact merged count, zero slack.
    // LOWERED 5498 -> 5426 at the target-echo fix: the pending-target echo
    // decision (the hold, its ack release, the valve) moved to
    // src/net/target_echo.ts, banking the 52 lines of slack the row already
    // carried with it. Measured with wc -l < src/net/online.ts after biome.
    // RE-CONFIRMED at the v0.44 release-line reconciliation after trimming
    // duplicated coordinator prose. Exact formatted count remains 5426.
    // Exact count, zero slack.
    // Weekly Vault (PR 4052) integration on the world-quests branch: the
    // guild-bank self-decode moved to src/net/bank_snapshot_wire.ts (ours 5433
    // against the base 5498), composed at the release/v0.44.0 base merge.
    // Exact merged count, zero slack.
    // Re-pinned at the second release/v0.44.0 base merge into
    // integration/world-quests-v0440 (World PvP, King of the Hill, the Cooldown
    // Manager and the release's later extractions compose with the branch's):
    // exact count measured on the MERGED working tree (wc -l after biome),
    // never reconciled by arithmetic. Zero slack.
    // Re-pinned at the third release/v0.44.0 base merge into
    // integration/world-quests-v0440 (the 2026-09-26 release batch's
    // extractions compose with the branch's): exact count measured on the
    // MERGED working tree (wc -l after biome), never reconciled by arithmetic.
    // Zero slack.
    // Re-pinned at the fourth release/v0.44.0 base merge into
    // integration/world-quests-v0440 (the Eastbrook ferry, PR 4225, composes
    // with the branch's): exact count measured on the MERGED working tree
    // (wc -l after biome), never reconciled by arithmetic. Zero slack.
    // RE-PINNED at the 2026-09-28 release/v0.44.0 merge into feature/buried-hoards
    // (Reuben's call): both parent pins for the record, the release 5354 and the
    // branch 5426; the two sides' additions compose to 5356 by wc -l on the merged
    // tree (after biome). Exact count, zero slack.
    // LOWERED 5356 -> 5355 with the Hollow Crypt rework: the snapshot-head
    // syncs (telegraphs, ferry gates, and the new dungeon gate mirror) moved
    // into src/net/snapshot_head_syncs.ts. wc -l. Exact count.
    // LOWERED to 5347 by the Drowned Temple lore guide: the show-jumping
    // race's countdown projection moved whole to mount_race_wire.ts
    // (mountRaceViewAt), buying the guide's answer send and its `gds` decode
    // (measured).
    // v0.45.0 integration: 5336 on the merged tree (wc -l); the lower of the two
    // parent pins (5347 and PR 4352's 5347) stands.
    // Composes the existing buddy PR additions with integration extractions.
    // Exact merged size; no additional coordinator logic introduced by resolution.
    // Account-social position decoding moved to social_frame_wire.
    // Public character profile REST moved to character_profile; block paging stays intent-only.
    // Lowered after the ClaudeCraft Studio merge moved its inline code into
    // sibling modules (v0.45.0); exact count.
    // Studio merge into the v0.45.0 integration: the integration pin 5342 plus
    // the Studio's own delta (5355 - 5356 = -1) gives 5341; re-measure with wc -l.
    // LOWERED to 5338 at the v0.45.0 integration merge of #4479's head that moved
    // Deepglass and the Tidehold city out of the Studio import: the integration pin
    // 5341 minus that removal. Exact merged count (wc -l), zero slack.
    // LOWERED 5356 -> 5355 at the release/v0.45.0 merge into feature/mirefen-tavern:
    // the tavern's input_signature.ts extraction pays for the tavern's wiring. wc -l on the
    // merged tree. Exact count.
    // LOWERED 5338 -> 5330 at the integration merge of #4525: the reconnect backoff
    // schedule moved into reconnect_policy.ts beside its predicates, paying for the
    // tavern's resting getter and sitOnSeat send. wc -l. Exact count.
    // LOWERED 5330 -> 5326: the corpse-loot decode (tap, hcb, ffa, and the new
    // per-boss lock bll) moved to src/net/corpse_loot_wire.ts, paying for the
    // corpseBossLootDenied read. wc -l. Exact count.
    // LOWERED 5326 -> 5322: an NPC's offers decode (quests, held or not, and
    // vendor stock) moved to src/net/npc_offer_wire.ts. wc -l. Exact count.
    ceiling: 5322,
    seam: 'a src/net sibling module (the refactor/net-online split is the template)',
  },
  {
    file: 'src/game/music.ts',
    // Re-pinned for the Proving Shore dawn-cue merge, then again when the
    // final render replaced the composed themes with a supplied stream-only
    // track; exact merged count.
    // the raid theme registrations were paid for by moving the Gravewyrm Sanctum composer to its sibling module; exact count.
    // Re-pinned 4943 -> 4935: the molten-assembly music row paid for itself by
    // moving the DUNGEON_MUSIC table to dungeon_music_zones.ts. Exact count.
    // Pure location/rift routing moved to music_zones.ts; floor streams reuse the director.
    // Re-pinned 4850 -> 4720: the world quest minigame layer's three director
    // hooks were paid for by moving the note-event primitives (the Inst union,
    // NoteEvent/Theme, and the push* composition helpers) to music_notes.ts.
    // Lowered 4720 -> 4672: the boss-fight loop's asset handling moved to
    // src/game/boss_music_loop.ts with the per-boss fight tracks.
    // Lowered after the ClaudeCraft Studio merge moved its inline code into
    // sibling modules (v0.45.0); exact count.
    // Studio merge into the v0.45.0 integration: the integration pin 4672 plus
    // the Studio's own delta (4716 - 4720 = -4) gives 4668; re-measure with wc -l.
    // Integration merge of #4479 (ClaudeCraft Studio): exact merged count, within
    // the release/v0.45.0 ceiling both merged PRs were held to.
    // LOWERED to 4660 at the v0.45.0 integration merge of #4479's head that moved
    // Deepglass and the Tidehold city out of the Studio import: the integration pin
    // 4671 minus that removal. Exact merged count (wc -l), zero slack.
    ceiling: 4660,
    seam: 'a src/game sibling module (the refactor/game-music split is the template)',
  },
  {
    file: 'src/sim/world.ts',
    // Re-pinned to the eastbrook-plus-tutorial integration merge output:
    // both parents' additions combine, so keep the exact merged count.
    // Re-pinned again for the v0.40.0 sync merge (the release arm's
    // gardenwalk pass rides in beside the tutorial island). Exact count,
    // zero slack.
    // the ember coast tables extracted to content/ember_coast.ts (the
    // vale_coast.ts pattern); the Forgefather's Isle cone rode the freed room.
    // The walkable-lift sum extracted to walk_lifts.ts (the Forgefather
    // stair ramps fold in there), then EMBER_LAVA_POOLS moved home to
    // ember_lava_layout.ts beside its flat-pool sibling (paying for the
    // fortress scatter screen); exact count.
    // Lowered with the Last Keep castle removal: the castle pad chain and
    // the Last Spring's authored bank left the pad chain (keep_site.ts is
    // the pad's new leaf home). Exact count, zero slack.
    // Re-pinned at the 2026-09-07 release/v0.42.0 sync of the Drakelands
    // map-improvements epic (PR #3746): the castle pad chain and the Last Spring bank left with the castle (keep_site.ts holds the new pad). Measured with wc -l on the
    // merged tree. Exact merged count, zero headroom.
    // LOWERED 5216 -> 5194: the Gardenwalk west pass moved to its Thornpeak
    // sibling leaf thornpeak_walk_grades.ts, paying for the hillside pocket
    // grade's region-gated call beside it. Exact count, zero slack.
    // LOWERED 5194 -> 5188 at the merge of release/v0.44.0 into the
    // Eastbrook ferry branch (PR 4225): the release's own extractions plus the
    // ferry's wiring, measured with wc -l on the merged tree. Exact count, zero slack.
    // Lowered after the ClaudeCraft Studio merge moved its inline code into
    // sibling modules (v0.45.0); exact count.
    // Integration merge of #4479 (ClaudeCraft Studio): exact merged count, within
    // the release/v0.45.0 ceiling both merged PRs were held to.
    // Merge of the four dungeon entrances (#4478): both parents' additions combine
    // (ours is the palm scatter's decoration exclusion check), exact merged count,
    // within the release/v0.45.0 ceiling the branch was held to.
    ceiling: 5133,
    seam: 'zone/terrain data as content records; logic as sim sibling modules',
  },
  {
    file: 'server/db.ts',
    // LOWERED 4980 -> 4865 at the Phase 11d QA, the sibling case to server/game.ts
    // above. This row GREW at the absorb rather than falling (4835 to 4865, all of
    // it farming's) and grew straight into pre-existing slack with no row comment,
    // which is the shape that makes a ratchet stop ratcheting. The merged file is
    // theirs' exactly (ours never touched it). Parent pins for the record: ours
    // 4980, farming 4980. Exact merged count, zero slack: any further growth reds
    // again, and the fix is a domain module, not a raise.
    // RE-PINNED at the Phase 11k QA release sync (the FOURTEENTH sync,
    // release/v0.40.0 b39b16022e to efb1220e85): RECORDED RAISE of exactly the
    // release's own growth, on a row that did not conflict. Base 4835, ours
    // 4865, the release 4853: the union composes exactly as 4865 + 18 (theirs)
    // = 4883, and the merged file measures 4883. Phase 11k authored nothing in
    // server/db.ts. Exact merged count, zero slack: the fix stays a domain
    // module, never a raise.
    // RE-PINNED at the merge of release/v0.41.0 (tip ff2837da1f) into
    // feature/masterwrought (base 9a89e3483e): RECORDED RAISE of exactly the
    // release's own growth, on a row that did not conflict (the ratchet rows
    // that break without conflicting). Base 4853, ours 4883 against a 4883
    // file, the release 4864 against its own 4864 file: the union composes
    // exactly as 4883 + 11 (theirs) = 4894, and the merged file measures 4894.
    // The merge authored nothing in server/db.ts. Exact merged count, zero
    // slack: the fix stays a domain module, never a raise.
    // LOWERED 4894 -> 4877 at the Masterwrought Phase 13 QA (2026-08-27): the
    // character UPDATE statement builder (the lease fence shapes plus the
    // size signal) moved whole to server/character_save_statement.ts, paying
    // for the lease-fenced offline writer saveOfflineCharacterState that the
    // clear-item-name strip now rides (the reconnect-window closure). Exact
    // merged count, zero slack.
    // UPSTREAM'S OWN HALF over the remainder of the v0.41.0 span, kept so the
    // merge drops neither parent's record:
    // Raised +29 at the third-round fixes. The substance went to siblings
    // (db_backend_cancel.ts owns the dedicated cancel side pool;
    // BANK_LEDGER_BATCH_RECEIPTS_VALIDATE_SQL lives with its schema in
    // bank_ledger_batch_db.ts; the readback SQL moved beside its builder in
    // bank_ledger_growth_budget.ts); what remains is coordinator wiring none
    // of those can own. Lowered -1 at the fourth-round fixes: the notice
    // filter moved to schema_notices.ts and the connection-budget arithmetic
    // to db_connection_budget.ts. Exact count, zero slack.
    // RE-PINNED at the merge of release/v0.41.0 (tip e19d832b47) into
    // feature/masterwrought (base d3f8bae369). BOTH parent pins for the
    // record: ours 4877, the release 4959. Both arms grew the file (the
    // release's transactional save family and vault ledger wiring; the
    // packet's fence-built statement and offline writer, which the resolution
    // routes every save site through while keeping the release's transactional
    // bodies), so the merged file measures 4999 (wc -l < server/db.ts).
    // INHERITED growth on the release arm. Exact merged count, zero slack:
    // the fix stays a domain module, never a raise.
    // LOWERED 4999 -> 4937 at the Phase 18 database review (2026-08-31). Two
    // extractions paid for that review's own growth and then some: the
    // lease-fenced OFFLINE write moved whole to
    // server/offline_character_save_db.ts (where its three transaction
    // bounds and their rationale now live; db.ts keeps only the binding of
    // the real transaction runner, the way the save family keeps its
    // beginSaveTx binding), and the capped character CREATE moved whole to
    // server/character_create_db.ts, the sibling of the already-extracted
    // server/character_delete_db.ts, re-exported so no caller re-points.
    // The growth they paid for is createCharacterCapped's optional level
    // parameter, which removes the boost roster's nine redundant full-blob
    // rewrites per registration. Exact count, zero slack.
    // bank_ledger_growth_budget.ts); what remains here is coordinator wiring
    // none of those can own: the readback issue-and-warn before COMMIT, the
    // post-listen VALIDATE call in the concurrent-index runner, and the
    // delete call-site handing the dedicated canceller. Lowered -1 at the
    // fourth-round fixes: the notice filter moved to schema_notices.ts (both
    // boot clients now attach the shared forwarder) and the connection-budget
    // arithmetic to db_connection_budget.ts, paying for the VALIDATE's
    // post-unlock restructure in place. Exact count, zero slack.
    // Re-pinned to the exact merged count of the OSSBrain v0.41.0 base
    // merge: both parents had already ratcheted for their own work, so
    // the composite is the honest size. Exact count, zero slack.
    // RE-PINNED at the TENTH release sync, the merge of release/v0.42.0 (tip
    // 22e909839f, 380 commits) into feature/masterwrought (base e6b8edb375).
    // BOTH parent pins for the record: ours 4937, the release 5145. Measured on
    // the merged tree with wc -l < server/db.ts after the phase-close
    // regeneration, never reconciled by arithmetic: the two arms' extractions
    // compose, so the merged file is BELOW the higher parent. Exact merged
    // count, zero slack: any further growth reds again.
    // Lowered 5123 -> 5120 in PR 3872 cleanup after removing the unused bank
    // entitlement character-count subquery. Exact count, zero slack.
    // Account export projection added; obsolete offline moderation prose removed.
    // Measured after formatting, exact count.
    //
    // THE RELEASE PARENT'S OWN HALF over this same release/v0.42.0 span, kept
    // so the merge drops neither parent's record: the two shader-warm
    // perf-report columns paid for themselves by moving the whole
    // client_perf_reports DDL to client_perf_reports_schema.ts; the Realm
    // Builder of the Month roll (PR #3695) left an ensureSchema() residue
    // against server/realm_builder_db.ts; the guild bank transaction history
    // moved the activity log statement to server/guild_bank_log_db.ts,
    // ratcheting theirs down to 5003.
    //
    // RE-PINNED at this merge of release/v0.42.0 into feature/masterwrought.
    // BOTH parent pins for the record: ours 5119, the release 5003 (base
    // 5145). server/db.ts's own conflicts (owned by a different
    // conflict-resolution unit) are now resolved: the arithmetic estimate
    // (5145 + (5119 - 5145) + (5003 - 5145) = 4977) happens to match the
    // exact `wc -l < server/db.ts` measurement on the resolved tree.
    // RE-CONFIRMED at the final line-budget reconciliation: still 4977,
    // below both parent pins. Exact merged count, zero slack.
    // LOWERED 4977 -> 4893 at the OSSBrain v0.42.0 integration database
    // review: the character-lease CRUD (acquireCharacterLease,
    // releaseCharacterLease, heartbeatCharacterLeases,
    // releaseAllCharacterLeases, LEASE_TTL_SECONDS, PROCESS_LEASE_HOLDER)
    // moved whole to server/character_lease_db.ts, the same split as its
    // character_create_db.ts/character_delete_db.ts siblings; the
    // character_leases DDL stays in db.ts's core SCHEMA. PROCESS_LEASE_HOLDER
    // stays imported at the top of db.ts too (the save-family fence sites
    // reach it directly), unlike createCharacterCapped's pure re-export.
    // Exact count, zero slack.
    // Mount skins: bank the coordinator extraction at its measured size.
    // LOWERED 4744 -> 4715 at the account-wide Book of Deeds / Reliquary change:
    // the character_deeds DDL moved into DEEDS_SCHEMA (server/deeds_db.ts) and
    // the new account_relic_finds DDL landed as ACCOUNT_LEDGER_SCHEMA
    // (server/account_ledger_db.ts), both applied by ensureSchema.
    // Guild board categories: topGuilds and its GuildLeaderRow moved whole to
    // server/guild_board_db.ts beside the new officer-roster read. Merged with
    // the DEEDS_SCHEMA / ACCOUNT_LEDGER_SCHEMA move above; exact merged count,
    // zero slack.
    // Referral inserts and eligibility hydration live in referral_armour_db.ts.
    // Composes the existing buddy PR additions with integration extractions.
    // Exact merged size; no additional coordinator logic introduced by resolution.
    ceiling: 4499,
    seam: 'a domain <domain>_db.ts module with its own *_SCHEMA (server/CLAUDE.md)',
  },
  {
    // Entered the ratchet with the hot-path-scale work, alongside the
    // drift-warn extraction (woc_market_drift_warn.ts) that paid for the
    // sweep segment plan; the read caches, price cache, and watchdog are
    // already sibling modules. The qa gate caught the review rounds growing
    // the file past the first snapshot, and the local-ledger arithmetic
    // (woc_market_local_ledgers.ts) moved out to pay for it; the qa
    // session's fix round then paid its own growth with the step-up flow
    // (woc_market_stepup_flow.ts). The retention round then folded the
    // cascade arm's prior-winner fetch into the store and re-pinned at the
    // shrunken count. The figure is the current count, zero headroom; the
    // delivery arms are the next standing candidate.
    // The delivery arms LANDED as the candidate (the escrow write-path
    // rider): the batch driver, both residue converges, the book-once
    // custody rail, the hand-off with its grant ledger, and the return
    // flight moved to server/woc_market_delivery.ts behind a WocDeliveryCtx
    // slice, paying for the rider's drain rung and re-pinning DOWN at the
    // exact count (4484 to 3984). The FIFO close then added the
    // persistGrantSerialized member and its contract doc to the
    // WocMarketCustody interface the coordinator owns (4000), and the
    // rider's review round added the remaining declaration-and-rung
    // surface no sibling can absorb: the escrowSaturated dep with its two
    // pre-burn rungs (a gate refusal must not consume a signed step-up
    // challenge), the recorders' typed contended arms, and the busyParks
    // scope field the delivery budget reads. Exactly 4037, still net 447
    // DOWN across the rider; the ledgers stay on the service (live state)
    // and the bond payout walk is the next standing candidate.
    file: 'server/woc_market.ts',
    // Down 4037 -> 4036 at the rider QA: the delivery-arms extraction left
    // listingReturnCustodyRef imported here with its only use gone to
    // woc_market_delivery.ts. The ratchet's own rule, an extraction lowers
    // the ceiling, applies to the dead line the extraction forgot too.
    // Down 4036 -> 4032 at the Exchange UX round: the pass budgets and
    // deadlines moved to woc_market_budgets.ts (the sibling pattern), which
    // also cleared the 6 lines the file had drifted over this ceiling.
    // Down 4032 -> 3989 at the second round: the stuck-custody monitor
    // vocabulary moved to woc_market_monitor_types.ts (a leaf types module),
    // paying for the seller-history read.
    // Down 3989 -> 3929 at the desktop-signing round: the economy vocabulary
    // (quote legs, price/estimate readouts, WocMarketEconomy) moved to
    // woc_market_economy_types.ts (the monitor-types pattern), paying for the
    // desktopHandoff registrar dep and its four registration call sites.
    // Down 3929 -> 3924 on the release arm: the operator listing and p2p row
    // vocabulary moved to woc_market_ops.ts instead of growing this
    // coordinator.
    // Re-pinned at the third release/v0.41.0 sync into the bank-storage branch:
    // the merged file lands six lines under the release's own pin, so the
    // ratchet follows it down. Measured on the merged tree. Exact count.
    // Re-pinned at the fourth release/v0.41.0 sync (release tip 8592df3866,
    // the operator-listing batch above): the merged file again lands below
    // both parent pins and the ratchet follows it down. Measured on the
    // merged tree. Exact count.
    // Re-pinned to the exact merged count of the OSSBrain v0.41.0 base
    // merge: both parents had already ratcheted for their own work, so
    // the composite is the honest size. Exact count, zero slack.
    // Down 3945 -> 3943 at the Sales History tab: the sale/query/seller read
    // types moved to woc_market_sale_types.ts (the economy-types leaf
    // pattern), which more than paid for the realmSalesHistory read added
    // here. Measured on the v0.43.0-rebased tree. Exact count, zero slack.
    ceiling: 3943,
    seam: 'a woc_market_<thing>.ts sibling behind WocMarketDeps (the drift-warn split is the template)',
  },
  {
    file: 'src/render/foliage.ts',
    // Re-pinned to the eastbrook-plus-tutorial integration merge output:
    // both parents' additions combine, so keep the exact merged count.
    // Lowered after extracting the world trees' camera-occluder fade (the
    // hideable records, the trunk hit test, the gated instance/ghost swap)
    // into src/render/tree_hide_fade.ts.
    // Lowered after the ClaudeCraft Studio merge moved its inline code into
    // sibling modules (v0.45.0); exact count.
    // Merge of the four dungeon entrances (#4478): both parents' additions combine
    // (ours is the paved causeway import), exact merged count, within the
    // release/v0.45.0 ceiling the branch was held to.
    // v0.45 integration sync at 78c350c8d55 into cel-shading-rnd:
    // parent pins 3996 and 3864; combined existing wiring,
    // exact merged count with no new coordinator behavior or slack.
    ceiling: 3867,
    seam: 'a new src/render/<thing>.ts module (src/render/CLAUDE.md)',
  },
  {
    file: 'src/render/nameplate_canvas.ts',
    // The release's own row (the deed-border-cartouche packet) pinned 852
    // as deliberate headroom when the file was 842 and never re-pinned after
    // it grew to 851; taken to the exact merged count at the 11l QA's
    // sixteenth sync (release tip 9a89e3483e, merge 7553c795) under this
    // branch's per-row zero-slack posture. UPSTREAM-OWNED ROW: the next sync
    // that re-pins it conflicts here, and a release-side growth to exactly
    // 852 (green upstream) lands red on this branch; both are loud, never a
    // skip. Resolve by keeping OURS at the exact merged count, not theirs.
    //
    // UPSTREAM'S OWN HALF over the release/v0.41.0 span, kept so the merge drops
    // neither parent's record:
    // Re-pinned at the deed-cartouche base merge: the release arm's heraldry
    // (+70, one line under the old pin on its own tree) and this branch's
    // pledge nameplate line (+13) compound in the merged file. Exact count,
    // zero slack.
    // RE-PINNED at the merge of release/v0.41.0 (tip ff2837da1f) into
    // feature/masterwrought (base 9a89e3483e). BOTH parent pins for the record: ours
    // 851, the release 864. Set to the exact merged count measured on the
    // merged working tree (wc -l < src/render/nameplate_canvas.ts), neither
    // parent's literal. Exact
    // merged count, zero slack: any further growth reds again.
    // RE-PINNED at the merge of release/v0.41.0 (tip 3e801dc925, the Ignivar
    // raid span) into feature/masterwrought (base e19d832b47): this row did not
    // conflict, and that is exactly why it is measured (a conflict marks
    // disagreement about TEXT; this gate is about SIZE). BOTH parent pins for
    // the record: ours 864, the release 864. Measured on the merged tree,
    // never reconciled by arithmetic. Exact merged count, zero slack.
    // Corpse icon dispatch and marker tones moved to nameplate_markers.
    //
    // THE RELEASE PARENT'S OWN HALF over the release/v0.42.0 span, kept so the
    // merge drops neither parent's record: LOWERED for the nameplate dot row,
    // the row's drawing moved to nameplate_dot_row.ts and the image cache to
    // nameplate_image_cache.ts, which more than paid for the new draw step
    // (theirs 864 -> 848).
    // RE-PINNED at the merge of release/v0.42.0 into feature/masterwrought.
    // BOTH parent pins for the record: ours 856, the release 848. The merged
    // file lands BELOW both parent pins (neither side's extraction covers the
    // other's, and the union composes below both), so the ratchet follows it
    // down: measured 841 (wc -l < src/render/nameplate_canvas.ts). Exact
    // merged count, zero slack: any further growth reds again.
    // OSSBrain integration: canvas drawing primitives moved to nameplate_paint_primitives.ts.
    // Measured after formatting; lower the ratchet with the extraction.
    // LOWERED 827 -> 826 at World PvP (PR 4146 review): the state gained the pvpFlag
    // the name row was built with, paid for by three comment trims. Exact count
    // (wc -l < src/render/nameplate_canvas.ts), zero slack.
    // LOWERED 826 -> 823 at World PvP bounties: the state gained the bounty bit
    // and the name row its blood-red fills, paid for by moving every tag fill
    // rule (the guild colour tiers included) to nameplate_tag_fill_core.ts.
    // Exact count (wc -l < src/render/nameplate_canvas.ts), zero slack.
    // LOWERED 826 -> 792 at the Style of Enemy Highlight options: the text pens
    // moved to nameplate_text_styles.ts and the new target cues (framed plate,
    // overhead chevron, screen-edge arrow) draw from nameplate_target_highlight.ts,
    // leaving only their call sites here. wc -l after biome. Exact count, zero slack.
    // Keep inherited bounty/tag fills beside the extracted pens and new cues.
    ceiling: 797,
    seam: 'the pure src/render/nameplate_heraldry_core.ts geometry module',
  },
  {
    file: 'src/sim/colliders.ts',
    // Re-pinned to the integration merge of the latest v0.40.0 (the touch UI
    // rework); exact merged count.
    // Re-pinned after the interior-collider-set assembly extraction to
    // interior_collider_sets.ts (which appends the Ignivar authored prop
    // colliders). Exact count, zero slack.
    // the dungeon-door jamb block extracted to dungeon_door_jambs.ts; the
    // fortress collider hook rode the freed room
    // Lowered with the Last Keep castle removal: the keep's wall-ledge and
    // parapet collider loops retired (Dawnhold keeps its own). Exact
    // count, zero slack.
    // Lowered again with the Wildheart static-set assembly moved beside its
    // field data (wildheart_field.ts); the pass-under balcony clause rode
    // the freed room. Exact count, zero slack.
    // Re-pinned at the 2026-09-07 release/v0.42.0 sync of the Drakelands
    // map-improvements epic (PR #3746): the keep wall-ledge and parapet loops retired and the Wildheart static set moved beside its field data. Measured with wc -l on the
    // merged tree. Exact merged count, zero headroom.
    // LOWERED 2548 -> 2513 at the Eastbrook ferry's Phase 2, though the FILE grew from
    // 2486 to 2513 into the row's slack: the berth gate bookkeeping (setColliderGateOpen,
    // gridIndex-ordered reopen, lazy wishes) needs the grid's private state, net of the
    // decoration collider builder moving out to decoration_collider.ts. wc -l. Exact count.
    // LOWERED 2513 -> 2486 with the Hollow Crypt rework: the static interior
    // collider table and interiorCollidersFor moved into interior_collider_sets.ts
    // (which now also applies the per-slot dungeon gate view). wc -l. Exact count.
    // LOWERED 2486 -> 2392 with the interior collider cell index: the push-out
    // kernel (pushOut, resolveAgainst, passesOver, rotY, colliderTopAt) moved
    // verbatim to collider_pushout.ts, the index itself is
    // interior_collider_cells.ts. wc -l. Exact count.
    // Lowered after the ClaudeCraft Studio merge moved its inline code into
    // sibling modules (v0.45.0); exact count.
    // Integration merge of #4479 (ClaudeCraft Studio): exact merged count, within
    // the release/v0.45.0 ceiling both merged PRs were held to (Studio moved
    // crossesFence to fence_crossing.ts).
    // LOWERED 2352 -> 2336 with the Fallen Chapel: the ruin ring's column
    // layout moved to prop_layout.ts ruinRingColumns (shared with the
    // renderer, and able to omit a column); a bare ring skips its loop.
    // wc -l. Exact merged count.
    // LOWERED 2336 -> 2327 with Eastbrook's placed buildings: the building
    // record's collider (its box, plus one per solid annex of a placed
    // building) moved to authored_town_buildings.ts buildingRecordColliders.
    // wc -l. Exact count.
    // LOWERED 2327 -> 2288 with the open Fenbridge: the palisade's
    // full-height wall arm and the gate-arch jamb block retired with the
    // ring. wc -l. Exact count.
    // LOWERED 2288 -> 2281 with the Mirefen mudfin huts: the mud hut collider
    // moved to mudfin_huts.ts mudHutCollider, beside the table the renderer
    // draws the huts from. wc -l. Exact count.
    ceiling: 2279,
    seam: 'per-zone collider data beside the zone content; shared logic stays here',
  },
  {
    // Newly tracked. It was already larger than several budgeted files and had
    // no row at all, so it was drifting unwatched: this branch's interior
    // resource-lifecycle work grew it from 2807 to the count below even after
    // extracting src/render/interior_resource_lifecycle.ts. Pinned at the exact
    // current count per the ratchet's rule; any further growth reds, and the
    // fix is extraction behind the seam named here.
    file: 'src/render/dungeon.ts',
    // Lowered after extracting the arena-wall camera-occluder fade (footprint
    // hit test plus the per-frame gated step) into src/render/arena_wall_fade.ts.
    // the raid consolidation moved the arena-wall occlusion core, the pending-wall builder, and the ignivar tile loaders out; exact count.
    // Re-pinned after the addTorchGlow extraction to torch_glow_decal.ts
    // (shared with the Ignivar dressing glow pools), net of the ignivar
    // pillar-swap gate; then again after the banner picking moved to
    // dungeon_banner_core.ts (paying for the ignivar banner suppression
    // gates and the torch-tuck fix). Exact count, zero slack.
    // Re-pinned 2715 -> 2463 for the lava-moat wiring: the floor/quad/wall kind
    // pickers moved to dungeon_tile_kind_core.ts (the banner-core pattern).
    // Re-pinned 2463 -> 2433 for the raid wall backface cull: the hideable-wall
    // update loop moved to dungeon_wall_occlusion.ts and the torch palette
    // table to dungeon_torch_colors.ts (re-counted after the raid-complete
    // floor-coverage merge). Exact count, zero slack.
    // The v0.41.0 sync absorbed release's arena_wall_fade.ts (the gated
    // sightline fade) into dungeon_wall_occlusion.ts, which now drives both
    // occlusion modes; the deleted module's pins moved with it
    // (tests/occluder_fade_gate.test.ts).
    // Re-pinned to the exact merged count of the v0.41.0 base sync into the
    // raid branch: both arms extracted and added independently, so neither
    // parent pin fits the combined file; the merged count is the honest bound.
    // RE-PINNED at the merge of release/v0.41.0 (tip 3e801dc925, the Ignivar
    // raid span) into feature/masterwrought (base e19d832b47): this row did not
    // conflict, and that is exactly why it is measured (a conflict marks
    // disagreement about TEXT; this gate is about SIZE). BOTH parent pins for
    // the record: ours 2804, the release 2433. Measured on the merged tree,
    // never reconciled by arithmetic. Exact merged count, zero slack.
    // Lowered again after the dais foundation-block stacking (and its
    // per-position hash) moved to src/render/dais_blocks_core.ts for the
    // Nythraxis flanking platforms (v0.42.2). Exact count, zero slack.
    // Lowered 2420 -> 2411: the open-air field builders moved to
    // src/render/open_air_fields.ts (the Drowned Temple joined that table).
    // Lowered 2411 -> 2364: the Drowned Temple water sheet's shaders moved to
    // src/render/temple_water_shader.ts with the camera-relative floor fix.
    // Lowered 2364 -> 2362: the open-air arm's placement moved into the
    // roster that draws only the field the player stands in
    // (src/render/open_air_field_visibility_core.ts). Exact count, zero slack.
    // Lowered after the ClaudeCraft Studio merge moved its inline code into
    // sibling modules (v0.45.0); exact count.
    // Studio merge into the v0.45.0 integration: the integration pin 2362 plus
    // the Studio's own delta (2414 - 2420 = -6) gives 2356; re-measure with wc -l.
    // Integration merge of #4479 (ClaudeCraft Studio): exact merged count, within
    // the release/v0.45.0 ceiling both merged PRs were held to.
    ceiling: 2414,
    seam: 'a new src/render/<thing>.ts module (src/render/CLAUDE.md)',
  },
  {
    // Newly tracked, on the QA gate's finding rather than on a size threshold.
    // Bank Storage phase 12 added the Strongbox Charters category here and grew
    // the file by about sixty percent in one change. The logic itself went to
    // siblings the right way (the fit gate lives in the DOM-free
    // src/ui/woc_store_view.ts, the idempotency-key lifecycle in the pure
    // src/ui/store_purchase_intent.ts), but the painter half, the purchase flow
    // and the copy mappers all landed in this coordinator, and the file had no
    // row, so it was drifting unwatched exactly like dungeon.ts above.
    //
    // Phase 12 QA TOOK that first extraction: the copy mappers (charterName,
    // charterGrantedText, charterRefusalText) and charterCardHtml moved to the
    // DOM-free src/ui/charter_card_view.ts, which needs none of this window's
    // private mutable state. The ceiling is LOWERED to the post-extraction
    // count, so the headroom the move bought is banked rather than spent. The
    // QA took the section markup with it (charterSectionHtml), so the whole
    // charter PRESENTATION half now lives behind the seam and the coordinator
    // keeps only the purchase flow and the state it owns. The next clean
    // extraction is the armory's twin (armoryCardHtml, armoryClassChipsHtml,
    // armorySectionHtml).
    file: 'src/ui/daily_rewards_window.ts',
    // LOWERED 1365 -> 1343 by Bank Storage phase 15, which took the extraction
    // named above: the armory's twin (armorySectionHtml, armoryCardHtml,
    // armoryClassChipsHtml) moved to the DOM-free src/ui/armory_card_view.ts,
    // beside charter_card_view.ts. The move bought forty-three lines and the
    // phase's own two review rounds SPENT twenty-one of them on the fixes those
    // rounds found (the background-paint focus exemption, the second call site
    // round two caught, and the comments for both), which is why the honest
    // number was 1343 rather than the 1322 the first pass measured. Spending the
    // room on the change that bought it is the point: it is what let two reviewed
    // fixes land at a file with zero slack, with no raise.
    //
    // LOWERED AGAIN 1343 -> 1331 by Phase 15 QA, which paid for four more fixes
    // with two more extractions rather than a raise: the focus decision and its
    // DOM ladder to src/ui/store_focus_policy.ts (the background exemption and
    // the degrade rule are unit-tested there now), and the charter fit memory
    // (the server's refusals plus the last painted ladder count, which
    // invalidate each other) to the pure src/ui/charter_fit_memory.ts.
    // (That comment's own next target, the spin/wheel overlay, SHIPPED in Bank
    // Storage phase 17; the current one is named at the end of this row.)
    // LOWERED 1331 -> 1329 at the fifth release/v0.40.0 sync. The release moved
    // the dollar formatting into src/ui/usd_text.ts and this file's three call
    // sites became one-liners, so the merged file is two lines smaller than the
    // branch pin. The ratchet only works if it tightens after an extraction,
    // including one the other arm owns: the slack is banked, never spent.
    //
    // LOWERED 1329 -> 1306 by Bank Storage phase 17, in two goes. The spin/wheel
    // overlay this comment names as the next target split into a pure core
    // (src/ui/daily_rewards_spin_view.ts) and a thin painter
    // (src/ui/daily_rewards_spin_controller.ts, named for the suffix the painter
    // gate sweeps, so the cold contract this code held inside the window came
    // with it), which paid for the store's error-body focus fix. Then the
    // phase's review round spent that room and more, so the rank panels
    // (leaderboard and payout history) followed to
    // src/ui/daily_rewards_ranks_view.ts rather than the ceiling going up: a
    // raise is a maintainer decision, and the fixes were paid for the way
    // everything else in the phase was.
    //
    // LOWERED AGAIN 1306 -> 1281 in the same phase's fix-round review, which found
    // the error-body reachability claim wrong and cost three lines to correct in
    // a file with none. The wallet LOCK card followed to
    // src/ui/daily_rewards_wallet_card_view.ts rather than the ceiling going up,
    // and its ban arm (which must render nothing, because a banned player is told
    // elsewhere and must not be invited to connect a wallet) got the arm it never
    // had. Three extractions in one phase is what a zero-slack file costs when
    // its review round is doing its job.
    //
    // The next clean extraction is the summary / tasks markup pair, the last of
    // the rewards tab still built inside the window.
    // LOWERED 1281 -> 1264 by the Store lifecycle extraction: ordered snapshot
    // ownership and prompt invalidation moved to store_surface_runtime.ts, and
    // the full guarded skin purchase flow moved to store_armory_purchase.ts.
    // The new Store-owned modal itself lives in store_decision_prompt.ts, while
    // the cold shell markup moved to daily_rewards_chrome_view.ts.
    // LOWERED 1264 -> 1262 by the Cluckwork Mech Bird store mount (PR #3464): the
    // Machine Stable strip landed as src/ui/store_mount_card_view.ts (markup) +
    // src/ui/store_mount_purchase.ts (the spend controller), the store body's
    // button wiring moved to src/ui/store_body_actions.ts, and both grant-SKU
    // controllers now build over one seam object (store_spend_controllers.ts).
    // Summary and countdown formatting live in daily_rewards_chrome_view.ts.
    ceiling: 1249,
    seam: 'a pure view-core plus a thin painter sibling (src/ui/CLAUDE.md)',
  },
  {
    // ADDED by Bank Storage phase 13, for the reason phase 12 QA added the
    // daily_rewards_window row above: this file had no row, and a file with no
    // row is exactly where unwatched growth accumulates. It carried the
    // Materials Vault tab, the socket row and the capacity meter across this
    // packet and then took the Claudium rung purchase, and "not in the ratchet"
    // is an argument from the gate, not from the module-first rule.
    //
    // The phase's own logic did go to siblings correctly (the pure model in
    // src/ui/bank_view.ts, the copy mappers and both pieces of markup in
    // src/ui/bank_rung_view.ts, the spend seam in
    // src/ui/claudium_purchase_bridge.ts, the intent ledger reused whole); what
    // stayed is the flow and the state it owns, which is the right side of the
    // line. Pinned at the exact count, zero slack: any further growth reds.
    //
    // (That target, the bonus-slots footer, SHIPPED in Bank Storage phase 17
    // alongside ruling 30's controller; the current one is named at the end of
    // this row.)
    // Re-pinned at the third release/v0.44.0 base merge into
    // integration/world-quests-v0440: the release's vault search caret restore
    // (restoreSearchCaret) composes with the branch's tree. wc -l on the merged
    // tree. Exact count, zero slack.
    file: 'src/ui/bank_window.ts',
    // LOWERED 2127 -> 2124 by Bank Storage phase 16. Making the rung ledger
    // DURABLE needed a line in a file with zero slack, and the wiring paid for
    // itself: the ledger factory moved behind src/ui/purchase_intent_durability.ts,
    // which owns the key minter too, so this file's five-line store_purchase_intent
    // import and its separate minter import collapse into two lines and the field
    // initializer stays one line for one line. The ratchet's own rule, an
    // extraction lowers the ceiling in the same change. Exact count, zero slack.
    //
    // LOWERED 2124 -> 1945 by Bank Storage phase 17, which took BOTH of this
    // row's named targets. The bonus-slots footer this comment names went to the
    // pure src/ui/bank_bonus_view.ts, and the rung purchase state machine
    // (ruling 30, deferred by three phases because moving a live money path
    // during a QA round ships a large unreviewed refactor behind small reviewed
    // ones) went to src/ui/bank_rung_purchase_core.ts. The window keeps what
    // needs the window: the modal confirm and its focus capture, the live-DOM
    // busy write, the live-region announcement, the repaint, and the two markup
    // builders that read purchase state at build time.
    //
    // The pin is the HONEST post-fix-round count, not the number the extractions
    // first measured: the phase's own review round spent part of what they
    // bought on the fixes it found, which is what the room was for, and pinning
    // the pre-fix number would have been a raise wearing a ratchet's clothes.
    //
    // LOWERED 1945 -> 1941 by Bank Storage phase 18, on the same terms. Making
    // the pane's scroll offset FOLLOW its scroller needed lines in a file with
    // zero slack, and the meter's copy paid for them: its accessible name and
    // its tooltip body are a pure function of the meter model and went to
    // src/ui/bank_meter_view.ts, while the window kept the element, the tab
    // stop, the custom properties and the tooltip ATTACH. Measured after the
    // review round rather than after the extraction, the phase 17 rule.
    //
    // The next clean extraction is the remaining bag-socket row
    // (buildSocketRow), whose cells are already a pure model in bank_view.ts.
    // LOWERED 1941 -> 1928 after the socket prompt's consent/echo state and
    // DOM feedback moved behind bank_socket_purchase_core/controller, with the
    // family live-region mechanics shared through bank_status_line.ts.
    // RE-PINNED at the merge of release/v0.41.0 (tip e19d832b47) into
    // feature/masterwrought (base d3f8bae369). This row arrives WITH the
    // merge (the release minted it at 1928); the packet's phase 14 arm had
    // already grown the file by 13 (the wornItemCellParts worn-compare
    // wiring), authored before the row existed on this branch. Measured on
    // the merged tree: 1941 (wc -l < src/ui/bank_window.ts). Exact merged
    // count, zero slack: any further growth reds again.
    //
    // LOWERED 1941 -> 1937 by the localized bank-search unit, on the same
    // terms. Matching and name-sorting on the name the CELL shows (so a
    // renamed legendary is findable under the name the player can see) needed
    // a line in a file with zero slack, and the rule it needed paid for
    // itself: resolving a slot to its cell name is a pure function of the def,
    // the copy and the active language, so it went to
    // src/ui/bank_item_name_core.ts and the window's private method went with
    // it. Measured after the fix round, the phase 17 rule.
    // LOWERED 1937 -> 1859: personal bank item painting now lives in
    // personal_bank_item_cell.ts; this coordinator only composes the cell.
    //
    // THE RELEASE PARENT'S OWN HALF over this same release/v0.42.0 span, kept
    // so the merge drops neither parent's record: the guild bank history
    // search moved the search-box focus + caret carry to
    // src/ui/bank_search_focus.ts; the history review moved the guild and
    // vault focus-key annotators to src/ui/bank_focus_keys.ts, ratcheting
    // theirs down to 1879.
    //
    // RE-PINNED at this merge of release/v0.42.0 into feature/masterwrought.
    // BOTH parent pins for the record: ours 1859, the release 1879 (base
    // 1928). src/ui/bank_window.ts's own conflict (owned by a different
    // conflict-resolution unit) is now resolved: the arithmetic estimate
    // (1928 + (1859 - 1928) + (1879 - 1928) = 1810) happens to match the
    // exact `wc -l < src/ui/bank_window.ts` measurement on the resolved tree.
    // RE-CONFIRMED at the final line-budget reconciliation: still 1810,
    // below both parent pins. Exact merged count, zero slack.
    // Held by extracting the pane tab model and markup to bank_tabs_view.
    // Weekly reward host binding now lives with the weekly pane.
    // Account panel eligibility and request guards moved beside its painter.
    ceiling: 1782,
    seam: 'a pure view-core plus a thin painter sibling (src/ui/CLAUDE.md)',
  },
  {
    // ADDED by Masterwrought Phase 17 (the closing QA), on the frontend
    // reviewer's note and the daily_rewards_window precedent: the two largest
    // painters of the src/ui/hud/professions/ domain each grew about ten
    // percent across the packet's phases and neither had a row, and a file
    // with no row is exactly where unwatched growth accumulates. The domain's
    // logic went to siblings correctly (professions_view.ts and the family
    // view-cores carry the models); what stays is the flow and the DOM state
    // it owns. Pinned at the exact count, zero slack: the next professions
    // feature lands as a sibling module behind the domain barrel, never as
    // another method cluster here.
    file: 'src/ui/hud/professions/professions_window.ts',
    // Harvest entry chrome and bindings now live in a sibling controller.
    // LOWERED 847 -> 824 on the redesign review: the craft row's role and
    // ceiling chip labels and its next-unlock line moved to
    // src/ui/hud/professions/craft_row_labels.ts. Exact count, zero slack.
    ceiling: 824,
    seam: 'a pure view-core plus a thin painter sibling (src/ui/hud/CLAUDE.md)',
  },
  {
    // ADDED with the row above, same phase, same reasoning, same seam. The
    // crafting window composes the family view-cores; growth belongs in a
    // sibling module behind src/ui/hud/professions/index.ts.
    // LOWERED 774 -> 766 at the Intentional Gathering packet: the gathering-
    // goal Track control moved to
    // src/ui/hud/professions/gathering_goal_track_row.ts, and the
    // apex-channel-to-translation-key table moved to apex_recipe_view.ts.
    // Exact count, zero slack.
    file: 'src/ui/hud/professions/crafting_window.ts',
    // LOWERED 771 -> 747 on the redesign review: the difficulty label table and
    // the cast-duration chip text moved to
    // src/ui/hud/professions/craft_row_chip_text.ts. Exact count, zero slack.
    ceiling: 747,
    seam: 'a pure view-core plus a thin painter sibling (src/ui/hud/CLAUDE.md)',
  },
];

function countLines(absPath: string): number {
  const content = readFileSync(absPath, 'utf8');
  return (content.match(/\n/g) ?? []).length;
}

describe('monolith line-count ratchet', () => {
  it('every tracked monolith still exists (a split or rename must update its row)', () => {
    const missing = MONOLITHS.filter((row) => !existsSync(join(repoRoot, row.file))).map(
      (row) => row.file,
    );
    expect(
      missing,
      `Tracked monolith file(s) missing: ${missing.join(', ')}. If a file was split or ` +
        'renamed (good!), update or remove its row in tests/monolith_budget.test.ts in the ' +
        'same change.',
    ).toEqual([]);
  });

  for (const row of MONOLITHS) {
    it(`${row.file} stays at or under ${row.ceiling} lines`, () => {
      const absPath = join(repoRoot, row.file);
      if (!existsSync(absPath)) return; // reported by the existence check above
      const lines = countLines(absPath);
      expect(
        lines,
        `${row.file} is ${lines} lines, over its ${row.ceiling}-line ceiling. Do not add ` +
          `to this file: extract the new logic into ${row.seam}. See the ratchet policy in ` +
          'the header of tests/monolith_budget.test.ts and the extract-and-test skill. ' +
          'After extracting, lower this ceiling to the new size plus a small margin.',
      ).toBeLessThanOrEqual(row.ceiling);
    });
  }

  it('ceilings stay honest: no tracked file sits more than 400 lines under its ceiling', () => {
    // A ceiling far above the real size is a dead gate: after an extraction shrinks a
    // file, re-pin its ceiling downward. 400 gives room for organic drift between pins.
    const slack = MONOLITHS.filter((row) => {
      const absPath = join(repoRoot, row.file);
      if (!existsSync(absPath)) return false;
      return row.ceiling - countLines(absPath) > 400;
    }).map((row) => `${row.file} (ceiling ${row.ceiling})`);
    expect(
      slack,
      `Ceiling(s) far above the real file size: ${slack.join(', ')}. Lower them in ` +
        'tests/monolith_budget.test.ts so the ratchet keeps tension.',
    ).toEqual([]);
  });
});
