// The Adventure Journal's stylesheet contract (src/styles/hud.css and
// hud.mobile.css, the #adventure-journal-window rules, palette in tokens.css):
// the approved clean modern look. A scale-aware bounded scroll region on
// desktop and phone, the phone's full sheet with its drawer list and 40px
// targets, an explicit tokenized focus ring on every control, readable type
// (no letter-spaced capitals, no small caps, nothing under 12.5px, Cinzel only
// on the boss name), text that clears WCAG AA on the panels, a palette with no
// raw colour, and the old party-frames guide button gone for good.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const desktopCss = readFileSync(new URL('../src/styles/hud.css', import.meta.url), 'utf8');
const mobileCss = readFileSync(new URL('../src/styles/hud.mobile.css', import.meta.url), 'utf8');
const tokensCss = readFileSync(new URL('../src/styles/tokens.css', import.meta.url), 'utf8');

function rule(css: string, selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = css.match(new RegExp(`${escaped}\\s*\\{([^}]*)\\}`));
  expect(match, `CSS rule for ${selector}`).not.toBeNull();
  return match?.[1] ?? '';
}

/** Every rule whose selector names the journal (or its target-frame book). */
function journalRules(css: string): { selector: string; body: string }[] {
  return [
    ...css.matchAll(/([^{}]*(?:#adventure-journal-window|#tf-journal)[^{}]*)\{([^}]*)\}/g),
  ].map((m) => ({ selector: m[1].trim(), body: m[2] }));
}

const token = (name: string): string => {
  const match = tokensCss.match(new RegExp(`${name}:\\s*(#[0-9a-f]{3,8})\\b`, 'i'));
  expect(match, name).not.toBeNull();
  const hex = match?.[1] ?? '#000';
  return hex.length === 4 ? `#${[...hex.slice(1)].map((c) => c + c).join('')}` : hex.slice(0, 7);
};
const luminance = (hex: string): number => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string): number => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

describe('Adventure Journal styles', () => {
  it('gives the journal a scale-aware bounded keyboard and pointer scroll region', () => {
    const windowRule = rule(desktopCss, '#adventure-journal-window');
    expect(windowRule).toContain('var(--app-vh, 100vh)');
    expect(windowRule).toContain('/ var(--window-scale, 1)');
    const shell = rule(desktopCss, '#adventure-journal-window .aj-shell');
    expect(shell).toContain('var(--app-vh, 100vh)');
    expect(shell).toContain('/ var(--window-scale, 1)');
    expect(shell).toMatch(/grid-template-columns:\s*280px minmax\(0, 1fr\)/);
    const page = rule(desktopCss, '#adventure-journal-window .aj-page');
    expect(page).toMatch(/min-height:\s*0/);
    expect(page).toMatch(/overflow-y:\s*auto/);
    expect(rule(desktopCss, '#adventure-journal-window .aj-nav')).toMatch(/overflow-y:\s*auto/);
    // The tabs stay in reach while a long ability list scrolls.
    expect(rule(desktopCss, '#adventure-journal-window .aj-tabbar')).toMatch(/position:\s*sticky/);
  });

  it('fills a phone with one sheet, a drawer list behind the breadcrumb and 40px targets', () => {
    const windowRule = rule(mobileCss, 'body.mobile-touch #adventure-journal-window');
    expect(windowRule).toMatch(/safe-area-inset-left/);
    expect(windowRule).toMatch(/safe-area-inset-right/);
    expect(windowRule).toMatch(/safe-area-inset-bottom/);
    expect(windowRule).toMatch(/transform:\s*none/);
    expect(rule(desktopCss, '#adventure-journal-window .aj-mobile-top')).toMatch(/display:\s*none/);
    expect(rule(mobileCss, 'body.mobile-touch #adventure-journal-window .aj-mobile-top')).toMatch(
      /display:\s*flex/,
    );
    const drawer = rule(mobileCss, 'body.mobile-touch #adventure-journal-window .aj-nav');
    expect(drawer).toMatch(/position:\s*absolute/);
    expect(drawer).toMatch(/visibility:\s*hidden/);
    expect(drawer).toContain('var(--motion-scale)');
    expect(
      rule(mobileCss, 'body.mobile-touch #adventure-journal-window .aj-shell.aj-nav-open .aj-nav'),
    ).toMatch(/visibility:\s*visible/);
    for (const [selector, prop] of [
      ['.aj-diff button', 'min-height'],
      ['.aj-crumb', 'min-height'],
      ['.aj-tab', 'min-height'],
      ['.aj-model-jump', 'height'],
    ] as const) {
      const body = rule(mobileCss, `body.mobile-touch #adventure-journal-window ${selector}`);
      const px = Number(body.match(new RegExp(`(?:^|\\s|;)${prop}:\\s*(\\d+)px`))?.[1]);
      expect(px, selector).toBeGreaterThanOrEqual(40);
    }
    const strip = rule(mobileCss, 'body.mobile-touch #adventure-journal-window .aj-strip-boss');
    expect(Number(strip.match(/width:\s*(\d+)px/)?.[1])).toBeGreaterThanOrEqual(44);
  });

  it('draws an explicit tokenized focus ring on every journal control', () => {
    // Every journal selector below shares ONE grouped rule; the ring is read
    // off that rule's body (its first selector anchors the match).
    const ring = desktopCss.slice(
      desktopCss.indexOf('#adventure-journal-window .aj-boss:focus-visible'),
    );
    expect(ring.slice(0, ring.indexOf('}'))).toMatch(
      /outline:\s*2px solid var\(--color-border-focus\)/,
    );
    const group = ring.slice(0, ring.indexOf('{'));
    for (const selector of [
      '#adventure-journal-window .aj-boss:focus-visible',
      '#adventure-journal-window .aj-instance-toggle:focus-visible',
      '#adventure-journal-window .aj-group-bar:focus-visible',
      '#adventure-journal-window .aj-tab:focus-visible',
      '#adventure-journal-window .aj-step:focus-visible',
      '#adventure-journal-window .aj-crumb:focus-visible',
      '#adventure-journal-window .aj-strip-boss:focus-visible',
      '#adventure-journal-window .aj-close:focus-visible',
      '#adventure-journal-window .aj-model-jump:focus-visible',
      '#adventure-journal-window .aj-ab-row:focus-visible',
      '#adventure-journal-window .aj-phase-toggle:focus-visible',
      '#adventure-journal-window .aj-watch-link:focus-visible',
      '#adventure-journal-window .aj-soon-tier:focus-visible',
      '#adventure-journal-window .aj-loot-row:focus-visible',
      '#tf-journal:focus-visible',
      '#adventure-journal-window .aj-diff button:focus-visible',
      '#adventure-journal-window .aj-loot-scope-btn:focus-visible',
      '#adventure-journal-window .aj-search-clear:focus-visible',
      '#adventure-journal-window .rbg-model-load:focus-visible',
      '#adventure-journal-window .rbg-model-stage > canvas:focus-visible',
    ]) {
      expect(group).toContain(selector);
    }
  });

  it('crops boss portraits into circles and keeps the 3D poster whole', () => {
    const portrait = rule(
      desktopCss,
      '#adventure-journal-window .aj-portrait,\n  #adventure-journal-window .aj-council-member',
    );
    expect(portrait).toMatch(/border-radius:\s*50%/);
    expect(portrait).toContain('var(--color-aj-accent)');
    expect(rule(desktopCss, '#adventure-journal-window .aj-boss-portrait img')).toMatch(
      /object-fit:\s*cover/,
    );
    expect(rule(desktopCss, '#adventure-journal-window .rbg-model-poster')).toMatch(
      /object-fit:\s*contain/,
    );
  });

  it('shows the target-frame book only while the target has a page, with a 40px hit area', () => {
    expect(rule(desktopCss, '#tf-journal')).toMatch(/display:\s*none/);
    expect(rule(desktopCss, '#target-frame.has-journal #tf-journal')).toMatch(
      /display:\s*inline-flex/,
    );
    expect(rule(desktopCss, '#tf-journal::after')).toMatch(/inset:\s*-8px/);
  });

  it('reads easily: system sans, no letter-spaced capitals, no small caps, nothing tiny', () => {
    expect(rule(desktopCss, '#adventure-journal-window')).toMatch(
      /font:\s*15px\s*\/\s*1\.55 var\(--font-aj\)/,
    );
    expect(tokensCss).toMatch(/--font-aj:\s*"Segoe UI", system-ui/);
    const all = [...journalRules(desktopCss), ...journalRules(mobileCss)];
    expect(all.length).toBeGreaterThan(150);
    for (const { selector, body } of all) {
      expect(body, selector).not.toMatch(/text-transform:\s*uppercase|small-caps/);
      for (const m of body.matchAll(/letter-spacing:\s*([\d.]+)px/g)) {
        expect(Number(m[1]), selector).toBeLessThanOrEqual(0.3);
      }
      for (const m of body.matchAll(/font(?:-size)?:[^;]*?(\d+(?:\.\d+)?)px/g)) {
        expect(Number(m[1]), selector).toBeGreaterThanOrEqual(12.5);
      }
      // Cinzel (the display face) names the boss and nothing else.
      if (body.includes('var(--font-display)') || body.includes('var(--title-font)')) {
        expect(selector).toBe('#adventure-journal-window .aj-boss-title');
      }
    }
  });

  it('keeps every word above WCAG AA on the panels it sits on', () => {
    const grounds = [
      '--color-aj-win',
      '--color-aj-nav',
      '--color-aj-panel',
      '--color-aj-panel-hover',
      '--color-aj-banner',
      '--color-aj-chip',
      '--color-aj-tag',
    ];
    for (const ink of [
      '--color-aj-text',
      '--color-aj-soft',
      '--color-aj-mute',
      '--color-aj-accent',
      '--color-aj-accent-hi',
      '--color-aj-deadly',
      '--color-aj-done',
      '--color-aj-info',
      '--color-aj-tank',
      '--color-aj-healer',
      '--color-aj-damage',
    ]) {
      for (const ground of grounds) {
        expect(contrast(token(ink), token(ground)), `${ink} on ${ground}`).toBeGreaterThanOrEqual(
          4.5,
        );
      }
    }
    // The selected difficulty: dark ink on the amber fill.
    expect(
      contrast(token('--color-aj-accent-ink'), token('--color-aj-accent')),
    ).toBeGreaterThanOrEqual(7);
  });

  it('veils a banner picture so every banner word keeps AA over any pixel', () => {
    const art = rule(desktopCss, '#adventure-journal-window .aj-banner-art');
    const bright = Number(art.match(/brightness\(([\d.]+)\)/)?.[1]);
    expect(bright).toBeGreaterThan(0);
    expect(bright).toBeLessThanOrEqual(0.7);
    expect(art).toMatch(/z-index:\s*-2/);
    expect(art).toMatch(/pointer-events:\s*none/);
    const veil = rule(desktopCss, '#adventure-journal-window .aj-banner.has-art::before');
    expect(veil).toContain('var(--color-aj-banner-scrim)');
    expect(veil).toMatch(/z-index:\s*-1/);
    const withArt = rule(desktopCss, '#adventure-journal-window .aj-banner.has-art');
    expect(withArt).toMatch(/isolation:\s*isolate/);
    expect(withArt).toMatch(/overflow:\s*hidden/);
    // Forced colours drop the picture; the system backplate carries the words.
    expect(desktopCss).toMatch(
      /forced-colors: active\)\s*\{\s*#adventure-journal-window \.aj-banner-art\s*\{\s*display:\s*none/,
    );
    const scrim = tokensCss.match(/--color-aj-banner-scrim:\s*#([0-9a-f]{8})/i)?.[1] ?? '';
    expect(scrim).toHaveLength(8);
    const alpha = Number.parseInt(scrim.slice(6), 16) / 255;
    // The veil is the banner colour itself (only its alpha is added).
    expect(`#${scrim.slice(0, 6)}`.toLowerCase()).toBe(token('--color-aj-banner').toLowerCase());
    // Worst case: a pure white pixel, dimmed by the filter, under the veil.
    const ground = token('--color-aj-banner');
    const worst = `#${[1, 3, 5]
      .map((i) => {
        const g = Number.parseInt(ground.slice(i, i + 2), 16) / 255;
        const v = alpha * g + (1 - alpha) * bright;
        return Math.round(v * 255)
          .toString(16)
          .padStart(2, '0');
      })
      .join('')}`;
    for (const ink of [
      '--color-aj-text',
      '--color-aj-bright',
      '--color-aj-soft',
      '--color-aj-accent',
      '--color-aj-accent-hi',
      '--color-aj-done',
    ]) {
      expect(contrast(token(ink), worst), `${ink} over a lit picture`).toBeGreaterThanOrEqual(4.5);
    }
    // The two dimmer inks (In combat, Mythic: coming soon) ride on the well.
    const backed = rule(
      desktopCss,
      '#adventure-journal-window .aj-banner.has-art .aj-chip-status,\n' +
        '  #adventure-journal-window .aj-banner.has-art .aj-soon-note',
    );
    expect(backed).toContain('background: var(--color-aj-well)');
    for (const ink of ['--color-aj-deadly', '--color-aj-mute', '--color-aj-done']) {
      expect(contrast(token(ink), token('--color-aj-well')), ink).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('keeps every card word AA over any pixel of its scene art', () => {
    const alphaOf = (name: string): number => {
      const hex = tokensCss.match(new RegExp(`${name}:\\s*#([0-9a-f]{8})\\b`, 'i'))?.[1];
      expect(hex, name).toBeTruthy();
      return Number.parseInt((hex ?? '00000000').slice(6), 16) / 255;
    };
    /** One sRGB channel stack (0..1): `top` at `alpha` over `under`. */
    const over = (top: string, alpha: number, under: number[]): number[] =>
      [1, 3, 5].map(
        (i, c) => alpha * (Number.parseInt(top.slice(i, i + 2), 16) / 255) + (1 - alpha) * under[c],
      );
    const hexOf = (rgb: number[]): string =>
      `#${rgb
        .map((v) =>
          Math.round(v * 255)
            .toString(16)
            .padStart(2, '0'),
        )
        .join('')}`;
    // The art's brightest state: resting, hovered or open.
    const brights = [
      rule(desktopCss, '#adventure-journal-window .aj-card-art img'),
      rule(
        desktopCss,
        '#adventure-journal-window .aj-card:hover .aj-card-art img,\n  #adventure-journal-window .aj-card.expanded .aj-card-art img',
      ),
    ].map((body) => Number(body.match(/brightness\(([\d.]+)\)/)?.[1]));
    for (const b of brights) {
      expect(b).toBeGreaterThan(0);
      expect(b).toBeLessThanOrEqual(0.72);
    }
    const bright = Math.max(...brights);
    const white = [bright, bright, bright];
    const veil = rule(desktopCss, '#adventure-journal-window .aj-card-art::after');
    const stops = [
      '--color-aj-card-veil',
      '--color-aj-card-veil-mid',
      '--color-aj-card-veil-soft',
      '--color-aj-card-veil-end',
    ];
    for (const stop of stops) expect(veil).toContain(`var(${stop})`);
    // The veil is one colour, strongest at the left where the words start.
    const alphas = stops.map(alphaOf);
    expect([...alphas].sort((a, b) => b - a)).toEqual(alphas);
    const ground = token('--color-aj-card-veil');
    const worstAt = (stop: string) => over(ground, alphaOf(stop), white);
    // The name may run the card's whole width; the size and level sit in the
    // left three quarters.
    for (const ink of ['--color-aj-text', '--color-aj-bright']) {
      expect(
        contrast(token(ink), hexOf(worstAt('--color-aj-card-veil-end'))),
        ink,
      ).toBeGreaterThanOrEqual(4.5);
    }
    expect(
      contrast(token('--color-aj-soft'), hexOf(worstAt('--color-aj-card-veil-soft'))),
    ).toBeGreaterThanOrEqual(4.5);
    // The progress pill rides at the right edge on its own dark well.
    const pill = over(
      token('--color-aj-pill'),
      alphaOf('--color-aj-pill'),
      worstAt('--color-aj-card-veil-end'),
    );
    for (const ink of ['--color-aj-soft', '--color-aj-accent-hi', '--color-aj-done']) {
      expect(contrast(token(ink), hexOf(pill)), `${ink} on the pill`).toBeGreaterThanOrEqual(4.5);
    }
    expect(rule(desktopCss, '#adventure-journal-window .aj-card-prog')).toContain(
      'var(--color-aj-pill)',
    );
    // The words over the plain card while its picture loads.
    for (const ink of ['--color-aj-text', '--color-aj-soft', '--color-aj-mute']) {
      expect(contrast(token(ink), token('--color-aj-card')), ink).toBeGreaterThanOrEqual(4.5);
    }
    // The open card's boss rows sit on the well fading to the window.
    for (const ink of [
      '--color-aj-soft',
      '--color-aj-mute',
      '--color-aj-done',
      '--color-aj-accent-hi',
      '--color-aj-everyone',
    ]) {
      for (const g of ['--color-aj-well', '--color-aj-win', '--color-aj-head']) {
        expect(contrast(token(ink), token(g)), `${ink} on ${g}`).toBeGreaterThanOrEqual(4.5);
      }
    }
    // The selected boss's lit plate: the bright name over the amber wash.
    const plate = over(
      token('--color-aj-accent'),
      alphaOf('--color-aj-accent-strong'),
      over(token('--color-aj-win'), 1, [0, 0, 0]),
    );
    for (const ink of [
      '--color-aj-bright',
      '--color-aj-accent-hi',
      '--color-aj-done',
      '--color-aj-everyone',
      '--color-aj-mute',
    ]) {
      expect(contrast(token(ink), hexOf(plate)), `${ink} on the plate`).toBeGreaterThanOrEqual(4.5);
    }
    // The card's chevron (a state glyph, 3:1) at the art's light right edge.
    expect(rule(desktopCss, '#adventure-journal-window .aj-card .aj-chevron')).toContain(
      'var(--color-aj-soft)',
    );
    expect(
      contrast(token('--color-aj-soft'), hexOf(worstAt('--color-aj-card-veil-end'))),
    ).toBeGreaterThanOrEqual(3);
    // The check badge's glyph on its green.
    expect(
      contrast(token('--color-aj-done-ink'), token('--color-aj-done-deep')),
    ).toBeGreaterThanOrEqual(4.5);
    // Forced colours drop the art; the system backplate carries the words.
    expect(desktopCss).toMatch(/#adventure-journal-window \.aj-card-art\s*\{\s*display:\s*none/);
  });

  it('lifts a hovered card without scaling it, and keeps the drawer cards 44px tall', () => {
    for (const selector of [
      '#adventure-journal-window .aj-card:hover',
      '#adventure-journal-window .aj-card',
      '#adventure-journal-window .aj-card-art img',
    ]) {
      expect(rule(desktopCss, selector), selector).not.toMatch(/scale\(|transform:/);
    }
    for (const line of rule(desktopCss, '#adventure-journal-window .aj-card')
      .split(/[;,]/)
      .filter((l) => l.includes('calc('))) {
      expect(line).toContain('var(--motion-scale)');
    }
    const card = rule(desktopCss, '#adventure-journal-window .aj-card > .aj-instance-toggle');
    expect(Number(card.match(/min-height:\s*(\d+)px/)?.[1])).toBeGreaterThanOrEqual(44);
    expect(
      rule(
        mobileCss,
        'body.mobile-touch #adventure-journal-window .aj-instance-toggle,\n' +
          '  body.mobile-touch #adventure-journal-window .aj-boss,\n' +
          '  body.mobile-touch #adventure-journal-window .aj-group-bar',
      ),
    ).toMatch(/min-height:\s*44px/);
    // A row focused above the fold lands below the sticky search, not under it.
    const navTop = rule(desktopCss, '#adventure-journal-window .aj-nav-top');
    const topHeight = (body: string, input: number) => {
      const pad = body.match(/padding:\s*(\d+)px \d+px (\d+)px/);
      return Number(pad?.[1]) + Number(pad?.[2]) + input;
    };
    const desktopPad = Number(
      rule(desktopCss, '#adventure-journal-window .aj-nav').match(
        /scroll-padding-top:\s*(\d+)px/,
      )?.[1],
    );
    expect(desktopPad).toBeGreaterThanOrEqual(topHeight(navTop, 38));
    const phonePad = Number(
      rule(mobileCss, 'body.mobile-touch #adventure-journal-window .aj-nav').match(
        /scroll-padding-top:\s*(\d+)px/,
      )?.[1],
    );
    expect(phonePad).toBeGreaterThanOrEqual(
      topHeight(rule(mobileCss, 'body.mobile-touch #adventure-journal-window .aj-nav-top'), 44),
    );
    // Forced colours keep the bar's lit segments.
    expect(desktopCss).toMatch(/\.aj-card-bar i\.on\s*\{\s*background:\s*Highlight/);
    // The search stays on top of the scrolling list, and steps aside for its results.
    expect(rule(desktopCss, '#adventure-journal-window .aj-nav-top')).toMatch(/position:\s*sticky/);
    expect(rule(desktopCss, '#adventure-journal-window .aj-nav.aj-searching .aj-nav-top')).toMatch(
      /position:\s*static/,
    );
  });

  it('gives each difficulty crest its own lit colour identity, readable and motion-safe', () => {
    for (const tier of ['normal', 'heroic', 'mythic']) {
      const own = rule(desktopCss, `#adventure-journal-window .aj-tier-${tier}`);
      for (const part of ['', '-mid', '-deep', '-glow', '-wash']) {
        expect(own).toContain(`var(--color-aj-tier-${tier}${part})`);
      }
      // The lit name reads in the tier's ink on the panel and on the well.
      for (const ground of ['--color-aj-panel', '--color-aj-well', '--color-aj-panel-hover']) {
        expect(
          contrast(token(`--color-aj-tier-${tier}`), token(ground)),
          `${tier} on ${ground}`,
        ).toBeGreaterThanOrEqual(4.5);
      }
    }
    // The three identities are distinct colours.
    const inks = ['normal', 'heroic', 'mythic'].map((tier) => token(`--color-aj-tier-${tier}`));
    expect(new Set(inks).size).toBe(3);
    const lit = rule(desktopCss, '#adventure-journal-window .aj-diff button.active');
    expect(lit).toContain('color: var(--aj-tier)');
    expect(lit).toMatch(/translate:\s*0 -1px/);
    expect(lit).not.toMatch(/scale/);
    const resting = rule(desktopCss, '#adventure-journal-window .aj-diff button');
    // Every transition runs on the motion scale (reduced motion stills it).
    for (const line of resting.split(/[;,]/).filter((l) => l.includes('calc('))) {
      expect(line).toContain('var(--motion-scale)');
    }
    expect(rule(desktopCss, '#adventure-journal-window .aj-crest')).toContain('var(--aj-tier-mid)');
    expect(rule(desktopCss, '#adventure-journal-window .aj-crest-lock')).toContain(
      'var(--aj-tier)',
    );
    // A phone keeps a 40px target and a smaller crest.
    expect(rule(mobileCss, 'body.mobile-touch #adventure-journal-window .aj-diff button')).toMatch(
      /min-height:\s*40px/,
    );
    expect(rule(mobileCss, 'body.mobile-touch #adventure-journal-window .aj-crest-wrap')).toMatch(
      /width:\s*31px/,
    );
  });

  it('gives the search and the Loot bar 40px phone targets', () => {
    expect(rule(mobileCss, 'body.mobile-touch #adventure-journal-window .aj-search-input')).toMatch(
      /height:\s*44px/,
    );
    expect(rule(mobileCss, 'body.mobile-touch #adventure-journal-window .aj-search-hit')).toMatch(
      /min-height:\s*44px/,
    );
    expect(rule(mobileCss, 'body.mobile-touch #adventure-journal-window .aj-search-clear')).toMatch(
      /width:\s*40px/,
    );
    expect(
      rule(mobileCss, 'body.mobile-touch #adventure-journal-window .aj-loot-scope-btn'),
    ).toMatch(/min-height:\s*40px/);
    expect(
      rule(mobileCss, 'body.mobile-touch #adventure-journal-window .df-loot-selects select'),
    ).toMatch(/height:\s*44px/);
    // Held upright, the kills strip spans the stacked banner like the chips,
    // or it squeezes the boss name into a one-letter column.
    expect(mobileCss).toMatch(
      /body\.mobile-touch #adventure-journal-window \.aj-progress,\s*body\.mobile-touch #adventure-journal-window \.aj-diffbox\s*\{\s*grid-column: 1 \/ -1;/,
    );
    // While a query narrows the list, the results stand in for it.
    expect(rule(desktopCss, '#adventure-journal-window .aj-nav.aj-searching .aj-group')).toMatch(
      /display:\s*none/,
    );
  });

  it('draws a light metal frame from tokens, never in the way of a click', () => {
    const windowRule = rule(desktopCss, '#adventure-journal-window');
    for (const name of ['--color-aj-metal-hi', '--color-aj-metal', '--color-aj-metal-lo']) {
      expect(windowRule).toContain(`var(${name})`);
    }
    expect(windowRule).toMatch(/border:\s*2px solid transparent/);
    const corner = rule(desktopCss, '#adventure-journal-window .aj-corner');
    expect(corner).toMatch(/pointer-events:\s*none/);
    expect(Number(corner.match(/width:\s*(\d+)px/)?.[1])).toBeLessThanOrEqual(24);
    expect(rule(mobileCss, 'body.mobile-touch #adventure-journal-window .aj-corner')).toMatch(
      /display:\s*none/,
    );
    expect(rule(desktopCss, '#adventure-journal-window .aj-title-sigil')).toContain(
      'var(--color-aj-metal)',
    );
  });

  it('seats icons in the library sockets, setting only their size', () => {
    for (const selector of ['.aj-ab-socket', '.aj-loot-slot']) {
      const body = rule(desktopCss, `#adventure-journal-window ${selector}`);
      expect(body, selector).toMatch(/--ui-socket-size:\s*44px/);
      // The primitive owns the look: a later layer re-declaring it would
      // defeat the socket's own states.
      expect(body, selector).not.toMatch(/(?:^|\s)(?:border|background|border-radius):/);
    }
    expect(desktopCss).not.toMatch(/#adventure-journal-window \.aj-ab-icon\s*\{/);
    for (const quality of ['uncommon', 'rare', 'epic', 'legendary']) {
      expect(rule(desktopCss, `#adventure-journal-window .aj-quality-${quality}`)).toContain(
        `var(--color-quality-${quality})`,
      );
    }
  });

  it('keeps the journal palette in shared tokens', () => {
    const desktop = journalRules(desktopCss)
      .map((r) => r.body)
      .join('\n');
    const mobile = journalRules(mobileCss)
      .map((r) => r.body)
      .join('\n');
    expect(desktop.length).toBeGreaterThan(4000);
    expect(mobile.length).toBeGreaterThan(1500);
    expect(desktop).not.toMatch(/#[\da-f]{3,8}\b|rgba?\(/i);
    expect(mobile).not.toMatch(/#[\da-f]{3,8}\b|rgba?\(/i);
    // The rejected skins' palettes are gone.
    expect(tokensCss).not.toContain('--color-rbg-');
    expect(tokensCss).not.toContain('--tex-aj-');
  });

  it('lights a moved Heroic number in the Heroic fire, readable, with its mark to match', () => {
    const lit = rule(
      desktopCss,
      '#adventure-journal-window .aj-heroic-value,\n  #tooltip .aj-heroic-value',
    );
    expect(lit).toContain('color: var(--color-aj-tier-heroic)');
    expect(lit).toContain('var(--color-aj-tier-heroic-wash)');
    expect(lit).toMatch(/font-weight:\s*700/);
    const mark = rule(desktopCss, '#adventure-journal-window .rbg-mark-heroicChanged');
    expect(mark).toContain('color: var(--color-aj-tier-heroic)');
    // The ink keeps 4.5:1 over its own wash laid on any panel it sits on.
    const wash = tokensCss.match(/--color-aj-tier-heroic-wash:\s*(#[0-9a-f]{8})/i)?.[1] ?? '';
    expect(wash).toMatch(/^#[0-9a-f]{8}$/i);
    const alpha = Number.parseInt(wash.slice(7), 16) / 255;
    for (const ground of ['--color-aj-panel', '--color-aj-panel-hover', '--color-aj-well']) {
      const base = token(ground);
      const mixed = `#${[1, 3, 5]
        .map((i) =>
          Math.round(
            alpha * Number.parseInt(wash.slice(i, i + 2), 16) +
              (1 - alpha) * Number.parseInt(base.slice(i, i + 2), 16),
          )
            .toString(16)
            .padStart(2, '0'),
        )
        .join('')}`;
      expect(contrast(token('--color-aj-tier-heroic'), mixed), ground).toBeGreaterThanOrEqual(4.5);
    }
    // The Normal value aside: hidden but read aloud on a closed row, shown in
    // an opened ability's full text and do-line.
    expect(rule(desktopCss, '#adventure-journal-window .aj-heroic-was')).toMatch(
      /clip-path:\s*inset\(50%\)/,
    );
    expect(
      rule(
        desktopCss,
        '#adventure-journal-window .aj-ab-detail > p .aj-heroic-was,\n  #adventure-journal-window .aj-ab.open .aj-ab-do .aj-heroic-was',
      ),
    ).toMatch(/position:\s*static/);
    // Forced colours drop the wash and the fire ink: an underline and a
    // system outline keep the number apart.
    expect(desktopCss).toMatch(
      /@media \(forced-colors: active\) \{[^@]*\.aj-heroic-value,\s*#tooltip \.aj-heroic-value \{\s*outline: 1px solid Highlight;\s*text-decoration: underline;/,
    );
  });

  it('retires the party-frames guide button and the old window id', () => {
    for (const css of [desktopCss, mobileCss]) {
      expect(css).not.toContain('party-boss-guide-button');
      expect(css).not.toContain('#raid-boss-guide-window');
      expect(css).not.toContain('rbg-boss-tab');
    }
  });
});
