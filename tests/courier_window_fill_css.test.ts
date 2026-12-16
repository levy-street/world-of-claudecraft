import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// Load-bearing CSS pins for the courier resize fill. Dragging the courier
// window bigger used to widen the item grids but never lengthen them: each
// .courier-grid kept its authored 320px cap, so the player still scrolled the
// bank and bag grids inside a tall window over a dead band. Once
// window_resize.ts stamps .window-sized, the height flows down the nested
// column chain (body, column row, storage column, grid) into the grids.
//
// Pinned against a WHITESPACE-NORMALIZED view so a biome re-wrap never breaks a
// pin, only a real value change does (the window_fill_css.test.ts convention).
const norm = (css: string): string =>
  css
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\s+/g, ' ')
    .replace(/\( /g, '(')
    .replace(/ \)/g, ')');

const components = norm(
  readFileSync(new URL('../src/styles/components.css', import.meta.url), 'utf8'),
);

const sizedBlock = (): string => {
  const start = components.indexOf(
    '@media (min-width: 601px) { #courier-window.window-sized > .ui-win-body',
  );
  expect(start).toBeGreaterThan(-1);
  const end = components.indexOf('} }', start);
  return components.slice(start, end + 3);
};

describe('courier resized-window fill CSS', () => {
  it('turns the sized body into a column the row can fill', () => {
    expect(sizedBlock()).toContain(
      '#courier-window.window-sized > .ui-win-body { display: flex; flex-direction: column; }',
    );
  });

  it('lets the three-column row take the leftover height in one bounded track', () => {
    // minmax(0, 1fr) is what stops the row growing to the grids' full content
    // height (an auto track would size to it and push the body into its own
    // scroll instead of the grids scrolling).
    expect(sizedBlock()).toContain(
      '#courier-window.window-sized .courier-columns { flex: 1 1 auto; min-height: 0; grid-template-rows: minmax(0, 1fr); align-items: stretch; }',
    );
  });

  it('makes every storage column a shrinkable flex column, nested panes included', () => {
    const block = sizedBlock();
    expect(block).toContain(
      '#courier-window.window-sized .courier-store, #courier-window.window-sized .courier-storage { display: flex; flex-direction: column; min-height: 0; }',
    );
    // The bank, vault and other-character panes sit under the tab strip; the
    // ready account pane nests a second .courier-storage, so the descendant
    // (not child) selector is load-bearing.
    expect(block).toContain(
      '#courier-window.window-sized .courier-store .courier-storage { flex: 1 1 auto; }',
    );
  });

  it('drops the fixed grid cap only for a sized window', () => {
    expect(sizedBlock()).toContain(
      '#courier-window.window-sized .courier-grid { flex: 1 1 0; min-height: 96px; max-height: none; }',
    );
    // The unsized window keeps its authored cap.
    expect(components).toMatch(
      /#courier-window \.courier-grid \{ grid-template-columns: [^}]*max-height: 320px;/,
    );
  });
});
