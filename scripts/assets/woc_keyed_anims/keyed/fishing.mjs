// Fishing (Woc_Fish_Cast, Woc_Fish_Wait), hand-keyed per fit: the rod held in
// the right hand, anatomical keys with the rod aimed by `blade` at each key.
//
// Cast (one-shot): from the stance the rod comes back over the right shoulder
// as the chest turns away and the weight sits on the rear foot, holds a beat
// with the tip behind the head, then snaps forward over the shoulder, the chest
// following through, and settles low over the water into the wait pose.
// Wait (loop): the rod held out over the water at hip height, tip a little up,
// the off hand resting in front by the reel, the head watching the float. Only
// breathing and a slow lift and settle of the tip move. Both clips ship in their
// own library per fit, outside the entry files (catalog.mjs FISHING_CLIPS).
// Both hands hold the rod: the right at the reel seat (the socket the rod hangs
// from), the left on the butt just below it, placed on the rod at every key and
// held there between keys by the two-hand grip (grip.mjs).
// Feet never change between keys, so planted contact is exact.

const R = (at, elbow) => ({ at, elbow });

/** How far down the rod from the right hand the left hand holds it (rig units). */
const BUTT_GRIP = 0.11;

/** The pose with the left hand put on the rod butt, below the right hand. */
function twoHanded(pose, elbow = [0.25, -0.7, -0.6]) {
  const [hx, hy, hz] = pose.reach.r.at;
  const [dx, dy, dz] = pose.blade.r;
  const len = Math.hypot(dx, dy, dz);
  const at = [
    hx - (dx / len) * BUTT_GRIP,
    hy - (dy / len) * BUTT_GRIP,
    hz - (dz / len) * BUTT_GRIP,
  ];
  const { forearm, wrist, ...rest } = pose;
  return {
    ...rest,
    reach: { ...pose.reach, l: R(at, elbow) },
    forearm: { ...forearm, l: 40 },
    wrist: { ...wrist, l: [0, 0] },
  };
}

const STANCE = {
  male: {
    foot: {
      l: { pos: [0.11, 0, 0.04], yaw: 8, knee: 5 },
      r: { pos: [-0.1, 0, -0.1], yaw: 18, knee: 7 },
    },
    pelvis: [0, 0.585, -0.02],
  },
  female: {
    foot: {
      l: { pos: [0.1, 0, 0.03], yaw: 6, knee: 4 },
      r: { pos: [-0.075, 0, -0.085], yaw: 20, knee: 8 },
    },
    pelvis: [-0.002, 0.578, -0.01],
  },
};

/** The rod held out over the water: the pose the cast lands in and the wait loops. */
function holdPose(fit, lift = 0) {
  return twoHanded(oneHand(fit, lift));
}

function oneHand(fit, lift) {
  const s = fit === 'female' ? 0.9 : 1;
  const [px, py, pz] = STANCE[fit].pelvis;
  return {
    pelvis: { pos: [px, py - 0.004 + lift * 0.002, pz], rot: [3, -6, 0] },
    // Turned a little toward the rod, so the left hand reaches its butt.
    spine: [4, -5, 0],
    chest: [5, -9, 0],
    neck: [6, 4, 0],
    head: [9, 6, 0],
    clav: { l: [1, 3], r: [1 + lift, 3] },
    reach: {
      r: R([fit === 'female' ? -0.081 : -0.06, 0.62 + lift * 0.02, 0.21 * s], [-0.6, -0.3, -0.8]),
      l: R([0.02 * s, 0.6, 0.17 * s], [0.6, -0.3, -0.8]),
    },
    forearm: { l: 70 },
    wrist: { l: [10, 0] },
    blade: { r: [-0.18, 0.42 + lift * 0.08, 0.89] },
  };
}

function cast(fit) {
  const s = fit === 'female' ? 0.9 : 1;
  // Her shoulder sits lower: the raised hand comes down with it.
  const up = fit === 'female' ? 0.06 : 0;
  const [px, py, pz] = STANCE[fit].pelvis;
  const duration = 1.3;
  const hold = holdPose(fit);
  // Wound up: the rod back over the right shoulder, chest turned away.
  const back = twoHanded(
    {
      pelvis: { pos: [px - 0.012, py - 0.01, pz - 0.02], rot: [-2, -14, 0] },
      spine: [-3, -8, 0],
      chest: [-5, -12, 0],
      neck: [0, 8, 0],
      head: [2, 10, 0],
      clav: { l: [0, 2], r: [10, -6] },
      reach: {
        r: R([-0.2 * s, 0.92 - up, 0.02 * s], [-0.7, 0.5, -0.4]),
        l: R([0.1 * s, 0.62, 0.12 * s], [0.6, -0.3, -0.8]),
      },
      forearm: { l: 60 },
      wrist: { l: [10, 0] },
      blade: { r: [-0.15, 0.62, -0.77] },
    },
    [0.3, -0.6, -0.7],
  );
  // The tip at its furthest behind the head, a beat before the throw.
  const cocked = twoHanded(
    {
      ...back,
      pelvis: { pos: [px - 0.015, py - 0.012, pz - 0.025], rot: [-3, -16, 0] },
      chest: [-7, -14, 0],
      reach: {
        r: R([-0.19 * s, 0.96 - up, -0.01 * s], [-0.7, 0.55, -0.4]),
        l: back.reach.l,
      },
      blade: { r: [-0.1, 0.45, -0.89] },
    },
    [0.3, -0.6, -0.7],
  );
  // The throw: over the shoulder and out, chest driving forward.
  const release = twoHanded({
    pelvis: { pos: [px + 0.006, py - 0.006, pz + 0.012], rot: [6, 2, 0] },
    spine: [8, -2, 0],
    chest: [11, -5, 0],
    neck: [2, -4, 0],
    head: [4, -5, 0],
    clav: { l: [1, 3], r: [6, 4] },
    reach: {
      r: R([-0.1 * s, 0.84 - up, 0.27 * s], [-0.6, -0.1, -0.8]),
      l: R([0.04 * s, 0.6, 0.16 * s], [0.6, -0.3, -0.8]),
    },
    forearm: { l: 70 },
    wrist: { l: [10, 0] },
    blade: { r: [-0.12, 0.78, 0.61] },
  });
  return {
    duration,
    loop: false,
    family: 'cast',
    keys: [
      { t: 0, foot: STANCE[fit].foot },
      { t: 0, ...hold },
      { t: 0.32, ease: 0.6, ...back },
      { t: 0.5, ease: 0.5, ...cocked },
      { t: 0.74, ease: -1, ...release },
      { t: 1.0, ease: 0.6, ...holdPose(fit, -0.5) },
      { t: duration, ...hold },
    ],
    lag: { arm: 0.04, head: 0.06, neck: 0.04 },
    grip: { hand: 'l' },
  };
}

function wait(fit) {
  const duration = 3.2;
  return {
    duration,
    loop: true,
    family: 'cast',
    keys: [
      { t: 0, foot: STANCE[fit].foot },
      { t: 0, ...holdPose(fit) },
      { t: 1.4, ease: 0.6, ...holdPose(fit, 1) },
      { t: duration, ...holdPose(fit) },
    ],
    bladeSteady: 3,
    lag: { arm: 0.12, head: 0.1, clav: 0.06 },
    grip: { hand: 'l' },
  };
}

export const fishCast = { clip: cast };
export const fishWait = { clip: wait };
