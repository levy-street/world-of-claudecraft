// The face features a race's own face offers in the creator, built onto the sculpt itself
// (build_woc_race_faces.mjs calls it once per face while packing):
//
//   - the human head's face sliders, under the human head's own morph names (FS_Eyes_Spacing,
//     FS_Eyes_Size, FS_Eyes_Tilt, FS_Brows_Height, FS_Chin_Softness: woc_head_catalog.ts
//     WOC_HEAD_MORPHS), so the creator's sliders move a race face as they move a human one;
//   - for every face part the race's body type's human head offers (its noses, mouths, brows,
//     ears and eyes), a shape of the race's own part that leans the same way (a broader nose,
//     fuller lips, larger ears), named `WR_<Slot>_<variant>` (woc_head_catalog.ts
//     wocRaceFeatureMorph); the race's sculpt is the `default` of every slot;
//   - its eyeballs as a material of their own (`eye_head`), so the eye colour takes the iris
//     as it does on a human eye (woc_head_tint.ts, the eye layer);
//   - what armour tucks in, so the sculpt stays inside what is fitted round it: its ears
//     folded, `WR_Ears_folded`, under a worn helm or hood, and its bust's neck drawn in at the
//     back and sides, `WR_Neck_tucked`, under a collar (woc_head_catalog.ts
//     WOC_RACE_EARS_FOLDED_MORPH, WOC_RACE_NECK_TUCKED_MORPH).
//
// Where a race's features are: each human head's own feature pieces (its default eyes,
// brows, nose and mouth in the shipped core file) carried onto the race's face by its measured
// fit (the same ratio grid the hairstyles ride), then settled on the race's own geometry: an
// eye on the race's own eyeball (the untinted surface round where the fit puts it), the nose
// tip on its most forward point, an ear on what stands out of the skull at the side (and
// what the fit misreads, every face's mouth line and the orc man's nose tip, stated by hand:
// RACE_FACE_HINTS). The human head's piercings settle on the race's own parts the same way
// (racePiercingSites). Every
// shape is a smooth weight round those places (whole near the feature, easing to nothing by a
// set reach), sized by the race's own eye spacing, so a goblin's long nose and great ears move
// in proportion to themselves.

/** The face sliders a race face carries, as the human head names them. */
export const RACE_SLIDER_MORPHS = [
  'FS_Eyes_Spacing',
  'FS_Eyes_Size',
  'FS_Eyes_Tilt',
  'FS_Brows_Height',
  'FS_Chin_Softness',
];

/** Each human head's face part variants (woc_head_catalog.ts WOC_HEAD_TYPES slots), the
 *  `default` first: a race face built over that head carries one shape for every other. */
export const RACE_FEATURE_VARIANTS = {
  a: {
    nose: ['broad', 'aquiline'],
    mouth: ['full', 'smirk'],
    brows: ['slim', 'arched', 'relaxed', 'soft_arch', 'rounded'],
    ears: ['large', 'pointed'],
    eyes: ['almond', 'hooded'],
  },
  b: {
    nose: ['button', 'soft'],
    mouth: ['full', 'relaxed', 'cupids_bow', 'narrow', 'thin', 'rounded'],
    brows: ['soft', 'straight', 'relaxed', 'soft_arch', 'rounded'],
    ears: ['round', 'pointed'],
    eyes: ['almond', 'hooded'],
  },
};

/** The morph a race face carries for one variant of one slot (woc_head_catalog.ts reads the
 *  same name). */
export function raceFeatureMorph(slot, variant) {
  return `WR_${slot[0].toUpperCase()}${slot.slice(1)}_${variant}`;
}

/**
 * What the fit misreads on each sculpt, stated by hand (raceLandmarks `hints`), in the head
 * bone's space, metres. The fit carries the human head's mouth onto a race's face by the
 * skull's shape alone, so a race's own mouth can sit well off it: the orc man's jaw juts out
 * and took his carried mouth down onto it (and, standing further forward than his flat nose,
 * the nose tip's search too), and the orc and goblin women's mouths sit high on their faces.
 * The women's big eyes reach up where the human woman's brows are, so the carried brows land
 * on their eyelids (the orc man's carried brow sat on his upper eyelid too, under his heavy
 * brow ridge). Every face's mouth line (the crease between its lips, at its middle) and
 * the women's and the orc man's brow lines (`browY`, the brow's own height above the eye,
 * his the crest of his brow ridge), read off close
 * renders of the face with markers drawn at known heights, and the orc man's nose tip off his
 * sculpt's midline. Every face's lower lip edge too (`lipY`, by its lip piercing: where the
 * lip's paint ends, or the crease under a lip painted as skin), since a race's lower lip can be
 * twice the human's and the lip piercing hangs off that edge (lipOnEdge). A new face states its
 * own the same way. The orc woman's were read off her head at its sculpt's size and scaled
 * with it when her head was drawn 6% smaller about her head joint (the head bone's origin, so
 * a height here scales by the same 0.94).
 */
export const RACE_FACE_HINTS = {
  oa: { mouthY: 0.0475, tipY: 0.084, browY: 0.1139, lipY: 0.0365 },
  ob: { mouthY: 0.0536, browY: 0.1184, lipY: 0.0464 },
  ga: { mouthY: 0.04, lipY: 0.0328 },
  gb: { mouthY: 0.063, browY: 0.15, lipY: 0.0542 },
  na: { mouthY: 0.032, lipY: 0.0273 },
  nb: { mouthY: 0.047, browY: 0.147, lipY: 0.0391 },
};

/**
 * The human heads' own lower lip edges by their lip piercings (head bone space, metres),
 * stated as the race faces' are: the man's is his lips' lowest place there; the woman's lip
 * piece runs on down over her chin, so hers was read off a close render with markers (her lip
 * paint ends there). A race's lip piercing stands as far over or under its own lower lip edge
 * as the human's does over or under this one (lipOnEdge).
 */
export const HUMAN_LIP_EDGE_Y = { a: 0.0137, b: 0.0319 };

/**
 * How far a race face sits lower on its neck than its sculpt was seated (metres, down the head
 * bone's own up): the face, its fit and its piercings move down together AFTER its features
 * are read, so every shape and place is the one read off the sculpt as seated (the fit's
 * landmarks are carried from the human head by the skull's shape, so a face moved before
 * reading would read some of them elsewhere). RACE_FACE_HINTS stay in the sculpt's own seat.
 * The orc man's head sits 3 cm down into his shoulders, heavier and more bull-necked: set
 * against his sculpt's own seat bare and in his starting chest, he looked worse each
 * centimetre higher and better lower, 3 cm the best.
 */
export const RACE_FACE_DROP = { oa: 0.03 };

/** The ears folded under a helm or hood, and the neck drawn in under a collar
 *  (woc_head_catalog.ts reads the same names). */
export const RACE_EARS_FOLDED_MORPH = 'WR_Ears_folded';
export const RACE_NECK_TUCKED_MORPH = 'WR_Neck_tucked';

/**
 * The neck drawn in under a collar, in metres up the head bone and as fractions of the neck's
 * half depth: the neck's middle and depth are read off the band `ringLow` to `ringHigh` above
 * its lowest vertex; the back and sides draw `tuck` of the way in toward that middle, whole
 * below `full` above the cut and none above `none`, whole behind `back` of the half depth ahead
 * of the middle and none ahead of `front`. The two human heads, whose shipped files carry no
 * such shape, get the same one when their file is first prepared
 * (src/render/characters/woc_head_neck_tuck_core.ts WOC_HEAD_NECK_TUCK, pinned equal).
 */
export const RACE_NECK_TUCK = {
  ringLow: 0.01,
  ringHigh: 0.035,
  full: 0.03,
  none: 0.08,
  back: 0.1,
  front: 0.5,
  tuck: 0.3,
};

/**
 * A bust's neck off its vertices (the head bone's space, metres): how low it is cut, and its
 * middle and half its depth (front to back) off the band just above the cut (where it is a
 * whole ring; the cut itself slopes).
 */
export function raceNeckOf(verts) {
  let lowest = Infinity;
  for (const p of verts) lowest = Math.min(lowest, p[1]);
  const { ringLow, ringHigh } = RACE_NECK_TUCK;
  const ring = verts.filter((p) => p[1] > lowest + ringLow && p[1] < lowest + ringHigh);
  if (ring.length < 8) throw new Error(`the face's neck has ${ring.length} vertices above its cut`);
  let back = Infinity;
  let front = -Infinity;
  for (const p of ring) {
    back = Math.min(back, p[2]);
    front = Math.max(front, p[2]);
  }
  return { lowest, z: (back + front) / 2, depth: Math.max(0.01, (front - back) / 2) };
}

/**
 * One vertex's move under the neck tuck, or null where it stays: the neck rides the head
 * rigidly while a collar (a hood's cowl, a robe's back collar, a helm's neck guard) hugs the
 * body's, so its back and sides draw in toward its own middle (`mid` across), the most at its
 * cut and none by the jaw, nothing ahead of the middle by half the neck's depth (the throat
 * and the chin stay).
 */
export function raceNeckTuckMove(p, neck, mid) {
  const NT = RACE_NECK_TUCK;
  const k =
    ramp(p[1], neck.lowest + NT.none, neck.lowest + NT.full) *
    ramp(p[2] - neck.z, NT.front * neck.depth, NT.back * neck.depth);
  return k > 0 ? [-(p[0] - mid) * NT.tuck * k, 0, -(p[2] - neck.z) * NT.tuck * k] : null;
}

/** Every morph name a race face over human head `letter` carries, in file order. */
export function raceFaceMorphNames(letter) {
  const names = [...RACE_SLIDER_MORPHS];
  for (const [slot, ids] of Object.entries(RACE_FEATURE_VARIANTS[letter])) {
    for (const id of ids) names.push(raceFeatureMorph(slot, id));
  }
  names.push(RACE_EARS_FOLDED_MORPH, RACE_NECK_TUCKED_MORPH);
  return names;
}

// ---------------------------------------------------------------------------- small maths
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const centroid = (pts) => {
  const s = [0, 0, 0];
  for (const p of pts) {
    s[0] += p[0];
    s[1] += p[1];
    s[2] += p[2];
  }
  return scale(s, 1 / Math.max(1, pts.length));
};
/** 1 inside `inner`, 0 past `outer`, smooth (second order) between. */
function falloff(d, inner, outer) {
  if (d <= inner) return 1;
  if (d >= outer) return 0;
  const t = (d - inner) / (outer - inner);
  return 1 - t * t * t * (t * (t * 6 - 15) + 10);
}
/** 0 below `a`, 1 above `b`, smooth between (`a` may be above `b`: then it falls). */
function ramp(x, a, b) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

// ---------------------------------------------------------------------------- landmarks
/**
 * The human head's feature places, off its shipped core file's default pieces, in the head
 * bone's space. `pieceVertices(name)` gives a node's vertices there (or null).
 */
export function humanLandmarks(pieceVertices, letter) {
  const T = letter.toUpperCase();
  const need = (name) => {
    const v = pieceVertices(`WocHead_${T}_${name}`);
    if (!v || v.length === 0) throw new Error(`human head ${letter}: no ${name}`);
    return v;
  };
  const eyeA = centroid(need('eyes_default_L'));
  const eyeB = centroid(need('eyes_default_R'));
  const browA = centroid(need('brows_default_L'));
  const browB = centroid(need('brows_default_R'));
  const nose = need('nose_default');
  const tip = nose.reduce((best, p) => (p[2] > best[2] ? p : best), nose[0]);
  const top = Math.max(...nose.map((p) => p[1]));
  const bottom = Math.min(...nose.map((p) => p[1]));
  const root = centroid(nose.filter((p) => p[1] > top - 0.2 * (top - bottom)));
  const mouthV = need('mouth_default');
  const mouth = centroid(mouthV);
  const cornerA = mouthV.reduce((best, p) => (p[0] > best[0] ? p : best), mouthV[0]);
  const cornerB = mouthV.reduce((best, p) => (p[0] < best[0] ? p : best), mouthV[0]);
  const mid = (eyeA[0] + eyeB[0]) / 2;
  const base = need('base');
  const low = Math.min(...mouthV.map((p) => p[1]));
  const chinBand = base.filter(
    (p) => Math.abs(p[0] - mid) < 0.012 && p[1] < low - 0.008 && p[1] > low - 0.06,
  );
  const chin = chinBand.reduce((best, p) => (p[2] > best[2] ? p : best), chinBand[0] ?? mouth);
  const earA = centroid(need('ears_default_L'));
  const earB = centroid(need('ears_default_R'));
  return {
    mid,
    // measured as the race face's is (raceLandmarks), eye middle to eye middle
    spacing: len(sub(eyeA, eyeB)),
    eyeA,
    eyeB,
    browA,
    browB,
    tip,
    root,
    mouth,
    cornerA,
    cornerB,
    chin,
    earA,
    earB,
    // the nose's own places (how wide it is at a height: a nostril piercing sits a share of
    // the way out across it)
    noseVerts: nose,
    // the lower lip's edge by the lip piercing (stated: HUMAN_LIP_EDGE_Y)
    lipEdge: HUMAN_LIP_EDGE_Y[letter],
  };
}

/** The piercing sites of a human head (woc_head_catalog.ts WOC_PIERCING_SITES), each the
 *  middle of its piece; the ear sites name the human head's own ears' sides (`_l` the
 *  `ears_default_L` side). */
export const RACE_PIERCING_SITES = [
  'lobe_l',
  'lobe_r',
  'rim_l',
  'rim_r',
  'nostril',
  'septum',
  'brow',
  'lip',
];

/** The face part each piercing goes through: the race face's shapes of that slot move it. */
export const RACE_PIERCING_PARTS = {
  lobe_l: 'Ears',
  lobe_r: 'Ears',
  rim_l: 'Ears',
  rim_r: 'Ears',
  nostril: 'Nose',
  septum: 'Nose',
  brow: 'Brows',
  lip: 'Mouth',
};

/**
 * Where each human piercing goes through its part: the nearest place of what it pierces (its
 * own ear, the nose, the lips, the skin under the brow) to its piece's middle. The piece
 * stands off it by the move from there to its middle; a race's piercing keeps that move as
 * the face fit carries it, as the fit carries (and sizes) the piece itself
 * (woc_race_head_warp.ts). `pieceVertices` as humanLandmarks', `sites` the human pieces'
 * middles by site.
 */
export function humanPiercingAnchors(pieceVertices, letter, sites) {
  const T = letter.toUpperCase();
  const pierced = {
    lobe_l: 'ears_default_L',
    rim_l: 'ears_default_L',
    lobe_r: 'ears_default_R',
    rim_r: 'ears_default_R',
    nostril: 'nose_default',
    septum: 'nose_default',
    lip: 'mouth_default',
    brow: 'base',
  };
  const out = {};
  for (const site of RACE_PIERCING_SITES) {
    const v = pieceVertices(`WocHead_${T}_${pierced[site]}`);
    if (!v || v.length === 0) throw new Error(`human head ${letter}: no ${pierced[site]}`);
    const at = sites[site];
    out[site] = v.reduce((a, p) => (len(sub(p, at)) < len(sub(a, at)) ? p : a));
  }
  return out;
}

/**
 * A nostril piercing on the race's own nostril wing: as far out across the race's nose (at
 * its height, on its side) as the human's is across the human's, and as far up the race's nose
 * from its lowest place to its tip as the human's is up the human's (a nostril sits low, by the
 * nostril, on a ball nose too), so a wide orc or gnome nose carries it out to the wing where
 * the eye spacing alone would leave it on the nose's front. `site` is the human piece's
 * middle; `humanNose` and `raceNose` each nose's own places, `humanTip`/`raceTip` its tip and
 * `humanMid`/`raceMid` its face's middle across; `carried` where the eye spacing alone carries
 * the piece (its depth is kept: the build settles it on the race's nose after). The height
 * never leaves the race nose's own span (a stud under the human's nose sits at the race's
 * lowest place). With no human nose, a race nose too small to measure (or one with no rise
 * from its lowest place to its tip, a millimetre or less) the carried place stands; with no
 * width on the stud's side at its height, the carried place at the measured height. A goblin
 * man's long nose hangs to its tip, so his stud sits low on the front of that tip.
 */
export function nostrilOnWing({
  site,
  humanNose,
  humanTip,
  humanMid,
  raceNose,
  raceTip,
  raceMid,
  carried,
}) {
  if (!humanNose || humanNose.length === 0 || raceNose.length < 8) {
    return [carried[0], carried[1], carried[2]];
  }
  // how far a nose reaches out on one side within 3 mm of a height
  const halfAt = (pts, y, mid, side) => {
    let w = 0;
    for (const p of pts) {
      if (Math.abs(p[1] - y) > 0.003 || side * (p[0] - mid) <= 0) continue;
      w = Math.max(w, side * (p[0] - mid));
    }
    return w;
  };
  const lowest = (pts) => {
    let low = Number.POSITIVE_INFINITY;
    for (const p of pts) low = Math.min(low, p[1]);
    return low;
  };
  const humanLow = lowest(humanNose);
  const raceLow = lowest(raceNose);
  const upHuman = humanTip[1] - humanLow;
  const upRace = raceTip[1] - raceLow;
  const up = upHuman > 1e-3 ? Math.min(1, Math.max(0, (site[1] - humanLow) / upHuman)) : 0;
  const y = upHuman > 1e-3 && upRace > 1e-3 ? raceLow + up * upRace : carried[1];
  const side = Math.sign(site[0] - humanMid) || 1;
  const humanHalf = halfAt(humanNose, site[1], humanMid, side);
  const raceHalf = halfAt(raceNose, y, raceMid, side);
  if (humanHalf <= 0 || raceHalf <= 0) return [carried[0], y, carried[2]];
  const share = Math.min(1, (side * (site[0] - humanMid)) / humanHalf);
  return [raceMid + side * share * raceHalf, y, carried[2]];
}

/**
 * A lip piercing as far over or under the race's lower lip edge as the human's is over or
 * under the human's (the man's ring just over his lip's edge, the woman's bar hanging from
 * under hers), that distance grown with the face (`scale`, the faces' eye spacings), so a lower
 * lip twice the human's carries it down to its edge where the mouth line alone left it high on
 * the lip, its top in the mouth's crease. `site` is the human piece's middle, `humanEdge` and
 * `raceEdge` the two lower lip edges' heights (HUMAN_LIP_EDGE_Y, RACE_FACE_HINTS `lipY`),
 * `carried` where the mouth line alone carries it (its sideways place and depth are kept: the
 * build finds the face's front at the new height after). Without both edges stated the carried
 * place stands. A human piece standing more than 6 mm off the human's stated edge throws: the
 * human head changed and its edge wants measuring again.
 */
export function lipOnEdge({ site, humanEdge, raceEdge, scale: grow, carried }) {
  if (typeof humanEdge !== 'number' || typeof raceEdge !== 'number') {
    return [carried[0], carried[1], carried[2]];
  }
  const off = site[1] - humanEdge;
  if (Math.abs(off) > 0.006) {
    throw new Error(
      `the human lip piercing stands ${(off * 1000).toFixed(1)} mm off its stated lip edge: measure the edge again`,
    );
  }
  return [carried[0], raceEdge + off * grow, carried[2]];
}

/**
 * Where each piercing of the human head sits on a race's own face: the place its piece's
 * middle settles to (the head bone's space). Each goes through the race's OWN part, a place
 * that part's shapes move (RACE_PIERCING_PARTS), so it rides them: a rim's on the ear proper
 * (what its fold moves, standing out of the skull) at its outermost place up its length, a
 * lobe's at the ear's lowest place in its lower half, its thin flap counted (with `hit`: an
 * earlobe can hang below what the ear's shapes reach), a nostril's on the race's nostril
 * wing (nostrilOnWing), a lip's off the race's lower lip edge (lipOnEdge), and the septum's
 * and the brow's off the place of the race's nose and brow nearest where the human's sits off
 * the human's part (by the faces' eye spacings). The piece's middle then stands off that place
 * as the human's stands off its own part, the move carried by the face fit as the piece is
 * (`anchors`, humanPiercingAnchors'; `toRace`, the fit), drawn in until the face's nearest
 * place to it is its own part's by a clear half millimetre (the runtime carries it with the
 * shapes at that nearest place, read off quantized positions), and brought out to no more
 * than 1.5 mm behind the skin there (with `normals`, the face's own per vertex). `letter` is
 * the race face's human head, `human` humanLandmarks', `sites` the human pieces' middles by
 * site, `lm` raceLandmarks', `verts` the race face's vertices. `warn` hears of a piece that
 * had to be drawn all the way in, or could not be brought out.
 */
export function racePiercingSites({
  letter,
  human,
  sites,
  anchors,
  toRace,
  lm,
  verts,
  normals = null,
  hit = null,
  eyeTop = null,
  warn = () => {},
}) {
  const s = lm.spacing / human.spacing;
  // what each part's shapes move, per vertex (the most any variant of it does)
  const shapes = raceFaceMorphs(letter, verts, lm);
  const most = (pattern) => {
    const out = new Float32Array(verts.length);
    for (const { name, moves } of shapes) {
      if (!pattern.test(name)) continue;
      for (let i = 0; i < verts.length; i++) {
        const m = Math.hypot(moves[i * 3], moves[i * 3 + 1], moves[i * 3 + 2]);
        if (m > out[i]) out[i] = m;
      }
    }
    return out;
  };
  // half a millimetre: a place a part's shapes move by less is not that part's
  const MOVED = 5e-4;
  // how far behind its skin a piece's middle may sit (the human head's own rim rings: 1.2 mm)
  const INSIDE = 0.0015;
  const folded = most(new RegExp(`^${RACE_EARS_FOLDED_MORPH}$`));
  const moved = {};
  for (const part of new Set(Object.values(RACE_PIERCING_PARTS))) {
    const by = most(new RegExp(`^WR_${part}_(?!folded$)`));
    // an ear proper is also what its fold moves: what stands out of the skull past its root
    moved[part] =
      part === 'Ears' ? (i) => by[i] > MOVED && folded[i] > MOVED : (i) => by[i] > MOVED;
  }
  const nearest = (p, keep = () => true) => {
    let best = -1;
    let bestD = Number.POSITIVE_INFINITY;
    for (let i = 0; i < verts.length; i++) {
      if (!keep(i)) continue;
      const d = len(sub(verts[i], p));
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    if (best < 0) throw new Error('a race face part has no vertices');
    return best;
  };
  // a race ear proper's vertices on its side (what its shapes and its fold move: what stands
  // out of the skull past the ear's root), and how far along its root to tip each is
  const earPlaces = (ear) => {
    const axis = sub(ear.tip, ear.root);
    const L = Math.max(0.01, len(axis));
    const out = [];
    verts.forEach((p, i) => {
      if (!moved.Ears(i) || (Math.sign(p[0] - lm.mid) || 1) !== ear.side) return;
      out.push({ i, p, t: dot(sub(p, ear.root), axis) / (L * L) });
    });
    if (out.length < 4) throw new Error(`a race ear has ${out.length} vertices`);
    return out;
  };
  // an ear's lobe can hang below what its shapes and fold move (a gnome man's rounded lobe,
  // forward and down of his ear's root): with `hit`, the ear's places are the flap too, every
  // place by the ear standing out past its root where a ray straight in toward the skull
  // leaves the face within FLAP (the ear is a thin flap; a jowl or the neck as far out is
  // solid head, the ray crossing it). A lobe is its ear's lowest place in its lower half
  const FLAP = 0.015;
  const lobePlaces = (ear, places) => {
    if (!hit) return places;
    const axis = sub(ear.tip, ear.root);
    const L = Math.max(0.01, len(axis));
    const have = new Set(places.map((x) => x.i));
    const out = [...places];
    verts.forEach((p, i) => {
      if (have.has(i) || (Math.sign(p[0] - lm.mid) || 1) !== ear.side) return;
      if (ear.side * (p[0] - ear.root[0]) < 0 || p[1] > ear.root[1]) return;
      if (len(sub(p, ear.root)) > L + 0.3 * lm.spacing) return;
      const into = hit([p[0] - ear.side * 5e-4, p[1], p[2]], [-ear.side, 0, 0]);
      if (into === null || into > FLAP) return;
      out.push({ i, p, t: dot(sub(p, ear.root), axis) / (L * L) });
    });
    return out;
  };
  const lobeOf = (places) => {
    const low = places.filter((x) => x.t <= 0.45);
    return (low.length > 0 ? low : places).reduce((a, b) => (b.p[1] < a.p[1] ? b : a)).i;
  };
  const rimOf = (places, side) => {
    const up = places.filter((x) => x.t >= 0.35 && x.t <= 0.95);
    const pick = up.length > 0 ? up : places;
    return pick.reduce((a, b) => (side * b.p[0] > side * a.p[0] ? b : a)).i;
  };
  const A = earPlaces(lm.earA);
  const B = earPlaces(lm.earB);
  const lobesA = lobePlaces(lm.earA, A);
  const lobesB = lobePlaces(lm.earB, B);
  // a lobe's own part is its ear's flap as well as what the ear's shapes move
  const lobeSet = new Set([...lobesA, ...lobesB].map((x) => x.i));
  const ownOf = (site) =>
    site === 'lobe_l' || site === 'lobe_r'
      ? (i) => lobeSet.has(i)
      : moved[RACE_PIERCING_PARTS[site]];
  // where the human's piercing sits off the human's part, carried to the race's part
  const coarse = (site, humanAt, raceAt) => add(raceAt, scale(sub(sites[site], humanAt), s));
  const partNear = (site, at) => nearest(at, moved[RACE_PIERCING_PARTS[site]]);
  // the brow piercing sits by whichever human brow it is nearer, and on the brow: never lower
  // than BROW_CLEAR above the race's own eyeball on its side (a race's bigger eye reaches up
  // where a human's brow piercing sits; the human man's stands about that far above his eye)
  const BROW_CLEAR = 0.12 * lm.spacing;
  const nearA = len(sub(sites.brow, human.browA)) <= len(sub(sites.brow, human.browB));
  const browAt = coarse('brow', nearA ? human.browA : human.browB, nearA ? lm.browA : lm.browB);
  if (eyeTop) browAt[1] = Math.max(browAt[1], eyeTop(browAt[0]) + BROW_CLEAR);
  // a nostril piercing on the race's own nostril wing (nostrilOnWing), the race's nose proper
  // what its nose shapes move by half their most or more. The human's nose without
  // `noseVerts` (a made-up head): the carried place as it is
  const nostrilAt = () => {
    const carried = coarse('nostril', human.tip, lm.tip);
    if (!human.noseVerts) return carried;
    const noseMove = most(/^WR_Nose_/);
    let peak = 0;
    for (const m of noseMove) peak = Math.max(peak, m);
    // a face with no nose shapes has no nose proper to measure
    if (peak <= 0) return carried;
    return nostrilOnWing({
      site: sites.nostril,
      humanNose: human.noseVerts,
      humanTip: human.tip,
      humanMid: human.mid,
      raceNose: verts.filter((_, i) => noseMove[i] >= 0.5 * peak),
      raceTip: lm.tip,
      raceMid: lm.mid,
      carried,
    });
  };
  // a lip piercing off the race's lower lip edge as the human's is off the human's
  // (lipOnEdge), on the face's front at that height beside where the mouth line carries it
  // (never a place standing far out in front of it: a goblin's long nose hangs by his mouth)
  const lipAt = () => {
    const carried = coarse('lip', human.mouth, lm.mouth);
    if (typeof human.lipEdge !== 'number' || typeof lm.lipEdge !== 'number') return carried;
    const at = lipOnEdge({
      site: sites.lip,
      humanEdge: human.lipEdge,
      raceEdge: lm.lipEdge,
      scale: s,
      carried,
    });
    let front = null;
    for (const p of verts) {
      if (Math.abs(p[0] - at[0]) > 0.004 || Math.abs(p[1] - at[1]) > 0.002) continue;
      if (p[2] > carried[2] + 0.4 * lm.spacing) continue;
      if (!front || p[2] > front[2]) front = p;
    }
    return front ? [at[0], at[1], front[2]] : at;
  };
  const through = {
    lobe_l: lobeOf(lobesA),
    lobe_r: lobeOf(lobesB),
    rim_l: rimOf(A, lm.earA.side),
    rim_r: rimOf(B, lm.earB.side),
    nostril: partNear('nostril', nostrilAt()),
    septum: partNear('septum', coarse('septum', human.tip, lm.tip)),
    brow: partNear('brow', browAt),
    lip: partNear('lip', lipAt()),
  };
  // whether the face's nearest place to `p` is its own part's, ahead of any other's by a clear
  // half millimetre (so the rounding of the site and the packing of the positions keep it)
  const clearly = (p, own) => {
    let mine = Number.POSITIVE_INFINITY;
    let other = Number.POSITIVE_INFINITY;
    for (let i = 0; i < verts.length; i++) {
      const d = len(sub(verts[i], p));
      if (own(i)) mine = Math.min(mine, d);
      else other = Math.min(other, d);
    }
    return mine + MOVED < other;
  };
  const out = {};
  for (const site of RACE_PIERCING_SITES) {
    const at = verts[through[site]];
    const own = ownOf(site);
    // stood off its place as the human's stands off its own, that move carried by the fit as
    // the piece is; drawn in until its nearest place is clearly its own part's
    const off = sub(toRace(sites[site]), toRace(anchors[site]));
    let k = 1;
    let p = add(at, off);
    while (k > 0.05 && !clearly(p, own)) {
      k *= 0.7;
      p = add(at, scale(off, k));
    }
    if (k <= 0.05) {
      warn(`${site}: drawn all the way in to its part`);
      p = at;
    }
    // never sunk in the skin: the fit turns the human's stand-off with the human's skull, not
    // the race part's own surface, so a middle more than INSIDE behind the surface at its
    // nearest place (along that place's own normal) is brought back out to it. A ring through
    // an ear's rim or a septum hugs it from just inside, as the human head's own do
    if (normals) {
      const j = nearest(p);
      const deep = dot(sub(p, verts[j]), normals[j]);
      if (deep < -INSIDE) {
        const back = add(p, scale(normals[j], -INSIDE - deep));
        if (clearly(back, own)) p = back;
        else warn(`${site}: ${(-deep * 1000).toFixed(1)} mm inside its skin`);
      }
    }
    out[site] = p;
  }
  return out;
}

/**
 * The race face's own feature places. `verts` are the face's vertices in the head bone's
 * space, `plain` marks those on the untinted surface (eyes, teeth, tusks), `toRace` carries a
 * human place onto the race's face (its fit), `hit(origin, dir)` is the nearest hit on the
 * race's face along a ray, and `raceMiddle` the race skull's middle (the fit's). `hints`
 * states what the fit misreads on a sculpt (RACE_FACE_HINTS), in the head bone's space
 * (metres): `mouthY`, the height of its mouth's line (the carried human mouth can sit well
 * off a race's own), `tipY`, about where its nose tip is (where something else, an orc's
 * jutting jaw, stands further forward than the nose under the eyes), `browY`, the height
 * of its brows (a woman's big eyes reach where the human woman's brows are), and `lipY`, its
 * lower lip's edge by its lip piercing (returned as `lipEdge`, for lipOnEdge).
 */
export function raceLandmarks({ verts, plain, human, toRace, hit, raceMiddle, hints = {} }) {
  for (const [key, value] of Object.entries(hints)) {
    if (
      !['mouthY', 'tipY', 'browY', 'lipY'].includes(key) ||
      typeof value !== 'number' ||
      !Number.isFinite(value)
    )
      throw new Error(
        `race face hint ${key} = ${value}: only mouthY, tipY, browY and lipY, in metres`,
      );
  }
  const onSurface = (p) => {
    // the place carried by the fit, settled on the race's own surface along its line from the
    // skull's middle
    const d = sub(p, raceMiddle);
    const r = len(d);
    const t = hit(raceMiddle, scale(d, 1 / r));
    return t === null ? p : add(raceMiddle, scale(d, t / r));
  };
  const xs = verts.map((p) => p[0]).sort((a, b) => a - b);
  const mid = xs[Math.floor(xs.length / 2)];
  const settleEye = (human) => {
    const guess = onSurface(toRace(human));
    const near = [];
    verts.forEach((p, i) => {
      if (plain[i] && len(sub(p, guess)) < 0.026 && Math.abs(p[0] - mid) > 0.008) near.push(p);
    });
    return near.length >= 6 ? centroid(near) : guess;
  };
  const eyeA = settleEye(human.eyeA);
  const eyeB = settleEye(human.eyeB);
  const spacing = len(sub(eyeA, eyeB));
  const eyeY = (eyeA[1] + eyeB[1]) / 2;
  // the mouth and its corners where the fit carries the human's; with a stated mouth line,
  // the mouth is on it, as far forward as the lips by it on the midline (the most forward
  // place within 4 mm of it, never one standing far out in front of where the fit carried the
  // mouth: a goblin's long nose hangs in front of his mouth at its height), and the corners
  // are lifted (or dropped) as far, settled on the race's surface again
  const carried = onSurface(toRace(human.mouth));
  const stated = typeof hints.mouthY === 'number';
  const lift = stated ? hints.mouthY - carried[1] : 0;
  const atMouth = (p) => (stated ? onSurface(add(p, [0, lift, 0])) : p);
  let mouth = carried;
  if (stated) {
    let front = null;
    for (const p of verts) {
      if (Math.abs(p[0] - mid) > 0.12 * spacing || Math.abs(p[1] - hints.mouthY) > 0.004) continue;
      if (p[2] > carried[2] + 0.4 * spacing) continue;
      if (!front || p[2] > front[2]) front = p;
    }
    if (!front) throw new Error(`no face at the stated mouth line ${hints.mouthY}`);
    mouth = [front[0], hints.mouthY, front[2]];
  }
  const cornerA = atMouth(onSurface(toRace(human.cornerA)));
  const cornerB = atMouth(onSurface(toRace(human.cornerB)));
  const chin = onSurface(toRace(human.chin));
  // the brows where the fit carries the human's, or each on a stated brow line, as far
  // forward as the brow ridge there (the most forward place within 4 mm of it, beside it)
  const atBrow = (carriedBrow) => {
    if (typeof hints.browY !== 'number') return carriedBrow;
    let front = null;
    for (const p of verts) {
      if (Math.abs(p[0] - carriedBrow[0]) > 0.004 || Math.abs(p[1] - hints.browY) > 0.004) continue;
      if (!front || p[2] > front[2]) front = p;
    }
    if (!front) throw new Error(`no face at the stated brow line ${hints.browY}`);
    return [carriedBrow[0], hints.browY, front[2]];
  };
  const browA = atBrow(onSurface(toRace(human.browA)));
  const browB = atBrow(onSurface(toRace(human.browB)));
  // the nose tip: the most forward point on the midline between the mouth and the eyes, or
  // round a stated height
  const tipBand = (p) =>
    typeof hints.tipY === 'number'
      ? Math.abs(p[1] - hints.tipY) <= 0.15 * spacing
      : p[1] <= eyeY && p[1] >= mouth[1];
  let tip = null;
  for (const p of verts) {
    if (Math.abs(p[0] - mid) > 0.12 * spacing || !tipBand(p)) continue;
    if (!tip || p[2] > tip[2]) tip = p;
  }
  tip ??= onSurface(toRace(human.tip));
  const root = onSurface(toRace(human.root));
  // an ear: what of the face stands beyond where the fit puts the human ear, on that side.
  // Its tip leans out, up and back from the root (never forward or down: that is the cheek
  // and the jaw, which a small ear's search would otherwise reach first)
  const settleEar = (human) => {
    const at = onSurface(toRace(human));
    const side = Math.sign(at[0] - mid) || 1;
    let far = at;
    let reach = 0;
    for (const p of verts) {
      const out = side * (p[0] - at[0]);
      if (out < -0.003 || p[2] > at[2] + 0.01 || p[1] < at[1] - 0.02) continue;
      if (len(sub(p, at)) > 0.16) continue;
      const score = out + 0.8 * Math.max(0, p[1] - at[1]) + 0.5 * Math.max(0, at[2] - p[2]);
      if (score > reach) {
        reach = score;
        far = p;
      }
    }
    return { root: at, tip: far, side };
  };
  const earA = settleEar(human.earA);
  const earB = settleEar(human.earB);
  const neck = raceNeckOf(verts);
  return {
    mid,
    spacing,
    eyeA,
    eyeB,
    browA,
    browB,
    tip,
    root,
    mouth,
    cornerA,
    cornerB,
    chin,
    earA,
    earB,
    neck,
    // the lower lip's edge by the lip piercing, when the face states it
    lipEdge: typeof hints.lipY === 'number' ? hints.lipY : undefined,
  };
}

// ---------------------------------------------------------------------------- shapes
/**
 * Every morph of a race face over human head `letter`, as a move per vertex (the head bone's
 * space, xyz per vertex), in raceFaceMorphNames order. `verts` as raceLandmarks reads them.
 */
export function raceFaceMorphs(letter, verts, lm) {
  const S = lm.spacing;
  const n = verts.length;
  const out = new Map();
  const shape = (name, move) => {
    const d = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const m = move(verts[i]);
      if (!m) continue;
      d[i * 3] = m[0];
      d[i * 3 + 1] = m[1];
      d[i * 3 + 2] = m[2];
    }
    out.set(name, d);
  };
  const eyes = [lm.eyeA, lm.eyeB];
  const brows = [lm.browA, lm.browB];
  const sideOf = (p) => Math.sign(p[0] - lm.mid) || 1;
  // a weight round each eye, and the eye it belongs to
  const eyeWeight = (p, inner, outer) => {
    let best = null;
    for (const e of eyes) {
      const w = falloff(len(sub(p, e)), inner * S, outer * S);
      if (w > 0 && (!best || w > best.w)) best = { w, e };
    }
    return best;
  };
  // the brows leave the eyes be: nothing at or under the top of the eyeball on its side
  // moves with them (`lm.eyeTops`: the +x side's, then the other's; a goblin woman's brow
  // stands a few millimetres over her lashes)
  const browOffEye = (p) => {
    if (!lm.eyeTops) return 1;
    const top = lm.eyeTops[sideOf(p) > 0 ? 0 : 1];
    return ramp(p[1], top - 0.01 * S, top + 0.03 * S);
  };
  const browWeight = (p) => {
    let best = null;
    for (const b of brows) {
      const q = sub(p, b);
      const d = Math.hypot(q[0] / (0.55 * S), q[1] / (0.26 * S), q[2] / (0.4 * S));
      const w = falloff(d, 0.55, 1) * browOffEye(p);
      if (w > 0 && (!best || w > best.w)) best = { w, b };
    }
    return best;
  };
  // the nose: a capsule from its root to its tip
  const noseAxis = sub(lm.tip, lm.root);
  const noseLen = Math.max(0.01, len(noseAxis));
  const noseAt = (p) => {
    const t = Math.min(1.15, Math.max(-0.1, dot(sub(p, lm.root), noseAxis) / (noseLen * noseLen)));
    const d = len(sub(p, add(lm.root, scale(noseAxis, t))));
    return { t, w: falloff(d, 0.18 * S, 0.42 * S) * ramp(t, -0.1, 0.15) };
  };
  const mouthHalf = Math.max(0.2 * S, Math.abs(lm.cornerA[0] - lm.cornerB[0]) / 2);
  const mouthWeight = (p) => {
    const q = sub(p, lm.mouth);
    const d = Math.hypot(q[0] / (mouthHalf * 1.35), q[1] / (0.28 * S), q[2] / (0.45 * S));
    return falloff(d, 0.5, 1);
  };
  const earWeight = (p) => {
    let best = null;
    for (const ear of [lm.earA, lm.earB]) {
      if (sideOf(p) !== ear.side) continue;
      const axis = sub(ear.tip, ear.root);
      const L = Math.max(0.01, len(axis));
      const t = dot(sub(p, ear.root), axis) / (L * L);
      const d = len(sub(p, add(ear.root, scale(axis, Math.min(1, Math.max(0, t))))));
      const w = falloff(d, 0.35 * L + 0.1 * S, 0.65 * L + 0.25 * S) * ramp(t, -0.05, 0.25);
      if (w > 0 && (!best || w > best.w)) best = { w, ear, axis, L, t };
    }
    return best;
  };

  // the five sliders, as the human head's: eyes apart, bigger, tilted, brows up, jaw narrow
  shape('FS_Eyes_Spacing', (p) => {
    const at = eyeWeight(p, 0.3, 0.62);
    return at ? [sideOf(at.e) * 0.09 * S * at.w, 0, 0] : null;
  });
  shape('FS_Eyes_Size', (p) => {
    const at = eyeWeight(p, 0.22, 0.55);
    return at ? scale(sub(p, at.e), 0.26 * at.w) : null;
  });
  shape('FS_Eyes_Tilt', (p) => {
    const at = eyeWeight(p, 0.25, 0.55);
    if (!at) return null;
    const a = sideOf(at.e) * 0.26 * at.w;
    const q = sub(p, at.e);
    return [
      q[0] * Math.cos(a) - q[1] * Math.sin(a) - q[0],
      q[0] * Math.sin(a) + q[1] * Math.cos(a) - q[1],
      0,
    ];
  });
  shape('FS_Brows_Height', (p) => {
    const at = browWeight(p);
    return at ? [0, 0.13 * S * at.w, 0] : null;
  });
  const earZ = (lm.earA.root[2] + lm.earB.root[2]) / 2;
  shape('FS_Chin_Softness', (p) => {
    // the jaw below the mouth, ahead of the ears, drawn in toward the middle
    const w =
      ramp(p[1], lm.mouth[1] + 0.25 * S, lm.mouth[1] - 0.35 * S) *
      ramp(p[2], earZ - 0.1 * S, earZ + 0.45 * S);
    return w > 0 ? [-(p[0] - lm.mid) * 0.26 * w, 0.025 * S * w, -0.035 * S * w] : null;
  });

  // the part variants: each leans the race's own part the human variant's way
  const nose = (name, move) =>
    shape(name, (p) => {
      const at = noseAt(p);
      return at.w > 0 ? move(p, at) : null;
    });
  const mouth = (name, move) =>
    shape(name, (p) => {
      const w = mouthWeight(p);
      return w > 0 ? move(p, w) : null;
    });
  const brow = (name, move) =>
    shape(name, (p) => {
      const at = browWeight(p);
      return at ? move(p, at) : null;
    });
  const ear = (name, move) =>
    shape(name, (p) => {
      const at = earWeight(p);
      return at ? move(p, at) : null;
    });
  const eye = (name, move) =>
    shape(name, (p) => {
      const at = eyeWeight(p, 0.22, 0.5);
      return at ? move(p, at) : null;
    });
  const V = RACE_FEATURE_VARIANTS[letter];
  const M = raceFeatureMorph;
  for (const id of V.nose) {
    if (id === 'broad')
      nose(M('nose', id), (p, { w }) => [(p[0] - lm.mid) * 0.62 * w, -0.01 * S * w, -0.04 * S * w]);
    if (id === 'aquiline')
      nose(M('nose', id), (_p, { w, t }) => {
        const hump = falloff(Math.abs(t - 0.45), 0.08, 0.4);
        const end = ramp(t, 0.6, 1);
        return [0, -0.09 * S * end * w, 0.12 * S * hump * w];
      });
    if (id === 'button')
      nose(M('nose', id), (p, { w, t }) => {
        // a smaller, slightly upturned tip: the lower nose shrunk toward its own middle and
        // lifted. A shrink and a lift turn no surface, so the shading (the morph carries no
        // normals) stays true where a fold back toward the bridge darkened the underside
        const k = ramp(t, 0.3, 0.75) * w;
        const middle = add(lm.root, scale(noseAxis, 0.72));
        return add(scale(sub(p, middle), -0.24 * k), [0, 0.035 * S * k, 0]);
      });
    if (id === 'soft')
      nose(M('nose', id), (p, { w, t }) => [
        (p[0] - lm.mid) * 0.3 * w,
        -0.03 * S * w,
        -0.05 * S * ramp(t, 0.5, 1) * w,
      ]);
  }
  for (const id of V.mouth) {
    if (id === 'full')
      mouth(M('mouth', id), (p, w) => [0, (p[1] - lm.mouth[1]) * 0.42 * w, 0.07 * S * w]);
    if (id === 'smirk')
      shape(M('mouth', id), (p) => {
        const c = lm.cornerA[0] > lm.cornerB[0] ? lm.cornerA : lm.cornerB;
        const w = falloff(len(sub(p, c)), 0.12 * S, 0.42 * S) * mouthWeight(p);
        return w > 0 ? [0.04 * S * w, 0.1 * S * w, 0.01 * S * w] : null;
      });
    if (id === 'relaxed')
      mouth(M('mouth', id), (p, w) => {
        const side = Math.min(1, Math.abs(p[0] - lm.mid) / mouthHalf);
        return [0, -0.085 * S * side * side * w, 0];
      });
    if (id === 'cupids_bow')
      mouth(M('mouth', id), (p, w) => {
        const upper = ramp(p[1], lm.mouth[1], lm.mouth[1] + 0.1 * S);
        const centre = 1 - Math.min(1, Math.abs(p[0] - lm.mid) / (0.6 * mouthHalf));
        return [0, 0.065 * S * upper * centre * w, 0.03 * S * upper * w];
      });
    if (id === 'narrow')
      mouth(M('mouth', id), (p, w) => [-(p[0] - lm.mid) * 0.26 * w, 0, 0.01 * S * w]);
    if (id === 'thin')
      mouth(M('mouth', id), (p, w) => [0, -(p[1] - lm.mouth[1]) * 0.42 * w, -0.045 * S * w]);
    if (id === 'rounded')
      mouth(M('mouth', id), (p, w) => [
        -(p[0] - lm.mid) * 0.12 * w,
        (p[1] - lm.mouth[1]) * 0.3 * w,
        0.05 * S * w,
      ]);
  }
  for (const id of V.brows) {
    const outer = (p, b) => ramp(sideOf(b) * (p[0] - b[0]), -0.2 * S, 0.35 * S);
    if (id === 'slim') brow(M('brows', id), (_p, { w }) => [0, 0.025 * S * w, -0.055 * S * w]);
    if (id === 'arched')
      brow(M('brows', id), (p, { w, b }) => {
        const arch = falloff(Math.abs(sideOf(b) * (p[0] - b[0]) - 0.12 * S), 0.05 * S, 0.4 * S);
        return [0, 0.14 * S * arch * w, 0];
      });
    if (id === 'relaxed') brow(M('brows', id), (_p, { w }) => [0, -0.08 * S * w, 0.015 * S * w]);
    if (id === 'soft_arch')
      brow(M('brows', id), (p, { w, b }) => {
        const arch = falloff(Math.abs(sideOf(b) * (p[0] - b[0])), 0.1 * S, 0.5 * S);
        return [0, 0.08 * S * arch * w, 0];
      });
    if (id === 'rounded') brow(M('brows', id), (_p, { w }) => [0, 0.08 * S * w, 0.035 * S * w]);
    if (id === 'soft') brow(M('brows', id), (_p, { w }) => [0, -0.04 * S * w, -0.04 * S * w]);
    if (id === 'straight')
      brow(M('brows', id), (p, { w, b }) => [0, -0.09 * S * outer(p, b) * w, 0]);
  }
  for (const id of V.ears) {
    if (id === 'large') ear(M('ears', id), (p, { w, ear: e }) => scale(sub(p, e.root), 0.38 * w));
    if (id === 'pointed')
      ear(M('ears', id), (_p, { w, axis, L, t }) => {
        const dir = scale(axis, 1 / L);
        const along = Math.max(0, t) * Math.max(0, t);
        return add(scale(dir, 0.3 * L * along * w), [0, 0.1 * L * along * w, 0]);
      });
    if (id === 'round')
      ear(M('ears', id), (_p, { w, axis, L, t }) => {
        const dir = scale(axis, 1 / L);
        const along = Math.max(0, t) * Math.max(0, t);
        return add(scale(dir, -0.3 * L * along * w), [0, -0.05 * L * along * w, 0]);
      });
  }
  // the ears folded under a helm or hood: each drawn toward its root and in against the head,
  // the tip most and the root not at all, so even a goblin's long ear ends inside the headgear
  // the face fit stretched over the skull (whatever of it sinks into the head is hidden
  // there); nothing at or inward of the root's side plane moves
  ear(RACE_EARS_FOLDED_MORPH, (p, { w, ear: e, L, t }) => {
    const out = ramp(e.side * (p[0] - e.root[0]), 0, 0.15 * S);
    const k = w * out * Math.min(1, Math.max(0, t));
    if (k <= 0) return null;
    return add(scale(sub(e.root, p), 0.6 * k), [-e.side * 0.25 * L * k, -0.1 * L * k, 0]);
  });
  // the bust's neck tucked under a collar (raceNeckTuckMove)
  shape(RACE_NECK_TUCKED_MORPH, (p) => raceNeckTuckMove(p, lm.neck, lm.mid));
  for (const id of V.eyes) {
    if (id === 'almond')
      eye(M('eyes', id), (p, { w, e }) => {
        const q = sub(p, e);
        const lift = ramp(sideOf(e) * q[0], -0.1 * S, 0.25 * S);
        return [0, -q[1] * 0.34 * w + 0.05 * S * lift * w, 0];
      });
    if (id === 'hooded')
      eye(M('eyes', id), (p, { w, e }) => {
        const above = ramp(p[1], e[1] - 0.02 * S, e[1] + 0.2 * S);
        return [0, -0.1 * S * above * w, 0.015 * S * above * w];
      });
  }
  const names = raceFaceMorphNames(letter);
  for (const name of names)
    if (!out.has(name)) throw new Error(`race face shape ${name}: not built`);
  return names.map((name) => ({ name, moves: out.get(name) }));
}

// ---------------------------------------------------------------------------- eyes
/** sRGB 0..255 to hue (degrees), saturation and value (0..1). */
function hsv(r, g, b) {
  const mx = Math.max(r, g, b) / 255;
  const mn = Math.min(r, g, b) / 255;
  const d = mx - mn;
  let h = 0;
  if (d > 1e-6) {
    if (mx === r / 255) h = (((g - b) / 255 / d) % 6) * 60;
    else if (mx === g / 255) h = ((b - r) / 255 / d + 2) * 60;
    else h = ((r - g) / 255 / d + 4) * 60;
  }
  return [(h + 360) % 360, mx > 1e-6 ? d / mx : 0, mx];
}
const toLinear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toSrgb = (c) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);

/**
 * Which triangles round the eyes are eyeball: their middle within the eye's reach and off the
 * nose bridge, and no sample of the paint in them like the face's skin (near its hue, its
 * saturation and its brightness together: an orc's amber iris shares his skin's hue band, a
 * goblin's yellow eye its hue, but neither its saturation nor its brightness). `tri(i)` gives
 * a triangle's three places (head bone space) and three UVs, `sample(u, v)` the paint's sRGB
 * there; `skin` is the face's measured skin (linear). Returns the picked triangle indices and
 * the paint samples read off them (eyeReference reads those).
 */
export function eyeTriangles({ count, tri, sample, skin, lm }) {
  const [skinHue, skinSat, skinVal] = hsv(...skin.map((c) => Math.round(toSrgb(c) * 255)));
  const skinLike = (h, s, v) => {
    const dh = Math.min(Math.abs(h - skinHue), 360 - Math.abs(h - skinHue));
    return dh < 22 && Math.abs(s - skinSat) < 0.22 && Math.abs(v - skinVal) < 0.35 && v > 0.1;
  };
  const reach = 0.36 * lm.spacing;
  const picked = [];
  const samples = [];
  const at = [
    [1 / 3, 1 / 3],
    [0.7, 0.15],
    [0.15, 0.7],
    [0.15, 0.15],
    [0.5, 0.4],
    [0.4, 0.5],
    [0.5, 0.1],
  ];
  for (let t = 0; t < count; t++) {
    const { p, uv } = tri(t);
    const mid = centroid(p);
    if (Math.min(len(sub(mid, lm.eyeA)), len(sub(mid, lm.eyeB))) > reach) continue;
    if (Math.abs(mid[0] - lm.mid) < 0.2 * lm.spacing) continue;
    const seen = [];
    let clean = true;
    for (const [a, b] of at) {
      const u = uv[0][0] * (1 - a - b) + uv[1][0] * a + uv[2][0] * b;
      const v = uv[0][1] * (1 - a - b) + uv[1][1] * a + uv[2][1] * b;
      const rgb = sample(u, v);
      const [h, sat, val] = hsv(...rgb);
      if (skinLike(h, sat, val)) {
        clean = false;
        break;
      }
      seen.push({ rgb, s: sat });
    }
    if (!clean) continue;
    picked.push(t);
    samples.push(...seen);
  }
  return { triangles: picked, samples };
}

/**
 * The eye material's reference (linear) off the eyeballs' paint samples: the median of their
 * palest half, its saturation held at most 0.18 (sRGB), so the eye layer's iris test takes the
 * coloured part of the eye and leaves the white and the pupil, even on an eye painted all one
 * colour (the layer reads only the reference's saturation).
 */
export function eyeReference(samples) {
  const pale = [...samples].sort((a, b) => a.s - b.s);
  const half = pale.slice(0, Math.max(1, Math.floor(pale.length / 2)));
  const median = (k) => {
    const vs = half.map((x) => x.rgb[k]).sort((a, b) => a - b);
    return vs[Math.floor(vs.length / 2)] ?? 230;
  };
  let ref = [median(0), median(1), median(2)].map((c) => c / 255);
  const [, s0] = hsv(...ref.map((c) => c * 255));
  if (s0 > 0.18) {
    // toward its own grey until its saturation is 0.18
    const grey = (ref[0] + ref[1] + ref[2]) / 3;
    const k = 0.18 / s0;
    ref = ref.map((c) => grey + (c - grey) * k);
  }
  return ref.map((c) => +toLinear(Math.max(0, c)).toFixed(4));
}
