// Thin DOM painter for the Loot Settings window (#loot-settings-window). Paints an
// editable form for the leader and read-only labels for members from the pure
// LootSettingsModel. Owns no state; the Hud rebuilds it from authoritative party
// state whenever the settings signature changes. Interpolated names go through esc.

import type { AutoGreedQuality, MasterLootThreshold } from '../../../sim/types';
import { esc } from '../../esc';
import {
  captureFocusKey,
  findFocusKey,
  focusKeyAttr,
  restoreFirstEnabled,
} from '../../focus_restore';
import { type TranslationKey, t } from '../../i18n';
import { svgIcon } from '../../ui_icons';
import type { AutoGreedReach, LootSettingsModel } from './loot_settings_view';

export interface LootSettingsWindowDeps {
  onChange: (enabled: boolean, looter: number, threshold: MasterLootThreshold) => void;
  onAutoGreed: (quality: AutoGreedQuality | null) => void;
  onClose: () => void;
}

const THRESHOLDS: MasterLootThreshold[] = ['uncommon', 'rare', 'epic'];
const THRESHOLD_KEY: Record<MasterLootThreshold, TranslationKey> = {
  uncommon: 'hudChrome.masterLoot.thresholdUncommon',
  rare: 'hudChrome.masterLoot.thresholdRare',
  epic: 'hudChrome.masterLoot.thresholdEpic',
};

const AUTO_GREED_QUALITIES: AutoGreedQuality[] = ['uncommon', 'rare', 'epic', 'legendary'];
const AUTO_GREED_KEY: Record<AutoGreedQuality, TranslationKey> = {
  uncommon: 'hudChrome.lootSettings.autoGreedUncommon',
  rare: 'hudChrome.lootSettings.autoGreedRare',
  epic: 'hudChrome.lootSettings.autoGreedEpic',
  legendary: 'hudChrome.lootSettings.autoGreedLegendary',
};

function autoGreedLabel(quality: AutoGreedQuality | null): string {
  return t(quality ? AUTO_GREED_KEY[quality] : 'hudChrome.lootSettings.autoGreedOff');
}

const AUTO_GREED_NOTE_KEY: Record<Exclude<AutoGreedReach, 'off'>, TranslationKey> = {
  full: 'hudChrome.lootSettings.autoGreedNote',
  belowMaster: 'hudChrome.lootSettings.autoGreedBelowMaster',
  none: 'hudChrome.lootSettings.autoGreedNoEffect',
};

// What the active setting does, for the leader and the members alike.
function autoGreedNote(model: LootSettingsModel): string {
  if (model.autoGreedReach === 'off') return '';
  return `<p class="ls-note" id="ls-auto-greed-note">${esc(t(AUTO_GREED_NOTE_KEY[model.autoGreedReach]))}</p>`;
}

// The method <select> value scheme: 'group' = master off; otherwise the looter pid
// as a string ('0' = leader). Folds on/off into the single method control.
function methodValue(model: LootSettingsModel): string {
  return model.enabled ? String(model.looterPid) : 'group';
}

function leaderBody(model: LootSettingsModel): string {
  const opt = (value: string, label: string, on: boolean): string =>
    `<option value="${esc(value)}"${on ? ' selected' : ''}>${esc(label)}</option>`;
  const selected = methodValue(model);
  const methodOpts = [
    opt('group', t('hudChrome.lootSettings.groupLoot'), selected === 'group'),
    opt('0', t('hudChrome.lootSettings.leaderOption'), selected === '0'),
    ...model.memberOptions
      .filter((m) => m.pid !== 0)
      .map((m) =>
        opt(
          String(m.pid),
          t('hudChrome.lootSettings.masterOption', { name: m.name }),
          selected === String(m.pid),
        ),
      ),
  ].join('');
  const thrOpts = THRESHOLDS.map(
    (thr) =>
      `<option value="${thr}"${model.threshold === thr ? ' selected' : ''}>${esc(t(THRESHOLD_KEY[thr]))}</option>`,
  ).join('');
  const greedOpts = [null, ...AUTO_GREED_QUALITIES]
    .map((quality) => opt(quality ?? '', autoGreedLabel(quality), model.autoGreed === quality))
    .join('');
  const describedBy =
    model.autoGreedReach === 'off' ? '' : ' aria-describedby="ls-auto-greed-note"';
  const thrHidden = model.enabled ? '' : ' hidden';
  return `
    <div class="ls-row">
      <span class="ls-lbl">${esc(t('hudChrome.lootSettings.method'))}</span>
      <select id="ls-method" class="hud-select"${focusKeyAttr('loot-settings:method')}>${methodOpts}</select>
    </div>
    <div class="ls-row" id="ls-threshold-row"${thrHidden}>
      <span class="ls-lbl">${esc(t('hudChrome.lootSettings.rollThreshold'))}</span>
      <select id="ls-threshold" class="hud-select"${focusKeyAttr('loot-settings:threshold')}>${thrOpts}</select>
    </div>
    <div class="ls-row">
      <label class="ls-lbl" for="ls-auto-greed">${esc(t('hudChrome.lootSettings.autoGreed'))}</label>
      <select id="ls-auto-greed" class="hud-select"${focusKeyAttr('loot-settings:auto-greed')}${describedBy}>${greedOpts}</select>
    </div>${autoGreedNote(model)}`;
}

function memberBody(model: LootSettingsModel): string {
  const row = (label: string, value: string): string =>
    `<div class="ls-row ls-ro"><span class="ls-lbl">${esc(label)}</span><span class="ls-val">${esc(value)}</span></div>`;
  const autoGreed =
    row(t('hudChrome.lootSettings.autoGreed'), autoGreedLabel(model.autoGreed)) +
    autoGreedNote(model);
  if (!model.enabled)
    return (
      row(t('hudChrome.lootSettings.method'), t('hudChrome.lootSettings.groupLoot')) + autoGreed
    );
  return (
    row(t('hudChrome.lootSettings.method'), t('hudChrome.lootSettings.valueMaster')) +
    row(t('hudChrome.masterLoot.looterLabel'), model.looterName) +
    row(t('hudChrome.masterLoot.thresholdLabel'), t(THRESHOLD_KEY[model.threshold])) +
    autoGreed
  );
}

export function renderLootSettingsWindow(
  root: HTMLElement,
  model: LootSettingsModel,
  deps: LootSettingsWindowDeps,
): void {
  // Every change repaints the window, so the control being used keeps its focus.
  const focusKey = captureFocusKey(root);
  root.innerHTML =
    `<div class="panel-title"><span id="loot-settings-title">${esc(t('hudChrome.lootSettings.title'))}</span>` +
    `<button type="button" class="x-btn" data-close aria-label="${esc(t('hudChrome.lootSettings.close'))}">${svgIcon('close')}</button></div>` +
    `<div class="ls-body">${model.isLeader ? leaderBody(model) : memberBody(model)}</div>`;
  root.querySelector('[data-close]')?.addEventListener('click', () => deps.onClose());
  if (focusKey) restoreFirstEnabled([findFocusKey(root, focusKey)]);
  if (!model.isLeader) return;
  const method = root.querySelector<HTMLSelectElement>('#ls-method');
  const threshold = root.querySelector<HTMLSelectElement>('#ls-threshold');
  if (!method || !threshold) return;
  const apply = (): void => {
    const val = method.value;
    const enabled = val !== 'group';
    const looter = enabled ? Number(val) : 0;
    deps.onChange(enabled, looter, threshold.value as MasterLootThreshold);
  };
  method.addEventListener('change', apply);
  threshold.addEventListener('change', apply);
  const autoGreed = root.querySelector<HTMLSelectElement>('#ls-auto-greed');
  autoGreed?.addEventListener('change', () =>
    deps.onAutoGreed((autoGreed.value || null) as AutoGreedQuality | null),
  );
}
