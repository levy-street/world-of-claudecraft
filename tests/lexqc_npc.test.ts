// LexQc, the Highwatch uptime teller (src/sim/content/highwatch_lexqc.ts): where the NPC stands,
// the spoken lines (src/ui/hud/quest/server_uptime_view.ts) and that the sim clock they read is
// the age of the running world.
import { describe, expect, it } from 'vitest';
import { npcLookFor } from '../src/render/characters/npc_looks';
import { isBlocked } from '../src/sim/colliders';
import { LEXQC_ENTITY_ID, LEXQC_NPC_ID } from '../src/sim/content/highwatch_lexqc';
import { ITEMS, NPCS } from '../src/sim/data';
import { spawnLexqc } from '../src/sim/highwatch_lexqc';
import { Sim } from '../src/sim/sim';
import type { SimContext } from '../src/sim/sim_context';
import type { NpcDef, WorldContent } from '../src/sim/types';
import { WORLD_SEED } from '../src/sim/world_seed';
import { elapsedText } from '../src/ui/duration_text';
import { serverUptimeLine } from '../src/ui/hud/quest/server_uptime_view';

const MINUTE = 60;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

describe('LexQc in the Highwatch square', () => {
  it('stands once, under the reserved id, on the spot the player kept', () => {
    const sim = new Sim({ seed: WORLD_SEED, playerClass: 'warrior' });
    const copies = [...sim.entities.values()].filter((e) => e.templateId === LEXQC_NPC_ID);
    expect(copies.map((e) => e.id)).toEqual([LEXQC_ENTITY_ID]);
    const [lexqc] = copies;
    expect(lexqc.kind).toBe('npc');
    expect(lexqc.name).toBe('LexQc');
    expect(lexqc.pos.x).toBeCloseTo(8.04, 2);
    expect(lexqc.pos.z).toBeCloseTo(665.79, 2);
    expect(lexqc.facing).toBeCloseTo(-2.124, 3);
    expect(isBlocked(WORLD_SEED, lexqc.pos.x, lexqc.pos.z, 0.5)).toBe(false);
  });

  it('spawns only from a dynamic record, and never twice', () => {
    const entities = new Map<number, { id: number }>();
    const ctx = {
      entities,
      groundPos: (x: number, z: number) => ({ x, y: 0, z }),
      addEntity: (e: { id: number }) => entities.set(e.id, e),
    } as unknown as SimContext;
    const world = (npcs: Record<string, NpcDef>) => ({ npcs }) as unknown as WorldContent;
    const def = NPCS[LEXQC_NPC_ID];
    spawnLexqc(ctx, world({}));
    spawnLexqc(ctx, world({ [LEXQC_NPC_ID]: { ...def, dynamic: undefined } }));
    expect(entities.size).toBe(0);
    spawnLexqc(ctx, world({ [LEXQC_NPC_ID]: def }));
    const first = entities.get(LEXQC_ENTITY_ID);
    expect(first).toBeDefined();
    spawnLexqc(ctx, world({ [LEXQC_NPC_ID]: def }));
    expect([...entities.values()]).toEqual([first]);
    expect(entities.get(LEXQC_ENTITY_ID)).toBe(first);
  });

  it('wears real items in the slots they belong to, as a shaman', () => {
    const look = npcLookFor(LEXQC_NPC_ID);
    expect(look?.cls).toBe('shaman');
    expect(look?.gear?.weaponStowed).toBe(true);
    const worn = Object.entries(look?.gear?.equipped ?? {});
    // the character's own gear: the likeness is exactly these items
    expect(Object.fromEntries(worn)).toEqual({
      helmet: 'cryptplate_helm',
      shoulder: 'crownforged_warspaulders',
      chest: 'deathlord_warplate',
      gloves: 'crownforged_gauntlets',
      waist: 'gravescale_girdle',
      legs: 'heroic_deathlord_legguards',
      feet: 'deathlord_sabatons',
      mainhand: 'heroic_wyrmfang_greatblade',
    });
    for (const [slot, itemId] of worn) expect(ITEMS[itemId]?.slot, itemId).toBe(slot);
  });
});

describe('the uptime line', () => {
  const lexqc = NPCS[LEXQC_NPC_ID];

  it('tells the uptime in days, hours and whole minutes', () => {
    const worldQuestTime = 3 * DAY + 4 * HOUR + 12 * MINUTE + 59;
    expect(serverUptimeLine(lexqc, { worldQuestTime })).toBe(
      'The server has been up for 3 days, 4 hours, and 12 minutes.',
    );
  });

  it('leaves out zero parts and never rounds up', () => {
    expect(elapsedText(2 * DAY)).toBe('2 days');
    expect(elapsedText(HOUR - 1)).toBe('59 minutes');
    expect(elapsedText(HOUR + MINUTE)).toBe('1 hour and 1 minute');
    expect(elapsedText(5)).toBe('0 minutes');
  });

  it('has its own words for the first minute', () => {
    const line = 'The server came up less than a minute ago.';
    expect(serverUptimeLine(lexqc, { worldQuestTime: 59.9 })).toBe(line);
    expect(serverUptimeLine(lexqc, { worldQuestTime: 60 })).not.toBe(line);
  });

  it('says nothing without a clock, or for any other NPC', () => {
    expect(serverUptimeLine(lexqc, {})).toBeNull();
    expect(serverUptimeLine(lexqc, { worldQuestTime: 0 })).toBeNull();
    expect(serverUptimeLine(NPCS.captain_thessaly, { worldQuestTime: DAY })).toBeNull();
    expect(serverUptimeLine(undefined, { worldQuestTime: DAY })).toBeNull();
    expect(Object.values(NPCS).filter((npc) => npc.uptimeTeller)).toEqual([lexqc]);
  });

  it('reads a clock that starts at zero with the world and runs with its ticks', () => {
    const sim = new Sim({ seed: WORLD_SEED, playerClass: 'warrior' });
    expect(sim.worldQuestTime).toBe(0);
    for (let i = 0; i < 40; i++) sim.tick();
    expect(sim.worldQuestTime).toBeCloseTo(2, 5);
  });
});
