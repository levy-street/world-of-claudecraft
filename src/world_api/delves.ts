import type { DescentUnlockId } from '../sim/content/delves/votives';
import type { Ante, LootTier, PickAction, VisibleCell } from '../sim/lockpick';
import type {
  DelveEntryMode,
  DelveFloorKind,
  DelveObjectiveState,
  DelveRunMode,
  DelveVotiveOffer,
  DelveVow,
  DescentRank,
  RiteIntensity,
} from '../sim/types';
import type { WorldInteractionOutcome } from './interaction';

/** Drowned Reliquary Rite progress, surfaced so the HUD can guide the player:
 * choose = the reliquary is up and waits for a difficulty pick, playback = the
 * shrine sequence is being shown, input = the player must repeat it (current/
 * total track progress through the sequence), open = the reliquary has opened. */
export type DelveRitePhase = 'choose' | 'playback' | 'input' | 'open';

export interface DelveRiteInfo {
  phase: DelveRitePhase;
  current: number;
  total: number;
}

export interface DelveRunInfo {
  delveId: string;
  tierId: string;
  slot: number;
  origin: { x: number; z: number };
  moduleIndex: number;
  moduleCount: number;
  modules: string[];
  objective: DelveObjectiveState;
  affixes: string[];
  completed: boolean;
  exitPortalOpen: boolean;
  /** §7.6: this run rolled Bountiful: the reward chest is a purple Coffer that
   * only yields to a Hard + Premium-ante solve and guarantees a signature rare. */
  bountiful: boolean;
  /** The Drowned Reliquary Rite finale state, or null while no rite is up. */
  rite: DelveRiteInfo | null;
  // ---- the roguelike descent (docs/prd/delves-roguelike.md) ----
  /** Standard (the classic fixed run) or the descent, as the run was claimed. */
  mode: DelveRunMode;
  /** A descent's rank, D to S (null on a Standard run). */
  rank?: DescentRank | null;
  /** The floor the party is on (0-based) and the descent's length. */
  floorIndex: number;
  floorCount: number;
  /** Every floor's kind, in order (the descent map the tracker draws). */
  floorKinds: DelveFloorKind[];
  /** Endless: the endless floor the party is on (1 = the first past the descent's
   * own floors), null on the descent itself. The tracker hides the map then. */
  endlessFloor?: number | null;
  /** The perilous rule on the current floor (delves/perilous_path.ts), or null. */
  peril?: string | null;
  /** The rule behind the perilous passage standing on this floor, or null. */
  perilAhead?: string | null;
  /** The viewer can still use the Pact Forge on this floor. */
  forge?: boolean;
  /** The Nemesis standing in the room: which enemy, and how often it has won. */
  nemesis?: { entityId: number; mobId: string; kills: number } | null;
  /** Abyssal Pressure stacks on the current Endless floor (0 off Endless). */
  pressure?: number;
  /** The current floor's enemy level bonus and health/damage scale (0.06 = +6%). */
  levelBonus: number;
  scalePct: number;
  /** A descent's enemy level (the opener's level; descent_mob.ts). Set on a
   * descent, where levelBonus is 0 and scalePct folds the former level steps. */
  enemyLevel?: number | null;
  /** The elite template this descent's elite floor stages (a preview), or null. */
  eliteMobId: string | null;
  /** The boss a boss floor stages (a random rift boss), or null off a boss floor. */
  bossMobId?: string | null;
  /** Planned affixes that have not woken yet (they wake as the descent deepens). */
  affixesPending: number;
  /** The viewer's Candles (spare lives) and their party's. */
  candles: number;
  party: { playerId: number; candles: number }[];
  /** Curses the viewer carries from a Cursed Altar. */
  curses?: string[];
  /** The Weekly's rule twist on this run, or null. */
  twist?: string | null;
  /** The viewer may save this descent and leave (a solo rest floor). */
  canSave?: boolean;
  /** The viewer's held Votives, Omen and woken Resonances. */
  votives: string[];
  /** Held Pacts taken Prismatic (their chips shine). */
  prismatic?: string[];
  /** The viewer entered below the level cap: Endless pays them, and the board does not
   *  count the run. */
  leveling?: true;
  omen: string | null;
  resonance: DelveVow[];
  /** The viewer's front Votive offer, how many more are queued, and Rekindles left. */
  offer: DelveVotiveOffer | null;
  offersPending: number;
  rerolls: number;
  /** Votive bans left this run. */
  bans?: number;
  /** The shrine's choices while the viewer kneels at it, and whether it is spent. */
  shrine: string[] | null;
  shrineUsed: boolean;
  /** Delve Marks the elite floor has banked for the viewer, paid at the finish. */
  eliteMarks: number;
  /** The player's descent Luck (starts at 1) and floors cleared: the two levers
   * of the Votive rarity roll, for the tracker's Luck line and odds. Optional so
   * older fixtures stay valid. */
  luck?: number;
  luckFloors?: number;
  /** Elites and bosses the viewer killed this descent (Crown of Cinders' live bonus). */
  eliteKills?: number;
  /** Candles the viewer spent and their Votive movement speed (live tooltip lines). */
  candlesSpent?: number;
  stride?: number;
}

// Render-safe projection of an active lockpicking attempt. Only ever holds cells
// inside the fog window, the full lock layout never reaches the client.
export interface LockpickView {
  sessionId: string;
  objectId: number;
  w: number;
  h: number;
  col: number;
  row: number;
  page: number;
  pageCount: number;
  tries: number;
  triesTotal: number;
  lootTier: LootTier;
  allowed: Exclude<PickAction, 'abort'>[];
  visible: VisibleCell[];
  // Per-step budget (ms) for the server-authoritative clock, or null for no
  // clock. The HUD renders a countdown from this; it never enforces it.
  stepTimeoutMs: number | null;
}

export interface DelveCompanionInfo {
  companionId: string;
  entityId: number;
  rank: number;
  hp: number;
  maxHp: number;
}

export interface DelveDailyInfo {
  date: string;
  firstClearXp: string[];
  markClears: number;
}

// A Marks-vendor (Brother Halven) shop entry resolved against the player's clears:
// the static price/item plus its unlock state and a presentation breakdown of the
// gate, so the shop tab can show why a locked offer is locked. Structurally matches
// the sim's `DelveShopOffer`; both Sim and ClientWorld return that here.
export interface DelveShopOfferView {
  itemId: string;
  marks: number;
  unlocked: boolean;
  requiresHeroicClear: boolean;
  requiresClears: number; // >0 for a `clears:N` gate; 0 otherwise
}

/** A descent saved on a rest floor, as the board offers it. */
export interface SavedDescentInfo {
  delveId: string;
  rank: DescentRank;
  /** Floors cleared, Pacts held and Candles left when it was saved. */
  depth: number;
  pacts: number;
  candles: number;
}

/** The viewer's descent journal: their Pact Codex, saved descent and this week's twist. */
export interface DescentJournalInfo {
  /** Pact id to [times taken, descents cleared with it, deepest floor with it]. */
  codex: Readonly<Record<string, readonly [number, number, number]>>;
  /** Combos found. */
  combos: readonly string[];
  saved: SavedDescentInfo | null;
  /** The enemy that ended the last descent, waiting in the next one. */
  nemesis?: { mobId: string; kills: number };
  /** The Weekly's rule twist (content/delves/descent_extras.ts WEEKLY_TWISTS). */
  twist: string;
}

export interface IWorldDelves {
  enterDelve(delveId: string, tierId: string): void;
  /** Enter as the chosen run type (the board's Standard, Descent or Daily pick). A run
   * the party already holds keeps the mode it was claimed with. */
  enterDelveWithMode(delveId: string, tierId: string, mode: DelveEntryMode): void;
  leaveDelve(): void;
  /** Save a solo descent on a rest floor and leave; the board resumes it. */
  saveDescent(): void;
  delveInteract(objectId: number): WorldInteractionOutcome;
  companionUpgrade(companionId: string): void;
  delveBuyShopItem(delveId: string, itemId: string): void;
  // Brother Halven's Marks-vendor stock for a delve, resolved against the viewer's
  // clears (unlock state per entry). The buy itself is server-authoritative.
  delveShopOffers(delveId: string): DelveShopOfferView[];
  lockpickState: LockpickView | null;
  lockpickEngage(objectId: number, ante: Ante): void;
  lockpickAction(action: PickAction): void;
  lockpickAbort(): void;
  collectDelveChestLoot(chestId: number): void;
  /** The Drowned Litany finale: pick the rite difficulty (Easy/Medium/Hard) at
   * the risen reliquary, which starts the shrine-sequence playback. */
  delveRiteChoose(intensity: RiteIntensity): void;
  delveRun: DelveRunInfo | null;
  companionState: DelveCompanionInfo | null;
  delveMarks: number;
  companionUpgrades: Record<string, number>;
  delveDaily: DelveDailyInfo;
  /** The descent: light one Votive from the front offer. */
  delveVotivePick(votiveId: string): void;
  /** The descent: Rekindle the front offer (once per descent, after Kindling). */
  delveVotiveReroll(): void;
  /** The descent: ban one card of the front offer for the rest of the run; a
   * fresh card takes its place. */
  delveVotiveBan(votiveId: string): void;
  /** The descent: choose Rest or an Omen at the Wayside Shrine. */
  delveShrineChoose(choiceId: string): void;
  /** Most floors the viewer has cleared in one descent (the unlock ladder reads it). */
  delveDeepest: number;
  /** The descent unlock rungs the viewer has earned, in ladder order. Both worlds
   * derive it from the same pure rule (votive_core.ts descentUnlocksFor). */
  readonly delveUnlocks: DescentUnlockId[];
  readonly descentJournal: DescentJournalInfo;
}
