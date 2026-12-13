// The map and minimap mark for a school of fish: a fish on a water disc, tinted
// by the school's prized catch so the two surfaces and the school in the water
// agree on what swims there. Vector, so it needs no painted master. The tints
// are data colors (they name a fish), never theme chrome, and they are never the
// only cue: the tooltip names the catch, and a locked school wears a bar.

import { fishTintHex } from '../render/fish_tint_core';

export function drawFishSchoolMarker(
  ctx: CanvasRenderingContext2D,
  mx: number,
  my: number,
  size: number,
  school: { prizedItemId?: string; rich?: boolean; ready: boolean; locked: boolean },
  outline: string,
): void {
  const r = size / 2;
  const x = Math.round(mx);
  const y = Math.round(my);
  const usable = school.ready && !school.locked;
  // A rich pool (a School) wears a second ring.
  if (school.rich) {
    ctx.beginPath();
    ctx.arc(x, y, r + 2.5, 0, Math.PI * 2);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = outline;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, y, r + 2, 0, Math.PI * 2);
    ctx.strokeStyle = usable ? '#ffd34d' : '#9ba1a2';
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = school.ready ? '#12415f' : '#3a4147';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = usable ? '#f5dfad' : outline;
  ctx.stroke();
  ctx.fillStyle = school.ready ? fishTintHex(school.prizedItemId ?? '') : '#9ba1a2';
  ctx.beginPath();
  ctx.moveTo(x + r * 0.68, y);
  ctx.lineTo(x + r * 0.22, y - r * 0.4);
  ctx.lineTo(x - r * 0.22, y - r * 0.3);
  ctx.lineTo(x - r * 0.7, y - r * 0.44);
  ctx.lineTo(x - r * 0.5, y);
  ctx.lineTo(x - r * 0.7, y + r * 0.44);
  ctx.lineTo(x - r * 0.22, y + r * 0.3);
  ctx.lineTo(x + r * 0.22, y + r * 0.4);
  ctx.closePath();
  ctx.fill();
  if (school.locked) {
    ctx.beginPath();
    ctx.moveTo(x - r * 0.65, y + r * 0.65);
    ctx.lineTo(x + r * 0.65, y - r * 0.65);
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#e56d45';
    ctx.stroke();
  }
}
