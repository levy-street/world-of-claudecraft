import { ECHO_ID } from '../sim/voidsong';

export interface HealBloom {
  at: number;
  echo: boolean;
}

// One entry per visible recipient. A generic bloom cannot hide a subsequent
// Echo, but the Echo suppresses both kinds of duplicate for the next 110 ms.
export function admitHealBloom(
  recent: Map<number, HealBloom>,
  targetId: number,
  abilityId: string | undefined,
  now: number,
): boolean {
  const echo = abilityId === ECHO_ID;
  const last = recent.get(targetId);
  if (!last) {
    recent.set(targetId, { at: now, echo });
    return true;
  }
  if (now - last.at < 110 && (!echo || last.echo)) return false;
  last.at = now;
  last.echo = echo;
  return true;
}

// The rune blooms inside a violet wave. These are transient player marks,
// with no connection to the radius the server uses to choose a recipient.
export const GRACE_RUNE = { radius: 1.32, color: 0xffbb49, duration: 1.14 } as const;
export const GRACE_WAVE = {
  radius: 1.64,
  color: 0xac52ff,
  duration: 1.34,
  intensity: 2.6,
  lift: 0.08,
} as const;
export const GRACE_SPARKS = 14;

type GraceParticle = (
  sprite: 'star' | 'flash' | 'ring',
  color: number,
  size: number,
  life: number,
  x: number,
  y: number,
  z: number,
  vx: number,
  vy: number,
  vz: number,
  gravity: number,
  rotation: number,
) => void;

export function emitGrace(sparks: number, emit: GraceParticle): void {
  // Keep the light below the knees and lift four-point stars off the circle.
  emit('ring', 0x8e2eff, 1.44, 0.65, 0, 0.15, 0, 0, 0.23, 0, 0, 0);
  emit('flash', 0xffbd49, 1.86, 0.52, 0, 0.22, 0, 0, 0.32, 0, 0, 0);
  for (let i = 0; i < sparks; i++) {
    const a = i * 2.399963,
      x = Math.cos(a),
      z = Math.sin(a);
    const radius = 0.56 + 0.14 * (i % 4);
    emit(
      'star',
      i % 3 ? 0xc066ff : 0xffcf61,
      0.24 + (i % 4) * 0.06,
      1.02 + (i % 5) * 0.09,
      radius * x,
      0.11 + 0.075 * (i % 5),
      radius * z,
      -0.28 * z,
      1.28 + 0.24 * (i % 4),
      0.28 * x,
      0.35,
      a,
    );
  }
}
