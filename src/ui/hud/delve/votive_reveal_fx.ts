// The Votive picker's sounds and clock (votive_picker_controller.ts): the
// rumble, each colour step of the spin, the landing and the claim, from the
// synthesized cues in sfx.ts.

import { sfx } from '../../../game/sfx';
import type { VotiveRevealFx } from './votive_picker_controller';

export function votiveRevealFx(): VotiveRevealFx {
  return {
    now: () => performance.now(),
    charge: (tier, ms) => sfx.votiveCharge(tier, ms),
    step: (tier) => sfx.votiveStep(tier),
    reveal: (tier) => sfx.votiveReveal(tier),
    prismatic: () => sfx.prismaticReveal(),
    flip: (ms) => sfx.coinFlip(ms),
    claim: (tier) => sfx.votiveClaim(tier),
  };
}
