// A logger or a miner at work: while a player's gather cast runs on a tree or a vein,
// an axe or a pickaxe is in their hand whatever they normally carry (a hunter's
// crossbow included), and they swing it until the cast ends.
//
// Who is working comes from the castStart event everyone nearby already receives
// (its gatherNodeType), so peers see it too and nothing new crosses the wire. The tool
// is the ordinary held-weapon swap, so its first draw rides the same compile gate as
// any equip.
import { type Entity, GATHER_CAST_ID } from '../sim/types';
import { ORE_MINE_HOLD, TREE_CHOP_HOLD } from './characters/weapon_loadout_core';

/** What the main hand shows: every tier of lumber axe shares one look, and every tier
 *  of mining pick another. */
export const CHOP_AXE_ITEM = TREE_CHOP_HOLD;
export const MINE_PICK_ITEM = ORE_MINE_HOLD;
/** Where in the swing the blade bites. */
const BITE_AT = 0.45;
/** A cast event can beat its snapshot by a frame or two. */
const START_GRACE_SEC = 0.6;
/** The time a sheathed weapon takes to reach the hand. */
const DRAW_SEC = 0.45;

interface Chop {
  readonly hold: string;
  age: number;
  next: number;
  bite: number;
}

export interface ChoppingBody {
  /** Plays one overhead chop and returns its seconds, 0 when this rig has none. */
  playChop(): number;
}

export class TreeChopping {
  private readonly active = new Map<number, Chop>();

  constructor(private readonly onBite: (e: Entity) => void) {}

  begin(entityId: number, gatherNodeType: string | undefined): void {
    if (gatherNodeType === 'wood' || gatherNodeType === 'ore') {
      this.active.set(entityId, {
        hold: gatherNodeType === 'wood' ? CHOP_AXE_ITEM : MINE_PICK_ITEM,
        age: 0,
        next: -1,
        bite: -1,
      });
    }
    // Any other cast ends a chop we never saw finish (it ended out of view).
    else this.active.delete(entityId);
  }

  isChopping(entityId: number): boolean {
    return this.active.has(entityId);
  }

  /** Once per frame per drawn entity. Returns the main-hand item to show. */
  sync(e: Entity, body: ChoppingBody, dt: number): string | null {
    const chop = this.active.get(e.id);
    if (!chop) return e.mainhandItemId;
    chop.age += dt;
    if (e.dead || (e.castingAbility !== GATHER_CAST_ID && chop.age > START_GRACE_SEC)) {
      this.active.delete(e.id);
      return e.mainhandItemId;
    }
    if (chop.bite >= 0) {
      chop.bite -= dt;
      if (chop.bite < 0) this.onBite(e);
    }
    // A sheathed weapon comes off the back first.
    if (chop.age === dt && e.weaponStowed) chop.next = DRAW_SEC;
    chop.next -= dt;
    if (chop.next <= 0) {
      const seconds = body.playChop();
      chop.next = seconds > 0 ? seconds * 0.92 : 1;
      chop.bite = seconds > 0 ? seconds * BITE_AT : -1;
    }
    return chop.hold;
  }

  /** An entity left view: its cast, if any, is no longer ours to draw. */
  forget(entityId: number): void {
    this.active.delete(entityId);
  }
}
