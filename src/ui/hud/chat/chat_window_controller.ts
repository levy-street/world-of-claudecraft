import { chatItemLinkRef, chatLinkInstanceView } from '../../../sim/chat_item_link';
import type { ItemInstancePayload } from '../../../sim/types';
import type { IWorld } from '../../../world_api';
import { CTX_MENU_PICKER_CLASS } from '../../bag_item_action_menu';
import { esc } from '../../esc';
import { formatNumber, type TranslationKey, t } from '../../i18n';
import { blurIfPointerClick } from '../../pointer_blur';
import { rovingTarget } from '../../roving_index';
import { parseWhoCommand } from '../../who_tab_view';
import { tryEncodeItemLink, tryEncodeQuestLink } from '../quest/quest_link';
import { ChatChannelBadge } from './chat_channel_badge_controller';
import {
  bareChannelSwitch,
  CHAT_HINT_KEYS,
  type ChatHintId,
  type ChatMembership,
  channelListing,
  channelUsable,
  DEFAULT_CHAT_TABS,
  earnsFirstSayHint,
  guildOf,
  inPartyOf,
  isChannelsCommand,
  parseShownHints,
  previewSendTarget,
  serializeShownHints,
  socialHintsFor,
} from './chat_channel_hints_core';
import {
  CHANNEL_LABEL_KEYS,
  CHAT_TAB_CHANNELS,
  type ChatInputTintTarget,
  type ChatOpenTab,
  type ChatTabChannel,
  type ChatTabId,
  channelNeedsJoin,
  chatChannelColor,
  chatInputTint,
  chatOpenTabLabelKey,
  composeChatLine,
  composeWhisperReply,
  isChatOpenTab,
  isChatTabChannel,
  parseChatTabs,
  reorderChatTabs,
  sentLineTargetForHost,
  serializeChatTabs,
  stepChatTab,
  WHISPER_TAB,
  WHISPER_TAB_LABEL_KEY,
} from './chat_channels';

const CHAT_TABS_KEY = 'woc_chat_tabs';
const CHAT_ACTIVE_TAB_KEY = 'woc_chat_active_tab';
// Per-device record of which one-shot chat hints were already shown.
const CHAT_HINTS_KEY = 'woc_chat_hints';

export interface ChatContextMenuPort {
  readonly element: HTMLElement;
  opener(): HTMLElement | null;
  setOpener(opener: HTMLElement | null): void;
  close(): void;
  place(
    element: HTMLElement,
    x: number,
    y: number,
    reserveRight: number,
    reserveBottom: number,
    minLeft?: number,
    minTop?: number,
  ): void;
  bind(onActivate: (action: string) => void): void;
}

export interface ChatWindowControllerDeps {
  document: Document;
  storage: Pick<Storage, 'getItem' | 'setItem'>;
  chatLog: HTMLElement;
  combatLog: HTMLElement;
  contextMenu: ChatContextMenuPort;
  sendChat(line: string): void;
  isMobileLayout(): boolean;
  itemDisplayName(itemId: string): string | null;
  questTitle(questId: string): string;
  selectedQuestId(): string | null;
  hasQuest(questId: string): boolean;
  showError(text: string): void;
  /** Open the Social window's Who tab with a server-side filter; false offline. */
  openWhoTab(filter: string): boolean;
  /** Open the Groups window (the bare `/lfg` command). */
  openGroupFinder(): void;
  afterTabShown?(pane: HTMLElement): void;
  /** True on the online host: bare "/g" is guild online, general offline. */
  isOnline(): boolean;
  /**
   * Whether party and guild membership are settled. Online the guild arrives
   * with an async social frame after login; latching the join-hint baseline
   * before it lands would read a veteran's guild as a fresh join.
   */
  socialKnown(): boolean;
  /** Print a client-local teaching line into the chat log. */
  logHint(text: string): void;
  /** The parties, guild and match the player belongs to, for a bare channel switch. */
  chatMembership(): ChatMembership;
}

/** Owns chat tabs, send-channel state, draft links, persistence, and their DOM wiring. */
export class ChatWindowController {
  private chatTabs: ChatOpenTab[] = [];
  private activeChatTab: ChatTabId = 'all';
  // The last target the player actually sent to (classic sticky-channel behavior):
  // a standing channel OR the whisper collector (a `/r` reply). On the All/combat
  // views a plain typed line goes here and the input is tinted to match; a
  // channel-bound tab always overrides it. `say` is the neutral default (no tint,
  // generic placeholder). Tracking whisper here is what keeps a reply conversation
  // going instead of snapping the input back to the previous standing channel.
  private stickyTarget: ChatInputTintTarget = 'say';
  private tabsWheelBound = false;
  private initialized = false;
  private pendingLinks: readonly { display: string; token: string }[] = [];
  // Drag-to-reorder state: the channel tab currently being dragged, cleared on
  // drop or dragend. Held on the controller rather than DataTransfer so drop
  // handling never depends on a browser's DataTransfer read support.
  private draggingTab: ChatOpenTab | null = null;
  // The tab that currently holds the roving tabindex (WAI-ARIA APG tabs
  // pattern): the one plain ArrowLeft/ArrowRight reached most recently, or
  // null to fall back to the active tab. Kept separate from activeChatTab so
  // arrowing onto an inactive tab (to reorder it with Alt+Arrow) does not
  // select it, and re-latched (never cleared) across a renderTabs() rebuild
  // so a tab moved by drag or reorder stays the keyboard focus target.
  private rovingChatTab: ChatTabId | null = null;
  private readonly unreadTabs = new Map<ChatOpenTab, number>();
  private readonly badge: ChatChannelBadge;
  private shownHints = new Set<ChatHintId>();
  // The last observed social state for the one-shot join hints (null until the
  // first observation latches a baseline).
  private lastInParty: boolean | null = null;
  private lastInGuild = false;
  // Set when a plain line goes to Say; the tip prints once the player's own
  // Say line is in the log (noteLineAppended), so it lands under that line.
  private firstSayPending = false;

  constructor(private readonly deps: ChatWindowControllerDeps) {
    this.badge = new ChatChannelBadge(deps.document);
  }

  init(): void {
    if (this.initialized) return;
    this.initialized = true;
    let savedTabs: string | null = null;
    let savedActive: string | null = null;
    let savedHints: string | null = null;
    try {
      savedTabs = this.deps.storage.getItem(CHAT_TABS_KEY);
      savedActive = this.deps.storage.getItem(CHAT_ACTIVE_TAB_KEY);
      savedHints = this.deps.storage.getItem(CHAT_HINTS_KEY);
    } catch {
      // Storage can be unavailable in private browsing modes.
    }
    // A device that never saved a layout starts with the default channel tabs, so
    // a new player sees from the first login that chat tabs are channels.
    this.chatTabs = savedTabs === null ? [...DEFAULT_CHAT_TABS] : parseChatTabs(savedTabs);
    this.shownHints = parseShownHints(savedHints);
    this.activeChatTab =
      savedActive === 'all' ||
      savedActive === 'combat' ||
      (isChatOpenTab(savedActive) && this.chatTabs.includes(savedActive))
        ? (savedActive as ChatTabId)
        : 'all';
    for (const channel of this.chatTabs) {
      if (isChatTabChannel(channel) && channelNeedsJoin(channel)) {
        this.deps.sendChat(`/join ${channel}`);
      }
    }
    this.renderTabs();
    this.selectTab(this.activeChatTab, false);
    this.bindLivePreview();
  }

  /**
   * Feed the one-shot social hints (joined a party, joined a guild). Called on
   * the HUD's fast band; a cheap compare when nothing changed. The first call
   * only latches the baseline, so logging in already grouped or guilded never
   * prints a hint.
   */
  observeSocial(world: Pick<IWorld, 'partyInfo' | 'socialInfo'>): void {
    if (!this.deps.socialKnown()) return;
    const inParty = inPartyOf(world);
    const inGuild = guildOf(world) !== null;
    if (inParty === this.lastInParty && inGuild === this.lastInGuild) return;
    const prev =
      this.lastInParty === null ? null : { inParty: this.lastInParty, inGuild: this.lastInGuild };
    this.lastInParty = inParty;
    this.lastInGuild = inGuild;
    for (const hint of socialHintsFor(prev, { inParty, inGuild }, this.shownHints)) {
      this.markHintShown(hint);
      // Joining a party also opens a Party tab (closable like any other), so the
      // tab route the hint names is right there. It does not steal the view.
      if (hint === 'party') this.addTab('party', { join: false });
      this.deps.logHint(t(CHAT_HINT_KEYS[hint]));
    }
  }

  syncTabsForInput(typed: string): void {
    const match = /^\/(join|leave)\b\s*(\S*)/i.exec(typed.trim());
    if (!match) return;
    const channel = match[2].toLowerCase();
    if (!isChatTabChannel(channel) || !channelNeedsJoin(channel)) return;
    if (match[1].toLowerCase() === 'join') this.addTab(channel, { join: false });
    else if (this.chatTabs.includes(channel)) this.removeTab(channel);
  }

  hideIfFiltered(element: HTMLElement, channel: string): void {
    const filter = this.filterTab();
    if (filter !== null && channel !== filter) element.classList.add('chat-hidden');
    if (!isChatOpenTab(channel) || !this.chatTabs.includes(channel)) return;
    if (channel === this.activeChatTab) return;
    this.unreadTabs.set(channel, (this.unreadTabs.get(channel) ?? 0) + 1);
    this.paintUnreadBadge(channel);
  }

  applyInputPresentation(): void {
    const input = this.deps.document.getElementById('chat-input') as
      | HTMLTextAreaElement
      | HTMLInputElement
      | null;
    if (!input) return;
    this.presentInput(input);
    // A tab switch mid-message must not drop the typed command's preview tint.
    if (input.value) this.paintLivePreview(input);
  }

  /**
   * A chat line was just appended to the log. The pending first-Say tip prints
   * right after the player's OWN Say line (not a nearby stranger's), so it reads
   * as the answer to what they just did. If their line never comes back (muted,
   * throttled) the tip stays pending for their next one.
   */
  noteLineAppended(channel: string, fromSelf: boolean): void {
    if (!this.firstSayPending || !fromSelf || channel !== 'say') return;
    this.firstSayPending = false;
    if (this.shownHints.has('firstSay')) return;
    this.markHintShown('firstSay');
    this.deps.logHint(t(CHAT_HINT_KEYS.firstSay));
  }

  // Remember the target a just-sent line reached as the sticky default for the next
  // chat open on the All tab: a standing channel, or `whisper` for a `/r` reply so a
  // whisper conversation keeps going. An explicit `/w Name`, emotes, rolls, channel
  // membership, and unknown commands leave the sticky target unchanged. `online`
  // disambiguates the one host-sensitive alias, bare `/g` (guild online, general
  // offline), so the sticky follows a guild send made with the classic command.
  noteSentChannel(sentLine: string, online: boolean): void {
    const target = sentLineTargetForHost(sentLine, { online });
    if (target) this.stickyTarget = target;
  }

  composeSend(typed: string): string {
    const withLinks = this.applyPendingLinks(typed);
    const target = this.effectiveSendTarget();
    // Every send re-decides it: an explicit "/s" (or any other line) after a plain
    // Say whose echo never came back must not inherit the tip meant for that line.
    this.firstSayPending = earnsFirstSayHint(typed, target, this.shownHints);
    if (target === WHISPER_TAB) return composeWhisperReply(withLinks);
    return composeChatLine(target, withLinks);
  }

  // Both draft inserts drop the link rather than draft a token the chat parser
  // will not match, which would reach every recipient as literal "[[q:...]]"
  // source text. An unlinkable id is the same class of failure as an item the
  // client cannot name, so it takes the same silent early return: no draft
  // text, no new copy, and the player's typed line is left alone.
  insertQuestLink(questId: string): void {
    const token = tryEncodeQuestLink(questId);
    if (token === null) return;
    this.insertLink(`[${this.deps.questTitle(questId)}]`, token);
  }

  // `instance` is the linked copy's payload when the player shift-clicked one
  // specific copy: the token then names that copy by its reference, and the
  // draft shows its chosen name (a promoted legendary). Readers see the
  // sim-resolved snapshot, never anything from this draft.
  insertItemLink(itemId: string, instance?: ItemInstancePayload): void {
    const view = chatLinkInstanceView(instance);
    const displayName = view?.name ?? this.deps.itemDisplayName(itemId);
    const token = tryEncodeItemLink(itemId, view ? chatItemLinkRef(itemId, view) : null);
    if (displayName === null || token === null) return;
    this.insertLink(`[${displayName}]`, token);
  }

  clearPendingLinks(): void {
    this.pendingLinks = [];
  }

  // The chat commands the CLIENT answers before a line reaches the world:
  // `/who [filter]` opens the Social window's Who tab online (offline it falls
  // through, and the Sim prints its classic "online play only" line), and
  // `/share` links the selected quest. Returns true when the line was consumed.
  maybeHandleLocalChatCommand(raw: string): boolean {
    const whoFilter = parseWhoCommand(raw);
    if (whoFilter !== null && this.deps.openWhoTab(whoFilter)) return true;
    // A bare `/lfg` opens the Groups window; `/lfg <message>` still talks in the LFG channel.
    if (/^\/lfg\s*$/i.test(raw.trim())) {
      this.deps.openGroupFinder();
      return true;
    }
    if (isChannelsCommand(raw)) {
      // A channel tab filters out system lines, and the Combat Log shows a different
      // pane entirely; the player just asked for this list, so show it on All.
      if (this.activeChatTab !== 'all') this.selectTab('all');
      this.deps.logHint(t('hudChrome.chatHints.channelsTitle'));
      for (const row of channelListing()) {
        const channel = t(CHANNEL_LABEL_KEYS[row.channel]);
        this.deps.logHint(
          row.join === null
            ? t('hudChrome.chatHints.channelsRow', { channel, command: row.command })
            : t('hudChrome.chatHints.channelsRowJoin', {
                channel,
                join: row.join,
                command: row.command,
              }),
        );
      }
      return true;
    }
    const switched = bareChannelSwitch(raw, { online: this.deps.isOnline() });
    if (switched !== null) {
      if (channelUsable(switched, this.deps.chatMembership())) this.switchSendChannel(switched);
      else {
        this.deps.showError(
          t('hudChrome.chatHints.cannotSwitch', { channel: t(CHANNEL_LABEL_KEYS[switched]) }),
        );
      }
      return true;
    }
    return this.maybeHandleQuestShareCommand(raw);
  }

  maybeHandleQuestShareCommand(raw: string): boolean {
    if (!/^\/share(?:\s|$)/i.test(raw.trim())) return false;
    const questId = this.deps.selectedQuestId();
    if (!questId || !this.deps.hasQuest(questId)) {
      this.deps.showError(t('hudChrome.questShare.noQuestSelected'));
      return true;
    }
    const token = tryEncodeQuestLink(questId);
    if (token === null) {
      // `/share` consumes the keystroke, so unlike the draft inserts it cannot
      // just fall silent. To the player a quest the link parser cannot encode
      // is simply a quest that can't be shared, which is the sentence the sim
      // already sends for its own unshareable cases, so one outcome keeps one
      // string (and no new key to fill in 21 locales).
      this.deps.showError(t('hudChrome.questShare.notShareable'));
      return true;
    }
    this.deps.sendChat(`/p ${token}`);
    return true;
  }

  // Placeholder for the chat input reflecting the active tab and sticky target.
  activePlaceholder(): string {
    const target = this.effectiveSendTarget();
    // The whisper collector (its own tab, or a sticky `/r` reply) prompts "Whisper".
    if (target === WHISPER_TAB) {
      return t('hud.core.chatChannels.sendingTo', { channel: t(WHISPER_TAB_LABEL_KEY) });
    }
    // A channel-bound tab keeps its "Message {channel}" prompt (unchanged, incl. a
    // Say tab). On the All/combat views a non-say sticky channel surfaces the same
    // "Message {channel}" prompt so the player sees where plain text will go.
    const bound = this.sendChannel();
    if (bound !== null || target !== 'say') {
      return t('hud.core.chatChannels.sendingTo', {
        channel: t(CHANNEL_LABEL_KEYS[target]),
      });
    }
    return this.deps.isMobileLayout()
      ? t('hudChrome.mobile.chatPlaceholder')
      : t('hud.core.chatPlaceholder');
  }

  // A bare channel command ("/p", "/general") makes that channel the target for
  // plain lines. The view lands on All (or stays there): a channel-bound tab would
  // override the sticky target, and selecting the channel's own tab would filter
  // out the confirmation line printed below, leaving the player an empty pane.
  private switchSendChannel(channel: ChatTabChannel): void {
    this.stickyTarget = channel;
    // Any other view (a channel tab's filter, the Combat Log's separate pane) would
    // hide the confirmation printed below.
    if (this.activeChatTab !== 'all') this.selectTab('all');
    else this.applyInputPresentation();
    const label = t(CHANNEL_LABEL_KEYS[channel]);
    this.deps.logHint(
      channel === 'say'
        ? t('hudChrome.chatHints.switchedSay')
        : t('hudChrome.chatHints.switched', { channel: label }),
    );
  }

  private markHintShown(hint: ChatHintId): void {
    this.shownHints.add(hint);
    try {
      this.deps.storage.setItem(CHAT_HINTS_KEY, serializeShownHints(this.shownHints));
    } catch {
      // Storage can be unavailable in private browsing modes.
    }
  }

  // The live channel preview: as the player types, tint the input and show the
  // channel badge for where the line will go ("/p " lights up Party before
  // Enter). Bound at the document so it runs AFTER the composer's own input and
  // focus listeners (autosize and anchoring), so the badge measures the final box.
  private bindLivePreview(): void {
    const doc = this.deps.document;
    const refresh = (event: Event): void => {
      const input = event.target as HTMLElement | null;
      if (!input || input.id !== 'chat-input') return;
      this.paintLivePreview(input as HTMLTextAreaElement | HTMLInputElement);
    };
    doc.addEventListener('input', refresh);
    doc.addEventListener('focusin', refresh);
    doc.addEventListener('focusout', (event) => {
      const input = event.target as HTMLElement | null;
      if (input && input.id === 'chat-input') this.badge.hide();
    });
    // The composer moves without a keystroke when the viewport changes (a window
    // resize, or the mobile keyboard opening and pinning the composer to the top),
    // so a visible badge is re-placed on the input's new box.
    const reflow = (): void => {
      if (!this.badge.visible) return;
      const input = doc.getElementById('chat-input');
      if (input) this.paintLivePreview(input as HTMLTextAreaElement | HTMLInputElement);
    };
    const view = doc.defaultView;
    view?.addEventListener('resize', reflow);
    view?.visualViewport?.addEventListener('resize', reflow);
  }

  private paintLivePreview(input: HTMLTextAreaElement | HTMLInputElement): void {
    const fallback = this.effectiveSendTarget();
    const target = previewSendTarget(input.value, fallback, { online: this.deps.isOnline() });
    if (target === null) {
      this.badge.hide();
    } else {
      const label = t(target === WHISPER_TAB ? WHISPER_TAB_LABEL_KEY : CHANNEL_LABEL_KEYS[target]);
      this.badge.show(label, chatChannelColor(target), input);
    }
    // The tint is written after the badge's layout reads, and only when it changed,
    // so a repaint never invalidates layout before the badge measures the input.
    const tint = chatInputTint(target ?? fallback) ?? '';
    if (input.style.color !== tint) input.style.color = tint;
  }

  private persist(): void {
    try {
      this.deps.storage.setItem(CHAT_TABS_KEY, serializeChatTabs(this.chatTabs));
      this.deps.storage.setItem(CHAT_ACTIVE_TAB_KEY, this.activeChatTab);
    } catch {
      // Storage can be unavailable in private browsing modes.
    }
  }

  private renderTabs(): void {
    const bar = this.requireElement('chatlog-tabs');
    if (!this.tabsWheelBound) {
      this.tabsWheelBound = true;
      bar.addEventListener(
        'wheel',
        (event) => {
          if (event.deltaY === 0 || bar.scrollWidth <= bar.clientWidth) return;
          event.preventDefault();
          bar.scrollLeft += event.deltaY;
        },
        { passive: false },
      );
    }
    bar.innerHTML = '';
    bar.setAttribute('role', 'tablist');
    // The full roving-tabindex order (WAI-ARIA APG tabs pattern): All, Combat,
    // then every open channel tab, never the "+" add button.
    const order: ChatTabId[] = ['all', 'combat', ...this.chatTabs];
    const makeTab = (id: ChatTabId, label: string): HTMLButtonElement => {
      const button = this.deps.document.createElement('button');
      button.type = 'button';
      button.className = 'chat-tab ui-tab';
      button.dataset.tab = id;
      button.setAttribute('role', 'tab');
      button.textContent = label;
      if (isChatOpenTab(id)) this.paintUnreadBadge(id, button);
      // Selecting a tab restyles in place (no strip rebuild), so a mouse click
      // would leave the tab focused and the next unshielded Space would natively
      // re-click it. Pointer-only blur; keyboard selection (a native Enter click,
      // detail 0) keeps its focus, and onTabKeyDown's arrow roving is untouched.
      button.addEventListener('click', (event) => {
        this.selectTab(id, true);
        blurIfPointerClick(event, button);
      });
      button.addEventListener('keydown', (event) => this.onTabKeyDown(id, order, event));
      return button;
    };
    bar.append(
      makeTab('all', t('hud.core.chatTab')),
      makeTab('combat', t('hud.core.combatLogTab')),
    );
    for (const channel of this.chatTabs) {
      const label = t(chatOpenTabLabelKey(channel));
      const button = makeTab(channel, label);
      // `title` stays the close hint (unchanged); the accessible NAME stays the
      // plain channel label (`textContent`, set by `makeTab`) rather than being
      // overwritten by an aria-label, so a screen reader still announces "World"
      // / "Guild" and not the whole reorder instruction. aria-keyshortcuts alone
      // covers the Alt+Arrow accelerator for assistive tech.
      button.title = t('hud.core.chatChannels.close', { channel: label });
      button.setAttribute('aria-keyshortcuts', 'Alt+ArrowLeft Alt+ArrowRight');
      // Drag-to-reorder is a desktop-only gesture (no native HTML5 drag on touch,
      // and the mobile strip is swipe-to-scroll pan-x), so it stays off on mobile
      // rather than half-starting a drag over the swipe gesture.
      button.draggable = !this.deps.isMobileLayout();
      button.addEventListener('contextmenu', (event) => {
        event.preventDefault();
        this.removeTab(channel);
      });
      button.addEventListener('dragstart', (event) => {
        this.draggingTab = channel;
        button.classList.add('chat-tab-dragging');
        const transfer = event.dataTransfer;
        if (transfer) {
          transfer.effectAllowed = 'move';
          // Firefox will not start a drag without data on the transfer, even
          // though this drop is resolved entirely from `draggingTab` above.
          transfer.setData('text/plain', channel);
        }
      });
      button.addEventListener('dragover', (event) => {
        if (this.draggingTab === null) return;
        event.preventDefault();
        const transfer = event.dataTransfer;
        if (transfer) transfer.dropEffect = 'move';
        button.classList.add('drop-target');
      });
      button.addEventListener('dragleave', () => {
        button.classList.remove('drop-target');
      });
      button.addEventListener('drop', (event) => {
        event.preventDefault();
        button.classList.remove('drop-target');
        this.dropDraggingTab(channel);
      });
      button.addEventListener('dragend', () => {
        this.draggingTab = null;
        this.clearDragVisuals();
      });
      bar.append(button);
    }
    const add = this.deps.document.createElement('button');
    add.type = 'button';
    add.className = 'chat-tab chat-tab-add ui-tab ui-tab--add';
    add.textContent = '+';
    add.setAttribute('aria-label', t('hud.core.chatChannels.add'));
    add.title = t('hud.core.chatChannels.add');
    add.addEventListener('click', (event) => {
      const menu = this.deps.contextMenu.element;
      if (menu.style.display === 'block' && this.deps.contextMenu.opener() === add) {
        this.deps.contextMenu.close();
        blurIfPointerClick(event, add);
        return;
      }
      const rect = add.getBoundingClientRect();
      this.openChannelMenu(rect.left, rect.bottom, add);
      // The "+" keeps document focus after a mouse click (the ctx menu items are
      // not focused on pointer open), so blur it or the next unshielded Space
      // re-toggles the channel menu. Keyboard activation keeps focus.
      blurIfPointerClick(event, add);
    });
    // Dragging a tab onto "+" moves it to the end of the strip.
    add.addEventListener('dragover', (event) => {
      if (this.draggingTab === null) return;
      event.preventDefault();
      const transfer = event.dataTransfer;
      if (transfer) transfer.dropEffect = 'move';
      add.classList.add('drop-target');
    });
    add.addEventListener('dragleave', () => {
      add.classList.remove('drop-target');
    });
    add.addEventListener('drop', (event) => {
      event.preventDefault();
      add.classList.remove('drop-target');
      this.dropDraggingTab(null);
    });
    bar.append(add);
    this.updateActiveTabStyles();
  }

  // Alt+ArrowLeft / Alt+ArrowRight on a channel tab reorders it (the keyboard-
  // accessible equivalent of a drag); plain ArrowLeft/ArrowRight roves focus
  // across the whole tablist (WAI-ARIA APG) without activating a tab. All/
  // Combat never reorder (they are not entries in `chatTabs`), so Alt+Arrow on
  // either is left alone, including for the browser's own back/forward accelerator.
  private onTabKeyDown(id: ChatTabId, order: readonly ChatTabId[], event: KeyboardEvent): void {
    const arrow = event.key === 'ArrowLeft' || event.key === 'ArrowRight';
    if (!arrow && event.key !== 'Home' && event.key !== 'End') return;
    if (event.altKey) {
      // Alt+Arrow reorders; Alt+Home/End is not a reorder gesture and falls through
      // to nothing (never a roving move either).
      if (!arrow || !isChatOpenTab(id)) return;
      const step = event.key === 'ArrowLeft' ? -1 : 1;
      const next = stepChatTab(this.chatTabs, id, step);
      if (next === this.chatTabs) return;
      event.preventDefault();
      this.chatTabs = next;
      this.persist();
      this.rovingChatTab = id;
      this.renderTabs();
      this.focusTab(id);
      return;
    }
    const index = order.indexOf(id);
    if (index < 0) return;
    // Reuse the shared roving-index core (arrows wrap, Home/End jump to the
    // ends) instead of hand-rolled wrap math, so chat tabs stay consistent with
    // every other tablist in the HUD; `rovingTarget` reads the key.
    const nextIndex = rovingTarget(event.key, index, order.length, 'horizontal');
    if (nextIndex === null) return;
    event.preventDefault();
    const nextId = order[nextIndex];
    this.rovingChatTab = nextId;
    this.updateActiveTabStyles();
    this.focusTab(nextId);
  }

  private dropDraggingTab(before: ChatOpenTab | null): void {
    const moved = this.draggingTab;
    this.draggingTab = null;
    if (moved === null) return;
    const next = reorderChatTabs(this.chatTabs, moved, before);
    if (next === this.chatTabs) return;
    this.chatTabs = next;
    this.persist();
    this.rovingChatTab = moved;
    this.renderTabs();
    this.focusTab(moved);
  }

  private focusTab(id: ChatTabId): void {
    const button = Array.from(
      this.requireElement('chatlog-tabs').querySelectorAll<HTMLButtonElement>('.chat-tab'),
    ).find((candidate) => candidate.dataset.tab === id);
    button?.focus();
  }

  // Safety net for the reorder-is-a-no-op and same-tab-drop cases, where
  // `dropDraggingTab` returns before `renderTabs()` would otherwise wipe the
  // drag-visual classes via its full subtree rebuild.
  private clearDragVisuals(): void {
    this.requireElement('chatlog-tabs')
      .querySelectorAll<HTMLButtonElement>('.chat-tab')
      .forEach((button) => {
        button.classList.remove('chat-tab-dragging', 'drop-target');
      });
  }

  private updateActiveTabStyles(): void {
    this.requireElement('chatlog-tabs')
      .querySelectorAll<HTMLButtonElement>('.chat-tab')
      .forEach((button) => {
        if (button.classList.contains('chat-tab-add')) return;
        const active = button.dataset.tab === this.activeChatTab;
        button.classList.toggle('active', active);
        button.setAttribute('aria-selected', active ? 'true' : 'false');
        button.tabIndex =
          button.dataset.tab === (this.rovingChatTab ?? this.activeChatTab) ? 0 : -1;
      });
  }

  private selectTab(tab: ChatTabId, persist = true): void {
    this.activeChatTab = tab;
    if (isChatOpenTab(tab)) {
      this.unreadTabs.delete(tab);
      this.paintUnreadBadge(tab);
    }
    // Latch the roving tabindex to the tab that was just activated (click or
    // Enter/Space), matching APG and the rest of this HUD (daily rewards,
    // tab_strip_painter): the selected tab is always the roving stop, so a
    // stale Arrow-roved target left over from before this click does not keep
    // `tabIndex={0}` on an inactive tab.
    this.rovingChatTab = tab;
    const showCombat = tab === 'combat';
    this.deps.chatLog.classList.toggle('active', !showCombat);
    this.deps.combatLog.classList.toggle('active', showCombat);
    if (!showCombat) this.applyFilter();
    this.updateActiveTabStyles();
    if (persist) this.persist();
    this.applyInputPresentation();
    this.deps.afterTabShown?.(showCombat ? this.deps.combatLog : this.deps.chatLog);
  }

  private addTab(channel: ChatOpenTab, options: { join?: boolean; select?: boolean } = {}): void {
    const { join = true, select = false } = options;
    if (!this.chatTabs.includes(channel)) {
      this.chatTabs.push(channel);
      if (join && isChatTabChannel(channel) && channelNeedsJoin(channel)) {
        this.deps.sendChat(`/join ${channel}`);
      }
      this.renderTabs();
      this.persist();
    }
    if (select) this.selectTab(channel, true);
  }

  private removeTab(channel: ChatOpenTab): void {
    const index = this.chatTabs.indexOf(channel);
    if (index < 0) return;
    this.chatTabs.splice(index, 1);
    this.unreadTabs.delete(channel);
    if (this.activeChatTab === channel) this.activeChatTab = 'all';
    if (this.rovingChatTab === channel) this.rovingChatTab = null;
    this.renderTabs();
    this.selectTab(this.activeChatTab, true);
  }

  private openChannelMenu(x: number, y: number, opener: HTMLElement): void {
    const menu = this.deps.contextMenu.element;
    menu.classList.remove(CTX_MENU_PICKER_CLASS);
    this.deps.contextMenu.setOpener(opener);
    let html = `<div class="ctx-title">${esc(t('hud.core.chatChannels.addTitle'))}</div>`;
    const checkMark = ` ${String.fromCharCode(0x2713)}`;
    const item = (id: ChatOpenTab, labelKey: TranslationKey): string => {
      const open = this.chatTabs.includes(id);
      return `<div class="ctx-item" data-act="${id}">${esc(t(labelKey))}${open ? checkMark : ''}</div>`;
    };
    for (const channel of CHAT_TAB_CHANNELS) {
      html += item(channel, CHANNEL_LABEL_KEYS[channel]);
    }
    html += item(WHISPER_TAB, WHISPER_TAB_LABEL_KEY);
    html += `<div class="ctx-item" data-act="close">${esc(t('hud.chat.context.cancel'))}</div>`;
    menu.innerHTML = html;
    this.deps.contextMenu.place(menu, x, y, 170, 320, 0, 8);
    menu.style.display = 'block';
    this.deps.contextMenu.bind((action) => {
      if (!isChatOpenTab(action)) return;
      if (this.chatTabs.includes(action)) this.removeTab(action);
      else this.addTab(action, { select: action === WHISPER_TAB });
    });
  }

  private filterTab(): ChatOpenTab | null {
    return this.activeChatTab === 'all' || this.activeChatTab === 'combat'
      ? null
      : this.activeChatTab;
  }

  /**
   * Drop a battleground send-stickiness when the match that justified it ends.
   *
   * The server clears its own `session.rememberedChat` on `bgEnd`, but that is a
   * different piece of state: the HUD composes a plain line through THIS sticky
   * before anything is sent, so without this the first plain line after every
   * match is still composed as `/bg ...` and comes back refused. Scoped to the
   * battleground target so a `say` or `whisper` sticky is untouched.
   */
  clearBattlegroundSticky(): void {
    if (this.stickyTarget === 'battleground') this.stickyTarget = 'say';
  }

  private sendChannel(): ChatTabChannel | null {
    const tab = this.filterTab();
    return tab !== null && isChatTabChannel(tab) ? tab : null;
  }

  // The target a plain typed line actually reaches, honoring the active tab and the
  // sticky "last used" target: the whisper collector wins on its own tab, else a
  // channel-bound tab wins (its bound channel), else the All/combat views fall back
  // to the sticky target (`say` by default, or `whisper` right after a reply).
  private effectiveSendTarget(): ChatInputTintTarget {
    if (this.activeChatTab === WHISPER_TAB) return WHISPER_TAB;
    return this.sendChannel() ?? this.stickyTarget;
  }

  // The target the chat input's tint should signal. chatInputTint maps `say` to no
  // tint (the default input color) and `whisper` to the whisper color.
  private inputTintTarget(): ChatInputTintTarget {
    return this.effectiveSendTarget();
  }

  private applyFilter(): void {
    const filter = this.filterTab();
    for (const child of Array.from(this.deps.chatLog.children)) {
      const element = child as HTMLElement;
      element.classList.toggle('chat-hidden', filter !== null && element.dataset.chan !== filter);
    }
    this.deps.chatLog.scrollTop = this.deps.chatLog.scrollHeight;
  }

  private presentInput(input: HTMLTextAreaElement | HTMLInputElement): void {
    input.placeholder = this.activePlaceholder();
    input.style.color = chatInputTint(this.inputTintTarget()) ?? '';
  }

  private paintUnreadBadge(tab: ChatOpenTab, target?: HTMLButtonElement): void {
    const button =
      target ??
      Array.from(
        this.requireElement('chatlog-tabs').querySelectorAll<HTMLButtonElement>('.chat-tab'),
      ).find((candidate) => candidate.dataset.tab === tab);
    if (!button) return;
    button.querySelector<HTMLElement>('.ui-badge')?.remove();
    const count = this.unreadTabs.get(tab) ?? 0;
    if (count === 0) return;
    const badge = this.deps.document.createElement('span');
    badge.className = 'ui-badge';
    badge.setAttribute('aria-hidden', 'true');
    badge.textContent = formatNumber(count, { maximumFractionDigits: 0, useGrouping: false });
    button.append(badge);
  }

  private insertLink(display: string, token: string): void {
    const input = this.requireElement('chat-input') as HTMLInputElement;
    this.pendingLinks = [...this.pendingLinks, { display, token }];
    this.presentInput(input);
    input.style.display = 'block';
    input.value =
      input.value && !input.value.endsWith(' ')
        ? `${input.value} ${display}`
        : `${input.value}${display}`;
    input.focus();
  }

  private applyPendingLinks(typed: string): string {
    if (this.pendingLinks.length === 0) return typed;
    const pending = this.pendingLinks;
    this.pendingLinks = [];
    let output = typed;
    for (const { display, token } of pending) output = output.replace(display, token);
    return output;
  }

  private requireElement(id: string): HTMLElement {
    const element = this.deps.document.getElementById(id);
    if (!element) throw new Error(`Missing chat element #${id}`);
    return element;
  }
}
