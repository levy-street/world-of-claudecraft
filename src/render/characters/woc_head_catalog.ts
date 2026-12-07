// The WOC head builder's option catalog: which modular head pieces each body
// type offers, the node names they ship under in the head packs, and the rule
// that turns a stored look into the set of nodes drawn. Pure data plus pure
// functions (no three.js, no DOM), so the renderer, the creation UI, the
// appearance normalizer and a Vitest all read the same table.
//
// Two head types, one per body fit: Type A rides the male rig and Type B the
// female rig. Each type's pieces come from its own Face Studio authoring file
// (Type A: head-options-20260929/WOC_Male_Expanded.blend, Type B:
// head-options-20260929/WOC_Female_Expanded.blend), fitted onto the
// rig's head bone and exported by scripts/assets/woc_character/woc_head_pack.py
// as one pack per type, which ships cut into the split files below (the split
// head library). Every piece is a rigid mesh hanging from the `head` bone
// (the same shape the armor packs' rigid parts take), so the runtime hangs it
// through the WOC rigid-part binder.
//
// Node naming (the contract with the export script):
//   WocHead_<T>_base                      the head itself (always drawn)
//   WocHead_<T>_<slot>_<variant>          a centred piece (hair, beard, nose, mouth)
//   WocHead_<T>_<slot>_<variant>_<L|R>    a paired piece (brows, ears, eyes)
//   WocHead_<T>_piercing_<site>           one piercing site (see PIERCING_SITES)
// where <T> is the type letter in upper case. Material names carry the tint
// role as a prefix (skin_, eye_, hair_, brow_, liner_, metal_): see
// WocHeadTintRole.

/** The head type a body wears. `a` and `b` are the two human heads, one per body fit,
 *  built from swappable pieces. The others are the race heads (woc_race_core.ts picks one
 *  by race and body fit): each is a sculpted face of its own (WocHeadTypeDef.face) offering
 *  the same face parts and sliders as the human head of its body fit (WocHeadTypeDef.source),
 *  as shapes of its own sculpt, and wearing that human head's hairstyles, facial hair and
 *  piercings moved onto it (woc_race_face_core.ts). */
export type WocHeadType = 'a' | 'b' | 'oa' | 'ob' | 'ga' | 'gb' | 'na' | 'nb';

/** The two human heads, the ones built from swappable pieces. */
export type WocHumanHeadType = 'a' | 'b';

/** The swappable feature slots, in creation-menu order. */
export type WocHeadSlot = 'hair' | 'beard' | 'nose' | 'mouth' | 'brows' | 'ears' | 'eyes';

export const WOC_HEAD_SLOTS: readonly WocHeadSlot[] = [
  'hair',
  'beard',
  'nose',
  'mouth',
  'brows',
  'ears',
  'eyes',
];

/** Slots whose pieces come as a left/right pair. */
const PAIRED_SLOTS: ReadonlySet<WocHeadSlot> = new Set<WocHeadSlot>(['brows', 'ears', 'eyes']);

/** Piercing sites, as authored on both heads. */
export const WOC_PIERCING_SITES = [
  'lobe_l',
  'lobe_r',
  'rim_l',
  'rim_r',
  'nostril',
  'septum',
  'brow',
  'lip',
] as const;
export type WocPiercingSite = (typeof WOC_PIERCING_SITES)[number];

/** The piercing choice is a preset of sites (one stored id, not eight toggles). */
export const WOC_PIERCING_PRESETS: Readonly<Record<string, readonly WocPiercingSite[]>> = {
  none: [],
  lobes: ['lobe_l', 'lobe_r'],
  ears: ['lobe_l', 'lobe_r', 'rim_l', 'rim_r'],
  brow: ['brow'],
  nose: ['nostril'],
  septum: ['septum'],
  lip: ['lip'],
  full: ['lobe_l', 'lobe_r', 'rim_l', 'rim_r', 'nostril', 'brow', 'lip'],
};
export const WOC_PIERCING_IDS: readonly string[] = Object.keys(WOC_PIERCING_PRESETS);

/** A stored head look: one variant id per slot plus the piercing preset. Ids
 *  are bare lowercase words so they pass the appearance wire charset. */
export interface WocHeadLook {
  hair: string;
  beard: string;
  nose: string;
  mouth: string;
  brows: string;
  ears: string;
  eyes: string;
  piercing: string;
}

/** The continuous face controls, driven by the Face Studio shape keys the head
 *  pieces carry as morph targets (each piece carries the ones that move it: the
 *  chin moves the head, lips, nose and worn facial hair together). */
export const WOC_HEAD_MORPHS = {
  eyeSpacing: 'FS_Eyes_Spacing',
  eyeSize: 'FS_Eyes_Size',
  eyeTilt: 'FS_Eyes_Tilt',
  browHeight: 'FS_Brows_Height',
  /** Stored as Face Studio's Chin softness, the morph influence as authored:
   *  0 = the sculpted, widest jaw, 1 = the narrowest, softest chin (measured in
   *  game). The builder's Chin Width slider shows it inverted (width = 1 - value). */
  chinWidth: 'FS_Chin_Softness',
} as const;
export type WocHeadMorph = keyof typeof WOC_HEAD_MORPHS;
export const WOC_HEAD_MORPH_KEYS = Object.keys(WOC_HEAD_MORPHS) as WocHeadMorph[];

/** Each control's stored range and default (the morph influence IS the value).
 *  The eye and brow controls push both ways from the sculpt; the chin only
 *  softens, and opens at the authoring file's own 0.65. */
export const WOC_HEAD_MORPH_RANGE: Readonly<
  Record<WocHeadMorph, { readonly min: number; readonly max: number; readonly def: number }>
> = {
  eyeSpacing: { min: -1, max: 1, def: 0 },
  eyeSize: { min: -1, max: 1, def: 0 },
  eyeTilt: { min: -1, max: 1, def: 0 },
  browHeight: { min: -1, max: 1, def: 0 },
  chinWidth: { min: 0, max: 1, def: 0.65 },
};

/** The head base's shorter bald scalp, applied at full weight while the look is
 *  bald (hair 'bald'); every hairstyle wears the original fitted scalp. */
export const WOC_HEAD_BALD_CROWN_MORPH = 'FS_Bald_Crown';

/** The morph that tucks the scalp and ears in under a hairstyle, when the head
 *  was authored with one for it (Face Studio's per-style scalp tuck). */
export function wocHeadTuckMorph(hairId: string): string {
  return `FS_Tuck_${hairId}`;
}

/** How a material is recoloured, read from its name prefix. */
export type WocHeadTintRole = 'skin' | 'eye' | 'hair' | 'brow' | 'liner' | 'metal';
const TINT_PREFIXES: readonly WocHeadTintRole[] = ['skin', 'eye', 'hair', 'brow', 'liner', 'metal'];

/** The tint role a head material's name declares, or null for an untinted one. */
export function wocHeadTintRole(materialName: string): WocHeadTintRole | null {
  const lower = materialName.toLowerCase();
  for (const role of TINT_PREFIXES) if (lower.startsWith(`${role}_`)) return role;
  return null;
}

/** One selectable variant: its stored id and the i18n key of its label. */
export interface WocHeadVariant {
  readonly id: string;
  readonly labelKey: string;
}

export interface WocHeadTypeDef {
  readonly type: WocHeadType;
  readonly fit: 'male' | 'female';
  /** The i18n key of the type's name in the body-type picker. */
  readonly labelKey: string;
  readonly slots: Readonly<Record<WocHeadSlot, readonly WocHeadVariant[]>>;
  /** The look a fresh character of the type opens on (a race face's own sculpt in every face
   *  part, with the race's own hairstyle and facial hair: an orc's topknot, a gnome's big
   *  moustache). */
  readonly defaults: WocHeadLook;
  /** A race head: the human head it is made from (its files, its pieces' node names and
   *  their tint rows). Absent on the two human heads. */
  readonly source?: WocHumanHeadType;
  /** A race head's own opening colours and face sliders (a gnome's copper hair). Absent on
   *  the two human heads, which open on the default appearance's. */
  readonly opens?: WocHeadOpening;
  /** A race head: drawn as its own sculpted face (its own core file, one piece: its base,
   *  with the race's own eyes, nose, mouth, brows and ears) wearing its human head's
   *  hairstyles, facial hair and piercings moved onto it (woc_race_face_core.ts). Its nose,
   *  mouth, brows, ears and eyes offer the human head's variants as shapes of the sculpt
   *  itself (wocRaceFeatureMorph: `default` is the sculpt as it is), with no mesh of their
   *  own. */
  readonly face?: true;
}

/** A colour as an appearance stores it: hue in degrees, saturation and lightness 0 to 1. */
export type WocHeadHsl = readonly [number, number, number];

/** The colours and face slider values a race head opens on: every one still a choice the
 *  player can change, as on the human heads. */
export interface WocHeadOpening {
  /** The hair's colour (the brows and the facial hair open on it too). */
  readonly hair: WocHeadHsl;
  /** The eyes' colour. */
  readonly eye: WocHeadHsl;
  /** Face slider values off the usual default (WOC_HEAD_MORPH_RANGE), each in its range. */
  readonly shape: Readonly<Partial<Record<WocHeadMorph, number>>>;
  /** Face slider values a drawn helm or hood holds the face to at the least, where the
   *  sculpt's own shape stands proud of the headgear fitted round the human head (the
   *  goblin man's wide jaw corners meet a hood's cowl: wocHeadDrawnMorphs). Absent: none. */
  readonly underHelm?: Readonly<Partial<Record<WocHeadMorph, number>>>;
  /** The bust's neck stays as sculpted under a collar worn with the hair out (a robe's back
   *  collar with no hood), tucking only under a hood or a helm with a neck guard: tucked
   *  there it pulled away from the hair and bared the body's painted shirt collar, where the
   *  neck clears that collar untucked (wocHeadCollarMorphs). Absent: it tucks under every
   *  collar (the goblin woman's neck stands through a robe's collar untucked). */
  readonly untuckedUnderBareCollar?: boolean;
  /** How far round the hue wheel from the face's measured skin a texel still takes the skin
   *  tone (degrees: whole up to the first, none past the second), where the face's paint
   *  shades its skin in another hue that should follow the tone as the human face's shading
   *  does (the orc woman's tan mask across her nose and cheeks, the goblin woman's tan nose
   *  and cheeks: on a grey or a clay skin they read as orange makeup). Absent: the human
   *  head's band (woc_head_look_core.ts WOC_SKIN_TONE_BAND). War paint and a painted collar
   *  stay as painted either way: the tone's saturation gate keeps them. */
  readonly skinBand?: readonly [number, number];
}

const v = (slot: WocHeadSlot, id: string): WocHeadVariant => ({
  id,
  labelKey: `auth.wocHead.${slot}.${id}`,
});

/** Facial hair, the same eight styles fitted to both heads, plus clean shaven. */
const BEARDS: readonly WocHeadVariant[] = [
  v('beard', 'none'),
  v('beard', 'moustache'),
  v('beard', 'handlebar'),
  v('beard', 'goatee'),
  v('beard', 'chin'),
  v('beard', 'boxed'),
  v('beard', 'long'),
  v('beard', 'chops'),
  v('beard', 'chinstrap'),
];

const TYPE_A: WocHeadTypeDef = {
  type: 'a',
  fit: 'male',
  labelKey: 'auth.bodyTypeA',
  slots: {
    hair: [
      v('hair', 'swept'),
      v('hair', 'long'),
      v('hair', 'mohawk'),
      v('hair', 'quiff'),
      v('hair', 'undercut'),
      v('hair', 'topknot'),
      v('hair', 'shoulder'),
      // Type B's styles, fitted onto the Type A head (owner call 2026-10-01)
      v('hair', 'ponytail'),
      v('hair', 'braid'),
      v('hair', 'waves'),
      v('hair', 'bald'),
    ],
    beard: BEARDS,
    nose: [v('nose', 'default'), v('nose', 'broad'), v('nose', 'aquiline')],
    mouth: [v('mouth', 'default'), v('mouth', 'full'), v('mouth', 'smirk')],
    brows: [
      v('brows', 'default'),
      v('brows', 'slim'),
      v('brows', 'arched'),
      v('brows', 'relaxed'),
      v('brows', 'soft_arch'),
      v('brows', 'rounded'),
    ],
    ears: [v('ears', 'default'), v('ears', 'large'), v('ears', 'pointed')],
    eyes: [v('eyes', 'default'), v('eyes', 'almond'), v('eyes', 'hooded')],
  },
  // the authoring file's opening look (short boxed beard, relaxed brows), with the swept
  // hairstyle as the default (owner call 2026-10-01; it was the topknot)
  defaults: {
    hair: 'swept',
    beard: 'boxed',
    nose: 'default',
    mouth: 'default',
    brows: 'relaxed',
    ears: 'default',
    eyes: 'default',
    piercing: 'none',
  },
};

const TYPE_B: WocHeadTypeDef = {
  type: 'b',
  fit: 'female',
  labelKey: 'auth.bodyTypeB',
  slots: {
    hair: [
      v('hair', 'waves'),
      v('hair', 'ponytail'),
      v('hair', 'braid'),
      v('hair', 'bob'),
      v('hair', 'crown'),
      v('hair', 'twins'),
      v('hair', 'curls'),
      // Type A's styles, fitted onto the Type B head (owner call 2026-10-01)
      v('hair', 'undercut'),
      v('hair', 'topknot'),
      v('hair', 'shoulder'),
      v('hair', 'bald'),
    ],
    beard: BEARDS,
    nose: [v('nose', 'default'), v('nose', 'button'), v('nose', 'soft')],
    mouth: [
      v('mouth', 'default'),
      v('mouth', 'full'),
      v('mouth', 'relaxed'),
      v('mouth', 'cupids_bow'),
      v('mouth', 'narrow'),
      v('mouth', 'thin'),
      v('mouth', 'rounded'),
    ],
    brows: [
      v('brows', 'default'),
      v('brows', 'soft'),
      v('brows', 'straight'),
      v('brows', 'relaxed'),
      v('brows', 'soft_arch'),
      v('brows', 'rounded'),
    ],
    ears: [v('ears', 'default'), v('ears', 'round'), v('ears', 'pointed')],
    eyes: [v('eyes', 'default'), v('eyes', 'almond'), v('eyes', 'hooded')],
  },
  // the authoring file's own opening look (braid, relaxed brows), clean shaven
  defaults: {
    hair: 'braid',
    beard: 'none',
    nose: 'default',
    mouth: 'default',
    brows: 'relaxed',
    ears: 'default',
    eyes: 'default',
    piercing: 'none',
  },
};

/** The slots a race head's sculpted face carries itself, as shapes of its own. */
export const WOC_RACE_FACE_SLOTS: readonly WocHeadSlot[] = [
  'nose',
  'mouth',
  'brows',
  'ears',
  'eyes',
];

/** The morph a race face carries for one variant of one of its own slots: the variant's lean
 *  built onto the race's sculpt (scripts/assets/woc_character/race_face_features.mjs names
 *  them the same). `default` is the sculpt as it is, with no morph. */
export function wocRaceFeatureMorph(slot: WocHeadSlot, id: string): string {
  return `WR_${slot[0].toUpperCase()}${slot.slice(1)}_${id}`;
}

/** A race face's ears folded under a worn helm or hood: drawn in toward their roots and in
 *  against the head, the tips most. A race's sculpted ears stand out where the human head's
 *  sit inside the headgear fitted round it, so a hair-hiding helm drives it (never a creator
 *  pick; woc_head_look_core.ts wocHeadHelmMorphs). Every race face carries it
 *  (race_face_features.mjs builds it). */
export const WOC_RACE_EARS_FOLDED_MORPH = 'WR_Ears_folded';

/** A race face's neck tucked under a collar (a hood's cowl, a robe's back collar, a helm's
 *  neck guard): its bust's neck drawn in at the back and sides, the most at its cut and none
 *  by the jaw. The neck rides the head rigidly while a collar hugs the body's, so the kit's
 *  collar test drives it, the same all-or-nothing test the body's own neck tucks by
 *  (woc_race_conform.ts WocRaceConform.collarFor; woc_head_look_core.ts
 *  wocHeadCollarMorphs). Every race face carries it. */
export const WOC_RACE_NECK_TUCKED_MORPH = 'WR_Neck_tucked';

/** A human head's neck tucked under a collar: the same shape and trigger as a race face's
 *  (WOC_RACE_NECK_TUCKED_MORPH). The human heads' shipped files carry none, so it is made
 *  onto each one's base piece when its file is first prepared (woc_head_neck_tuck.ts); without
 *  it the human woman's nape stood through the back of every hood. */
export const WOC_HEAD_NECK_TUCKED_MORPH = 'FS_Neck_tucked';

/** The metal a race face's piercings are drawn in (linear RGB, a plain iron): the pieces are
 *  its human head's, polished gold there, and gold reads loud against an orc's, a goblin's or a
 *  gnome's skin, where iron sits with it (a brighter silver and a darker iron read no better).
 *  The human heads keep their gold. */
export const WOC_RACE_PIERCING_METAL: readonly [number, number, number] = [0.5, 0.5, 0.53];

/** A race head: its own sculpted face wearing its fit's human hairstyles, facial hair and
 *  piercings, offering its human head's face part variants as shapes of its own sculpt and
 *  opening on the sculpt as it is (every part `default`, the chin slider at the sculpt's
 *  own width) and the race's own picks and colours. */
const raceHead = (
  type: WocHeadType,
  source: WocHeadTypeDef,
  defaults: Pick<WocHeadLook, 'hair' | 'beard'>,
  opens: WocHeadOpening,
): WocHeadTypeDef => {
  const opening: WocHeadLook = { ...source.defaults, ...defaults, piercing: 'none' };
  for (const slot of WOC_RACE_FACE_SLOTS) opening[slot] = 'default';
  return {
    type,
    fit: source.fit,
    source: source.type as WocHumanHeadType,
    labelKey: source.labelKey,
    slots: source.slots,
    defaults: opening,
    // the chin slider's 0 is the sculpt's own jaw (FS_Chin_Softness only ever narrows it)
    opens: { ...opens, shape: { chinWidth: 0, ...opens.shape } },
    face: true,
  };
};

// The race heads' opening colours: swatches of the creator's own palettes (the hair's
// WOC_HAIR_COLORS, the eyes' WOC_EYE_COLORS), so each opens on a named swatch.
const BLACK_HAIR: WocHeadHsl = [220, 0.1, 0.07];
const DARK_BROWN_HAIR: WocHeadHsl = [20, 0.35, 0.14];
const COPPER_HAIR: WocHeadHsl = [20, 0.72, 0.42];
const RED_HAIR: WocHeadHsl = [6, 0.7, 0.38];
const AMBER_EYES: WocHeadHsl = [36, 0.85, 0.45];

/** The skin tone's band on a face whose paint shades its skin in a warmer hue
 *  (WocHeadOpening.skinBand): whole to 45 degrees off the skin's hue, none past 65. Both
 *  women read better with it at their opening skin and on grey, clay and rust; the orc man
 *  and the goblin man read better with the human band (his tan round the eyes lights his
 *  face on a grey skin), and the gnomes look the same either way. */
const WIDE_SKIN_BAND: readonly [number, number] = [45, 65];
const BLUE_EYES: WocHeadHsl = [210, 0.6, 0.45];
const GREEN_EYES: WocHeadHsl = [115, 0.4, 0.35];

export const WOC_HEAD_TYPES: Readonly<Record<WocHeadType, WocHeadTypeDef>> = {
  a: TYPE_A,
  b: TYPE_B,
  // an orc: black hair in a topknot and a short beard
  oa: raceHead(
    'oa',
    TYPE_A,
    { hair: 'topknot', beard: 'chin' },
    { hair: BLACK_HAIR, eye: AMBER_EYES, shape: {} },
  ),
  // (an orc woman's neck clears a robe's collar as sculpted: tucked there with her braid out,
  // it bared her shirt collar under the braid; her paint's tan mask takes the skin tone
  // within the wider band)
  ob: raceHead(
    'ob',
    TYPE_B,
    { hair: 'braid', beard: 'none' },
    {
      hair: BLACK_HAIR,
      eye: AMBER_EYES,
      shape: {},
      untuckedUnderBareCollar: true,
      skinBand: WIDE_SKIN_BAND,
    },
  ),
  // a goblin: a dark crest, clean shaven (a red tail on a goblin woman). His own jaw is wider
  // at its corners than a hood's cowl fitted round the human head: under headgear it softens
  // at the least to the human head's own default chin (0.65), which clears every hood
  ga: raceHead(
    'ga',
    TYPE_A,
    { hair: 'mohawk', beard: 'none' },
    { hair: DARK_BROWN_HAIR, eye: AMBER_EYES, shape: {}, underHelm: { chinWidth: 0.65 } },
  ),
  // (her tan nose and cheeks take the skin tone within the wider band too; her orange war
  // paint stays as painted)
  gb: raceHead(
    'gb',
    TYPE_B,
    { hair: 'ponytail', beard: 'none' },
    { hair: RED_HAIR, eye: AMBER_EYES, shape: {}, skinBand: WIDE_SKIN_BAND },
  ),
  // a gnome: copper hair and a big moustache (twin tails on a gnome woman)
  na: raceHead(
    'na',
    TYPE_A,
    { hair: 'quiff', beard: 'handlebar' },
    { hair: COPPER_HAIR, eye: BLUE_EYES, shape: {} },
  ),
  // (a gnome woman's neck, like the orc woman's, clears a robe's collar as sculpted)
  nb: raceHead(
    'nb',
    TYPE_B,
    { hair: 'twins', beard: 'none' },
    { hair: COPPER_HAIR, eye: GREEN_EYES, shape: {}, untuckedUnderBareCollar: true },
  ),
};

/** The human head a type is made from (a human head is its own). */
export function wocHeadSourceType(type: WocHeadType): WocHumanHeadType {
  return WOC_HEAD_TYPES[type].source ?? (type as WocHumanHeadType);
}

// --- the split head library -------------------------------------------------
//
// Each type's library ships SPLIT (scripts/assets/woc_character/woc_head_pack_split.mjs
// cuts the compressed pack by these rules), so a character downloads only what it
// wears: one CORE file (the head and every small face piece, which share textures and
// swap instantly in the builder), one file per hairstyle (the hair and its scalp), and
// the facial hair grouped by the texture atlas it shares (seven styles cut from one
// source share one atlas; the handlebar has its own). Every file keeps the rig's bone
// hierarchy and hangs its pieces under `head`, exactly like the whole pack did.

const PACK_DIR = 'models/chars/players/woc';

/** Beard ids that live in their own file (a texture of their own); every other
 *  beard shares the group file. */
const BEARDS_WITH_OWN_FILE: ReadonlySet<string> = new Set(['handlebar']);

/** A type's core file: the base head, eyes, brows, noses, lips, ears, piercings (a race
 *  head's is its own sculpted face; its piercings are its human head's, wocHeadPiercingUrl). */
export function wocHeadCoreUrl(type: WocHeadType): string {
  // a race head's core is its own sculpted face; a human head's, its whole face library
  return WOC_HEAD_TYPES[type].face
    ? `${PACK_DIR}/head_type_${type}_core.glb`
    : `${PACK_DIR}/head_type_${wocHeadSourceType(type)}_core.glb`;
}

/** The file a type's piercings ship in: its human head's core (a race face wears the human
 *  head's piercings moved onto it). */
export function wocHeadPiercingUrl(type: WocHeadType): string {
  return `${PACK_DIR}/head_type_${wocHeadSourceType(type)}_core.glb`;
}

/** The file one hair or beard variant ships in, or null for a variant with no
 *  mesh (bald, clean shaven). Every other slot rides the core file. */
export function wocHeadPieceUrl(type: WocHeadType, slot: WocHeadSlot, id: string): string | null {
  const own = wocHeadSourceType(type);
  if (slot === 'hair') return id === 'bald' ? null : `${PACK_DIR}/head_type_${own}_hair_${id}.glb`;
  if (slot === 'beard') {
    if (id === 'none') return null;
    return BEARDS_WITH_OWN_FILE.has(id)
      ? `${PACK_DIR}/head_type_${own}_beard_${id}.glb`
      : `${PACK_DIR}/head_type_${own}_beards.glb`;
  }
  return wocHeadCoreUrl(type);
}

/** Every file a type's pieces ship in: its core, its hairstyles' and facial hair's files,
 *  and (a race face) its human head's core, where the piercings it wears ship
 *  (wocHeadPiercingUrl; a human head's are in its own core). */
export function wocHeadAllUrls(type: WocHeadType): string[] {
  const out = new Set<string>([wocHeadCoreUrl(type), wocHeadPiercingUrl(type)]);
  for (const slot of ['hair', 'beard'] as const) {
    for (const x of WOC_HEAD_TYPES[type].slots[slot]) {
      const url = wocHeadPieceUrl(type, slot, x.id);
      if (url) out.add(url);
    }
  }
  return [...out];
}

/** The files a look needs drawn: the core, plus its hair and beard files (and, for a race
 *  face wearing piercings, its human head's core, where they ship). */
export function wocHeadLookUrls(
  type: WocHeadType,
  look: Partial<WocHeadLook> | null | undefined,
): string[] {
  const resolved = resolveWocHeadLook(type, look);
  const out = new Set<string>([wocHeadCoreUrl(type)]);
  for (const slot of ['hair', 'beard'] as const) {
    const url = wocHeadPieceUrl(type, slot, resolved[slot]);
    if (url) out.add(url);
  }
  if (resolved.piercing !== 'none') out.add(wocHeadPiercingUrl(type));
  return [...out];
}

/** The HUMAN head type a stored body pick wears (male body = Type A, female = Type B):
 *  the type every stored head pick is read against, whatever the race. The head a body
 *  actually DRAWS also depends on its race: woc_race_core.ts wocRaceHeadType. */
export function wocHeadTypeForGender(gender: string | undefined | null): WocHumanHeadType {
  return gender === 'female' ? 'b' : 'a';
}

/** Every variant id any type offers in a slot (the union the normalizer allows). */
export function wocHeadSlotIds(slot: WocHeadSlot): string[] {
  const out = new Set<string>();
  for (const def of Object.values(WOC_HEAD_TYPES)) for (const x of def.slots[slot]) out.add(x.id);
  return [...out];
}

/** A look made valid for one type: an id the type does not offer (another
 *  type's hairstyle after a body-type switch, a retired id, junk) falls back
 *  to that type's default for the slot. */
export function resolveWocHeadLook(
  type: WocHeadType,
  look: Partial<WocHeadLook> | null | undefined,
): WocHeadLook {
  const def = WOC_HEAD_TYPES[type];
  const pick = (slot: WocHeadSlot): string => {
    const want = look?.[slot];
    return def.slots[slot].some((x) => x.id === want) ? (want as string) : def.defaults[slot];
  };
  const piercing = look?.piercing;
  return {
    hair: pick('hair'),
    beard: pick('beard'),
    nose: pick('nose'),
    mouth: pick('mouth'),
    brows: pick('brows'),
    ears: pick('ears'),
    eyes: pick('eyes'),
    // own ids only: `in` would also accept an inherited name ('constructor'), which
    // the appearance sanitizer's id pattern lets through and no preset list backs
    piercing:
      typeof piercing === 'string' && WOC_PIERCING_IDS.includes(piercing)
        ? piercing
        : def.defaults.piercing,
  };
}

/** The letter a type's hairstyles and facial hair ship under: its human head's (a race head
 *  hangs the human head's own). */
const letter = (type: WocHeadType): string => wocHeadSourceType(type).toUpperCase();

/** The base head node of a type. */
export function wocHeadBaseNode(type: WocHeadType): string {
  // (a race head's base is its own sculpted face, named for it)
  return WOC_HEAD_TYPES[type].face
    ? `WocHead_${type.toUpperCase()}_base`
    : `WocHead_${letter(type)}_base`;
}

/** The node names one slot variant draws ([] for a variant with no mesh: bald,
 *  clean shaven). */
export function wocHeadVariantNodes(type: WocHeadType, slot: WocHeadSlot, id: string): string[] {
  if ((slot === 'hair' && id === 'bald') || (slot === 'beard' && id === 'none')) return [];
  // a race face's own feature: a shape of its base (wocRaceFeatureMorph), no piece
  if (WOC_HEAD_TYPES[type].face && WOC_RACE_FACE_SLOTS.includes(slot)) return [];
  const stem = `WocHead_${letter(type)}_${slot}_${id}`;
  return PAIRED_SLOTS.has(slot) ? [`${stem}_L`, `${stem}_R`] : [stem];
}

/** The node name of one piercing site. */
export function wocHeadPiercingNode(type: WocHeadType, site: WocPiercingSite): string {
  return `WocHead_${letter(type)}_piercing_${site}`;
}

/** Every node a type's head pack ships (the full library, drawn or not). */
export function wocHeadAllNodes(type: WocHeadType): string[] {
  const def = WOC_HEAD_TYPES[type];
  const out = [wocHeadBaseNode(type)];
  for (const slot of WOC_HEAD_SLOTS) {
    for (const x of def.slots[slot]) out.push(...wocHeadVariantNodes(type, slot, x.id));
  }
  for (const site of WOC_PIERCING_SITES) out.push(wocHeadPiercingNode(type, site));
  return out;
}

/**
 * Whether a head type can wear a helm or a hood. Every one was fitted round the modular
 * human head, whose hairstyle hides under it, and every head type is that head (a race's is
 * reshaped, and so is the helm it wears: woc_race_armor_fit.ts), so every type does.
 */
export function wocHeadWearsHelm(_type: WocHeadType): boolean {
  return true;
}

/** Slots a worn helm hides (its shell covers them; the face and facial hair stay). */
export const WOC_HEAD_HIDDEN_UNDER_HELM: readonly WocHeadSlot[] = ['hair'];

/** Piercing sites a worn helm hides on a race face: its ears' (WOC_RACE_EARS_FOLDED_MORPH
 *  folds them, a long sideways ear's lobe too, and a piercing does not fold with them); the
 *  headgear covers the ears they hang from. A human head's ear piercings sit inside its helm. */
export const WOC_RACE_PIERCINGS_HIDDEN_UNDER_HELM: readonly WocPiercingSite[] = [
  'lobe_l',
  'lobe_r',
  'rim_l',
  'rim_r',
];

/** The nodes a look draws. `helm` is true while a helm (or hood) is shown. */
export function wocHeadVisibleNodes(
  type: WocHeadType,
  look: Partial<WocHeadLook> | null | undefined,
  opts: { helm: boolean },
): string[] {
  const resolved = resolveWocHeadLook(type, look);
  const out = [wocHeadBaseNode(type)];
  for (const slot of WOC_HEAD_SLOTS) {
    if (opts.helm && WOC_HEAD_HIDDEN_UNDER_HELM.includes(slot)) continue;
    out.push(...wocHeadVariantNodes(type, slot, resolved[slot]));
  }
  const folded = opts.helm && WOC_HEAD_TYPES[type].face === true;
  for (const site of WOC_PIERCING_PRESETS[resolved.piercing] ?? []) {
    if (folded && WOC_RACE_PIERCINGS_HIDDEN_UNDER_HELM.includes(site)) continue;
    out.push(wocHeadPiercingNode(type, site));
  }
  return out;
}
