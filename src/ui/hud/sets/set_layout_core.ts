// A saved set's action-bar arrangement: what to capture on save, and what to
// write back on apply. Pure (no DOM, no storage): the ActionBarController reads
// and writes storage, this only decides the shapes.
//
// THE RULE. The bar layout the controller keeps per input-surface profile has a
// normal bar per spec (`specs`) plus the form bars (`forms`: druid Bear/Cat/Cat
// stealth, rogue Stealth). A set stores ONE normal bar, the one in view for the
// spec it was saved on, so applying a set writes that bar under the TARGET spec's
// key and leaves every other spec's bar alone. Form bars are written as they were
// saved. Abilities the target talents do not grant are dropped, never placed.

import type {
  ActionBarFormLayout,
  ActionBarLayout,
  ActionBarLayoutForm,
  ActionBarSlotAction,
} from '../../../world_api/action_bar';

/** The set's own layout out of a full profile capture: the active spec's normal
 *  bar (falling back to the unsuffixed normal bar) and every form bar. */
export function setLayoutFromCapture(
  captured: ActionBarLayout,
  spec: string | null,
): ActionBarLayout {
  const forms: Partial<Record<ActionBarLayoutForm, ActionBarFormLayout>> = { ...captured.forms };
  const specBar = spec ? captured.specs?.[spec] : undefined;
  if (specBar) forms.normal = specBar;
  return { v: captured.v, forms };
}

function keepKnown(
  action: ActionBarSlotAction | null | undefined,
  known: ReadonlySet<string>,
): ActionBarSlotAction | null {
  if (!action) return null;
  if (action.type === 'ability' && !known.has(action.id)) return null;
  return action;
}

function filterForm(form: ActionBarFormLayout, known: ReadonlySet<string>): ActionBarFormLayout {
  const out: ActionBarFormLayout = { bar: form.bar.map((action) => keepKnown(action, known)) };
  if ('attack' in form) out.attack = keepKnown(form.attack, known);
  return out;
}

/** The set's layout with every ability the target build does not know dropped.
 *  Items and pet commands are kept: they do not depend on talents. */
export function filterSetLayout(
  layout: ActionBarLayout,
  known: ReadonlySet<string>,
): ActionBarLayout {
  const forms: Partial<Record<ActionBarLayoutForm, ActionBarFormLayout>> = {};
  for (const [key, form] of Object.entries(layout.forms) as [
    ActionBarLayoutForm,
    ActionBarFormLayout | undefined,
  ][]) {
    if (form) forms[key] = filterForm(form, known);
  }
  return { v: layout.v, forms };
}

/** What to write into the profile's storage for a set applied on `targetSpec`:
 *  the normal bar under that spec's key (or the unsuffixed key for no spec), and
 *  every form bar as saved. */
export function layoutToWrite(layout: ActionBarLayout, targetSpec: string | null): ActionBarLayout {
  const { normal, ...rest } = layout.forms;
  if (!normal) return { v: layout.v, forms: rest };
  if (!targetSpec) return { v: layout.v, forms: { ...rest, normal } };
  return { v: layout.v, forms: rest, specs: { [targetSpec]: normal } };
}
