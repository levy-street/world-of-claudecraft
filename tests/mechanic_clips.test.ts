// The mechanic clips' staging, replayed without graphics: every scene must show
// the mechanic and the raid handling it, the same way on every run, and every
// live raid mechanic must have a scene or a written reason for having none.

import { writeSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BOSS_BACKLOG, BOSS_SCENES, NO_CLIP } from '../scripts/mechanic_clips/scenarios/index';
import {
  NYTHRAXIS_SCENARIOS,
  NYTHRAXIS_STAGING,
} from '../scripts/mechanic_clips/scenarios/nythraxis';
import { ClipStage } from '../scripts/mechanic_clips/stage';
import type { ClipScenario } from '../scripts/mechanic_clips/types';
import { Sim } from '../src/sim/sim';
import { RAID_JOURNAL_SOURCE } from '../src/ui/boss_journal/journal_view';
import { MECHANIC_CLIPS } from '../src/ui/boss_journal/mechanic_clip_manifest';
import { mechanicClipId } from '../src/ui/boss_journal/mechanic_clip_view';
import { EMPTY_TEST_WORLD } from './sim_shared';

function play(scenario: ClipScenario): ClipStage {
  const sim = new Sim({
    seed: 6113,
    playerClass: 'warrior',
    autoEquip: true,
    devCommands: true,
    world: EMPTY_TEST_WORLD,
  });
  const stage = new ClipStage(sim, scenario, NYTHRAXIS_STAGING);
  stage.prepare();
  stage.advance(scenario.seconds * 20);
  return stage;
}

const scenes = BOSS_SCENES.flatMap((boss) => boss.scenarios);

describe('mechanic clip scenes', () => {
  it.each(scenes.map((s) => [s.id, s] as const))('%s plays out', (id, scenario) => {
    const stage = play(scenario);
    expect(scenario.verify(stage)).toBeNull();
    // A cast whose target died under it is ordinary play; any other refusal
    // means a raider was told to do something the game does not allow.
    const refusals = stage.events.flatMap((e) =>
      e.type === 'error' && e.text !== 'You have no target.' ? [e.text] : [],
    );
    expect(refusals).toEqual([]);
    // Outdated is a notice, not a failure: refilming needs a machine with a GPU.
    const filmed = MECHANIC_CLIPS[id];
    const now = stage.fingerprint();
    if (filmed && filmed.behaviour !== now) {
      // Written past the runner, which hides the console output of passing tests.
      writeSync(2, `outdated clip ${id}: filmed ${filmed.behaviour}, now ${now}\n`);
    }
  });

  it('replays a scene to the same fingerprint, and a changed one to another', () => {
    const scenario = NYTHRAXIS_SCENARIOS[1];
    const first = play(scenario).fingerprint();
    expect(play(scenario).fingerprint()).toBe(first);
    const later = scenario.cues.map((cue) => ({ ...cue, at: cue.at + 0.5 }));
    expect(play({ ...scenario, cues: later }).fingerprint()).not.toBe(first);
  });

  it('strikes a scene so the next one starts clean', () => {
    const [first, second] = NYTHRAXIS_SCENARIOS;
    const stage = play(first);
    stage.strike();
    expect(stage.sim.players.size).toBe(1);
    const next = new ClipStage(stage.sim, second, NYTHRAXIS_STAGING);
    next.prepare();
    next.advance(second.seconds * 20);
    expect(second.verify(next)).toBeNull();
    // An eruption places its circles by tick and entity id: both start over too.
    expect(next.fingerprint()).toBe(play(second).fingerprint());
  });
});

describe('mechanic clip coverage', () => {
  const live = new Set(
    RAID_JOURNAL_SOURCE.bossKeys
      .filter((boss) => !BOSS_BACKLOG.includes(boss))
      .flatMap((boss) =>
        (['normal', 'heroic'] as const).flatMap((difficulty) =>
          RAID_JOURNAL_SOURCE.view(boss, difficulty).phases.flatMap((phase) =>
            phase.mechanics.map((m) => mechanicClipId(RAID_JOURNAL_SOURCE, boss, m.id)),
          ),
        ),
      ),
  );
  const ids = scenes.map((s) => s.id);

  it('covers every live raid mechanic', () => {
    expect(live.size).toBeGreaterThan(0);
    expect([...live].filter((id) => !ids.includes(id) && !NO_CLIP[id])).toEqual([]);
  });

  it('keeps no scene, reason or manifest row for a mechanic that is gone', () => {
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.filter((id) => !live.has(id))).toEqual([]);
    expect(Object.keys(NO_CLIP).filter((id) => !live.has(id) || ids.includes(id))).toEqual([]);
    expect(Object.keys(MECHANIC_CLIPS).filter((id) => !ids.includes(id))).toEqual([]);
  });

  it('keeps clips short', () => {
    for (const s of scenes) {
      expect(s.seconds, s.id).toBeGreaterThanOrEqual(3);
      expect(s.seconds, s.id).toBeLessThanOrEqual(10);
      expect(s.posterAt, s.id).toBeLessThan(s.seconds);
    }
  });
});
