// The mechanic clips' staging, replayed without graphics: every scene must show
// the mechanic and the raid handling it, the same way on every run, and every
// live raid mechanic must have a scene or a written reason for having none.

import { readFileSync, writeSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { looksFiles, looksFingerprint } from '../scripts/mechanic_clips/looks';
import { withRows } from '../scripts/mechanic_clips/manifest_file';
import { outdatedReasons, replay, replayWorld } from '../scripts/mechanic_clips/replay';
import { BOSS_SCENES, NO_CLIP, sceneFor } from '../scripts/mechanic_clips/scenarios/index';
import {
  NYTHRAXIS_SCENARIOS,
  NYTHRAXIS_STAGING,
} from '../scripts/mechanic_clips/scenarios/nythraxis';
import { ClipStage } from '../scripts/mechanic_clips/stage';
import { RAID_JOURNAL_SOURCE } from '../src/ui/boss_journal/journal_view';
import { MECHANIC_CLIPS } from '../src/ui/boss_journal/mechanic_clip_manifest';
import { mechanicClipId } from '../src/ui/boss_journal/mechanic_clip_view';

const scenes = BOSS_SCENES.flatMap((boss) => boss.scenarios);

describe('mechanic clip scenes', () => {
  it.each(scenes.map((s) => [s.id, s] as const))('%s plays out', (id, scenario) => {
    const stage = replay(scenario);
    expect(scenario.verify(stage)).toBeNull();
    // A cast whose target died under it is ordinary play; any other refusal
    // means a raider was told to do something the game does not allow.
    const refusals = stage.events.flatMap((e) =>
      e.type === 'error' && e.text !== 'You have no target.' ? [e.text] : [],
    );
    expect(refusals).toEqual([]);
    // Outdated is a notice, not a failure: refilming needs a machine with a GPU.
    const filmed = MECHANIC_CLIPS[id];
    const now = { behaviour: stage.fingerprint(), looks: looksFingerprint(scenario) };
    const reasons = filmed ? outdatedReasons(filmed, now) : ['never filmed'];
    // Written past the runner, which hides the console output of passing tests.
    if (reasons.length) writeSync(2, `outdated clip ${id}: ${reasons.join('; ')}\n`);
  });

  it('replays a scene to the same fingerprint, and a changed one to another', () => {
    const scenario = NYTHRAXIS_SCENARIOS[1];
    const first = replay(scenario).fingerprint();
    expect(replay(scenario).fingerprint()).toBe(first);
    const later = scenario.cues.map((cue) => ({ ...cue, at: cue.at + 0.5 }));
    expect(replay({ ...scenario, cues: later }).fingerprint()).not.toBe(first);
  });

  it('strikes a scene so the next one starts clean', () => {
    const [first, second] = NYTHRAXIS_SCENARIOS;
    const stage = replay(first);
    stage.strike();
    expect(stage.sim.players.size).toBe(1);
    const next = new ClipStage(stage.sim, second, NYTHRAXIS_STAGING);
    next.prepare();
    next.advance(second.seconds * 20);
    expect(second.verify(next)).toBeNull();
    // An eruption places its circles by tick and entity id: both start over too.
    expect(next.fingerprint()).toBe(replay(second).fingerprint());
  });
});

describe('mechanic clip coverage', () => {
  const live = new Set(
    RAID_JOURNAL_SOURCE.bossKeys.flatMap((boss) =>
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

describe('scenes played back to back', () => {
  it('leave nothing behind for the next one, whatever boss it has', () => {
    const sim = replayWorld();
    for (const id of [
      // Twice in a row is how every scene is filmed: rehearsal, then take.
      'raid/varkhul/makers-brand',
      'raid/varkhul/makers-brand',
      'raid/ignivar/forge-strike',
      'raid/varkhul/cinder-orbs',
      'raid/nythraxis/gravebreaker',
      'raid/varkhul/makers-brand',
    ]) {
      const found = sceneFor(id);
      if (!found) throw new Error(`no scene ${id}`);
      const stage = new ClipStage(sim, found.scenario, found.staging);
      stage.prepare();
      stage.advance(found.scenario.seconds * 20);
      expect(found.scenario.verify(stage), id).toBeNull();
      // The capture films them this way, the replay plays each one alone.
      expect(stage.fingerprint(), id).toBe(replay(found.scenario).fingerprint());
      stage.strike();
      const { pendingProjectiles, delayedEvents, groundAoEs } = sim.ctx;
      expect([pendingProjectiles, delayedEvents, groundAoEs]).toEqual([[], [], []]);
      expect(sim.instances.filter((claim) => claim.partyKey !== null)).toEqual([]);
      expect(sim.players.size).toBe(1);
    }
  });
});

describe('outdated clips', () => {
  const row = { file: 'a.00000000', behaviour: 'b', looks: 'l', status: 'published' } as const;

  it('says what changed since the clip was filmed', () => {
    expect(outdatedReasons(row, { behaviour: 'b', looks: 'l' })).toEqual([]);
    expect(outdatedReasons(row, { behaviour: 'x', looks: 'l' })).toEqual([
      'the mechanic plays differently',
    ]);
    expect(outdatedReasons(row, { behaviour: 'b', looks: 'x' })).toEqual([
      'its models, effects or camera changed',
    ]);
  });

  it("follows the boss's own render files and models, and the scene's camera", () => {
    const [scenario] = NYTHRAXIS_SCENARIOS;
    const files = looksFiles(scenario.id);
    expect(files).toContain('src/render/nythraxis_mechanic_visuals.ts');
    expect(files).not.toContain('src/render/renderer.ts');
    expect(files.some((file) => file.includes('varkhul'))).toBe(false);
    const looks = looksFingerprint(scenario, () => 'same');
    expect(looksFingerprint(scenario, () => 'same')).toBe(looks);
    for (const changed of files) {
      const read = (file: string) => (file === changed ? 'other' : 'same');
      expect(looksFingerprint(scenario, read), changed).not.toBe(looks);
    }
    const camera = scenario.camera.map((key) => ({ ...key, at: key.at + 1 }));
    expect(looksFingerprint({ ...scenario, camera }, () => 'same')).not.toBe(looks);
  });

  it('rewrites the manifest rows and nothing above them', () => {
    const source = readFileSync('src/ui/boss_journal/mechanic_clip_manifest.ts', 'utf8');
    expect(withRows(source, MECHANIC_CLIPS)).toBe(source);
    const next = withRows(source, { 'raid/a/b': row });
    expect(next.split('export const')[0]).toBe(source.split('export const')[0]);
    expect(next).toContain("  'raid/a/b': {\n    file: 'a.00000000',");
    expect(next).not.toContain('raid/nythraxis');
  });
});
