// A logger, a miner or a herbalist at work: while a player's gather cast runs on a
// tree, a vein or a herb, an axe, a pickaxe or a sickle is in their hand whatever they
// normally carry (a hunter's crossbow included). A logger or a miner swings it until
// the cast ends; a herbalist kneels at the herb, works the sickle low with a slight
// bob, and stands again when the herb is picked.
//
// Who is working comes from the castStart event everyone nearby already receives
// (its gatherNodeType), so peers see it too and nothing new crosses the wire. The tool
// is the ordinary held-weapon swap, so its first draw rides the same compile gate as
// any equip.
import { type Entity, GATHER_CAST_ID } from '../sim/types';
import { HERB_PICK_HOLD, ORE_MINE_HOLD, TREE_CHOP_HOLD } from './characters/weapon_loadout_core';

/** What the main hand shows: every tier of lumber axe shares one look, every tier of
 *  mining pick another, and every tier of herb sickle a third. */
export const CHOP_AXE_ITEM = TREE_CHOP_HOLD;
export const MINE_PICK_ITEM = ORE_MINE_HOLD;
export const HERB_SICKLE_ITEM = HERB_PICK_HOLD;
/** Where in the swing the blade bites. */
const BITE_AT = 0.45;
/** A cast event can beat its snapshot by a frame or two. */
const START_GRACE_SEC = 0.6;
/** The time a sheathed weapon takes to reach the hand. */
const DRAW_SEC = 0.45;
/** Where in the kneel clip the body is all the way down, and how far either side of
 *  it the working bob reaches (shares of the clip). */
export const KNEEL_LOW_AT = 0.42;
const KNEEL_BOB = 0.025;
/** A sickle cut rustles the herb this often while kneeling. */
const SICKLE_CUT_SEC = 0.8;
/** The sickle stays in hand this long after the pick while the body stands up. */
export const KNEEL_RISE_SEC = 0.9;

interface Chop {
  readonly hold: string;
  readonly kneel: boolean;
  /** The kneel is playing (or held) on the body. */
  kneeling: boolean;
  /** Seconds left of the stand after the pick, or -1 while still at work. */
  rising: number;
  age: number;
  next: number;
  bite: number;
}

export interface ChoppingBody {
  /** Plays one overhead chop and returns its seconds, 0 when this rig has none. */
  playChop(): number;
  /** Starts the kneel and returns its seconds, 0 when this rig has none. */
  playKneel(): number;
  /** Holds the kneel at a share of its clip, or (null) lets the body stand. False once
   *  the kneel no longer drives the body. */
  holdKneel(at: number | null): boolean;
}

export class TreeChopping {
  private readonly active = new Map<number, Chop>();

  constructor(private readonly onBite: (e: Entity) => void) {}

  begin(entityId: number, gatherNodeType: string | undefined): void {
    if (gatherNodeType === 'wood' || gatherNodeType === 'ore' || gatherNodeType === 'herb') {
      const hold =
        gatherNodeType === 'wood'
          ? CHOP_AXE_ITEM
          : gatherNodeType === 'ore'
            ? MINE_PICK_ITEM
            : HERB_SICKLE_ITEM;
      this.active.set(entityId, {
        hold,
        kneel: gatherNodeType === 'herb',
        kneeling: false,
        rising: -1,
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
    if (chop.rising >= 0) {
      // Standing up off the knee, sickle still in hand.
      chop.rising -= dt;
      if (chop.rising >= 0 && !e.dead && e.castingAbility !== GATHER_CAST_ID) return chop.hold;
      this.active.delete(e.id);
      return e.mainhandItemId;
    }
    if (e.dead || (e.castingAbility !== GATHER_CAST_ID && chop.age > START_GRACE_SEC)) {
      // Up off the knee: the rest of the clip is the stand.
      if (chop.kneeling && !e.dead) {
        body.holdKneel(null);
        chop.rising = KNEEL_RISE_SEC;
        return chop.hold;
      }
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
    if (chop.kneel) this.kneel(chop, body);
    else if (chop.next <= 0) {
      const seconds = body.playChop();
      chop.next = seconds > 0 ? seconds * 0.92 : 1;
      chop.bite = seconds > 0 ? seconds * BITE_AT : -1;
    }
    return chop.hold;
  }

  /** Down onto one knee once, then hold low with a slight bob, cutting as it goes. A
   *  hit reaction or anything else that takes the body brings it back down. */
  private kneel(chop: Chop, body: ChoppingBody): void {
    const bob = KNEEL_LOW_AT + Math.sin(chop.age * 5) * KNEEL_BOB;
    if (chop.kneeling) chop.kneeling = body.holdKneel(bob);
    if (!chop.kneeling) {
      if (chop.next > 0) return;
      const seconds = body.playKneel();
      chop.kneeling = seconds > 0;
      // The first cut lands as the knee touches down.
      chop.next = seconds > 0 ? seconds * KNEEL_LOW_AT : 1;
      return;
    }
    if (chop.next <= 0) {
      chop.next = SICKLE_CUT_SEC;
      chop.bite = 0.01;
    }
  }

  /** An entity left view: its cast, if any, is no longer ours to draw. */
  forget(entityId: number): void {
    this.active.delete(entityId);
  }
}
