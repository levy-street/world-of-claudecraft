// The BONE FORM bar's thin painter (pure core: bone_form_action_bar_view.ts). While an
// Ossenth skeleton's spellbook is locked, the saved action bars hide (body class
// `wearing-bone-form`, the same override the shadow cloak and the vehicles use) and this
// bar takes their place, on the vehicle bar chrome and the shared ActionBarPainter. The
// slot keys route here through VehicleActionBarController.chooseSlot, so 1, 2 and 3 press
// Claw, Bone Wall and Burst; the press is the shared extra action press (the sim
// validates it). Nothing here touches the saved bars or their bindings.

import { type ExtraActionWorld, pressExtraAction } from '../../../game/extra_action_press';
import { type GamepadKind, GP, gamepadButtonLabel } from '../../../game/gamepad_map';
import { currentInputHintMode } from '../../../game/input_hint_mode';
import { extraActionForSlot } from '../../../sim/extra_action';
import { formatNumber, t } from '../../i18n';
import { iconDataUrl } from '../../icons';
import type { PainterHostWriters } from '../../painter_host';
import { ActionBarPainter, type ActionBarSlotElements } from '../action_bar/action_bar_painter';
import { extraActionTooltipHtml } from '../extra_action/extra_action_tooltip';
import {
  type BoneFormPlayer,
  boneFormBarActive,
  boneFormRemaining,
  createBoneFormBarView,
} from './bone_form_action_bar_view';

export type BoneFormWorld = ExtraActionWorld & {
  player: ExtraActionWorld['player'] & BoneFormPlayer;
};

export class BoneFormActionBarController {
  private readonly root = document.createElement('section');
  private readonly title = document.createElement('div');
  private readonly status = document.createElement('div');
  private readonly view = createBoneFormBarView();
  private readonly painter: ActionBarPainter;
  private active = false;
  private lastSec = -1;

  constructor(
    private readonly world: BoneFormWorld,
    private readonly writers: PainterHostWriters,
    private readonly keyLabel: (slot: number) => string,
    private readonly cancelOnEnter: readonly { cancel(): void }[],
    attachTooltip: (element: HTMLElement, html: () => string) => void,
    consumePeek: () => boolean,
    private readonly padKind: () => GamepadKind = () => 'generic',
  ) {
    this.root.id = 'bone-form-action-bar';
    this.root.className = 'vehicle-bar bone-form-bar';
    this.title.className = 'vehicle-bar-title';
    this.status.className = 'vehicle-bar-status';
    const bar = document.createElement('div');
    bar.className = 'vehicle-action-slots';
    const slots: ActionBarSlotElements[] = [0, 1, 2].map((index) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'action-btn vehicle-action ui-socket';
      const label = document.createElement('span');
      const countEl = document.createElement('span');
      const keybindEl = document.createElement('span');
      const cdOverlay = document.createElement('span');
      const cdText = document.createElement('span');
      const rechargeOverlay = document.createElement('span');
      label.className = 'icon-label ui-socket-art';
      countEl.className = 'item-count ui-socket-count';
      keybindEl.className = 'keybind ui-socket-key';
      cdOverlay.className = 'cd-overlay ui-socket-cd';
      cdText.className = 'cdtext ui-socket-cd-text';
      rechargeOverlay.className = 'recharge-overlay';
      btn.append(label, countEl, keybindEl, cdOverlay, cdText, rechargeOverlay);
      btn.addEventListener('click', () => {
        if (!consumePeek()) this.chooseSlot(index);
      });
      attachTooltip(btn, () => {
        const def = extraActionForSlot(this.world.player, index);
        return def ? extraActionTooltipHtml(def) : '';
      });
      bar.append(btn);
      return { btn, label, countEl, keybindEl, cdOverlay, cdText, rechargeOverlay };
    });
    this.painter = new ActionBarPainter(writers, { container: bar, slots }, (key) =>
      key ? `url(${iconDataUrl('ability', key, 56)})` : 'none',
    );
    this.root.append(this.title, this.status, bar);
    writers.setDisplay(this.root, 'none');
    document.getElementById('ui')?.append(this.root);
  }

  /** Is the bone bar up for the local player right now? */
  static isActive(world: { player?: BoneFormPlayer }): boolean {
    return !!world.player && boneFormBarActive(world.player);
  }

  chooseSlot(slot: number): void {
    pressExtraAction(this.world, slot);
  }

  update(): void {
    const p = this.world.player;
    const active = boneFormBarActive(p);
    if (active !== this.active) {
      this.active = active;
      if (active) for (const controller of this.cancelOnEnter) controller.cancel();
      this.writers.toggleClass(document.body, 'wearing-bone-form', active);
      this.writers.setDisplay(this.root, active ? 'grid' : 'none');
      this.lastSec = -1;
    }
    if (!active) return;
    const sec = Math.ceil(boneFormRemaining(p));
    if (sec !== this.lastSec) {
      this.lastSec = sec;
      // The title rides the once-a-second repaint too, so a locale switch lands within a second.
      this.writers.setText(this.title, t('hudChrome.boneForm.title'));
      this.writers.setText(
        this.status,
        t('hudChrome.boneForm.remaining', { seconds: formatNumber(sec) }),
      );
    }
    this.painter.paint(this.view.tick(p, this.slotLabel));
  }

  /** The keycap per input mode: pad X / Y / B (gamepad.ts temporary bar), none on touch. */
  private readonly slotLabel = (slot: number): string => {
    const mode = currentInputHintMode();
    if (mode === 'touch') return '';
    if (mode === 'pad') {
      return gamepadButtonLabel(slot === 0 ? GP.X : slot === 1 ? GP.Y : GP.B, this.padKind());
    }
    return this.keyLabel(slot);
  };
}
