// Which texels of a race body's one map are SKIN: the arithmetic (woc_race_body.ts builds
// the texture from it). Three-free and DOM-free, so a Vitest reads the answers the renderer
// draws.
//
// A race body ships as two surfaces over one map: its skin faces, which take the skin tone,
// and its clothes, which never do. Drawn as two meshes that was two draws a character (and
// two more in the shadow pass), where the shared body it replaces is one. They are folded
// into ONE mesh on one material instead, and what the two materials used to say is said by
// a small mask over the map's own uv space: 255 where a skin face draws, 0 everywhere
// else. The skin layer weighs its transfer by the mask (woc_head_tint.ts, the `body`
// surface), so the clothes of a body keep their paint whatever their hue, exactly as they
// did on a material of their own.
//
// The mask covers every texel a skin face touches and one mask pixel beyond (a mask pixel
// is a few of the map's texels): a skin texel is never left out at a cuff, and a cloth
// texel inside that margin only takes the tone if its hue is skin's already (the layer's
// own band still applies).
//
// Built once per body file, inside the file's prepare: about a millisecond for a shipped
// body (its few thousand skin triangles, each over its own small box of the mask).

/** The mask's side in pixels: a quarter of the map's texels on a 1024 map. */
export const WOC_SKIN_MASK_SIZE = 512;
/** How far past a skin triangle's edge the mask reaches, in mask pixels. */
export const WOC_SKIN_MASK_MARGIN = 1;

/** The squared distance from point p to segment ab, all in pixels. */
function segmentDistanceSq(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const length = dx * dx + dy * dy;
  const t = length > 0 ? Math.min(1, Math.max(0, ((px - ax) * dx + (py - ay) * dy) / length)) : 0;
  const cx = ax + dx * t - px;
  const cy = ay + dy * t - py;
  return cx * cx + cy * cy;
}

/**
 * The skin mask of a set of triangles in uv space: `size` by `size` bytes, row 0 at v = 0
 * (the way the map itself is sampled), 255 in every pixel whose centre lies inside a
 * triangle or within `margin` pixels plus half a pixel's diagonal of one (so no pixel a
 * triangle touches is left out), 0 elsewhere. `uv` is two numbers a vertex; `index` the
 * triangle list (null: every three vertices). A uv outside 0..1 is clamped to the map's
 * edge, where a mask sampled with clamping reads it.
 */
export function wocSkinMask(
  uv: ArrayLike<number>,
  index: ArrayLike<number> | null,
  size = WOC_SKIN_MASK_SIZE,
  margin = WOC_SKIN_MASK_MARGIN,
): Uint8Array {
  const mask = new Uint8Array(size * size);
  const corners = index ? index.length : uv.length / 2;
  const reach = margin + Math.SQRT1_2;
  const reachSq = reach * reach;
  for (let t = 0; t + 2 < corners; t += 3) {
    const ia = (index ? index[t] : t) * 2;
    const ib = (index ? index[t + 1] : t + 1) * 2;
    const ic = (index ? index[t + 2] : t + 2) * 2;
    const ax = uv[ia] * size;
    const ay = uv[ia + 1] * size;
    const bx = uv[ib] * size;
    const by = uv[ib + 1] * size;
    const cx = uv[ic] * size;
    const cy = uv[ic + 1] * size;
    if (
      !Number.isFinite(ax + ay + bx + by + cx + cy) ||
      Math.max(ax, bx, cx) < -reach ||
      Math.max(ay, by, cy) < -reach ||
      Math.min(ax, bx, cx) > size + reach ||
      Math.min(ay, by, cy) > size + reach
    ) {
      continue;
    }
    const x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx) - reach));
    const x1 = Math.min(size - 1, Math.ceil(Math.max(ax, bx, cx) + reach));
    const y0 = Math.max(0, Math.floor(Math.min(ay, by, cy) - reach));
    const y1 = Math.min(size - 1, Math.ceil(Math.max(ay, by, cy) + reach));
    // twice the signed area: its sign orients the three edge tests
    const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
    for (let y = y0; y <= y1; y++) {
      const py = y + 0.5;
      const row = y * size;
      for (let x = x0; x <= x1; x++) {
        if (mask[row + x] !== 0) continue;
        const px = x + 0.5;
        const e0 = (bx - ax) * (py - ay) - (by - ay) * (px - ax);
        const e1 = (cx - bx) * (py - by) - (cy - by) * (px - bx);
        const e2 = (ax - cx) * (py - cy) - (ay - cy) * (px - cx);
        const inside =
          area !== 0 && (area > 0 ? e0 >= 0 && e1 >= 0 && e2 >= 0 : e0 <= 0 && e1 <= 0 && e2 <= 0);
        if (
          inside ||
          segmentDistanceSq(px, py, ax, ay, bx, by) <= reachSq ||
          segmentDistanceSq(px, py, bx, by, cx, cy) <= reachSq ||
          segmentDistanceSq(px, py, cx, cy, ax, ay) <= reachSq
        ) {
          mask[row + x] = 255;
        }
      }
    }
  }
  return mask;
}

/** How much of a mask is skin, 0..1 (a body with no skin faces reads 0, an all-skin one
 *  close to its uv fill): what a build logs, and what a test holds a shipped body to. */
export function wocSkinMaskCoverage(mask: ArrayLike<number>): number {
  let set = 0;
  for (let i = 0; i < mask.length; i++) if (mask[i] !== 0) set++;
  return mask.length > 0 ? set / mask.length : 0;
}
