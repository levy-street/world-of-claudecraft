// The Votive picker's sounds and clock (votive_picker_controller.ts): the
// charge, the turn and the claim, from the synthesized cues in sfx.ts.

import { sfx } from '../../../game/sfx';
import type { VotiveRevealFx } from './votive_picker_controller';

export function votiveRevealFx(): VotiveRevealFx {
  return {
    now: () => performance.now(),
    charge: (tier, ms) => sfx.votiveCharge(tier, ms),
    reveal: (tier) => sfx.votiveReveal(tier),
    claim: (tier) => sfx.votiveClaim(tier),
  };
}
