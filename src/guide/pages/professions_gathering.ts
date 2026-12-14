// Per-gathering-profession reference page (/wiki/professions/<id>), one module
// for every gathering trade (the classes-page parameterized precedent). A
// trade renders only the sections whose data exists; the tools and nodes
// sections length-guard rather than print prose over an empty table (farming
// ships its hoe ladder but deliberately no nodes: it is fishing-shaped on
// land, so its nodes section stays guarded off forever, and it carries its
// own planting-loop section instead, the fishing sections' precedent).
// Renders entirely from GUIDE_PROF_* generated data plus guide.*
// t() keys; item/vendor names are baked English proper nouns and
// profession/quality labels localize via their existing catalog keys.
// TRANSPARENCY POLICY: professions pages publish EXACT
// numbers (cast timing, band thresholds, odds, prices); the mirrored accuracy
// guards live in tests/guide.test.ts.

import {
  TIER2_TOOL_GATE_PROFICIENCY,
  TIER3_TOOL_GATE_PROFICIENCY,
} from '../../sim/content/vendor_row_gates';
import { esc } from '../../ui/esc';
import { formatMoney, formatNumber, type TranslationKey, t } from '../../ui/i18n';
import {
  GUIDE_PROF_CURVE,
  GUIDE_PROF_GATHERING,
  type GuideProfGathering,
  type GuideProfTool,
} from '../content.generated';
import { hrefFor } from '../routes';
import { paras, related } from './ui';

export function gatheringLabel(id: string): string {
  return t(`hudChrome.gathering.${id}` as TranslationKey);
}
const qualityLabel = (q: string): string => t(`itemUi.quality.${q}` as TranslationKey);

export function gatheringById(id: string): GuideProfGathering | undefined {
  return GUIDE_PROF_GATHERING.find((g) => g.id === id);
}

// The Source cell's one decision, flattened: crafted tools name their craft
// and, when a delve counter also stocks them, the Marks price behind its
// clears gate (the ten top tools, eight until masterwrought Phase 11j put both
// crafted hoe rungs on the counter; naming only the craft made the table
// contradict the prose above it); bought tools name their counter.
function toolSource(tool: GuideProfTool): string {
  if (tool.craftedBy) {
    const craft = t(`hudChrome.craftName.${tool.craftedBy}` as TranslationKey);
    if (tool.priceMarks == null) return t('guide.profPages.toolCrafted', { craft });
    const marks = formatNumber(tool.priceMarks);
    return tool.marksHeroicClear
      ? t('guide.profPages.toolCraftedOrMarksHeroic', { craft, marks })
      : t('guide.profPages.toolCraftedOrMarks', { craft, marks });
  }
  if (tool.vendors.length > 0) {
    return t('guide.profPages.toolVendor', {
      name: tool.vendors[0].name,
      hub: tool.vendors[0].hub,
    });
  }
  return t('guide.profPages.toolUnavailable');
}

function toolRow(tool: GuideProfTool): string {
  const source = toolSource(tool);
  // R22: the wield requirement the harvest gate enforces, or None for tier 1
  // and every rod (rods are the structural exemption).
  const wield =
    tool.wieldProficiency != null
      ? formatNumber(tool.wieldProficiency)
      : t('guide.profPages.wieldNone');
  return `<tr>
      <td class="q-${esc(tool.quality)}">${esc(tool.name)}</td>
      <td>${esc(formatNumber(tool.tier))}</td>
      <td>${esc(qualityLabel(tool.quality))}</td>
      <td>${esc(wield)}</td>
      <td>${esc(tool.priceCopper != null ? formatMoney(tool.priceCopper) : t('guide.profPages.priceNone'))}</td>
      <td>${esc(source)}</td>
    </tr>`;
}

function toolsSection(g: GuideProfGathering): string {
  // A trade with no tool ladder must render NOTHING here: the note
  // interpolates the live gate constants, and prose about a vendor ladder
  // that does not exist reads as invented content on a public page. Every
  // shipped trade carries a ladder today (farming's hoes landed with the
  // crop-ladder phase), so the guard is for the next registered-early trade.
  if (!g.tools.length) return '';
  return `<section class="guide-block" id="prof-tools">
      <h2>${esc(t('guide.profPages.toolsHeading'))}</h2>
      ${paras('guide.profPages.toolsNoteFishingPageMarks', {
        // Fed from the live gate constants, the sibling sections' idiom
        // (rhythmBody takes the cast curve, nodesNote the respawn), so a
        // retune moves the prose in every locale instead of leaving a
        // stale number behind in each of them. Named ...Prof because the
        // adjacent trainingBody key already uses {tier1}/{tier2} for training
        // COSTS in copper, and a fill pass reading both should never have to
        // guess which unit a token carries. The crafted rungs' 85/100 stay
        // ENGLISH LITERALS in the prose (the long-translated key keeps its
        // token set); tests/guide.test.ts pins them against the frozen wield
        // table so a retune fails there instead of rotting here.
        tier2Prof: formatNumber(TIER2_TOOL_GATE_PROFICIENCY),
        tier3Prof: formatNumber(TIER3_TOOL_GATE_PROFICIENCY),
      })}
      <div class="guide-table-scroll"><table class="guide-keytable guide-prof-table guide-tools-table">
        <thead><tr>
          <th scope="col">${esc(t('guide.profPages.colTool'))}</th>
          <th scope="col">${esc(t('guide.profPages.colTier'))}</th>
          <th scope="col">${esc(t('guide.profPages.colQuality'))}</th>
          <th scope="col">${esc(t('guide.profPages.colWield'))}</th>
          <th scope="col">${esc(t('guide.profPages.colPrice'))}</th>
          <th scope="col">${esc(t('guide.profPages.colSource'))}</th>
        </tr></thead>
        <tbody>${g.tools.map(toolRow).join('')}</tbody>
      </table></div>
    </section>`;
}

function nodesSection(g: GuideProfGathering): string {
  // Length-guarded, not just presence-guarded: an EMPTY nodes array
  // (farming, which has no nodes by design) once rendered "respawns for you
  // 0 seconds" from the `?? 0` fallback below, a fabricated number on a
  // public page.
  if (!g.nodes?.length) return '';
  const rows = g.nodes
    .map(
      (n) => `<tr>
        <td>${esc(n.zone)}</td>
        <td>${esc(formatNumber(n.count))}</td>
        <td>${esc(formatNumber(n.tier))}</td>
        <td>${esc(t('guide.profPages.toolTierReq', { tier: formatNumber(n.toolTier) }))}</td>
        <td>${esc(n.material)}</td>
      </tr>`,
    )
    .join('');
  return `<section class="guide-block" id="prof-nodes">
      <h2>${esc(t('guide.profPages.nodesHeading'))}</h2>
      ${
        g.id === 'logging'
          ? paras('guide.profPages.nodesNoteTrees')
          : g.id === 'mining'
            ? paras('guide.profPages.nodesNoteVeins')
            : g.id === 'herbalism'
              ? paras('guide.profPages.nodesNoteHerbs')
              : paras('guide.profPages.nodesNote', {
                respawn: formatNumber(g.respawnSeconds ?? 0),
              })
      }
      ${paras('guide.profPages.findingNodesNote')}
      <div class="guide-table-scroll"><table class="guide-keytable guide-prof-table">
        <thead><tr>
          <th scope="col">${esc(t('guide.profPages.colZone'))}</th>
          <th scope="col">${esc(t('guide.profPages.colNodes'))}</th>
          <th scope="col">${esc(t('guide.profPages.colNodeTier'))}</th>
          <th scope="col">${esc(t('guide.profPages.colToolNeeded'))}</th>
          <th scope="col">${esc(t('guide.profPages.colMaterial'))}</th>
        </tr></thead>
        <tbody>${rows}</tbody>
      </table></div>
    </section>`;
}

function rhythmSection(g: GuideProfGathering): string {
  const cast = GUIDE_PROF_CURVE.cast;
  return `<section class="guide-block" id="prof-rhythm">
      <h2>${esc(t('guide.profPages.rhythmHeading'))}</h2>
      ${paras('guide.profPages.rhythmBody', {
        base: formatNumber(cast.baseSec),
        floor: formatNumber(cast.floorSec),
        tool: formatNumber(cast.toolTierReductionSec),
        band: formatNumber(cast.bandReductionSec),
      })}
      ${paras('guide.profPages.gainBody', {
        step: formatNumber(GUIDE_PROF_CURVE.gatherTierStep),
        cap: formatNumber(g.maxSkill),
      })}
    </section>`;
}

function yieldsSection(): string {
  return `<section class="guide-block" id="prof-yields">
      <h2>${esc(t('guide.profPages.yieldsHeading'))}</h2>
      ${paras('guide.profPages.yieldsBody')}
    </section>`;
}

// Farming's own rhythm, gain and yields, rendered in place of the three node
// paragraphs above (the wiki completeness audit, 2026-09-03). The node prose
// describes a gather cast, the node gain curve and the common-to-legendary
// material ladder, and farming uses none of the three: it harvests instantly,
// pays FARMING_GAIN_SCHEDULE, and mints a crop's plain and fine grades. Every
// value comes from GUIDE_PROF_CURVE.farm, generated from the farming module, so
// a retune moves the page instead of rotting it.
function farmRhythmSections(g: GuideProfGathering): string {
  const f = GUIDE_PROF_CURVE.farm;
  const sched = f.gainSchedule;
  const ceil = (tier: number) =>
    formatNumber(f.teachingCeilingByCropTier.find((r) => r.tier === tier)?.ceiling ?? 0);
  return `<section class="guide-block" id="prof-rhythm">
      <h2>${esc(t('guide.profPages.farm.rhythmHeading'))}</h2>
      ${paras('guide.profPages.farm.rhythmBody')}
    </section>
    <section class="guide-block" id="prof-gain">
      <h2>${esc(t('guide.profPages.farm.gainHeading'))}</h2>
      ${paras('guide.profPages.farm.gainBody', {
        g1: formatNumber(sched[0].gain),
        p1: formatNumber(sched[0].belowProficiency),
        g2: formatNumber(sched[1].gain),
        p2: formatNumber(sched[1].belowProficiency),
        g3: formatNumber(sched[2].gain),
        p3: formatNumber(sched[2].belowProficiency),
        g4: formatNumber(sched[3].gain),
        cap: formatNumber(g.maxSkill),
        c1: ceil(1),
        c2: ceil(2),
      })}
    </section>
    <section class="guide-block" id="prof-yields">
      <h2>${esc(t('guide.profPages.farm.yieldsHeading'))}</h2>
      ${paras('guide.profPages.farm.yieldsBody', {
        floor: formatNumber(f.lifeFloor),
        keep0: formatNumber(f.keepChancePctAtZero),
        keepCap: formatNumber(f.keepChancePctAtCap),
        fine0: formatNumber(f.finePctAtZero),
        fineCap: formatNumber(f.finePctAtCap),
        tonicPicks: formatNumber(f.tonicBonusPicks),
        tonicPct: formatNumber(f.tonicChancePct),
        effectCap: formatNumber(f.effectBonusPickCap),
        fineBonus: formatNumber(f.fineEffectBonusPct),
      })}
    </section>`;
}

function rareSection(): string {
  const rare = GUIDE_PROF_CURVE.rareEvent;
  return `<section class="guide-block" id="prof-rare">
      <h2>${esc(t('guide.profPages.rareHeading'))}</h2>
      ${paras('guide.profPages.rareBodyFourFlavors', {
        oneIn: formatNumber(rare.oneIn),
        mult: formatNumber(rare.yieldMult),
      })}
      ${paras('guide.profPages.specimenBodyFamilies', {
        pct: formatNumber(GUIDE_PROF_CURVE.specimenChancePct),
      })}
    </section>`;
}

// Corpse harvesting and Town Focus, shared with the overview catalog block
// (guide.professions.harvest*/focus*): the mechanics apply to every gatherer.
// Both bodies render the CURRENT keys (harvestBodyFamilies, focusBodyTiers):
// the retired harvestBodyChoice/focusBody values stay in the catalog with
// their reviewed translations rather than being reworded in place, the
// #2514 precedent the catalog already documents.
function corpseSection(): string {
  return `<section class="guide-block" id="prof-corpse">
      <h2>${esc(t('guide.professions.harvestTitle'))}</h2>
      ${paras('guide.professions.harvestBodyFamilies')}
      <h3>${esc(t('guide.professions.focusTitle'))}</h3>
      ${paras('guide.professions.focusBodyTiers')}
    </section>`;
}

// Slotted tool effects (the enchanter's charms): what a charm does, how its
// charges are spent, how tool rarity scales them, and how the owner refills
// one. Land trades only: the harvest path is what reads a slot
// (sim/professions/gathering.ts), so the fishing page never renders this.
function toolEffectsSection(): string {
  return `<section class="guide-block" id="prof-tool-effects">
      <h2>${esc(t('guide.professions.toolEffectsHeading'))}</h2>
      ${paras('guide.professions.toolEffectsBody')}
    </section>`;
}

function deedsSection(g: GuideProfGathering): string {
  // Farming's arm re-points at a NEW leaf (the harvestBodyChoice
  // precedent): the retired gatherDeeds.farming prose promised the trade
  // kept no deeds yet, which the celebrations phase (D13) made false, and
  // a reword would strand any filled locale copy.
  // Only the template-literal arm needs the cast; casting the literal arm
  // too would let a typo'd key name slip past tsc.
  const key =
    g.id === 'farming'
      ? 'guide.profPages.gatherDeeds.farmingSown'
      : (`guide.profPages.gatherDeeds.${g.id}` as TranslationKey);
  return `<section class="guide-block" id="prof-gather-deeds">
      <h2>${esc(t('guide.profPages.gatherDeedsHeading'))}</h2>
      ${paras(key)}
    </section>`;
}

function bandsSection(g: GuideProfGathering): string {
  const bands = g.bands
    .map(
      (threshold, band) =>
        `<li>${esc(
          t('guide.profPages.bandFmt', {
            band: formatNumber(band),
            at: formatNumber(threshold),
          }),
        )}</li>`,
    )
    .join('');
  return `<section class="guide-block" id="prof-bands">
      <h2>${esc(t('guide.profPages.bandsHeading'))}</h2>
      ${paras('guide.profPages.bandsBodySplitLadder')}
      <ul class="guide-prof-bands">${bands}</ul>
    </section>`;
}

// -------------------------------------------------------- fishing only
function fishingSections(g: GuideProfGathering): string {
  const f = g.fishing;
  if (!f) return '';
  const scheduleRows = f.schedule
    .map(
      (row) =>
        `<tr><td>${esc(
          t('guide.profPages.fish.belowFmt', { below: formatNumber(row.below) }),
        )}</td><td>${esc(formatNumber(row.gain))}</td></tr>`,
    )
    .join('');
  const bandTables = f.bandTables
    .map((band) => {
      const zones = band.zones
        .map((zone) => {
          const rows = zone.rows
            .map(
              (row) =>
                `<tr><td${row.quality ? ` class="q-${esc(row.quality)}"` : ''}>${esc(
                  row.name ?? t('guide.profPages.fish.emptyHook'),
                )}</td><td>${esc(t('guide.profPages.fish.pctFmt', { pct: formatNumber(row.pct) }))}</td></tr>`,
            )
            .join('');
          return `<h4>${esc(zone.zone)}</h4>
            <div class="guide-table-scroll"><table class="guide-keytable">
              <thead><tr><th scope="col">${esc(t('guide.profPages.fish.colCatch'))}</th><th scope="col">${esc(t('guide.profPages.fish.colOdds'))}</th></tr></thead>
              <tbody>${rows}</tbody>
            </table></div>`;
        })
        .join('');
      return `<h3 id="fish-band-${band.band}">${esc(
        t('guide.profPages.fish.bandHeading', {
          band: formatNumber(band.band),
          at: formatNumber(band.minProficiency),
          rod: formatNumber(band.rodTierRequired),
        }),
      )}</h3>${zones}`;
    })
    .join('');
  return `
    <section class="guide-block" id="prof-fish-start">
      <h2>${esc(t('guide.profPages.fish.startHeading'))}</h2>
      ${paras('guide.profPages.fish.startBodyThreeRods')}
    </section>
    <section class="guide-block" id="prof-bite">
      <h2>${esc(t('guide.profPages.fish.biteHeading'))}</h2>
      ${paras('guide.profPages.fish.biteBody', {
        min: formatNumber(f.biteMinSec),
        max: formatNumber(f.biteMaxSec),
        rod: formatNumber(f.rodBiteReductionSec),
        reel: formatNumber(f.reelWindowSec),
        reelRod: formatNumber(f.reelRodBonusSec),
        cap: formatNumber(f.sessionCapSec),
      })}
      ${paras('guide.profPages.fish.earlyReelNote')}
    </section>
    <section class="guide-block" id="prof-fish-schedule">
      <h2>${esc(t('guide.profPages.fish.scheduleHeading'))}</h2>
      ${paras('guide.profPages.fish.scheduleNoteRetuned', { cutoff: formatNumber(f.junkCutoff) })}
      <div class="guide-table-scroll"><table class="guide-keytable">
        <thead><tr><th scope="col">${esc(t('guide.profPages.fish.colProficiency'))}</th><th scope="col">${esc(t('guide.profPages.fish.colGain'))}</th></tr></thead>
        <tbody>${scheduleRows}</tbody>
      </table></div>
    </section>
    <section class="guide-block" id="prof-fish-tables">
      <h2>${esc(t('guide.profPages.fish.tablesHeading'))}</h2>
      ${paras('guide.profPages.fish.tablesNoteSixBands', { rare: f.rareCatch })}
      ${bandTables}
    </section>
    <section class="guide-block" id="prof-koi">
      <h2>${esc(t('guide.profPages.fish.koiHeading'))}</h2>
      ${paras('guide.profPages.fish.koiBodyBandFlat')}
    </section>`;
}

// -------------------------------------------------------- farming only
// The planting loop as a player works it (counter, knobs, journal, husks,
// kitchens): farming has no nodes to map, so this is the section that tells a
// reader where the trade actually happens. Prose only, no generated data.
function farmingSection(): string {
  return `<section class="guide-block" id="prof-farm-beds">
      <h2>${esc(t('guide.profPages.farm.bedsHeading'))}</h2>
      ${paras('guide.profPages.farm.bedsBody')}
      ${paras('guide.profPages.farm.bedsBodyScribeBuyer')}
    </section>
    <section class="guide-block" id="prof-farm-table">
      <h2>${esc(t('guide.profPages.farm.tableHeading'))}</h2>
      ${paras('guide.profPages.farm.tableBodyOneMeal')}
    </section>`;
}

// ------------------------------------------------------------- page assembly
export function gatheringDetailHtml(g: GuideProfGathering): string {
  const isFishing = g.id === 'fishing';
  const isFarming = g.id === 'farming';
  return `
    <article class="guide-article guide-prof-page">
      <p class="guide-section-more"><a href="${esc(hrefFor('professions'))}">${esc(t('guide.profPages.back'))}</a></p>
      <h1>${esc(gatheringLabel(g.id))}</h1>
      <p class="guide-lead">${esc(t(`guide.profPages.gatherIntro.${g.id}` as TranslationKey))}</p>
      <dl class="guide-class-facts guide-prof-facts">
        <div class="guide-fact"><dt>${esc(t('guide.profPages.capLabel'))}</dt><dd>${esc(formatNumber(g.maxSkill))}</dd></div>
      </dl>
      ${isFarming ? farmingSection() : ''}
      ${isFishing ? fishingSections(g) : isFarming ? farmRhythmSections(g) : rhythmSection(g) + nodesSection(g) + yieldsSection()}
      ${toolsSection(g)}
      ${isFishing ? '' : toolEffectsSection()}
      ${bandsSection(g)}
      ${isFishing ? '' : rareSection() + corpseSection()}
      ${deedsSection(g)}
      ${related([
        { href: hrefFor('professions'), key: 'guide.nav.professions' },
        // Farming's table section hands its dish ladder to Cooking, so the
        // farming page alone links the craft page it defers to (reusing the
        // provisioning page's shipped 'Cooking' key: zero new rows).
        ...(isFarming
          ? [
              {
                href: hrefFor('professions/cooking'),
                key: 'guide.profPages.prov.cookingLink' as const,
              },
            ]
          : []),
        { href: hrefFor('professions/economy'), key: 'guide.profPages.econ.title' },
        { href: hrefFor('world'), key: 'guide.nav.world' },
      ])}
    </article>`;
}
