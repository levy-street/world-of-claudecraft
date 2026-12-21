function bandBounds(positions, axis, minY, maxY) {
  let min = Infinity;
  let max = -Infinity;
  for (const array of positions) {
    for (let i = 0; i < array.length; i += 3) {
      if (array[i + 1] < minY || array[i + 1] > maxY) continue;
      min = Math.min(min, array[i + axis]);
      max = Math.max(max, array[i + axis]);
    }
  }
  return { min, max };
}

export function validateSkinPose(positions) {
  const y = bandBounds(positions, 1, -Infinity, Infinity);
  const height = y.max - y.min;
  if (!Number.isFinite(height) || height <= 0) throw new Error('Meshy mesh has no upright body');
  const band = (axis, from, to) =>
    bandBounds(positions, axis, y.min + from * height, y.min + to * height);

  // Both arms should reach well beyond the waist, with the widest points
  // near shoulder height rather than down at the sides (A-pose).
  const axes = [0, 2].filter((axis) => {
    const waist = band(axis, 0.25, 0.45);
    const shoulders = band(axis, 0.48, 0.76);
    const below = band(axis, 0.18, 0.45);
    return (
      Number.isFinite(waist.min) &&
      waist.min - shoulders.min >= 0.14 * height &&
      shoulders.max - waist.max >= 0.14 * height &&
      below.min - shoulders.min >= 0.08 * height &&
      shoulders.max - below.max >= 0.08 * height
    );
  });
  if (axes.length !== 1) {
    throw new Error('Meshy mesh must be an upright T-pose with both arms extended horizontally');
  }

  // Feet extend forward relative to the lower legs. Refuse ambiguous facing
  // rather than attaching the reference rig backwards.
  const depth = axes[0] === 0 ? 2 : 0;
  const feet = band(depth, 0, 0.09);
  const legs = band(depth, 0.1, 0.23);
  const forward = feet.max - legs.max;
  const backward = legs.min - feet.min;
  if (
    !Number.isFinite(forward - backward) ||
    Math.max(forward, backward) < 0.015 * height ||
    Math.abs(forward - backward) < 0.015 * height
  ) {
    throw new Error('Cannot determine Meshy mesh facing; expected a cardinal, feet-forward stance');
  }
  if (depth === 0) return forward > backward ? '+X' : '-X';
  return forward > backward ? '+Z' : '-Z';
}
