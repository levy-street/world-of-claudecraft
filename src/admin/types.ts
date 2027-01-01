import type { StreamerLinks } from './account_flair';
import type { AccountStatus } from './account_status';

// Shapes returned by the /admin/api endpoints (mirrors server/admin_db.ts
// and server/game.ts admin views).

export interface ServerStats {
  online: number;
  onlineAccounts: number;
  peakOnline: number;
  uptimeSeconds: number;
  tickMsAvg: number;
  simEntities: number;
  rssBytes: number;
  heapUsedBytes: number;
}

export type UsageWindowKey = 'm1' | 'm5' | 'h1' | 'h24';

export interface ProviderUsageWindow {
  key: UsageWindowKey;
  labelKey: string;
  milliseconds: number;
}

export interface ProviderUsageMetric {
  key: string;
  labelKey: string;
  counts: Record<UsageWindowKey, number>;
}

export interface ProviderUsageCache {
  key: string;
  labelKey: string;
  entries: number;
  maxEntries: number | null;
  hits: number;
  misses: number;
  staleRefreshes: number;
  stores: number;
  failures: number;
  evictions: number;
  updatedAt: string | null;
}

export interface ProviderUsageSnapshot {
  generatedAt: string;
  windows: ProviderUsageWindow[];
  metrics: ProviderUsageMetric[];
  caches: ProviderUsageCache[];
}

export interface Overview {
  accounts: number;
  characters: number;
  accountsToday: number;
  accountsWeek: number;
  accountsMonth: number;
  sessionsToday: number;
  activeAccountsToday: number;
  activeAccountsWeek: number;
  activeAccountsMonth: number;
  returningAccountsToday: number;
  avgPlaytimeSeconds: number;
  peakOnlineToday: number;
  peakOnlineAllTime: number;
  playersCap: number;
  siteUsersNow: number;
  server: ServerStats;
}

// Provider usage is served on its own ops_usage.read-gated route, not inside
// the overview payload.
export interface ProviderUsageResponse {
  usage: ProviderUsageSnapshot;
}

export interface LivePlayer {
  pid: number;
  accountId: number;
  characterId: number;
  name: string;
  class: string;
  level: number;
  hp: number;
  maxHp: number;
  x: number;
  z: number;
  zone: string;
  location?: LivePlayerLocation;
  sessionSeconds: number;
  lastSaveSecondsAgo: number;
  moveSpeedMultiplier: number;
  runSpeed: number;
  swimming: boolean;
  auras: {
    id: string;
    name: string;
    kind: string;
    value: number;
    remaining: number;
    duration: number;
  }[];
}

export interface SuspiciousEvidence {
  kind: string;
  weight: number;
  detail: string;
  expiresAt: number;
  // Recurrence history, present only on kinds where re-triggering carries
  // information: distinct episodes this session, first and latest (epoch ms),
  // and the opening timestamps of the most recent episodes (bounded ring).
  occurrences?: number;
  firstAt?: number;
  lastAt?: number;
  episodesAt?: number[];
}

export interface SuspiciousPlayer {
  ref: {
    accountId: number;
    characterId: number;
    name: string;
    ip: string;
  };
  // CONFIRMED = an automated case (a suspicion flag, or a moderator report on a
  // host without the flag store) went out for this session.
  state: 'SUSPICIOUS' | 'CONFIRMED';
  snapshot: {
    capturedAt: number;
  } | null;
  score: number;
  evidence: SuspiciousEvidence[];
}

export interface SuspiciousPlayersData {
  players: SuspiciousPlayer[];
}

// Raw-value calibration histograms published by the bot detector. Histogram ids and
// the measured quantities are decided server-side at runtime; the shape is generic.
export interface CalibrationHistogramBucket {
  le: number;
  count: number;
}

export interface CalibrationHistogram {
  id: string;
  count: number;
  min: number;
  max: number;
  sum: number;
  buckets: CalibrationHistogramBucket[];
  overflowCount: number;
}

export interface DetectionCalibrationData {
  schemaVersion: 1;
  capturedAt: string;
  serverStartedAt: string;
  uptimeSeconds: number;
  histograms: CalibrationHistogram[];
}

export interface LivePlayerLocation {
  kind: 'overworld' | 'dungeon' | 'delve';
  zoneId: string | null;
  zone: string;
  instanceId: string | null;
  instance: string | null;
  instanceSlot: number | null;
  poiIndex: number | null;
  poi: string | null;
  poiDistance: number | null;
}

export interface Activity {
  days: number;
  registrations: { day: string; count: number }[];
  sessions: { day: string; sessions: number; uniqueAccounts: number; playtimeSeconds: number }[];
  classes: { key: string; count: number }[];
  levels: { key: string; count: number }[];
}

export type OnlineHistoryRange = '24h' | '7d' | '30d';

export interface OnlineHistory {
  range: OnlineHistoryRange;
  bucket: 'hour' | 'day';
  points: {
    bucketStart: string;
    avgPlayers: number;
    peakPlayers: number;
    avgAccounts: number;
    peakAccounts: number;
    avgSiteUsers: number;
    peakSiteUsers: number;
  }[];
}

export interface AccountRow {
  id: number;
  username: string;
  createdAt: string;
  lastLogin: string | null;
  isAdmin: boolean;
  isAi: boolean;
  isStreamer: boolean;
  bannedAt: string | null;
  suspendedUntil: string | null;
  characterCount: number;
  maxLevel: number;
  playtimeSeconds: number;
  // Materialised total gold (purse + mail/market escrow); 0 until the server's
  // wealth sweep first runs.
  totalCopper: number;
  // Present only when the operator holds moderation.read (the server strips it
  // otherwise); count of active suspicion flags on the account.
  activeFlagCount?: number;
}

// ---------------------------------------------------------------------------
// Economy oversight: wealth breakdown + the suspicion-flag workflow. Shapes
// mirror server/account_wealth_db.ts and server/suspicion_flags_db.ts exactly.
// ---------------------------------------------------------------------------

export interface TopWealthHolderRow {
  accountId: number;
  username: string;
  purseCopper: number;
  mailCopper: number;
  marketCopper: number;
  totalCopper: number;
  maxLevel: number;
  lastLogin: string | null;
  bannedAt: string | null;
  suspendedUntil: string | null;
  // Present only when the operator holds moderation.read (the server strips
  // it otherwise, the same rule as the accounts list).
  activeFlagCount?: number;
  updatedAt: string;
}

// Live World Market listing metrics; mirrors server/admin_market_metrics.ts
// exactly. All six buckets are always present, in the server's fixed order.
export type MarketMetricsBucketId =
  | 'cores'
  | 'essence'
  | 'patterns'
  | 'produce'
  | 'seeds'
  | 'compost';

export interface AdminMarketMetricsItemRow {
  itemId: string;
  // Server-resolved English item name, rendered as data.
  name: string;
  listingCount: number;
  totalQuantity: number;
  lowestPerUnit: number;
  medianPerUnit: number;
}

// What changed hands in a bucket over the readout window. Every other figure
// here describes the LIVE BOOK (what is on offer now); these come from the
// server's accumulating sold-volume store.
export interface AdminMarketSoldVolume {
  saleCount: number;
  quantity: number;
  /** Gross buyout copper, before the Merchant's cut. */
  copper: number;
}

export interface AdminMarketMetricsBucket {
  bucket: MarketMetricsBucketId;
  listingCount: number;
  totalQuantity: number;
  trackedItemCount: number;
  listedItemCount: number;
  items: AdminMarketMetricsItemRow[];
  sold: AdminMarketSoldVolume;
}

export interface AdminMarketMetrics {
  realm: string;
  buckets: AdminMarketMetricsBucket[];
  /** The trailing UTC-day window the `sold` figures cover. */
  soldWindowDays: number;
  /** False when the server could not read the store; the sold figures are then meaningless. */
  soldAvailable: boolean;
}

export interface AccountWealthCharacterRow {
  characterId: number;
  name: string;
  realm: string;
  level: number;
  copper: number;
  guildId: number | null;
  guildName: string | null;
  guildTreasuryCopper: number | null;
  guildMemberCount: number | null;
}

export interface LargeGoldMovementRow {
  id: number;
  characterId: number;
  characterName: string | null;
  op: string;
  container: string;
  copperDelta: number;
  createdAt: string;
}

export interface AccountWealthData {
  accountId: number;
  purseCopper: number;
  mailCopper: number;
  marketCopper: number;
  totalCopper: number;
  updatedAt: string | null;
  characters: AccountWealthCharacterRow[];
  largeMovements: LargeGoldMovementRow[];
  /** The ledger read failed (timed out) after the breakdown was computed:
   *  largeMovements is empty because it is unknown, not because it is none. */
  largeMovementsUnavailable?: boolean;
}

export interface RelatedAccountRef {
  accountId: number;
  username: string | null;
}

export interface SuspicionFlagRow {
  id: number;
  accountId: number;
  username: string;
  bannedAt: string | null;
  suspendedUntil: string | null;
  source: string;
  kind: string;
  severity: 'low' | 'medium' | 'high';
  details: string;
  relatedAccounts: RelatedAccountRef[];
  status: 'new' | 'under_review' | 'cleared' | 'actioned';
  copperAtFlag: number | null;
  copperNow: number | null;
  occurrences: number;
  firstSeenAt: string;
  lastSeenAt: string;
  updatedAt: string;
}

export interface SuspicionFlagEventRow {
  id: number;
  flagId: number;
  adminAccountId: number | null;
  adminUsername: string | null;
  fromStatus: SuspicionFlagRow['status'] | null;
  toStatus: SuspicionFlagRow['status'] | null;
  note: string;
  createdAt: string;
}

export interface FlagListData {
  rows: SuspicionFlagRow[];
  total: number;
  page: number;
  limit: number;
  counts: Record<SuspicionFlagRow['status'], number>;
  truncated: boolean;
}

export interface AccountFlagsData {
  flags: SuspicionFlagRow[];
  events: SuspicionFlagEventRow[];
}

export interface CharacterRow {
  id: number;
  name: string;
  class: string;
  level: number;
  accountId: number;
  username: string;
  guildId: number | null;
  guildName: string | null;
  guildRank: string | null;
  copper: number;
  xp: number;
  createdAt: string;
  updatedAt: string;
}

// R35 professions inspector (GET /admin/api/characters/:id/professions);
// matches server/character_professions.ts CharacterProfessionsSheet exactly.
export interface CharacterProfessionsSheet {
  characterId: number;
  name: string;
  class: string;
  level: number;
  accountId: number;
  username: string;
  live: boolean;
  updatedAt: string | null;
  preMigration: boolean;
  archetype: {
    activeArchetype: string | null;
    pairedMajor: string | null;
    hobbyCraft: string | null;
  };
  gathering: { professionId: string; proficiency: number }[];
  crafting: { craftId: string; skill: number; tier: number }[];
  knownRecipes: number;
  slots: {
    professionId: string;
    effectId: string;
    durability: number;
    maxDurability: number;
    craftedBy: string | null;
    confirmMode: string;
  }[];
  nodeTimers: {
    nodeId: string;
    zoneId: string | null;
    nodeType: string | null;
    remainingSeconds: number;
  }[];
  toolEffectIds: string[];
}

export interface Paginated<T> {
  rows: T[];
  total: number;
  page: number;
  limit: number;
}

export interface GuildSummary {
  id: number;
  name: string;
  realm: string;
  createdAt: string;
  memberCount: number;
  leaderName: string | null;
}

export interface GuildDetailData {
  guild: {
    id: number;
    name: string;
    realm: string;
    createdAt: string;
    memberCount: number;
  };
  members: {
    characterId: number;
    characterName: string;
    accountId: number;
    username: string;
    class: string;
    level: number;
    rank: string;
    joinedAt: string;
    lastLogin: string | null;
    online: boolean;
  }[];
}

export interface GuildRenameHistoryRow {
  id: number;
  oldName: string;
  newName: string;
  reason: string;
  createdAt: string;
  adminAccountId: number | null;
  adminUsername: string | null;
}

export interface GuildRenameHistoryData {
  rows: GuildRenameHistoryRow[];
}

/** One slot of a guild's live bank as GET /admin/api/guilds/:id/bank answers
 *  it. `index` is the exact `slot` argument the purge takes and `itemId` is its
 *  confirmation token; `dormant` means the anonymous-pipe policy refuses the
 *  copy in both directions, so the guild can neither withdraw it nor disband
 *  while it sits there, and it is the ONLY thing the purge will remove.
 *  Deliberately carries no per-copy instance payload (see
 *  server/admin_guild_bank_view.ts). */
export interface GuildBankSlot {
  index: number;
  itemId: string;
  count: number;
  dormant: boolean;
}

export interface GuildBankStateData {
  guildId: number;
  treasury: number;
  capacity: number;
  purchasedSlots: number;
  usedSlots: number;
  dormantSlots: number;
  slots: GuildBankSlot[];
  /** Bag id per guild bank bag socket, null = empty (blocks disband like a slot). */
  socketBags: (string | null)[];
  /** The guild material vault (capacity from the guild level, 0 at level 1);
   *  its rows block disband too. Absent from a server older than the vault. */
  vault?: {
    capacityPerMaterial: number;
    rows: { itemId: string; count: number; dormant: boolean }[];
  };
}

export interface IpAssociationsData {
  ip: string;
  blocked: boolean;
  blockable: boolean;
  accounts: {
    accountId: number;
    username: string;
    isAdmin: boolean;
    online: boolean;
    status: AccountStatus;
    suspendedUntil: string | null;
    createdAt: string;
    createdWithIp: boolean;
    lastLoginWithIp: boolean;
    hasSession: boolean;
    lastSeenAt: string;
    characters: {
      characterId: number | null;
      characterName: string;
      realm: string | null;
      lastSeenAt: string;
      sessionCount: number;
    }[];
  }[];
  total: number;
  page: number;
  limit: number;
}

export interface SharedIpRow {
  ip: string;
  accountCount: number;
  lastSeenAt: string;
  blocked: boolean;
}

export type SharedIpsData = Paginated<SharedIpRow>;

export interface GeneralChatRateLimit {
  messages: number;
  windowMinutes: number;
}

export interface AccountDetail {
  id: number;
  username: string;
  createdAt: string;
  lastLogin: string | null;
  isAdmin: boolean;
  isAi: boolean;
  isStreamer: boolean;
  streamerLinks: StreamerLinks;
  online: boolean;
  bannedAt: string | null;
  suspendedUntil: string | null;
  // Set when the player deactivated the account themselves; the moderation
  // actions offer the audited reactivate while it is non-null.
  deactivatedAt: string | null;
  moderationReason: string;
  chatMutedUntil: string | null;
  chatMuteReason: string;
  chatStrikes: number;
  generalChatRateLimit: GeneralChatRateLimit | null;
  dailyRewardsBan?: { reason: string; createdAt: string; expiresAt: string | null } | null;
  dailyRewardsIpBans?: { ip: string; reason: string; createdAt: string }[];
  // The operator-applied Cheater mark: remaining played-second budget, audited
  // reason, and when it was applied. Null when the account is not marked.
  cheaterMark?: { secondsRemaining: number; reason: string; setAt: string | null } | null;
  // The operator world quest block: audited reason and when it was applied. Null
  // when the account is not blocked.
  worldQuestBlock?: { reason: string; blockedAt: string } | null;
  lastLoginIp: string | null;
  playtimeSeconds: number;
  characters: {
    id: number;
    name: string;
    class: string;
    level: number;
    guildId: number | null;
    guildName: string | null;
    guildRank: string | null;
    copper: number;
    xp: number;
    pos: { x: number; z: number } | null;
    createdAt: string;
    updatedAt: string;
  }[];
  recentSessions: {
    id: number;
    characterName: string;
    startedAt: string;
    endedAt: string | null;
    seconds: number;
    ip: string | null;
  }[];
  moderationHistory: ModerationHistoryEntry[];
}

export interface DailyRewardPointEventRow {
  id: number;
  createdAt: string;
  kind: string;
  points: number;
  totalPoints: number;
  meta: Record<string, unknown>;
}

export interface DailyRewardPointEventLog {
  day: string;
  rows: DailyRewardPointEventRow[];
  total: number;
  truncated: boolean;
}

export interface ModerationHistoryEntry {
  id: number;
  action: string;
  reason: string;
  createdAt: string;
  expiresAt: string | null;
  adminAccountId: number | null;
  adminUsername: string | null;
}

export interface ModerationActionHistoryRow extends ModerationHistoryEntry {
  source: 'account' | 'ip' | 'guild';
  accountId: number | null;
  username: string | null;
  ip: string | null;
  // Guild renames are audited realm-wide, not per account. guildId is the snapshot
  // id the audit row carries, so it stays set even after the guild is deleted;
  // guildName is the guild's current name, falling back to the recorded new name.
  guildId: number | null;
  guildName: string | null;
}

export interface ModerationQueueRow {
  accountId: number;
  username: string;
  isAdmin: boolean;
  status: AccountStatus;
  suspendedUntil: string | null;
  openReports: number;
  latestReportAt: string;
  latestReason: string;
  characterNames: string[];
  online: boolean;
}

// Mirrors server/bug_report_db.ts BugReportRow (snake_case from the SQL row). The
// list row exposes only whether a screenshot exists; the bytes are fetched per
// report via GET /admin/api/bug-reports/:id/screenshot.
export interface BugReportRow {
  id: number;
  account_id: number | null;
  character_id: number | null;
  character_name: string;
  realm: string;
  pos_x: number;
  pos_y: number;
  pos_z: number;
  description: string;
  has_screenshot: boolean;
  meta: unknown;
  status: string;
  created_at: string;
}

export interface UnstuckArea {
  kind: string;
  id: string;
  instanceId: string | null;
  slot: number | null;
}

export interface UnstuckPosition {
  x: number;
  y: number;
  z: number;
  localX: number;
  localY: number;
  localZ: number;
}

export type UnstuckOutcome = 'completed' | 'cancelled' | 'failed';

export interface UnstuckReportRow {
  id: number;
  characterId: number | null;
  characterName: string | null;
  area: UnstuckArea;
  origin: UnstuckPosition;
  destination: UnstuckPosition | null;
  outcome: UnstuckOutcome;
  reason: string;
  invokedAt: string;
  resolvedAt: string | null;
}

export interface UnstuckHotspot {
  area: UnstuckArea;
  bucket: { x: number; y: number; z: number };
  count: number;
  completed: number;
  cancelled: number;
  failed: number;
  lastUsedAt: string;
}

/** One item_ledger row (server/item_ledger_db.ts). */
export interface ItemLedgerEvent {
  id: number;
  guid: string;
  itemId: string;
  quality: string;
  kind: 'mint' | 'transfer' | 'modify' | 'consume' | 'derive';
  characterId: number | null;
  accountId: number | null;
  characterName: string;
  source: string;
  zone: string | null;
  /** The step's short note (a rank, an enchant id, what the copy became). */
  detail: string | null;
  /** The other copy a swap or derivation names. */
  relatedGuid: string | null;
  occurredAt: string;
  createdAt: string;
}

export interface ItemLedgerPage {
  events: ItemLedgerEvent[];
  limit: number;
  hasMore: boolean;
  nextBeforeId: number | null;
}

export interface ItemLedgerHistory {
  guid: string;
  events: ItemLedgerEvent[];
}

export interface UnstuckReportsData {
  reports: UnstuckReportRow[];
  hotspots: UnstuckHotspot[];
  days: number;
  limit: number;
  hasMore: boolean;
  nextBeforeId: number | null;
}

export interface ReportDetail {
  id: number;
  reason: string;
  details: string;
  status: string;
  createdAt: string;
  reporterAccountId: number | null;
  reporterUsername: string | null;
  reporterCharacterId: number | null;
  reporterCharacterName: string;
  reportedAccountId: number;
  reportedUsername: string;
  reportedCharacterId: number | null;
  reportedCharacterName: string;
  chatContext: {
    id: number;
    characterName: string;
    channel: string;
    message: string;
    createdAt: string;
  }[];
}

export interface ChatViolationRow {
  id: number;
  characterName: string;
  term: string;
  channel: string;
  message: string;
  action: string;
  muteSeconds: number;
  createdAt: string;
}

export interface ChatModerationDetail {
  chatMutedUntil: string | null;
  chatStrikes: number;
  violations: ChatViolationRow[];
}

export interface ModerationAccountDetail {
  account: AccountDetail;
  reports: ReportDetail[];
  chat: ChatModerationDetail;
  blockedIps: string[];
}

export interface BlockedIpRow {
  id: number;
  ip: string;
  reason: string;
  createdAt: string;
  expiresAt: string | null;
  createdByUsername: string | null;
}

export interface BlockedIpsData {
  rows: BlockedIpRow[];
}

export interface FilterWord {
  id: number;
  word: string;
  tier: 'soft' | 'hard';
  createdAt: string;
}

export interface EscalationConfig {
  warningsBeforeMute: number;
  muteLadderSeconds: number[];
}

export interface ChatModeratedAccount {
  id: number;
  username: string;
  isAdmin: boolean;
  chatStrikes: number;
  chatMutedUntil: string | null;
}

export interface ChatFilterData {
  soft: FilterWord[];
  hard: FilterWord[];
  config: EscalationConfig;
  accounts: ChatModeratedAccount[];
}

// One bar in the overview activity charts (BarChart.svelte). `title` overrides the
// default "<label>: <value><suffix>" hover tooltip.
export interface BarPoint {
  label: string;
  value: number;
  title?: string;
}

export interface LinePoint {
  label: string;
  value: number;
  secondaryValue?: number;
  title?: string;
}

// Bot Detector > Configuration. Field ids, groups, labels, and help arrive as
// server data (the detector decides them at runtime; the evidence-detail
// precedent), so they render as-is rather than through t().
export type AntibotConfigValue = string | number | boolean | string[];

export interface AntibotConfigField {
  id: string;
  group: string;
  label: string;
  type: 'string' | 'number' | 'boolean' | 'select' | 'multi_select';
  defaultValue: AntibotConfigValue;
  value: AntibotConfigValue;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  options?: { value: string; label: string }[];
  help?: string;
}

export interface AntibotConfigCatalog {
  fields: AntibotConfigField[];
  updatedAt: string | null;
}

export interface AntibotConfigHistoryEntry {
  id: number;
  beforeData: Record<string, AntibotConfigValue>;
  afterData: Record<string, AntibotConfigValue>;
  note: string;
  createdAt: string;
  adminAccountId: number | null;
  adminUsername: string | null;
}

export interface AntibotConfigHistory {
  entries: AntibotConfigHistoryEntry[];
}

// Staff page (role management). assignableRoles never contains superadmin:
// it is grantable only via the grant script, and superadmin rows render
// read-only.
export interface StaffRow {
  accountId: number;
  username: string;
  roles: string[];
  lastLogin: string | null;
}

export interface StaffData {
  rows: StaffRow[];
  assignableRoles: string[];
}

export interface RoleChangeRow {
  id: number;
  accountId: number;
  username: string | null;
  adminUsername: string | null;
  rolesBefore: string[];
  rolesAfter: string[];
  createdAt: string;
}

export interface StaffHistoryData {
  rows: RoleChangeRow[];
}

// Server tick-loop profiling (GET /admin/api/perf/tick, POST .../capture). Mirrors
// server/game.ts PerfCaptureResult/PerfCaptureStatus and the TickProfiler shape.
export interface PerfPhaseStats {
  mean: number;
  p50: number;
  p95: number;
  p99: number;
  max: number;
}

export interface PerfCaptureResult {
  captureId: string;
  capturedAt: number; // epoch ms the window closed
  durationMs: number;
  loopCallbacks: number;
  simTicks: number;
  catchUpCallbacks: number;
  maxTicksPerCallback: number;
  online: number;
  simEntities: number;
  aggroVisitsTotal: number;
  aggroVisitsMaxPerTick: number;
  threatVisitsTotal: number;
  threatVisitsMaxPerTick: number;
  routePlansTotal: number;
  routePlansMaxPerTick: number;
  routeNodesTotal: number;
  routeNodesMaxPerTick: number;
  routeFailedTotal: number;
  routeFailedMaxPerTick: number;
  routeDeferredTotal: number;
  routeDeferredMaxPerTick: number;
  sightQueriesTotal: number;
  sightQueriesMaxPerTick: number;
  movementConsumedTotal: number;
  movementStarvedTotal: number;
  movementExtrapolatedTotal: number;
  movementDiscardedLateTotal: number;
  movementDroppedOldestTotal: number;
  movementRejectedAnchoredWindowTotal: number;
  movementRejectedSanityBoundTotal: number;
  movementResyncsTotal: number;
  movementPlayoutGrowthsTotal: number;
  movementPlayoutShrinksTotal: number;
  profile: {
    samples: number;
    windowTicks: number;
    phases: Record<string, PerfPhaseStats>;
  };
}

export interface PerfCaptureStatus {
  captureId: string | null;
  capturing: boolean;
  endsAt: number | null; // epoch ms the in-flight capture closes
  last: PerfCaptureResult | null;
}
