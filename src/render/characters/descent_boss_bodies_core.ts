// The bodies a descent's boss floors draw. A boss floor stages a random Rift boss
// (sim/delves/floor_plan.ts descentFloorBoss), but a delve is no Rift: nothing asks
// for the Rift lanes there (rift_body_stream_core.ts), so without this the boss's
// GLB is first requested once the boss already stands in the room, and the player
// fights a nameplate until it lands. The first poll inside a descent starts loading
// every Rift boss body, one at a time, with several floors to spare.
//
// Pure (RENDER_PURE_CORES): no three.js, no DOM, no clock.

import { RIFT_BOSS_IDS } from '../../sim/content/rift/mobs';
import { isDelvePos } from '../../sim/data';
import { HOARD_GOBLIN_TEMPLATE_ID } from '../../sim/rift/hoard_goblin';
import { mobVisualKeyFor, VISUALS } from './manifest';

const STREAMED: ReadonlySet<string> = new Set([...RIFT_BOSS_IDS, HOARD_GOBLIN_TEMPLATE_ID]);

/** Every file the Rift boss bodies build from, each once, then the Runaway's
 *  (sim/delves/runaway.ts), a hoard creature nothing else asks for in a delve. */
export function descentBossBodyUrls(): string[] {
  const urls = new Set<string>();
  for (const id of [...RIFT_BOSS_IDS, HOARD_GOBLIN_TEMPLATE_ID]) {
    const def = VISUALS[mobVisualKeyFor(id)];
    if (!def) continue;
    for (const url of [def.url, ...(def.animUrls ?? []), ...(def.attach ?? []).map((a) => a.url)])
      urls.add(url);
  }
  return [...urls];
}

/** True for a Rift boss or a Runaway in a delve: it draws while its shaders still link,
 *  as the raid bosses do. A short hitch beats an unseen boss that already attacks. */
export function isDescentBossBody(entity: {
  templateId: string;
  pos?: { readonly x: number };
}): boolean {
  return STREAMED.has(entity.templateId) && !!entity.pos && isDelvePos(entity.pos.x);
}

/** Walks the list once per client session, one fetch in flight. A fetch that fails is
 *  left to the build-miss path (assets.ts resolvedGltf), like the Rift lanes' own. */
export class DescentBossBodies {
  private started = false;

  constructor(private readonly fetch: (url: string) => Promise<void>) {}

  /** Poll once per frame with the run the player is in (null outside a delve). */
  update(run: { readonly mode: string } | null | undefined): void {
    if (this.started || !run || run.mode === 'standard') return;
    this.started = true;
    void this.walk(descentBossBodyUrls());
  }

  private async walk(urls: readonly string[]): Promise<void> {
    for (const url of urls) await this.fetch(url).catch(() => undefined);
  }
}
