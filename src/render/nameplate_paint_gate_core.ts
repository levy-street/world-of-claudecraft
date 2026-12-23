// The repaint gate for the ONE full-viewport nameplate canvas.
//
// The plate layer is a second full-screen surface: the painter used to clear and
// repaint all of it every frame, at min(devicePixelRatio, 2), whatever the world
// was doing. On a 1440p panel that is a full-screen clear, paint and composite
// 60 times a second for a scene whose plates often did not move a pixel. The
// per-tier cadence knob (ui_tier_knobs.nameplateIntervalSec) only throttles how
// often the CONTENT is re-resolved; the surface was repainted regardless.
//
// This is the decision half, pure and DOM-free: given the frame's viewport, the
// surface pixel ratio, a style revision, and the projected anchor plus drawn
// state of every plate about to be drawn, it answers whether that frame differs
// from the last one actually painted. A frame that does not differ is skipped
// whole, and a frame that does is painted in full.
//
// Fairness (docs/design/graphics-settings-fairness.md): nothing here delays or
// hides information. A plate that MOVES is different, so it repaints on the very
// frame it moves; an HP, cast, selection, threat, content or opacity change is
// different, so it repaints too. The only thing skipped is a repaint that would
// have produced the same pixels. The one bounded tolerance is sub-pixel anchor
// motion (below NAMEPLATE_ANCHOR_EPSILON_PX), which cannot change the drawn
// image: the recorded anchor is the PAINTED one, never the latest, so drift
// accumulates against it and crosses the threshold instead of being reset away.

/** Anchor motion under this many CSS pixels cannot change the drawn plate. */
export const NAMEPLATE_ANCHOR_EPSILON_PX = 0.5;

/** One badge as the gate compares it (nameplate_canvas.NameplateBadge). */
export interface NameplatePaintBadge {
  readonly url: string;
  readonly size: number;
  readonly circular?: boolean;
  readonly border?: string;
  readonly glow?: string;
  readonly caption?: string;
  readonly captionFill?: string;
}

/** One dot-row slot as the gate compares it (nameplate_dots_core.NameplateDotSlot). */
export interface NameplatePaintDotSlot {
  readonly iconUrl: string;
  readonly school: string;
  readonly fraction: number;
  readonly remaining: number;
  readonly duration: number;
  readonly timeText: string;
}

/** The drawn dot-row plan as the gate compares it (nameplate_dots_core.NameplateDotsPlan). */
export interface NameplatePaintDots {
  readonly slots: readonly NameplatePaintDotSlot[];
  readonly count: number;
  readonly scale: number;
}

/** One enemy-cooldown slot as the gate compares it
 *  (nameplate_cooldowns_core.NameplateCooldownSlot). */
export interface NameplatePaintCooldownSlot {
  readonly iconUrl: string;
  readonly group: string;
  readonly active: boolean;
  readonly unit: string;
  readonly timeText: string;
}

/** The drawn enemy-cooldown plan as the gate compares it
 *  (nameplate_cooldowns_core.NameplateCooldownsPlan). */
export interface NameplatePaintCooldowns {
  readonly slots: readonly NameplatePaintCooldownSlot[];
  readonly count: number;
  readonly scale: number;
}

/** Every field of a plate's canvas state the drawing code reads. Structural on
 *  purpose: nameplate_canvas.NameplateCanvasState satisfies it, and this module
 *  never imports that DOM-bound file. Adding a drawn field to the state means
 *  adding it here, or a change to it will not repaint. */
export interface NameplatePaintFields {
  readonly name: string;
  readonly nameColor: string;
  readonly level: string;
  readonly levelColor: string;
  readonly guild: string;
  readonly guildLabel: string;
  readonly guildTier: number;
  readonly title: string;
  readonly border: string;
  readonly marker: string;
  readonly markerTone: string;
  readonly hpVisible: boolean;
  readonly hpFill: number;
  readonly castVisible: boolean;
  readonly castFill: number;
  readonly castChannel: boolean;
  readonly castLabel: string;
  readonly currentTarget: boolean;
  readonly hostile: boolean;
  readonly deadEnemy: boolean;
  readonly bounty: boolean;
  readonly myPet: boolean;
  readonly friendlyPet: boolean;
  readonly threat: boolean;
  readonly emphasis: boolean;
  readonly overheadMarker: boolean;
  readonly opacity: number;
  readonly frame: string;
  readonly comboPips: number;
  readonly dots: NameplatePaintDots;
  readonly cooldowns: NameplatePaintCooldowns;
  readonly aiLabel: string;
  readonly cheaterLabel: string;
  readonly devOutline: string | null;
  readonly badges: readonly NameplatePaintBadge[];
  readonly raidMarkerUrl: string;
  readonly emoteIconUrl: string;
  readonly emoteLabel: string;
}

interface PlateRecord {
  pass: number;
  sx: number;
  sy: number;
  name: string;
  nameColor: string;
  level: string;
  levelColor: string;
  guild: string;
  guildLabel: string;
  guildTier: number;
  title: string;
  border: string;
  marker: string;
  markerTone: string;
  hpVisible: boolean;
  hpFill: number;
  castVisible: boolean;
  castFill: number;
  castChannel: boolean;
  castLabel: string;
  currentTarget: boolean;
  hostile: boolean;
  deadEnemy: boolean;
  bounty: boolean;
  myPet: boolean;
  friendlyPet: boolean;
  threat: boolean;
  emphasis: boolean;
  overheadMarker: boolean;
  opacity: number;
  frame: string;
  comboPips: number;
  dotCount: number;
  dotScale: number;
  dotIconUrls: string[];
  dotSchools: string[];
  dotFractions: number[];
  dotRemaining: number[];
  dotDurations: number[];
  dotTimeTexts: string[];
  cdCount: number;
  cdScale: number;
  cdIconUrls: string[];
  cdGroups: string[];
  cdActive: boolean[];
  cdUnits: string[];
  cdTimeTexts: string[];
  aiLabel: string;
  cheaterLabel: string;
  devOutline: string | null;
  raidMarkerUrl: string;
  emoteIconUrl: string;
  emoteLabel: string;
  badgeCount: number;
  badgeUrls: string[];
  badgeSizes: number[];
  badgeCircular: boolean[];
  badgeBorders: (string | undefined)[];
  badgeGlows: (string | undefined)[];
  badgeCaptions: (string | undefined)[];
}

function badgesDiffer(record: PlateRecord, badges: readonly NameplatePaintBadge[]): boolean {
  if (record.badgeCount !== badges.length) return true;
  for (let i = 0; i < badges.length; i++) {
    const badge = badges[i];
    if (
      record.badgeUrls[i] !== badge.url ||
      record.badgeSizes[i] !== badge.size ||
      record.badgeCircular[i] !== (badge.circular === true) ||
      record.badgeBorders[i] !== badge.border ||
      record.badgeGlows[i] !== badge.glow ||
      record.badgeCaptions[i] !== `${badge.caption ?? ''}|${badge.captionFill ?? ''}`
    ) {
      return true;
    }
  }
  return false;
}

function dotsDiffer(record: PlateRecord, dots: NameplatePaintDots): boolean {
  if (record.dotCount !== dots.count || record.dotScale !== dots.scale) return true;
  for (let i = 0; i < dots.count; i++) {
    const slot = dots.slots[i];
    if (
      record.dotIconUrls[i] !== slot.iconUrl ||
      record.dotSchools[i] !== slot.school ||
      record.dotFractions[i] !== slot.fraction ||
      record.dotRemaining[i] !== slot.remaining ||
      record.dotDurations[i] !== slot.duration ||
      record.dotTimeTexts[i] !== slot.timeText
    ) {
      return true;
    }
  }
  return false;
}

function cooldownsDiffer(record: PlateRecord, cooldowns: NameplatePaintCooldowns): boolean {
  if (record.cdCount !== cooldowns.count || record.cdScale !== cooldowns.scale) return true;
  for (let i = 0; i < cooldowns.count; i++) {
    const slot = cooldowns.slots[i];
    if (
      record.cdIconUrls[i] !== slot.iconUrl ||
      record.cdGroups[i] !== slot.group ||
      record.cdActive[i] !== slot.active ||
      record.cdUnits[i] !== slot.unit ||
      record.cdTimeTexts[i] !== slot.timeText
    ) {
      return true;
    }
  }
  return false;
}

function plateDiffers(
  record: PlateRecord,
  sx: number,
  sy: number,
  f: NameplatePaintFields,
): boolean {
  return (
    Math.abs(record.sx - sx) >= NAMEPLATE_ANCHOR_EPSILON_PX ||
    Math.abs(record.sy - sy) >= NAMEPLATE_ANCHOR_EPSILON_PX ||
    record.name !== f.name ||
    record.nameColor !== f.nameColor ||
    record.level !== f.level ||
    record.levelColor !== f.levelColor ||
    record.guild !== f.guild ||
    record.guildLabel !== f.guildLabel ||
    record.guildTier !== f.guildTier ||
    record.title !== f.title ||
    record.border !== f.border ||
    record.marker !== f.marker ||
    record.markerTone !== f.markerTone ||
    record.hpVisible !== f.hpVisible ||
    record.hpFill !== f.hpFill ||
    record.castVisible !== f.castVisible ||
    record.castFill !== f.castFill ||
    record.castChannel !== f.castChannel ||
    record.castLabel !== f.castLabel ||
    record.currentTarget !== f.currentTarget ||
    record.hostile !== f.hostile ||
    record.deadEnemy !== f.deadEnemy ||
    record.bounty !== f.bounty ||
    record.myPet !== f.myPet ||
    record.friendlyPet !== f.friendlyPet ||
    record.threat !== f.threat ||
    record.emphasis !== f.emphasis ||
    record.overheadMarker !== f.overheadMarker ||
    record.opacity !== f.opacity ||
    record.frame !== f.frame ||
    record.comboPips !== f.comboPips ||
    dotsDiffer(record, f.dots) ||
    cooldownsDiffer(record, f.cooldowns) ||
    record.aiLabel !== f.aiLabel ||
    record.cheaterLabel !== f.cheaterLabel ||
    record.devOutline !== f.devOutline ||
    record.raidMarkerUrl !== f.raidMarkerUrl ||
    record.emoteIconUrl !== f.emoteIconUrl ||
    record.emoteLabel !== f.emoteLabel ||
    badgesDiffer(record, f.badges)
  );
}

function writePlate(
  record: PlateRecord,
  pass: number,
  sx: number,
  sy: number,
  f: NameplatePaintFields,
): void {
  record.pass = pass;
  record.sx = sx;
  record.sy = sy;
  record.name = f.name;
  record.nameColor = f.nameColor;
  record.level = f.level;
  record.levelColor = f.levelColor;
  record.guild = f.guild;
  record.guildLabel = f.guildLabel;
  record.guildTier = f.guildTier;
  record.title = f.title;
  record.border = f.border;
  record.marker = f.marker;
  record.markerTone = f.markerTone;
  record.hpVisible = f.hpVisible;
  record.hpFill = f.hpFill;
  record.castVisible = f.castVisible;
  record.castFill = f.castFill;
  record.castChannel = f.castChannel;
  record.castLabel = f.castLabel;
  record.currentTarget = f.currentTarget;
  record.hostile = f.hostile;
  record.deadEnemy = f.deadEnemy;
  record.bounty = f.bounty;
  record.myPet = f.myPet;
  record.friendlyPet = f.friendlyPet;
  record.threat = f.threat;
  record.emphasis = f.emphasis;
  record.overheadMarker = f.overheadMarker;
  record.opacity = f.opacity;
  record.frame = f.frame;
  record.comboPips = f.comboPips;
  record.dotCount = f.dots.count;
  record.dotScale = f.dots.scale;
  for (let i = 0; i < f.dots.count; i++) {
    const slot = f.dots.slots[i];
    record.dotIconUrls[i] = slot.iconUrl;
    record.dotSchools[i] = slot.school;
    record.dotFractions[i] = slot.fraction;
    record.dotRemaining[i] = slot.remaining;
    record.dotDurations[i] = slot.duration;
    record.dotTimeTexts[i] = slot.timeText;
  }
  record.cdCount = f.cooldowns.count;
  record.cdScale = f.cooldowns.scale;
  for (let i = 0; i < f.cooldowns.count; i++) {
    const slot = f.cooldowns.slots[i];
    record.cdIconUrls[i] = slot.iconUrl;
    record.cdGroups[i] = slot.group;
    record.cdActive[i] = slot.active;
    record.cdUnits[i] = slot.unit;
    record.cdTimeTexts[i] = slot.timeText;
  }
  record.aiLabel = f.aiLabel;
  record.cheaterLabel = f.cheaterLabel;
  record.devOutline = f.devOutline;
  record.raidMarkerUrl = f.raidMarkerUrl;
  record.emoteIconUrl = f.emoteIconUrl;
  record.emoteLabel = f.emoteLabel;
  record.badgeCount = f.badges.length;
  for (let i = 0; i < f.badges.length; i++) {
    const badge = f.badges[i];
    record.badgeUrls[i] = badge.url;
    record.badgeSizes[i] = badge.size;
    record.badgeCircular[i] = badge.circular === true;
    record.badgeBorders[i] = badge.border;
    record.badgeGlows[i] = badge.glow;
    record.badgeCaptions[i] = `${badge.caption ?? ''}|${badge.captionFill ?? ''}`;
  }
}

function newRecord(): PlateRecord {
  return {
    pass: -1,
    sx: Number.NaN,
    sy: Number.NaN,
    name: '',
    nameColor: '',
    level: '',
    levelColor: '',
    guild: '',
    guildLabel: '',
    guildTier: 0,
    title: '',
    border: '',
    marker: '',
    markerTone: '',
    hpVisible: false,
    hpFill: 0,
    castVisible: false,
    castFill: 0,
    castChannel: false,
    castLabel: '',
    currentTarget: false,
    hostile: false,
    deadEnemy: false,
    bounty: false,
    myPet: false,
    friendlyPet: false,
    threat: false,
    emphasis: false,
    overheadMarker: false,
    opacity: 0,
    frame: '',
    comboPips: 0,
    dotCount: -1,
    dotScale: 1,
    dotIconUrls: [],
    dotSchools: [],
    dotFractions: [],
    dotRemaining: [],
    dotDurations: [],
    dotTimeTexts: [],
    cdCount: -1,
    cdScale: 1,
    cdIconUrls: [],
    cdGroups: [],
    cdActive: [],
    cdUnits: [],
    cdTimeTexts: [],
    aiLabel: '',
    cheaterLabel: '',
    devOutline: null,
    raidMarkerUrl: '',
    emoteIconUrl: '',
    emoteLabel: '',
    badgeCount: -1,
    badgeUrls: [],
    badgeSizes: [],
    badgeCircular: [],
    badgeBorders: [],
    badgeGlows: [],
    badgeCaptions: [],
  };
}

/**
 * Frame-to-frame difference detector for the nameplate surface. Allocation-free
 * in the steady state: the per-plate records and the pending scratch are reused,
 * and only a plate that appears for the first time mints a record.
 *
 * Usage per pass: `beginPass`, then one `notePlate` per plate in DRAW order
 * (at the anchors they will be drawn at), then
 * `needsPaint()`. Call `commit()` only on a pass that actually painted, so the
 * records always describe the pixels currently on screen.
 */
export class NameplatePaintGate {
  private readonly records = new Map<number, PlateRecord>();
  private readonly pendingIds: number[] = [];
  private readonly pendingX: number[] = [];
  private readonly pendingY: number[] = [];
  private readonly pendingFields: (NameplatePaintFields | null)[] = [];
  private pendingCount = 0;
  private pass = 0;
  private width = Number.NaN;
  private height = Number.NaN;
  private pixelRatio = Number.NaN;
  private styleRevision = -1;
  private changed = true;
  // The target cue drawn outside any plate (nameplate_target_highlight.ts): the
  // painted one, and the one this pass will draw.
  private overlayKind = 0;
  private overlayX = Number.NaN;
  private overlayY = Number.NaN;
  private overlayAngle = Number.NaN;
  private overlayLabel = '';
  private pendingOverlayKind = 0;
  private pendingOverlayX = 0;
  private pendingOverlayY = 0;
  private pendingOverlayAngle = 0;
  private pendingOverlayLabel = '';

  /** Open a pass. A viewport, surface-pixel-ratio or style-revision change (a
   *  font load, a forced-colors flip, a language switch) repaints on its own. */
  beginPass(width: number, height: number, pixelRatio: number, styleRevision: number): void {
    this.pass++;
    this.pendingCount = 0;
    this.pendingOverlayKind = 0;
    this.changed =
      width !== this.width ||
      height !== this.height ||
      pixelRatio !== this.pixelRatio ||
      styleRevision !== this.styleRevision;
    this.width = width;
    this.height = height;
    this.pixelRatio = pixelRatio;
    this.styleRevision = styleRevision;
  }

  /** Record one plate about to be drawn, at its final anchor. */
  notePlate(id: number, sx: number, sy: number, fields: NameplatePaintFields): void {
    const index = this.pendingCount++;
    this.pendingIds[index] = id;
    this.pendingX[index] = sx;
    this.pendingY[index] = sy;
    this.pendingFields[index] = fields;
    if (this.changed) return;
    const record = this.records.get(id);
    if (!record || plateDiffers(record, sx, sy, fields)) this.changed = true;
  }

  /** Record the off-plate target cue this pass draws (kind 0 = none). A cue
   *  that appears, vanishes, moves, turns or relabels repaints. */
  noteOverlay(kind: number, x: number, y: number, angle: number, label: string): void {
    this.pendingOverlayKind = kind;
    this.pendingOverlayX = x;
    this.pendingOverlayY = y;
    this.pendingOverlayAngle = angle;
    this.pendingOverlayLabel = label;
  }

  private overlayDiffers(): boolean {
    if (this.pendingOverlayKind !== this.overlayKind) return true;
    if (this.overlayKind === 0) return false;
    return (
      Math.abs(this.pendingOverlayX - this.overlayX) >= NAMEPLATE_ANCHOR_EPSILON_PX ||
      Math.abs(this.pendingOverlayY - this.overlayY) >= NAMEPLATE_ANCHOR_EPSILON_PX ||
      Math.abs(this.pendingOverlayAngle - this.overlayAngle) >= 0.01 ||
      this.pendingOverlayLabel !== this.overlayLabel
    );
  }

  /** Whether this pass must repaint the surface. A plate that vanished shows up
   *  as a count mismatch: every noted plate matched a record, so equal counts
   *  and no per-plate difference means the exact same set. */
  needsPaint(): boolean {
    return this.changed || this.pendingCount !== this.records.size || this.overlayDiffers();
  }

  /** Adopt this pass as the painted one. Only call it after painting. */
  commit(): void {
    for (let i = 0; i < this.pendingCount; i++) {
      const id = this.pendingIds[i];
      const fields = this.pendingFields[i];
      if (!fields) continue;
      let record = this.records.get(id);
      if (!record) {
        record = newRecord();
        this.records.set(id, record);
      }
      writePlate(record, this.pass, this.pendingX[i], this.pendingY[i], fields);
    }
    for (const [id, record] of this.records) {
      if (record.pass !== this.pass) this.records.delete(id);
    }
    for (let i = 0; i < this.pendingCount; i++) this.pendingFields[i] = null;
    this.overlayKind = this.pendingOverlayKind;
    this.overlayX = this.pendingOverlayX;
    this.overlayY = this.pendingOverlayY;
    this.overlayAngle = this.pendingOverlayAngle;
    this.overlayLabel = this.pendingOverlayLabel;
    this.changed = false;
  }

  /** Force the next pass to repaint (a surface reset, a disposal, a rebuild). */
  invalidate(): void {
    this.records.clear();
    this.changed = true;
    this.overlayKind = -1;
    this.width = Number.NaN;
    this.height = Number.NaN;
    this.pixelRatio = Number.NaN;
    this.styleRevision = -1;
  }
}
