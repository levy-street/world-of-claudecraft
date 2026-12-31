import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  type ClaudiumSnapshot,
  ClaudiumWindow,
  type ClaudiumWindowDeps,
} from '../src/ui/claudium_window';

// ClaudiumWindow is DOM-touching HUD wiring, so this suite stays in the default
// Node environment and models only the small element surface the window uses.
// Setting the root shell HTML creates stable fake nodes for the body, close
// button, refresh indicator, and assistive live status. Body HTML remains opaque:
// these tests care whether an established pack view is replaced, not its parser.

class FakeClassList {
  private readonly names = new Set<string>();

  add(...names: string[]): void {
    for (const name of names) this.names.add(name);
  }

  toggle(name: string, force?: boolean): boolean {
    const enabled = force ?? !this.names.has(name);
    if (enabled) this.names.add(name);
    else this.names.delete(name);
    return enabled;
  }

  contains(name: string): boolean {
    return this.names.has(name);
  }
}

class FakeElement {
  readonly attributes = new Map<string, string>();
  readonly classList = new FakeClassList();
  readonly dataset: Record<string, string> = {};
  readonly style = { display: '' };
  textContent = '';
  disabled = false;
  htmlWrites = 0;
  private html = '';
  private readonly listeners = new Map<string, Array<() => void>>();
  private readonly children = new Map<string, FakeElement>();

  set innerHTML(value: string) {
    this.html = value;
    this.htmlWrites += 1;
  }

  get innerHTML(): string {
    return this.html;
  }

  setAttribute(name: string, value: string): void {
    this.attributes.set(name, value);
  }

  getAttribute(name: string): string | null {
    return this.attributes.get(name) ?? null;
  }

  removeAttribute(name: string): void {
    this.attributes.delete(name);
  }

  addEventListener(type: string, listener: () => void): void {
    const listeners = this.listeners.get(type) ?? [];
    listeners.push(listener);
    this.listeners.set(type, listeners);
  }

  click(): void {
    if (this.disabled) return;
    for (const listener of this.listeners.get('click') ?? []) listener();
  }

  focus(): void {
    fakeDocument.activeElement = this;
  }

  contains(element: unknown): boolean {
    return element === this;
  }

  querySelector(selector: string): FakeElement | null {
    return this.children.get(selector) ?? null;
  }

  querySelectorAll(_selector: string): FakeElement[] {
    return [];
  }

  setChild(selector: string, child: FakeElement): void {
    this.children.set(selector, child);
  }
}

class FakeBody extends FakeElement {
  private rails: FakeElement[] = [];
  private skus: FakeElement[] = [];
  private walletButton: FakeElement | null = null;

  override set innerHTML(value: string) {
    super.innerHTML = value;
    this.rails = [];
    this.skus = [];
    this.walletButton = value.includes('data-claudium-wallet') ? new FakeElement() : null;
    if (this.walletButton) this.walletButton.dataset.claudiumWallet = '';
    const buttons = value.matchAll(
      /<button\b([^>]*)data-(rail|sku)="([^"]+)"([^>]*)>([\s\S]*?)<\/button>/g,
    );
    for (const match of buttons) {
      const [, before, kind, value, after, content] = match;
      const attributes = `${before}data-${kind}="${value}"${after}`;
      const button = new FakeElement();
      button.dataset[kind] = value;
      button.disabled = /(?:^|\s)disabled(?:\s|$)/.test(attributes);
      const pressed = attributes.match(/aria-pressed="([^"]+)"/)?.[1];
      if (pressed) button.setAttribute('aria-pressed', pressed);
      const classNames = attributes.match(/class="([^"]+)"/)?.[1].split(/\s+/) ?? [];
      button.classList.add(...classNames);
      if (kind === 'sku') {
        const buy = new FakeElement();
        buy.innerHTML = content.match(/<span class="cl-sku-buy">([\s\S]*)<\/span>/)?.[1] ?? '';
        button.setChild('.cl-sku-buy', buy);
        this.skus.push(button);
      } else {
        this.rails.push(button);
      }
    }
  }

  override get innerHTML(): string {
    return super.innerHTML;
  }

  override contains(element: unknown): boolean {
    return (
      element === this ||
      element === this.walletButton ||
      this.rails.includes(element as FakeElement) ||
      this.skus.includes(element as FakeElement)
    );
  }

  override querySelector(selector: string): FakeElement | null {
    if (selector === '[data-claudium-wallet]') return this.walletButton;
    if (selector === '[data-rail][aria-pressed="true"]:not(:disabled)') {
      return (
        this.rails.find(
          (button) => button.getAttribute('aria-pressed') === 'true' && !button.disabled,
        ) ?? null
      );
    }
    return super.querySelector(selector);
  }

  override querySelectorAll(selector: string): FakeElement[] {
    if (selector === '[data-rail]') return this.rails;
    if (selector === '[data-sku]') return this.skus;
    if (selector === '[data-rail], [data-sku]') return [...this.rails, ...this.skus];
    return [];
  }

  rail(value = 'stripe'): FakeElement {
    const rail = this.rails.find((button) => button.dataset.rail === value);
    if (!rail) throw new Error(`missing fake rail: ${value}`);
    return rail;
  }

  sku(value = 'claudium_500'): FakeElement {
    const sku = this.skus.find((button) => button.dataset.sku === value);
    if (!sku) throw new Error(`missing fake sku: ${value}`);
    return sku;
  }
}

class FakeRoot extends FakeElement {
  readonly body = new FakeBody();
  readonly closeButton = new FakeElement();
  readonly refreshStatus = new FakeElement();
  readonly liveStatus = new FakeElement();

  override set innerHTML(value: string) {
    super.innerHTML = value;
  }

  override get innerHTML(): string {
    return super.innerHTML;
  }

  override contains(element: unknown): boolean {
    return (
      element === this ||
      element === this.body ||
      element === this.closeButton ||
      element === this.refreshStatus ||
      element === this.liveStatus ||
      this.body.contains(element)
    );
  }

  override querySelector(selector: string): FakeElement | null {
    if (selector === '.cl-body') return this.innerHTML ? this.body : null;
    if (selector === '[data-close]') return this.innerHTML ? this.closeButton : null;
    if (selector === '[data-refresh-status]') return this.innerHTML ? this.refreshStatus : null;
    if (selector === '[data-cl-live-status]') return this.innerHTML ? this.liveStatus : null;
    return null;
  }

  override querySelectorAll(selector: string): FakeElement[] {
    return this.body.querySelectorAll(selector);
  }
}

const fakeDocument = { activeElement: null as FakeElement | null };

function deferred<T>(): {
  promise: Promise<T>;
  resolve(value: T): void;
  reject(reason?: unknown): void;
} {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function snapshot(balance: number): ClaudiumSnapshot {
  return {
    balance,
    skus: [{ sku: 'claudium_500', usd: 4.99, claudium: 500 }],
  };
}

function nativeSnapshot(): ClaudiumSnapshot {
  return {
    balance: 500,
    skus: [{ sku: 'claudium_500', usd: 4.99, claudium: 500 }],
    wocDiscountBps: 5000,
    nativeRails: { sol: true, usdc: true, woc: true },
    walletBalances: {
      solLamports: '1000000000',
      usdcBaseUnits: '12345678',
      wocBaseUnits: '500000000',
    },
    nativePrices: [
      {
        sku: 'claudium_500',
        solAmountBase: '10000000',
        usdcAmountBase: '4990000',
        wocAmountBase: '4000000',
      },
    ],
  };
}

async function flushMicrotasks(): Promise<void> {
  for (let index = 0; index < 12; index += 1) await Promise.resolve();
}

const asHtml = (element: FakeElement): HTMLElement => element as unknown as HTMLElement;

afterEach(() => {
  fakeDocument.activeElement = null;
  vi.unstubAllGlobals();
});

describe('ClaudiumWindow refresh stability', () => {
  it('renders Card, WOC, USDC, and SOL in order and purchases USDC with its wallet balance', async () => {
    vi.stubGlobal('document', fakeDocument);
    const root = new FakeRoot();
    root.style.display = 'block';
    const purchase = deferred<void>();
    const buys: Array<{ rail: string; sku: string }> = [];
    const deps: ClaudiumWindowDeps = {
      root: () => asHtml(root),
      closeOthers: () => {},
      captureFocus: () => null,
      restoreFocus: () => {},
      snapshot: () => Promise.resolve(nativeSnapshot()),
      buy: (rail, sku) => {
        buys.push({ rail, sku });
        return purchase.promise;
      },
    };
    const window = new ClaudiumWindow(deps);

    await window.render();

    const html = root.body.innerHTML;
    const railOrder = ['stripe', 'woc', 'usdc', 'sol'].map((rail) =>
      html.indexOf(`data-rail="${rail}"`),
    );
    expect(railOrder).toEqual([...railOrder].sort((left, right) => left - right));
    expect(html).toContain('src="/ui/currency/woc_token.webp"');
    expect(html).toContain('src="/claudium/icons/solana-icon.webp"');
    expect(html).toContain('src="/claudium/icons/usdc-icon.webp"');
    expect(html).toContain('USDC: 12.345678');
    expect(html).toContain('50% off');

    root.body.rail('usdc').click();
    expect(root.body.innerHTML).toContain('4.99 USDC');
    expect(root.body.rail('usdc').getAttribute('aria-pressed')).toBe('true');

    root.body.sku().click();
    await flushMicrotasks();
    expect(buys).toEqual([{ rail: 'usdc', sku: 'claudium_500' }]);
  });

  it.each([
    ['4989999', '4990000', '4.989999', '4.99', true],
    ['4990000', '4990001', '4.99', '4.990001', true],
    ['4990000', '4990000', '4.99', '4.99', false],
  ] as const)(
    'shows the USDC balance %s and price %s at the purchase boundary',
    async (usdcBaseUnits, usdcAmountBase, balanceLabel, priceLabel, disabled) => {
      vi.stubGlobal('document', fakeDocument);
      const root = new FakeRoot();
      root.style.display = 'block';
      const data = nativeSnapshot();
      const window = new ClaudiumWindow({
        root: () => asHtml(root),
        closeOthers: () => {},
        captureFocus: () => null,
        restoreFocus: () => {},
        snapshot: async () => ({
          ...data,
          walletBalances: { solLamports: null, usdcBaseUnits, wocBaseUnits: null },
          nativePrices: [{ sku: 'claudium_500', usdcAmountBase }],
        }),
        buy: () => Promise.resolve(),
      });

      await window.render();
      root.body.rail('usdc').click();
      expect(root.body.innerHTML).toContain(`USDC: ${balanceLabel}</span>`);
      expect(root.body.innerHTML).toContain(`>${priceLabel} USDC</span>`);
      expect(root.body.sku().disabled).toBe(disabled);
    },
  );

  it('renders the current service-provided $WOC discount instead of a bundled percentage', async () => {
    vi.stubGlobal('document', fakeDocument);
    const root = new FakeRoot();
    root.style.display = 'block';
    const window = new ClaudiumWindow({
      root: () => asHtml(root),
      closeOthers: () => {},
      captureFocus: () => null,
      restoreFocus: () => {},
      snapshot: () => Promise.resolve({ ...nativeSnapshot(), wocDiscountBps: 2000 }),
      buy: () => Promise.resolve(),
    });

    await window.render();

    expect(root.body.innerHTML).toContain('20% off');
    expect(root.body.innerHTML).not.toContain('50% off');
  });

  it('renders the wallet connection card and routes its action from the Claudium panel', async () => {
    vi.stubGlobal('document', fakeDocument);
    const root = new FakeRoot();
    root.style.display = 'block';
    const onWalletConnect = vi.fn();
    const deps: ClaudiumWindowDeps = {
      root: () => asHtml(root),
      closeOthers: () => {},
      captureFocus: () => null,
      restoreFocus: () => {},
      snapshot: () => Promise.resolve(snapshot(500)),
      buy: () => Promise.resolve(),
      onWalletConnect,
      walletState: () => ({
        kind: 'unlinked',
        enabled: true,
        linkedAddress: null,
        connectedAddress: null,
        balance: null,
        balanceVerified: false,
        action: 'connect',
      }),
    };
    const window = new ClaudiumWindow(deps);

    await window.render();

    expect(root.body.innerHTML).toContain('Connect wallet');
    expect(root.body.innerHTML).toContain('recovery phrase or private key');
    root.body.querySelector('[data-claudium-wallet]')?.click();
    expect(onWalletConnect).toHaveBeenCalledOnce();
  });

  it('repaints an open Claudium panel when the connected wallet disconnects', async () => {
    vi.stubGlobal('document', fakeDocument);
    const root = new FakeRoot();
    root.style.display = 'block';
    let connected = true;
    const onWalletConnect = vi.fn();
    const deps: ClaudiumWindowDeps = {
      root: () => asHtml(root),
      closeOthers: () => {},
      captureFocus: () => null,
      restoreFocus: () => {},
      snapshot: () => Promise.resolve(snapshot(500)),
      buy: () => Promise.resolve(),
      onWalletConnect,
      walletState: () => ({
        kind: connected ? 'linked_connected' : 'linked_disconnected',
        enabled: true,
        linkedAddress: 'linked',
        connectedAddress: connected ? 'linked' : null,
        balance: 120,
        balanceVerified: true,
        action: connected ? 'manage' : 'reconnect',
      }),
    };
    const window = new ClaudiumWindow(deps);

    await window.render();
    expect(root.body.innerHTML).toContain('Manage wallet');
    root.body.querySelector('[data-claudium-wallet]')?.focus();

    connected = false;
    window.onWalletChanged();

    expect(root.body.innerHTML).toContain('Reconnect wallet');
    expect(root.body.innerHTML).not.toContain('Manage wallet');
    expect(fakeDocument.activeElement).toBe(root.body.querySelector('[data-claudium-wallet]'));
    root.body.querySelector('[data-claudium-wallet]')?.click();
    expect(onWalletConnect).toHaveBeenCalledOnce();

    const settledWrites = root.body.htmlWrites;
    window.onWalletChanged();
    expect(root.body.htmlWrites).toBe(settledWrites);
  });

  it('refreshes open-panel balances and native prices when a wallet connects', async () => {
    vi.stubGlobal('document', fakeDocument);
    const root = new FakeRoot();
    root.style.display = 'block';
    let connected = false;
    const snapshotRead = vi.fn(() =>
      Promise.resolve(
        connected
          ? nativeSnapshot()
          : {
              ...nativeSnapshot(),
              walletBalances: {
                solLamports: null,
                usdcBaseUnits: null,
                wocBaseUnits: null,
              },
              nativePrices: nativeSnapshot().nativePrices?.map((row) => ({
                sku: row.sku,
                solAmountBase: null,
                usdcAmountBase: null,
                wocAmountBase: null,
              })),
            },
      ),
    );
    const window = new ClaudiumWindow({
      root: () => asHtml(root),
      closeOthers: () => {},
      captureFocus: () => null,
      restoreFocus: () => {},
      snapshot: snapshotRead,
      buy: () => Promise.resolve(),
      walletState: () => ({
        kind: connected ? 'linked_connected' : 'linked_disconnected',
        enabled: true,
        linkedAddress: 'linked',
        connectedAddress: connected ? 'linked' : null,
        balance: 120,
        balanceVerified: true,
        action: connected ? 'manage' : 'reconnect',
      }),
    });

    await window.render();
    expect(root.body.innerHTML).toContain('SOL: --');
    expect(root.body.innerHTML).toContain('Reconnect wallet');

    connected = true;
    window.onWalletChanged();
    await flushMicrotasks();

    expect(snapshotRead).toHaveBeenCalledTimes(2);
    expect(root.body.innerHTML).toContain('SOL: 1');
    expect(root.body.innerHTML).toContain('USDC: 12.345678');
    expect(root.body.innerHTML).toContain('WOC: 500');
    expect(root.body.innerHTML).toContain('Manage wallet');
  });

  it('refreshes again when a wallet connects during the initial snapshot', async () => {
    vi.stubGlobal('document', fakeDocument);
    const root = new FakeRoot();
    root.style.display = 'block';
    let resolveInitial!: (value: ClaudiumSnapshot) => void;
    const initial = new Promise<ClaudiumSnapshot>((resolve) => {
      resolveInitial = resolve;
    });
    let connected = false;
    const snapshotRead = vi
      .fn<() => Promise<ClaudiumSnapshot>>()
      .mockImplementationOnce(() => initial)
      .mockImplementation(() => Promise.resolve(nativeSnapshot()));
    const window = new ClaudiumWindow({
      root: () => asHtml(root),
      closeOthers: () => {},
      captureFocus: () => null,
      restoreFocus: () => {},
      snapshot: snapshotRead,
      buy: () => Promise.resolve(),
      walletState: () => ({
        kind: connected ? 'linked_connected' : 'linked_disconnected',
        enabled: true,
        linkedAddress: 'linked',
        connectedAddress: connected ? 'linked' : null,
        balance: 120,
        balanceVerified: true,
        action: connected ? 'manage' : 'reconnect',
      }),
    });

    const initialRender = window.render();
    await flushMicrotasks();
    connected = true;
    window.onWalletChanged();
    await flushMicrotasks();

    expect(snapshotRead).toHaveBeenCalledTimes(2);
    expect(root.body.innerHTML).toContain('SOL: 1');
    expect(root.body.innerHTML).toContain('Manage wallet');

    resolveInitial(nativeSnapshot());
    await initialRender;
  });

  it('does not render wallet controls when wallet UI is disabled', async () => {
    vi.stubGlobal('document', fakeDocument);
    const root = new FakeRoot();
    root.style.display = 'block';
    const deps: ClaudiumWindowDeps = {
      root: () => asHtml(root),
      closeOthers: () => {},
      captureFocus: () => null,
      restoreFocus: () => {},
      snapshot: () => Promise.resolve(snapshot(500)),
      buy: () => Promise.resolve(),
      walletState: () => ({
        kind: 'disabled',
        enabled: false,
        linkedAddress: null,
        connectedAddress: null,
        balance: null,
        balanceVerified: false,
        action: 'connect',
      }),
    };
    const window = new ClaudiumWindow(deps);

    await window.render();

    expect(root.body.innerHTML).not.toContain('cl-wallet-connect');
    expect(root.body.innerHTML).not.toContain('data-claudium-wallet');
  });

  it('does not rebuild pack nodes for an unchanged successful refresh', async () => {
    vi.stubGlobal('document', fakeDocument);
    const root = new FakeRoot();
    root.style.display = 'block';
    const reads = [Promise.resolve(snapshot(500)), Promise.resolve(snapshot(500))];
    const deps: ClaudiumWindowDeps = {
      root: () => asHtml(root),
      closeOthers: () => {},
      captureFocus: () => null,
      restoreFocus: () => {},
      snapshot: () => reads.shift() ?? Promise.reject(new Error('unexpected snapshot read')),
      buy: () => Promise.resolve(),
    };
    const window = new ClaudiumWindow(deps);

    await window.render();
    const settledWrites = root.body.htmlWrites;
    const settledSku = root.body.sku();

    await window.render();

    expect(root.body.htmlWrites).toBe(settledWrites);
    expect(root.body.sku()).toBe(settledSku);
    expect(root.body.sku().disabled).toBe(false);
  });

  it('keeps the last good pack view mounted across a pending and unavailable refresh', async () => {
    vi.stubGlobal('document', fakeDocument);
    const root = new FakeRoot();
    root.style.display = 'block';
    const first = deferred<ClaudiumSnapshot>();
    const unavailableRefresh = deferred<ClaudiumSnapshot>();
    const recovered = deferred<ClaudiumSnapshot>();
    const reads = [first.promise, unavailableRefresh.promise, recovered.promise];
    const deps: ClaudiumWindowDeps = {
      root: () => asHtml(root),
      closeOthers: () => {},
      captureFocus: () => null,
      restoreFocus: () => {},
      snapshot: () => reads.shift() ?? Promise.reject(new Error('unexpected snapshot read')),
      buy: () => Promise.resolve(),
    };
    const window = new ClaudiumWindow(deps);

    const initialRender = window.render();
    expect(root.body.innerHTML).toContain('cl-loading');
    first.resolve(snapshot(500));
    await initialRender;

    const settledHtml = root.body.innerHTML;
    const settledWrites = root.body.htmlWrites;
    expect(settledHtml).toContain('data-sku="claudium_500"');

    const refresh = window.render();
    expect(root.body.innerHTML).toBe(settledHtml);
    expect(root.body.htmlWrites).toBe(settledWrites);
    expect(root.body.getAttribute('aria-busy')).toBe('true');
    expect(root.refreshStatus.classList.contains('active')).toBe(true);

    unavailableRefresh.resolve({
      available: false,
      balance: null,
      skus: [],
      nativeRails: { sol: false, usdc: false, woc: false },
    });
    await refresh;
    expect(root.body.innerHTML).toBe(settledHtml);
    expect(root.body.htmlWrites).toBe(settledWrites);
    expect(root.body.getAttribute('aria-busy')).toBe('false');
    expect(root.refreshStatus.classList.contains('failed')).toBe(true);
    expect(root.liveStatus.textContent.length).toBeGreaterThan(0);

    const retry = window.render();
    expect(root.body.innerHTML).toBe(settledHtml);
    recovered.resolve(snapshot(750));
    await retry;
    expect(root.body.htmlWrites).toBe(settledWrites + 1);
    expect(root.body.innerHTML).not.toBe(settledHtml);
    expect(root.refreshStatus.classList.contains('failed')).toBe(false);
  });

  it('keeps controls stable through refresh failure and an inline pending purchase', async () => {
    vi.stubGlobal('document', fakeDocument);
    const root = new FakeRoot();
    root.style.display = 'block';
    const unavailableRefresh = deferred<ClaudiumSnapshot>();
    const purchase = deferred<void>();
    const authoritativeRefresh = deferred<ClaudiumSnapshot>();
    let snapshotCalls = 0;
    const reads: Array<Promise<ClaudiumSnapshot>> = [
      Promise.resolve(snapshot(500)),
      unavailableRefresh.promise,
      Promise.resolve(snapshot(750)),
      authoritativeRefresh.promise,
      Promise.resolve(snapshot(1_250)),
    ];
    const buys: Array<{ rail: string; sku: string }> = [];
    const deps: ClaudiumWindowDeps = {
      root: () => asHtml(root),
      closeOthers: () => {},
      captureFocus: () => null,
      restoreFocus: () => {},
      snapshot: () => {
        snapshotCalls += 1;
        return reads.shift() ?? Promise.reject(new Error('unexpected snapshot read'));
      },
      buy: (rail, sku) => {
        buys.push({ rail, sku });
        return purchase.promise;
      },
    };
    const window = new ClaudiumWindow(deps);

    await window.render();
    const settledRail = root.body.rail();
    const settledSku = root.body.sku();
    expect(settledRail.disabled).toBe(false);
    expect(settledSku.disabled).toBe(false);

    const failingRefresh = window.render();
    expect(root.body.rail()).toBe(settledRail);
    expect(root.body.sku()).toBe(settledSku);
    expect(settledRail.disabled).toBe(false);
    expect(settledSku.disabled).toBe(true);

    unavailableRefresh.resolve({
      available: false,
      balance: null,
      skus: [],
      nativeRails: { sol: false, usdc: false, woc: false },
    });
    await failingRefresh;
    await flushMicrotasks();
    expect(root.body.rail()).toBe(settledRail);
    expect(root.body.sku()).toBe(settledSku);
    expect(settledRail.disabled).toBe(false);
    expect(settledSku.disabled).toBe(true);
    expect(root.liveStatus.textContent.length).toBeGreaterThan(0);

    await window.render();
    const recoveredRail = root.body.rail();
    const recoveredSku = root.body.sku();
    const idleBuyHtml = recoveredSku.querySelector('.cl-sku-buy')?.innerHTML;
    expect(recoveredRail.disabled).toBe(false);
    expect(recoveredSku.disabled).toBe(false);
    recoveredSku.focus();

    recoveredSku.click();
    await flushMicrotasks();
    const pendingBuyHtml = recoveredSku.querySelector('.cl-sku-buy')?.innerHTML;
    expect(buys).toEqual([{ rail: 'stripe', sku: 'claudium_500' }]);
    expect(recoveredRail.disabled).toBe(true);
    expect(recoveredSku.disabled).toBe(true);
    expect(recoveredSku.classList.contains('pending')).toBe(true);
    expect(pendingBuyHtml).not.toBe(idleBuyHtml);
    expect(pendingBuyHtml).toContain('cl-sku-buy-spinner');
    expect(root.liveStatus.textContent.length).toBeGreaterThan(0);

    purchase.resolve();
    await flushMicrotasks();
    expect(snapshotCalls).toBe(4);
    authoritativeRefresh.resolve({
      available: false,
      balance: null,
      skus: [],
      nativeRails: { sol: false, usdc: false, woc: false },
    });
    await flushMicrotasks();

    const finalRail = root.body.rail();
    const finalSku = root.body.sku();
    expect(finalRail).not.toBe(recoveredRail);
    expect(finalSku).not.toBe(recoveredSku);
    expect(finalRail.disabled).toBe(false);
    expect(finalSku.disabled).toBe(true);
    expect(finalSku.classList.contains('pending')).toBe(false);
    expect(finalSku.querySelector('.cl-sku-buy')?.innerHTML).toBe(idleBuyHtml);
    expect(fakeDocument.activeElement).toBe(finalRail);
    expect(root.liveStatus.textContent.length).toBeGreaterThan(0);

    await window.render();
    expect(snapshotCalls).toBe(5);
    expect(root.body.rail().disabled).toBe(false);
    expect(root.body.sku().disabled).toBe(false);
    expect(fakeDocument.activeElement).toBe(root.body.rail());
    expect(root.liveStatus.textContent).toBe('');
  });
});

describe('a HANDOFF opens rather than toggles (Bank Storage phase 17)', () => {
  // Phase 13 QA recorded this and left it because "hud.ts is at its exact ceiling
  // and the honest fix adds lines": the insufficient-balance handoff routed
  // through toggle(), so pressing "Buy Claudium" while this window was ALREADY
  // open CLOSED it and fired the return callback against an unchanged balance,
  // which is the opposite of what a top-up is for.
  //
  // The state was believed unreachable: toggle()'s own comment says deps
  // closeOthers means the store and this window are never open together. Bank
  // Storage phase 13's live rig MEASURED the opposite for the bank, because
  // Hud.closeOtherWindows ignores its argument and the top-up window opens OVER a
  // bank that stays open, from which the bank's own Buy Claudium is reachable.
  function harness(): {
    window: ClaudiumWindow;
    root: FakeRoot;
    snapshots: { count: number };
    captures: { count: number };
    closeOthers: { count: number };
  } {
    vi.stubGlobal('document', fakeDocument);
    const root = new FakeRoot();
    const snapshots = { count: 0 };
    const captures = { count: 0 };
    const closeOthers = { count: 0 };
    const deps: ClaudiumWindowDeps = {
      root: () => asHtml(root),
      closeOthers: () => {
        closeOthers.count++;
      },
      captureFocus: () => {
        captures.count++;
        return null;
      },
      restoreFocus: () => {},
      snapshot: () => {
        snapshots.count++;
        return Promise.resolve(nativeSnapshot());
      },
      buy: () => Promise.resolve(),
    };
    return { window: new ClaudiumWindow(deps), root, snapshots, captures, closeOthers };
  }

  it('opens a CLOSED window, exactly as the toggle did', () => {
    const h = harness();
    expect(h.window.isOpen).toBe(false);
    h.window.open();
    expect(h.window.isOpen).toBe(true);
  });

  it('still RENDERS on the already-open arm, so the handoff is observable', async () => {
    // Arming the callback and returning silently satisfies "the window stayed
    // open" perfectly, and leaves a keyboard player who just accepted a top-up
    // prompt standing in the surface they were handed FROM. The fresh-open path
    // renders; this one must too, or the two arms disagree about what a handoff
    // does.
    // Observed on the SNAPSHOT fetch, which every render performs: the painted
    // markup is identical between two handoffs by construction, so asserting on
    // the body would pass for the wrong reason.
    const h = harness();
    h.window.open();
    for (let i = 0; i < 8; i++) await Promise.resolve();
    const afterFirst = h.snapshots.count;
    // Exact, not a floor: a double render is a real shape (a double fetch, a
    // double announce, a second focus grab) that a floor cannot see.
    expect(afterFirst, 'the fresh-open path rendered ONCE').toBe(1);

    // Park focus somewhere else first, so the landing below is a MOVE.
    fakeDocument.activeElement = null;
    h.window.open();
    for (let i = 0; i < 8; i++) await Promise.resolve();
    expect(h.snapshots.count, 'the already-open handoff rendered ONCE too').toBe(afterFirst + 1);
    // The 'open' ARGUMENT, not merely a render: its only effect is the close
    // button landing, so render() without it survives an arm that counts
    // snapshots alone. (What the window CANNOT decide is whether the confirm
    // dialog the player just accepted then takes focus back on its own deferred
    // trap release; open()'s header states that residual.)
    expect(fakeDocument.activeElement, 'focus landed on the close button').toBe(
      h.root.querySelector('[data-close]'),
    );
    // ...and it did NOT re-capture an opener or displace anything, which the
    // fresh-open path does and this one must not.
    expect(h.captures.count, 'no second opener capture').toBe(1);
    expect(h.closeOthers.count, 'nothing else was displaced again').toBe(1);
  });

  it('leaves an ALREADY-OPEN window open, which the toggle did not', () => {
    // THE FIX. Driven against the real window rather than a restatement of it,
    // because a stub that re-declares the rule proves only that the test can
    // read its own code.
    const h = harness();
    h.window.open();
    expect(h.window.isOpen).toBe(true);
    h.window.open();
    expect(h.window.isOpen, 'a second handoff must not close the window').toBe(true);
    // The negative control: toggle() on the same state still closes, so the arm
    // above is about open() and not about the window having become un-closable.
    h.window.toggle();
    expect(h.window.isOpen).toBe(false);
  });

  it('still arms exactly ONE return callback whichever state it found', () => {
    // The half that would have made the fix its own bug: a handoff that opened
    // nothing and armed nothing leaves the caller waiting for a repaint forever.
    for (const preOpen of [false, true]) {
      const h = harness();
      if (preOpen) h.window.open();
      let backs = 0;
      h.window.open(() => {
        backs++;
      });
      h.window.close();
      expect(backs, `preOpen=${preOpen}`).toBe(1);
      // Single-shot: the clear-before-fire means a second close fires nothing.
      h.window.close();
      expect(backs, `preOpen=${preOpen}, second close`).toBe(1);
    }
  });

  it("a SECOND handoff replaces the first one's return, which is a recorded residual", () => {
    // The arm above says "exactly ONE callback whichever state it found", and a
    // reader can take that as covering two surfaces handing off in sequence. It
    // does not, and the truth is the opposite: the already-open arm ASSIGNS
    // closeReturn, so the earlier handoff's return is dropped and only the later
    // caller is told the window closed. Recorded in state.md's phase 17 residuals
    // and pinned HERE so it is a decision with an arm rather than a silence, and
    // so whoever gives closeReturn a queue reds this and re-points it deliberately.
    //
    // It is bounded: both callers only repaint themselves, so the dropped one
    // shows a stale balance until its own next paint. No money moves either way.
    const h = harness();
    const fired: string[] = [];
    h.window.open(() => fired.push('bank'));
    h.window.open(() => fired.push('store'));
    h.window.close();
    expect(fired, 'the later handoff wins; the earlier one is dropped').toEqual(['store']);
  });
});
