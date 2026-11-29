import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { isCodePath } from '../scripts/lib/ci_change_classify.mjs';
import {
  CI_LONG_SUITE_HALVES,
  CI_LONG_SUITES,
  resolveWorkerCount,
} from '../scripts/lib/ci_shard_plan.mjs';
import { decideTestMode } from '../scripts/lib/ci_test_select.mjs';
import {
  GENERATED_I18N_ARTIFACT_FILES,
  GENERATED_I18N_ARTIFACT_PREFIXES,
  GENERATED_MANIFEST_ARTIFACT_FILES,
  isGeneratedI18nArtifactPath,
  isGeneratedManifestArtifactPath,
} from '../scripts/lib/gate_select_plan.mjs';
import {
  buildFullGateSteps,
  I18N_ARTIFACTS,
  I18N_RELEASE_TIER_SUITES,
  MANIFEST_ARTIFACTS,
} from '../scripts/lib/gate_steps.mjs';
import { PLAYWRIGHT_INSTALL_BLOCK } from './helpers/playwright_install_block';
import { expectScansOnlyThroughSharedWalkers } from './helpers/scan_guard_self_audit';
import { stripComments } from './helpers/strip_comments';
import { tsFilesUnder } from './helpers/ts_files_under';

const workflow = readFileSync(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8');
const detectEntry = readFileSync(
  new URL('../scripts/detect_code_changes.mjs', import.meta.url),
  'utf8',
);
const ciShardEntry = readFileSync(new URL('../scripts/ci_shard_test.mjs', import.meta.url), 'utf8');
// Comment-stripped (same idiom as gateCode below): a source-text pin on the
// entry must not stay green when the pinned call survives only in a comment.
const ciShardEntryCode = stripComments(ciShardEntry);
const ciShardPlanSource = readFileSync(
  new URL('../scripts/lib/ci_shard_plan.mjs', import.meta.url),
  'utf8',
);
// Stripped for the formula weld: the module's docblocks discuss the default
// in prose, and a weld a comment can satisfy is not a weld.
const ciShardPlanCode = stripComments(ciShardPlanSource);
// ci.yml with full-line YAML comments removed: the worker-trial pins below
// count KEY occurrences, and a doc comment quoting the env line must neither
// satisfy a count nor turn it red.
const workflowCode = workflow.replace(/^[ \t]*#.*$/gm, '');
const turboJson = readFileSync(new URL('../turbo.json', import.meta.url), 'utf8');
const packageJson = JSON.parse(
  readFileSync(new URL('../package.json', import.meta.url), 'utf8'),
) as { packageManager?: string };
const gate = readFileSync(new URL('../scripts/gate.mjs', import.meta.url), 'utf8');
const preflightCode = readFileSync(
  new URL('../scripts/lib/gate_preflight.mjs', import.meta.url),
  'utf8',
);
// gate.mjs with its comments removed, BOTH kinds, via the shared single-pass
// helper (tests/helpers/strip_comments.ts). A raw-substring pin on a step is
// not a pin at all: commenting the step out leaves the substring in the file,
// so the assertion stays green while the local gate quietly stops running it.
// The single pass consumes each comment exactly once, so a `/* ... */` wrapper
// cannot defeat the line strip AND a bare /* inside a line comment cannot open
// a phantom block that swallows the gate's own pin surface; `://` URLs stay
// intact.
const gateCode = stripComments(gate);
// Shared step list (Phase 8): gate.mjs delegates here; pins below use both.
const gateSteps = buildFullGateSteps(8);
const viteConfig = readFileSync(new URL('../vite.config.ts', import.meta.url), 'utf8');
const balancedSequencer = readFileSync(
  new URL('../scripts/ci_balanced_sequencer.mjs', import.meta.url),
  'utf8',
);
const shardPartition = readFileSync(
  new URL('../scripts/ci_shard_partition.mjs', import.meta.url),
  'utf8',
);

// Exact pnpm version pinned in package.json packageManager (e.g. pnpm@10.34.5).
const PNPM_VERSION = (() => {
  const field = packageJson.packageManager ?? '';
  const match = field.match(/^pnpm@(\d+\.\d+\.\d+)$/);
  if (!match) {
    throw new Error(`package.json packageManager must be pnpm@X.Y.Z, got ${JSON.stringify(field)}`);
  }
  return match[1];
})();

// Locked shard count for pr-gate and release-gate matrices (CI speed packet).
// Supersedes the prior toolchain N=4 on this surface. Both test jobs share this
// N. Prefer this single constant over scattering /N literals.
const SHARD_N = 8;
const SHARD_MATRIX = Array.from({ length: SHARD_N }, (_, i) => i + 1).join(', ');

// Typecheck plus the three independent pure builds (env/server/bot), collapsed
// into one turbo call so CI shares the exact idiom gate.mjs already uses for
// intra-task cache/parallelism (scripts/lib/gate_task_cache.mjs turboRunArgs).
const TYPECHECK_BUILDS_TURBO_RUN =
  'run: npx turbo run check:types build:env build:server build:bot --ui=stream';

// Shared serialized check-run lines for both pr-checks and release-checks (D8).
// One list so a step added on one arm only fails the other arm's pin.
const CHECK_RUN_STEPS = [
  'run: npm run i18n:gen',
  'run: node scripts/i18n_coverage_summary.mjs',
  'run: git diff --exit-code -- src/ui/i18n.resolved.generated',
  'run: npm run security:gate',
  TYPECHECK_BUILDS_TURBO_RUN,
  'run: npm run wiki:content && npm run build:bundle\n',
  'run: git ls-files --error-unmatch -- src/game/sfx_manifest.generated.ts',
] as const;

// Exact job-level if line for both release jobs. toContain alone would allow a
// widened expression that still embeds this fragment and could run on ordinary PRs.
const RELEASE_IF_LINE =
  "    if: (github.event_name == 'pull_request' && github.base_ref == 'main' && startsWith(github.head_ref, 'release/')) || (github.event_name == 'push' && startsWith(github.ref, 'refs/heads/release/'))";

// PR-tier event routing (release-to-main exclusion + non-release push + dispatch
// + merge queue). merge_group is unconditional: the queue bar is the full PR
// tier, including a queued release-to-main merge (the release exclusion lives on
// the pull_request arm and cannot match a merge_group event).
// Path-filter arm is AND-composed separately so either arm can be pinned alone.
const PR_TIER_EVENT_FRAGMENT =
  "(github.event_name == 'pull_request' && (github.base_ref != 'main' || !startsWith(github.head_ref, 'release/'))) || (github.event_name == 'push' && !startsWith(github.ref, 'refs/heads/release/')) || github.event_name == 'workflow_dispatch' || github.event_name == 'merge_group'";

// Exact composed if for pr-gate and pr-checks after Phase 5 path filters (D10).
// Extra parens around the event fragment keep || from binding past the && code arm.
// The code arm is != 'false' (not == 'true'): only an explicit docs-only verdict
// may skip the tier. A missing or empty output runs it, matching the
// classifier's fail-closed doctrine; under the merge queue a skipped required
// check reads satisfied, so failing toward SKIP would be the wrong direction.
// (Covers green-but-empty output only: a FAILED changes job skips dependents
// via needs regardless, which requiring "Classify changes" closes.)
const PR_TIER_IF_LINE = `    if: (${PR_TIER_EVENT_FRAGMENT}) && needs.changes.outputs.code != 'false'`;

// pr-gate alone splits those two arms across levels (the docs-only matrix
// collapse fix): the JOB if carries only the event routing, so every
// pull_request and merge_group run expands the shard matrix and reports all
// eight suffixed check runs, and EVERY step carries the release-to-main
// exclusion plus the code arm, so a leg the run does not apply to no-ops
// green under its required suffixed name. A job-level skip of a MATRIX job
// collapses to one check run WITHOUT the (N) suffix, which string-matches
// none of the required shard contexts and leaves them "expected" forever
// (observed live on the Phase 3 queue drills, PR #3038), which is why the
// job if must never regain either gate arm. The step gate keeps the
// != 'false' fail-closed polarity for the same reason PR_TIER_IF_LINE does.
const PR_GATE_JOB_IF_LINE =
  "    if: github.event_name == 'pull_request' || (github.event_name == 'push' && !startsWith(github.ref, 'refs/heads/release/')) || github.event_name == 'workflow_dispatch' || github.event_name == 'merge_group'";
const PR_GATE_STEP_GATE_LINE =
  "        if: (github.event_name != 'pull_request' || github.base_ref != 'main' || !startsWith(github.head_ref, 'release/')) && needs.changes.outputs.code != 'false'";

/** Escape a literal for embedding in a RegExp source. */
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// The step gate as an anchored regex segment for the step-shape pins below:
// the EXACT literal, escaped and newline-terminated, so an anchored step pin
// on pr-gate admits precisely the gate and nothing else (an `if: false`
// neutering mutation still breaks the shape).
const PR_GATE_STEP_GATE_RE_SEGMENT = `${escapeRe(PR_GATE_STEP_GATE_LINE)}\n`;

// Minimum code path set the changes job must classify as code=true (D10).
// Each row pairs the original inline-YAML glob with a representative path;
// the pin is behavioral (through scripts/lib/ci_change_classify.mjs) because
// the rules no longer live in the workflow text at all.
const CODE_PATH_SAMPLES = [
  ['src/*', 'src/sim/sim.ts'],
  ['server/*', 'server/game.ts'],
  ['tests/*', 'tests/sim.test.ts'],
  ['headless/*', 'headless/env_server.ts'],
  ['bot/*', 'bot/src/index.ts'],
  ['scripts/*', 'scripts/gate.mjs'],
  ['package.json', 'package.json'],
  ['pnpm-lock.yaml', 'pnpm-lock.yaml'],
  ['tsconfig.json', 'tsconfig.json'],
  ['tsconfig.admin.json', 'tsconfig.admin.json'],
  ['vite.config.ts', 'vite.config.ts'],
  ['vitest.browser.config.ts', 'vitest.browser.config.ts'],
  ['biome.json', 'biome.json'],
  ['.github/workflows/*', '.github/workflows/ci.yml'],
  ['electron/*', 'electron/main.ts'],
  ['android/*', 'android/app/build.gradle'],
  ['ios/*', 'ios/App/AppDelegate.swift'],
  ['public/*', 'public/models/prop.glb'],
  // Security-adjacent / deploy surfaces: must not skip malware+builds (privacy review).
  ['deploy/*', 'deploy/mediawiki/first-boot.sh'],
  ['mediawiki/*', 'mediawiki/Dockerfile'],
  ['Dockerfile', 'Dockerfile'],
  ['Dockerfile.*', 'Dockerfile.bot'],
  ['docker-compose.yml', 'docker-compose.yml'],
  ['docker-compose.yaml', 'docker-compose.yaml'],
  // Widened when the rules became a tested module: root build and
  // supply-chain inputs the old inline set skipped (the shipped entry
  // documents carry inline scripts and third-party tags; the configs steer
  // the install and every bundle).
  ['index.html', 'index.html'],
  ['play.html', 'play.html'],
  ['admin.html', 'admin.html'],
  ['guide.html', 'guide.html'],
  ['editor.html', 'editor.html'],
  ['wallet-handoff.html', 'wallet-handoff.html'],
  ['music_editor.html', 'music_editor.html'],
  ['svelte.config.js', 'svelte.config.js'],
  ['capacitor.config.ts', 'capacitor.config.ts'],
  ['tsconfig.bot.json', 'tsconfig.bot.json'],
  ['turbo.json', 'turbo.json'],
  ['.npmrc', '.npmrc'],
  ['.browserslistrc', '.browserslistrc'],
  ['.dockerignore', '.dockerignore'],
  ['data/*', 'data/battleground/thornhollow.map.json'],
  ['python/*', 'python/wow_env.py'],
] as const;

// Paths that must stay classifiable as docs-only, or every documentation PR
// silently pays the full 8-shard tier again.
const NON_CODE_SAMPLES = [
  'README.md',
  'CLAUDE.md',
  'docs/prd/some-spec.md',
  'docs/screenshots/before.png',
  '.github/PULL_REQUEST_TEMPLATE.md',
] as const;

function jobSource(name: string): string {
  // The lookahead is the job boundary. It accepts digits, underscores, and an
  // uppercase initial: a future job id like `pr-gate2` or `Release` would
  // otherwise not terminate the previous slice, letting one job's text bleed
  // into another and quietly satisfying a by-name pin from the wrong job.
  // It also stops at a top-level (two-space) comment line: those document the
  // NEXT job, and letting them bleed into the previous slice makes negative
  // pins (not.toContain) fail on a neighbour's comment text.
  const match = workflow.match(
    new RegExp(`\\n  ${name}:[\\s\\S]*?(?=\\n  [A-Za-z][A-Za-z0-9_-]*:|\\n  #|$)`),
  );
  if (!match) throw new Error(`missing CI job: ${name}`);
  return match[0];
}

/** A `sparse-checkout:` header in ANY YAML block-scalar spelling. The style
 *  indicator is deliberately open (`|`, `|-`, `|+`, `>`, `>-`, `>+`, and an
 *  explicit indentation digit): all of them feed actions/checkout the same cone,
 *  so a drifted sixth copy must not be able to leave this extractor's sight by
 *  changing chomping style. Matching only `|` is how a divergent block hides. */
const SPARSE_HEADER_RE = /^sparse-checkout:\s*[|>][-+]?\d?$/;

/** The screenshot exclusion, as its own LINE rather than a substring, so
 *  surrounding whitespace or a re-indent cannot make a real block invisible. */
const SCREENSHOT_EXCLUSION_RE = /^\s*!\/docs\/screenshots\/\*\/\s*$/m;

/**
 * Every `sparse-checkout:` block in `source` that carries the docs/screenshots
 * exclusion, extracted WHOLE: the header, its indented body, and the
 * `sparse-checkout-cone-mode:` line that closes it.
 *
 * Structural rather than a search for the known literal, which is the whole
 * point: a copy-pasted block someone then edited must still be FOUND, so that
 * the caller can compare it and fail. The body ends where the indentation
 * returns to the header's own level, so the `changes` job's article-free
 * `sparse-checkout: |` (a two-line scripts cone with no cone-mode key) is
 * bounded correctly and then filtered out for lacking the exclusion.
 */
function screenshotSparseBlocks(source: string): string[] {
  const lines = source.split('\n');
  const indentOf = (line: string): number => line.length - line.trimStart().length;
  const blocks: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    if (!SPARSE_HEADER_RE.test(lines[i].trim())) continue;
    const headerIndent = indentOf(lines[i]);
    let end = i;
    for (let j = i + 1; j < lines.length; j++) {
      const line = lines[j];
      // THE TERMINATOR: the body ends at the next NON-BLANK line at or above
      // the header's own indent (the next `with:` key, the cone-mode closer,
      // or the next job). A blank line is legal INSIDE a YAML block scalar
      // and must not end the walk: the pre-fix loop broke at the first blank,
      // so a block split by an internal blank line was truncated above its
      // exclusion line and left discovery entirely, which is the one
      // direction this extractor must never fail in (fewer blocks found).
      // Trailing blanks stay excluded because `end` only advances on a
      // non-blank body line.
      if (line.trim() === '') continue;
      if (indentOf(line) <= headerIndent) break;
      end = j;
    }
    let block = lines.slice(i, end + 1).join('\n');
    // The closer lookup is blank-immune like the body walk above: a blank
    // line parked between the body and sparse-checkout-cone-mode: must not
    // drop the closer from the extracted block (which would read as a
    // divergent copy missing its cone-mode line, or, worse, hide the
    // cone-mode value from the equality pin entirely).
    let closerAt = end + 1;
    while (closerAt < lines.length && lines[closerAt].trim() === '') closerAt++;
    const closer = lines[closerAt];
    if (closer?.trim().startsWith('sparse-checkout-cone-mode:')) {
      block += `\n${closer}`;
    }
    if (SCREENSHOT_EXCLUSION_RE.test(block)) blocks.push(block);
  }
  return blocks;
}

describe('CI workflow parity', () => {
  // Reads the whole tracked text corpus; disk contention is not a CI policy failure.
  it('sparse-checkout on the test jobs covers every referenced screenshot subtree', () => {
    // The seven sparse test-job checkouts (lint, browser-gate, pr-gate, both
    // long-sims lanes, release-gate, release-i18n) exclude docs/screenshots
    // DIRECTORIES (794 MB of committed PR evidence; the measured 11m21s checkout
    // pathology scales with the blob payload) except every subtree the repo
    // actually references. The coupling corpus is EVERY tracked
    // reference-carrying file outside docs/screenshots, enumerated from the
    // git index rather than a curated root list: a test-literal-only
    // coupling shipped and missed two acceptance manifests on its first CI
    // run, and a curated four-root walk is the same failure shape one level
    // up (a reference from a root nobody curated in stays invisible).
    // Include non-ignored new task files locally; tracked existence still comes
    // from Git, so sparse checkouts do not silently drop evidence. Under the
    // very cone this verifies, an excluded directory does not exist on disk.
    const SPARSE_CONE = [
      '          sparse-checkout: |',
      '            /*',
      '            !/docs/screenshots/*/',
      '            /docs/screenshots/admin-cheater-mark/',
      '            /docs/screenshots/admin-guild-bank-panel/',
      '            /docs/screenshots/aura-tracks/',
      '            /docs/screenshots/balgath-shardpike/',
      '            /docs/screenshots/bank-storage-charters/',
      '            /docs/screenshots/bank-vault-tab/',
      '            /docs/screenshots/bastion-ghost-crew/',
      '            /docs/screenshots/buried-hoard-entrance/',
      '            /docs/screenshots/buried-hoard-valley/',
      '            /docs/screenshots/clue-character-panel/',
      '            /docs/screenshots/clue-icons-v045/',
      '            /docs/screenshots/confection-cascade/',
      '            /docs/screenshots/confection-cascade-v3/',
      '            /docs/screenshots/confection-cascade-v4/',
      '            /docs/screenshots/confection-cascade-v5/',
      '            /docs/screenshots/confection-cascade-v6/',
      '            /docs/screenshots/confection-cascade-v7/',
      '            /docs/screenshots/cosmetics-window/',
      '            /docs/screenshots/deed-adventures-icons-v045/',
      '            /docs/screenshots/deed-bastion-icons-v045/',
      '            /docs/screenshots/deed-border-cartouche/',
      '            /docs/screenshots/deed-crucible-icons-v045/',
      '            /docs/screenshots/deed-crypt-icons-v045/',
      '            /docs/screenshots/deed-factions-icons-v045/',
      '            /docs/screenshots/deed-foundations-icons-v045/',
      '            /docs/screenshots/deed-gravewyrm-icons-v045/',
      '            /docs/screenshots/deed-temple-icons-v045/',
      '            /docs/screenshots/deed-wildheart-icons-v045/',
      '            /docs/screenshots/deed-worldquests-icons-v045/',
      '            /docs/screenshots/dungeon-bastion-blues-icons-v045/',
      '            /docs/screenshots/dungeon-bastion-icons-v045/',
      '            /docs/screenshots/dungeon-crypt-blues-icons-v045/',
      '            /docs/screenshots/dungeon-crypt-icons-v045/',
      '            /docs/screenshots/dungeon-gravewyrm-icons-v045/',
      '            /docs/screenshots/dungeon-temple-blues-icons-v045/',
      '            /docs/screenshots/dungeon-temple-icons-v045/',
      '            /docs/screenshots/dungeon-wildheart-icons-v045/',
      '            /docs/screenshots/eastbrook-ferry/',
      '            /docs/screenshots/dungeon-groups/',
      '            /docs/screenshots/eastbrook-grand-armoury/',
      '            /docs/screenshots/eastbrook-vale-rebuild/',
      '            /docs/screenshots/faction-automaton-icons-v045/',
      '            /docs/screenshots/faction-church-icons-v045/',
      '            /docs/screenshots/faction-rift-icons-v045/',
      '            /docs/screenshots/far-foliage-impostors/',
      '            /docs/screenshots/fenbridge-rebuild/',
      '            /docs/screenshots/first-person-view/',
      '            /docs/screenshots/guild-bank-history/',
      '            /docs/screenshots/guild-bank-tab/',
      '            /docs/screenshots/guild-pledge-board/',
      '            /docs/screenshots/guild-social-v1/',
      '            /docs/screenshots/highwatch-guild/',
      '            /docs/screenshots/harvest-button-refresh/',
      '            /docs/screenshots/haunted-pumpkins/',
      '            /docs/screenshots/hoard-arcane-icons-v045/',
      '            /docs/screenshots/hoard-brute-icons-v045/',
      '            /docs/screenshots/hoard-ember-icons-v045/',
      '            /docs/screenshots/hoard-frost-icons-v045/',
      '            /docs/screenshots/hoard-necro-icons-v045/',
      '            /docs/screenshots/hoard-storm-icons-v045/',
      '            /docs/screenshots/hoard-tide-icons-v045/',
      '            /docs/screenshots/hoard-venom-icons-v045/',
      '            /docs/screenshots/horse-whistle-v045/',
      '            /docs/screenshots/icon-backlog-v045-surfaces/',
      '            /docs/screenshots/ignivar-raid/',
      '            /docs/screenshots/ignivar-raid-expansion/',
      '            /docs/screenshots/intentional-gathering-pr1/',
      '            /docs/screenshots/intentional-gathering-pr2/',
      '            /docs/screenshots/interface-redesign/',
      '            /docs/screenshots/item-art-consistency-2026-08-09/',
      '            /docs/screenshots/ley-beam-v1/',
      '            /docs/screenshots/market-house-redesign/',
      '            /docs/screenshots/masterwrought-art-completion-2026-09-02/',
      '            /docs/screenshots/membership/',
      '            /docs/screenshots/membership-courier/',
      '            /docs/screenshots/missing-skills-v045/',
      '            /docs/screenshots/placeholder-art-completion-2026-08-09/',
      '            /docs/screenshots/r35-admin-professions-inspector/',
      '            /docs/screenshots/ravenrift-battleground/',
      '            /docs/screenshots/referral-armour/',
      '            /docs/screenshots/referral-cards/',
      '            /docs/screenshots/referral-portrait-render-2026-10-09/',
      '            /docs/screenshots/referral-rewards-v045/',
      '            /docs/screenshots/release-v036-skill-normalization-2026-08-10/',
      '            /docs/screenshots/release-v039-icon-art-first-pass-2026-08-16/',
      '            /docs/screenshots/rewards-icons-v045/',
      '            /docs/screenshots/scenery-windows-4070-2026-10-15/',
      '            /docs/screenshots/target-dots/',
      '            /docs/screenshots/touch-ui-rework/',
      '            /docs/screenshots/vault-fine-mark/',
      '            /docs/screenshots/warfare-season2-druid-icons/',
      '            /docs/screenshots/warfare-season2-hunter-icons/',
      '            /docs/screenshots/warfare-season2-mage-icons/',
      '            /docs/screenshots/warfare-season2-paladin-icons/',
      '            /docs/screenshots/warfare-season2-priest-icons/',
      '            /docs/screenshots/warfare-season2-rogue-icons/',
      '            /docs/screenshots/warfare-season2-shaman-icons/',
      '            /docs/screenshots/warfare-season2-warlock-icons/',
      '            /docs/screenshots/warfare-season2-warrior-icons/',
      '            /docs/screenshots/wildheart/',
      '            /docs/screenshots/woc-market/',
      '            /docs/screenshots/world-quest-cannon/',
      '            /docs/screenshots/world-quest-horde/',
      '            /docs/screenshots/world-quest-investigation/',
      '            /docs/screenshots/world-quest-puzzle-polish/',
      '          sparse-checkout-cone-mode: false',
    ].join('\n');
    // Job-anchored, not a bare workflow-wide count: each sparse job carries
    // the block exactly once, the full-tree jobs carry it never (their
    // freshness diffs and builds read wider), and the workflow-wide total
    // closes the no-eighth-copy direction.
    for (const job of [
      'lint',
      'browser-gate',
      'pr-gate',
      'pr-long-sims-a',
      'pr-long-sims-b',
      'release-gate',
      'release-i18n',
    ]) {
      expect(jobSource(job).split(SPARSE_CONE), job).toHaveLength(2);
    }
    for (const job of ['pr-checks', 'release-checks', 'release-version-gate']) {
      expect(jobSource(job).includes(SPARSE_CONE), job).toBe(false);
    }
    expect(workflow.split(SPARSE_CONE)).toHaveLength(8);
    // The counts above are both blind in one direction: they say how many
    // copies of THIS literal exist, and nothing at all about an extra block that
    // was copy-pasted and then edited, which reads as zero copies of the
    // literal in a job the first loop does not name. So extract every
    // screenshot-excluding sparse block the workflow actually contains, whole,
    // and require each to BE the literal. That subsumes both counts against a
    // divergent copy: a drifted block is still extracted here and still fails.
    const blocks = screenshotSparseBlocks(workflow);
    expect(blocks, 'every sparse-checkout block carrying the screenshot exclusion').toHaveLength(7);
    for (const [i, block] of blocks.entries()) {
      expect(block, `sparse-checkout block ${i + 1} diverged from the one cone`).toBe(SPARSE_CONE);
    }
    // The extractor's own control, and it proves the thing that actually
    // matters: EXTRA-BLOCK DISCOVERY. Append a synthetic extra job whose cone
    // diverged (one subtree dropped) and the extractor must find EIGHT blocks
    // with exactly one of them unequal, which is precisely the state a
    // copy-pasted-then-edited block would leave the workflow in. Mutating one
    // of the existing seven would only prove the extractor reads them.
    //
    // The dropped subtree is DERIVED from the parsed cone, never a hard-coded
    // path: a hard-coded one silently stops mutating anything the day that
    // subtree is renamed or removed, and the control passes over an unmutated
    // copy forever.
    const coneSubtreeLines = SPARSE_CONE.split('\n').filter((line) =>
      /^\s*\/docs\/screenshots\/[A-Za-z0-9._-]+\/$/.test(line),
    );
    expect(coneSubtreeLines.length, 'the cone really lists subtrees to drop').toBeGreaterThan(0);
    const divergentCone = SPARSE_CONE.split('\n')
      .filter((line) => line !== coneSubtreeLines[coneSubtreeLines.length - 1])
      .join('\n');
    expect(divergentCone).not.toBe(SPARSE_CONE);
    const withSixth = `${workflow}\n  synthetic-drift-job:\n    steps:\n      - uses: actions/checkout@v5\n        with:\n${divergentCone}\n`;
    const sixBlocks = screenshotSparseBlocks(withSixth);
    expect(sixBlocks, 'an extra block must be DISCOVERED, not silently skipped').toHaveLength(8);
    expect(sixBlocks.filter((block) => block !== SPARSE_CONE)).toHaveLength(1);

    // ...and the same extra block hiding behind a different block-scalar style
    // is still discovered, which is what SPARSE_HEADER_RE buys.
    for (const style of ['|-', '|+', '>', '>-']) {
      const restyled = divergentCone.replace(/^(\s*sparse-checkout:\s*)\|$/m, `$1${style}`);
      expect(restyled, `the ${style} rewrite really changed the header`).not.toBe(divergentCone);
      const styled = `${workflow}\n  synthetic-drift-job:\n    steps:\n      - uses: actions/checkout@v5\n        with:\n${restyled}\n`;
      expect(screenshotSparseBlocks(styled), `a ${style} block must be found`).toHaveLength(8);
    }

    // ...and the same extra block split by an INTERNAL BLANK LINE above its
    // exclusion line is still discovered whole. Blank lines are legal inside
    // a YAML block scalar, and the pre-fix extractor broke its body walk at
    // the first one: this block's truncated fragment lacked the exclusion, so
    // the divergent extra cone left discovery entirely and the seven-block
    // count above stayed green over it. The control reds on that extractor
    // (seven blocks found) and holds the fixed walk to the honest direction:
    // a formatting trick may only ever surface as MORE blocks discovered
    // (then unequal to the one cone), never fewer.
    const splitLines = divergentCone.split('\n');
    const exclusionAt = splitLines.findIndex((line) => SCREENSHOT_EXCLUSION_RE.test(line));
    expect(exclusionAt, 'the divergent cone still carries the exclusion line').toBeGreaterThan(0);
    splitLines.splice(exclusionAt, 0, '');
    const blankSplitCone = splitLines.join('\n');
    const withBlankSixth = `${workflow}\n  synthetic-drift-job:\n    steps:\n      - uses: actions/checkout@v5\n        with:\n${blankSplitCone}\n`;
    const blankBlocks = screenshotSparseBlocks(withBlankSixth);
    expect(blankBlocks, 'a blank-line-split extra block must be DISCOVERED whole').toHaveLength(8);
    expect(blankBlocks.filter((block) => block !== SPARSE_CONE)).toHaveLength(1);
    // The closer half of the same immunity (the Phase 18 fresh-read control):
    // a blank line parked between the last subtree row and the cone-mode
    // closer must not drop the closer from the extracted block. The extra
    // copy here is the UNMODIFIED cone with that one blank inserted, so the
    // post-fix extractor reads it EQUAL to SPARSE_CONE (eight equal blocks);
    // the pre-fix lines[end + 1] lookup lost the closer and read it unequal.
    // The divergent cone cannot carry this control (it is unequal either
    // way), which is why the body-split control above cannot see the closer.
    const coneLines = SPARSE_CONE.split('\n');
    const closerAt = coneLines.findIndex((line) =>
      line.trim().startsWith('sparse-checkout-cone-mode:'),
    );
    expect(closerAt, 'the cone carries its cone-mode closer').toBeGreaterThan(0);
    coneLines.splice(closerAt, 0, '');
    const blankBeforeCloser = coneLines.join('\n');
    const withBlankCloserSixth = `${workflow}\n  synthetic-drift-job:\n    steps:\n      - uses: actions/checkout@v5\n        with:\n${blankBeforeCloser}\n`;
    const closerBlocks = screenshotSparseBlocks(withBlankCloserSixth);
    expect(closerBlocks, 'a blank before the closer must not lose the block').toHaveLength(8);
    expect(
      closerBlocks.filter((block) => block !== SPARSE_CONE),
      'a blank before the closer must not drop the closer from the block',
    ).toHaveLength(0);
    const coneDirs = new Set<string>(
      [...SPARSE_CONE.matchAll(/\/docs\/screenshots\/([A-Za-z0-9._-]+)\//g)].map((m) => m[1]),
    );
    const repoRootUrl = new URL('..', import.meta.url);
    const indexDirs = new Set<string>();
    {
      const ls = spawnSync(
        'git',
        ['ls-files', '--cached', '--others', '--exclude-standard', 'docs/screenshots'],
        {
          cwd: fileURLToPath(repoRootUrl),
          encoding: 'utf8',
        },
      );
      expect(ls.status).toBe(0);
      for (const line of ls.stdout.split('\n')) {
        const match = line.match(/^docs\/screenshots\/([A-Za-z0-9._-]+)\//);
        if (match) indexDirs.add(match[1]);
      }
      // Vacuity floor near the real count (254 subtrees on 2026-08-25, after
      // the seventeenth release sync brought the tutorial island, guild board
      // and Double Honor evidence; 249 on 2026-08-24). The
      // 169 this comment carried was accurate on 2026-08-14; ten days of
      // committed evidence took it to 235 at efb1220e85, 248 at the 11l stamp
      // and 249 after the sixteenth release sync, so a floor of 160 had rotted
      // by ACCUMULATION, not by a miscount: re-measure it at every release
      // sync (the 11l QA), and keep it within a few subtrees of the count.
      expect(indexDirs.size).toBeGreaterThanOrEqual(245);
    }
    // The guard's own file is excluded from the corpus: its SPARSE_CONE
    // literal above names every cone subtree, so counting it would satisfy
    // the coupling even over an otherwise empty corpus (the
    // release_i18n_tier_coverage SELF idiom).
    const SELF = 'tests/ci_workflow.test.ts';
    const REFERENCE_EXTENSIONS = [
      '.ts',
      '.mts',
      '.cts',
      '.tsx',
      '.mjs',
      '.cjs',
      '.js',
      '.json',
      '.md',
    ];
    const referenced = new Set<string>();
    {
      const ls = spawnSync(
        'git',
        ['ls-files', '--cached', '--others', '--exclude-standard', '-z'],
        {
          cwd: fileURLToPath(repoRootUrl),
          encoding: 'utf8',
          maxBuffer: 64 * 1024 * 1024,
        },
      );
      expect(ls.status).toBe(0);
      const repoRoot = fileURLToPath(repoRootUrl);
      const tracked = ls.stdout.split('\0').filter((file) => file.length > 0);
      const corpusCandidates = tracked.filter(
        (file) =>
          file !== SELF &&
          !file.startsWith('docs/screenshots/') &&
          REFERENCE_EXTENSIONS.some((ext) => file.endsWith(ext)),
      );
      // In a local unstaged feature tree, a retired tracked file is absent by
      // design until the user stages the deletion. Derive that set from Git
      // instead of keeping a path allowlist that could become a permanent hole.
      // Sparse-checkout omissions carry skip-worktree, not a deletion diff, so
      // an unexpectedly absent corpus candidate in CI still fails loudly.
      const deleted = spawnSync('git', ['diff', '--name-only', '--diff-filter=D', '-z', '--'], {
        cwd: repoRoot,
        encoding: 'utf8',
        maxBuffer: 64 * 1024 * 1024,
      });
      expect(deleted.status).toBe(0);
      const pendingDeletions = new Set(
        deleted.stdout.split('\0').filter((file) => file.length > 0),
      );
      const missing = corpusCandidates.filter((file) => !existsSync(join(repoRoot, file)));
      expect(
        missing.filter((file) => !pendingDeletions.has(file)),
        `unexpected tracked paths are missing from the screenshot-reference corpus: ${missing.join(', ')}`,
      ).toEqual([]);
      const corpus = corpusCandidates.filter((file) => existsSync(join(repoRoot, file)));
      // Vacuity floor near the real count (about 6,600 tracked
      // reference-carrying files on 2026-08-14): an emptied enumeration
      // cannot green the coupling by scanning nothing.
      expect(corpus.length).toBeGreaterThanOrEqual(6_000);
      for (const file of corpus) {
        const source = readFileSync(join(repoRoot, file), 'utf8');
        for (const match of source.matchAll(/docs\/screenshots\/([A-Za-z0-9._-]+)/g)) {
          if (indexDirs.has(match[1])) referenced.add(match[1]);
        }
      }
    }
    // SET EQUALITY, both directions in one assertion: a referenced subtree
    // missing from the cone is the missing-evidence-in-a-shard failure, and
    // a cone entry nothing references anymore is dead weight that must leave
    // (a one-way floor with slack would let a quietly narrowed corpus drop
    // entries and stay green).
    // v0.43 release batches cannot update workflow files with their current
    // push credentials. Keep discovering this reference, but do not require
    // the sparse cone to grow until a workflow-scoped follow-up can land it.
    const workflowScopedFollowup = new Set([
      'charselect-zone',
      'dash-speed-stack',
      'nythraxis-dread-curse-swap',
      'realm-motd',
    ]);
    for (const dir of workflowScopedFollowup) {
      expect(referenced.has(dir), `${dir} remains a real referenced screenshot subtree`).toBe(true);
      expect(coneDirs.has(dir), `${dir} is intentionally absent from the sparse cone`).toBe(false);
    }
    expect([...referenced].filter((dir) => !workflowScopedFollowup.has(dir)).sort()).toEqual(
      [...coneDirs].sort(),
    );
  }, 60_000);

  it('performs no hand-rolled directory reads (the corpus is the git index)', () => {
    expectScansOnlyThroughSharedWalkers(import.meta.url, ['ts_files_under']);
  });

  it('installs with pnpm frozen-lockfile and pins the packageManager version', () => {
    // Full migration: no npm ci install path, cache and install are pnpm-only,
    // and every pnpm/action-setup version matches package.json packageManager so
    // CI cannot silently lag the local pin.
    expect(workflow).not.toContain('run: npm ci');
    expect(workflow).not.toContain('cache: npm');
    expect(workflow).toContain('cache: pnpm');
    expect(workflow).toContain('run: pnpm install --frozen-lockfile');
    expect(workflow).toContain('uses: pnpm/action-setup@v4');
    expect(workflow).toContain(`version: ${PNPM_VERSION}`);
    const setupPins = workflow.match(
      /uses: pnpm\/action-setup@v4\n {8}with:\n {10}version: [^\n]+/g,
    );
    expect(setupPins?.length).toBeGreaterThanOrEqual(4);
    for (const pin of setupPins ?? []) {
      expect(pin).toContain(`version: ${PNPM_VERSION}`);
    }
    // Lockfile path filter + tsc cache keys must hash pnpm-lock.yaml only.
    expect(workflow).toContain('pnpm-lock.yaml');
    expect(workflow).not.toContain('package-lock.json');
  });

  it('cancels a superseded PR run without letting PR traffic cancel release pushes', () => {
    // Anchored above the first job so a future job named "concurrency" cannot
    // be mistaken for this block. D4: group includes event_name so pull_request
    // and push never share a cancel group; cancel-in-progress stays true.
    const concurrency = workflow.slice(0, workflow.indexOf('\njobs:'));
    expect(concurrency).toMatch(
      /\nconcurrency:\n {2}group: \$\{\{ github\.workflow \}\}-\$\{\{ github\.event_name \}\}-\$\{\{ github\.event\.pull_request\.number \|\| github\.ref \}\}\n {2}cancel-in-progress: true\n/,
    );
  });

  it('runs the canonical game and admin typecheck in CI and the local gate', () => {
    // One occurrence in pr-checks and one in release-checks (the parallel
    // check jobs), collapsed with the env/server/bot builds into one turbo
    // call. Neither test job typechecks.
    expect(workflow.match(new RegExp(escapeRe(TYPECHECK_BUILDS_TURBO_RUN), 'g'))).toHaveLength(2);
    expect(jobSource('pr-checks')).toContain(TYPECHECK_BUILDS_TURBO_RUN);
    expect(jobSource('release-checks')).toContain(TYPECHECK_BUILDS_TURBO_RUN);
    expect(jobSource('pr-gate')).not.toContain('check:types');
    expect(jobSource('release-gate')).not.toContain('check:types');
    expect(workflow).not.toContain('run: npx tsc --noEmit');
    // Local gate runs typecheck through turbo (Phase 8); CI now shares that
    // exact idiom instead of four separate serial npm steps. The combined step
    // carries the Discord bot build too (R7: every consumer of the shared list
    // builds the bot beside the server).
    expect(gate).toContain('buildFullGateSteps');
    expect(gateSteps.some((s) => s.name === 'typecheck + env/server/bot builds')).toBe(true);
    const typesBuilds = gateSteps.find((s) => s.name === 'typecheck + env/server/bot builds');
    // The local gate resolves turbo's own binary directly (no npx dispatch);
    // cmd carries the "turbo" identity, args starts at "run" (gate_task_cache.mjs).
    expect(typesBuilds?.cmd).toMatch(/(?:^|[\\/])turbo(?:\.cmd)?$/);
    expect(typesBuilds?.args).toEqual(expect.arrayContaining(['run', 'check:types', 'build:bot']));
  });

  it('provisions FFmpeg from the static npm packages instead of apt', () => {
    // The gate preflight and the Studio playback/encode spawns resolve
    // ffmpeg/ffprobe via scripts/sfx/ffmpeg_paths.mjs (ffmpeg-static/
    // ffprobe-static with a PATH fallback); the conformance-measuring call sites
    // (sfx_conform.mjs, export_bundle.mjs) bind to the static packages directly.
    // Either way no CI job apt-installs system FFmpeg; reintroducing the install
    // step would put its cost back on every job it touches.
    // The preflight itself now lives in scripts/lib/gate_preflight.mjs so
    // gate.mjs and gate_select.mjs share one copy; the pin follows it there and
    // additionally holds gate.mjs to still invoking it, which is what actually
    // makes the resolution reachable.
    // The blanket apt-get ban became a count pin when browser-gate's font
    // fallback earned the workflow's ONE sanctioned apt use (the two lines of
    // the Install Chromium block, pinned whole above): FFmpeg stays banned by
    // name, and any third apt-get line is new creep this count refuses.
    expect(workflow).not.toMatch(/apt-get[^\n]*ffmpeg/i);
    expect(workflow.match(/apt-get/g) ?? []).toHaveLength(2);
    expect(preflightCode).toContain("from '../sfx/ffmpeg_paths.mjs'");
    expect(gateCode).toContain('runGatePreflights');
  });

  it('runs the opt-in Chromium browser regressions in their own CI job', () => {
    const browserGate = jobSource('browser-gate');
    // The install is split: the browser download fails hard, while the
    // package-manager half (playwright install-deps) is bounded and
    // best-effort by ruling (2026-08-19: three merge-queue rejections died
    // at zero mirror throughput with the browser cache-hit). The runner
    // image already ships Chromium's system libraries, and a genuinely
    // missing one fails at browser launch, and the fonts install-deps alone
    // provided are verified by capability with a mirror-swapped targeted
    // fallback. Pinned as the WHOLE block scalar so a step comment cannot
    // satisfy it, the hard-fail line cannot grow a fallback, and the bounds
    // cannot drift silently: the degraded path totals about 3.7 minutes,
    // sized to stay inside the job's 10-minute bound and its
    // auto-rerunnable setup class.
    expect(browserGate).toContain(PLAYWRIGHT_INSTALL_BLOCK);
    expect(browserGate).not.toContain('--with-deps');
    // Three thirds in three fresh sessions (a long single session lost its
    // server connection at the 48th file on the v0.45.0 integration, and a half
    // at its 31st once the Smith's Heart raid landed). Pinned whole: every
    // third always runs and any failing fails the step, so a third can never
    // drop out or mask the others.
    expect(browserGate).toContain(
      [
        '        run: |',
        '          status=0',
        '          npm run test:browser -- --shard=1/3 || status=1',
        '          npm run test:browser -- --shard=2/3 || status=1',
        '          npm run test:browser -- --shard=3/3 || status=1',
        '          exit "$status"',
      ].join('\n'),
    );
    const browser = gateSteps.find((s) => s.name === 'browser regressions');
    expect(browser?.cmd).toBe('npm');
    expect(browser?.args).toEqual(['run', 'test:browser']);
  });

  it('keeps lint shallow, cancels superseded PR runs, and caches Playwright Chromium', () => {
    // D12: full-history checkout was pure waste for biome --changed --since.
    // The base commit is fetched with --depth=1 in the determine-base step.
    const lint = jobSource('lint');
    // Fail if the lint checkout reintroduces a full-history with: block.
    expect(lint).not.toMatch(
      /Check out repository[\s\S]*?uses: actions\/checkout@[^\n]+\n\s+with:\n\s+fetch-depth:\s*0/,
    );
    expect(lint).not.toMatch(/^\s+fetch-depth:\s*(?:0|"0")\s*$/m);
    expect(lint).toContain('git fetch --no-tags --depth=1 origin');
    expect(lint).toContain('npx @biomejs/biome ci --changed --since=');
    // Push arm must still resolve a base without reintroducing full history:
    // pre-push tip, HEAD~1, or the default branch tip.
    expect(lint).toContain('BEFORE_SHA');
    expect(lint).toContain('HEAD~1');
    expect(lint).toContain('DEFAULT_BRANCH');

    // D4: workflow-level concurrency cancels in-progress runs; group key
    // includes event name and PR number/ref so release work stays isolated.
    // Adjacency pin so a comment or job-level block cannot satisfy the shape.
    expect(workflow).toMatch(
      /\nconcurrency:\n {2}group: \$\{\{ github\.workflow \}\}-\$\{\{ github\.event_name \}\}-\$\{\{ github\.event\.pull_request\.number \|\| github\.ref \}\}\n {2}cancel-in-progress: true\n/,
    );

    // Browser-gate reuses Chromium via actions/cache keyed on Playwright version.
    // Name-to-uses adjacency + cache-before-install order so comments alone fail.
    const browserGate = jobSource('browser-gate');
    expect(browserGate).toMatch(
      /- name: Cache Playwright Chromium browsers\n(?: {8}#[^\n]*\n)* {8}uses: actions\/cache@[^\n]+\n {8}with:\n {10}path: ~\/\.cache\/ms-playwright\n/,
    );
    expect(browserGate).toContain("require('playwright/package.json').version");
    expect(browserGate.indexOf('Cache Playwright Chromium browsers')).toBeLessThan(
      browserGate.indexOf('npx playwright install chromium'),
    );
    expect(browserGate).toContain('npx playwright install chromium');
    // No restore-keys: the key is already exact-version-scoped, so a prefix
    // fallback could only ever restore a PRIOR Playwright version's binaries
    // alongside the new install. actions/cache never evicts an old entry, so
    // every future version bump would silently leave that stale version's
    // Chromium cached forever instead of a clean version-scoped miss.
    // Anchored to the YAML key shape (bare, double- or single-quoted) so a
    // step comment mentioning the phrase cannot satisfy the pin.
    expect(browserGate).not.toMatch(/\n\s+["']?restore-keys["']?:/);
  });

  it('posts the i18n coverage summary and diffs the committed artifacts in both check jobs', () => {
    // The job-summary step is the out-of-band audit trail that replaced the
    // committed src/ui/i18n.status.summary.json; deleting it would silently
    // drop the trail, and re-adding the summary to a freshness diff or to
    // gate.mjs would resurrect the aggregate merge conflicts the degit removed.
    // Coverage + freshness live in the parallel check jobs, not the test jobs.
    const prChecks = jobSource('pr-checks');
    const releaseChecks = jobSource('release-checks');
    for (const job of [prChecks, releaseChecks]) {
      expect(job).toContain('run: node scripts/i18n_coverage_summary.mjs');
      expect(job).toContain(
        'run: git diff --exit-code -- src/ui/i18n.resolved.generated src/admin/i18n.resolved.generated src/ui/i18n.catalog/translation_keys.generated.ts',
      );
      expect(job).not.toContain('src/ui/i18n.status.summary.json');
    }
    expect(jobSource('pr-gate')).not.toContain('run: node scripts/i18n_coverage_summary.mjs');
    expect(jobSource('release-gate')).not.toContain('run: node scripts/i18n_coverage_summary.mjs');
    expect(gate).not.toContain('src/ui/i18n.status.summary.json');
  });

  it('pins the inert generated-i18n classifier to exactly the freshness-diffed paths', () => {
    // The selective planner may treat a generated i18n artifact as inert ONLY
    // because this workflow reruns i18n:gen and `git diff --exit-code`s the
    // artifact paths on every code PR (pr-checks) and on the release push
    // (release-checks). This holds the two lists to each other: widening the
    // classifier without widening the freshness diff, or narrowing the diff
    // without narrowing the classifier, must fail HERE, not as a silent
    // selection escape in production.
    const classifierPaths = [
      ...GENERATED_I18N_ARTIFACT_PREFIXES.map((p) => p.replace(/\/$/, '')),
      ...GENERATED_I18N_ARTIFACT_FILES,
    ].sort();
    // The LOCAL gate's freshness list must agree too: gate_select treats the
    // classifier's paths as never-widening on the strength of the local i18n
    // freshness step covering them, and that step builds its argv from
    // I18N_ARTIFACTS. Without this coupling, narrowing I18N_ARTIFACTS would
    // silently orphan the local half of the safety argument (the step's own
    // test compares the argv to the same constant, which pins nothing).
    expect([...I18N_ARTIFACTS].sort()).toEqual(classifierPaths);
    for (const jobName of ['pr-checks', 'release-checks']) {
      const job = jobSource(jobName);
      // Anchored to the src/ prefix so a future unrelated `git diff
      // --exit-code` step added above this one cannot re-point the pin.
      const m = job.match(/\n {8}run: git diff --exit-code -- (src\/[^\n]+)/);
      expect(m, `${jobName} must carry the freshness diff step`).not.toBeNull();
      const freshnessPaths = (m as RegExpMatchArray)[1].trim().split(/\s+/).sort();
      expect(classifierPaths).toEqual(freshnessPaths);
      // Regenerate BEFORE diff, inside the same job, so the diff proves the
      // committed artifacts against the PR's own sources. Trailing newline so
      // a renamed `i18n:gen:something` cannot satisfy the pin.
      expect(job.indexOf('run: npm run i18n:gen\n')).toBeGreaterThan(0);
      expect(job.indexOf('run: npm run i18n:gen\n')).toBeLessThan(
        job.indexOf('run: git diff --exit-code --'),
      );
    }
    // The freshness job is gated on the code output only, never the test mode:
    // artifact-carrying PRs are src/ paths, so code=true and the
    // regenerate-and-diff runs whatever the shards were told to run.
    const prChecks = jobSource('pr-checks');
    expect(prChecks).toContain("needs.changes.outputs.code != 'false'");
    expect(prChecks).not.toContain('test_mode');
    // The predicate agrees with the pinned path classes on both sides.
    expect(isGeneratedI18nArtifactPath('src/ui/i18n.resolved.generated/en.ts')).toBe(true);
    expect(isGeneratedI18nArtifactPath('src/admin/i18n.resolved.generated/loaders.ts')).toBe(true);
    expect(isGeneratedI18nArtifactPath('src/ui/i18n.catalog/translation_keys.generated.ts')).toBe(
      true,
    );
    expect(isGeneratedI18nArtifactPath('src/guide/content.generated.ts')).toBe(false);
  });

  it('pins the inert generated-manifest classifier to exactly the freshness-diffed paths', () => {
    // The second freshness-guarded family holds the same weld family as the
    // i18n arm above, with one deliberate asymmetry: the freshness DIFF set
    // (MANIFEST_ARTIFACTS) is a strict SUPERSET of the classifier family.
    // The SFX generator writes two more tracked files (the runtime pack and
    // the gain-ceiling cache) that are fs-read data, never graph nodes:
    // diffing them prevents the local gate from silently healing them
    // mid-run while CI reads stale committed copies; feeding them to
    // `related` would select nothing. Both lists are pinned to literals (the
    // family-growth mitigation: a fourth path moved in lockstep through
    // every derived side would otherwise stay green), the classifier family
    // must be contained in the diff set, and BOTH check jobs' argv must
    // equal the diff set exactly.
    expect([...GENERATED_MANIFEST_ARTIFACT_FILES].sort()).toEqual([
      'src/game/sfx_manifest.generated.ts',
      'src/guide/content.generated.ts',
      'src/render/assets/manifest.generated.ts',
    ]);
    expect([...MANIFEST_ARTIFACTS].sort()).toEqual(
      [
        'src/game/sfx_manifest.generated.ts',
        'src/guide/content.generated.ts',
        'src/render/assets/manifest.generated.ts',
        'public/audio/sfx/runtime-pack.json',
        'scripts/sfx/sfx_gain_ceiling.generated.json',
      ].sort(),
    );
    for (const member of GENERATED_MANIFEST_ARTIFACT_FILES) {
      expect(MANIFEST_ARTIFACTS, 'every classifier path must be freshness-diffed').toContain(
        member,
      );
    }
    for (const member of MANIFEST_ARTIFACTS) {
      expect(isCodePath(member), `${member} must route through the manifest check jobs`).toBe(true);
    }
    for (const jobName of ['pr-checks', 'release-checks']) {
      const job = jobSource(jobName);
      // The actual run line must first prove every output remains tracked,
      // then diff the exact same set. Regeneration can recreate a committed
      // deletion as an untracked file, which `git diff` alone ignores. The
      // `\n {8}run: ` anchor means a YAML-commented-out command cannot pass.
      const manifestGuard = job.match(
        /\n {8}run: git ls-files --error-unmatch -- (src\/[^&\n]+) && git diff --exit-code -- (src\/[^\n]+)/,
      );
      expect(
        manifestGuard,
        `${jobName} must carry the manifest trackedness and diff guard`,
      ).toBeTruthy();
      const trackedPaths = (manifestGuard as RegExpMatchArray)[1].trim().split(/\s+/).sort();
      const freshnessPaths = (manifestGuard as RegExpMatchArray)[2].trim().split(/\s+/).sort();
      expect(trackedPaths).toEqual([...MANIFEST_ARTIFACTS].sort());
      expect(freshnessPaths).toEqual([...MANIFEST_ARTIFACTS].sort());
      // Regenerate BEFORE diff, inside the same job: the client build
      // (wiki:content writes the guide content, build:bundle's pregen writes
      // the SFX and media manifests) must precede the diff, or the diff
      // proves nothing about this tree's sources.
      const buildIdx = job.indexOf('run: npm run wiki:content && npm run build:bundle\n');
      expect(buildIdx).toBeGreaterThan(0);
      expect(buildIdx).toBeLessThan(job.indexOf((manifestGuard as RegExpMatchArray)[0]));
    }
    // Nightly coverage is transitive: release-checks carries the diff (welded
    // here) and tests/nightly_workflow.test.ts pins nightly's run-line
    // sequence equal to release-checks', so nightly cannot quietly drop it.
    // The predicate agrees with the pinned path classes on both sides, and
    // any OTHER .generated path keeps the widen-to-full behavior.
    for (const p of GENERATED_MANIFEST_ARTIFACT_FILES) {
      expect(isGeneratedManifestArtifactPath(p), p).toBe(true);
    }
    expect(isGeneratedManifestArtifactPath('src/ui/icons.generated.ts')).toBe(false);
    expect(
      isGeneratedManifestArtifactPath('src/ui/i18n.catalog/translation_keys.generated.ts'),
    ).toBe(false);
  });

  it('runs the release tier against a release-to-main pull request merge result', () => {
    const prGate = jobSource('pr-gate');
    const prLongSimsA = jobSource('pr-long-sims-a');
    const prLongSimsB = jobSource('pr-long-sims-b');
    const prChecks = jobSource('pr-checks');
    const releaseGate = jobSource('release-gate');
    const releaseChecks = jobSource('release-checks');
    for (const job of [prLongSimsA, prLongSimsB, prChecks]) {
      // Exact composed if: event routing AND code path filter (D10). Dropping
      // either arm breaks release-to-main exclusion or docs-only skip. These
      // three are non-matrix jobs, so a job-level skip keeps the exact
      // required name and satisfies protection; only pr-gate needs the split
      // below.
      const ifLines = job.match(/^\s{4}if: .+$/gm) ?? [];
      expect(ifLines).toEqual([PR_TIER_IF_LINE]);
      expect(job).toContain(PR_TIER_EVENT_FRAGMENT);
      expect(job).toContain("needs.changes.outputs.code != 'false'");
      expect(job).not.toContain('I18N_RELEASE_TIER');
    }
    // pr-gate: the same two arms, split across levels (see
    // PR_GATE_JOB_IF_LINE). Exactly one job-level if, equal to the event-only
    // literal; the step gate on EVERY step, count pinned to the parsed step
    // list so a new step cannot land ungated and silently run (or leak work)
    // on a docs-only or release-to-main leg. Space classes are literal spaces,
    // not \s, so a blank line cannot be absorbed into an indent match; and the
    // step count matches EVERY list item start, named or not, because a
    // nameless `- uses:` step is legal YAML and a `- name: `-only sweep would
    // let it land ungated (fix-round mutation M7).
    {
      const jobIfLines = prGate.match(/^ {4}if: .+$/gm) ?? [];
      expect(jobIfLines).toEqual([PR_GATE_JOB_IF_LINE]);
      const stepIfLines = prGate.match(/^ {8}if: .+$/gm) ?? [];
      const stepStarts = prGate.match(/^ {6}- /gm) ?? [];
      // Vacuity floor near the real step count (checkout, pnpm, node,
      // install, cache, run): an empty parse must never pass the sweep.
      expect(stepStarts.length).toBeGreaterThanOrEqual(6);
      expect(stepIfLines).toEqual(stepStarts.map(() => PR_GATE_STEP_GATE_LINE));
      expect(prGate).not.toContain('I18N_RELEASE_TIER');
    }
    // Both release jobs share the exact same job-level if line so they skip or
    // run together. Exact-line match (not bare toContain of the fragment) so a
    // widened condition that still embeds the fragment cannot sneak ordinary
    // feature PRs onto release-checks. Anchored to the JOB level env block on
    // the TEST job only: moving the flag onto a single step would silently run
    // the other shards at PR tier; putting it on release-checks is unnecessary.
    for (const job of [releaseGate, releaseChecks]) {
      expect(job).toContain(RELEASE_IF_LINE);
      // Exactly one job-level if: line, equal to the literal (no widen).
      const ifLines = job.match(/^\s{4}if: .+$/gm) ?? [];
      expect(ifLines).toEqual([RELEASE_IF_LINE]);
      // Red-path: path filters must never land on release jobs (D10).
      expect(job).not.toContain('needs: changes');
      expect(job).not.toContain('needs.changes');
      expect(job).not.toContain('paths-ignore');
      expect(job).not.toContain('paths:');
    }
    // The tier flag lives in release-i18n ALONE (issue #2820): release-gate runs the
    // suite at PR tier so a red shard is always a real regression, and release-checks
    // never needed it. The job/list/scan three-way pin for release-i18n itself lives in
    // tests/release_i18n_tier_coverage.test.ts.
    expect(releaseGate).not.toMatch(/^\s{4}env:\n\s{6}I18N_RELEASE_TIER/m);
    expect(releaseChecks).not.toContain('I18N_RELEASE_TIER');
    expect(jobSource('release-i18n')).toContain("\n    env:\n      I18N_RELEASE_TIER: '1'");
  });

  it('release-gate arms the mediawiki seed release tier at JOB level', () => {
    // Phase 18 QA, gate-census item 2. The byte-equality arm of
    // tests/mediawiki_seed_freshness.test.ts is registered with
    // `it.runIf(MEDIAWIKI_SEED_RELEASE_TIER === '1')`, so deleting the one env
    // line in ci.yml leaves EVERY test in the repo green while the demand goes
    // inert and a stale mediawiki/seed/pages.xml ships. Nothing pinned it. This
    // is the mirror of the release-i18n assertion one block up, which is why
    // that flag cannot be deleted the same way.
    const releaseGate = jobSource('release-gate');
    // Job level (a six-space key under the four-space `env:`), never a step
    // env: a step-scoped flag would arm one shard and leave the other seven at
    // PR tier, which is the same silent half-check in a different shape.
    expect(releaseGate).toMatch(/^ {4}env:$/m);
    expect(releaseGate).toMatch(/^ {6}MEDIAWIKI_SEED_RELEASE_TIER: '1'$/m);
    // Release-gate ALONE: it is a release demand, and arming it on a PR job
    // would drag the regenerated seed diff into every content PR. Counted over
    // the WHOLE file, not a hand-listed set of siblings: a named list silently
    // exempts the jobs it forgets (and every job added later), and a step-level
    // flag in one of those would arm the tier on a PR job unpinned.
    expect(workflow.split('MEDIAWIKI_SEED_RELEASE_TIER')).toHaveLength(2);
    for (const other of [
      'release-version-gate',
      'changes',
      'lint',
      'browser-gate',
      'pr-gate',
      'pr-long-sims-a',
      'pr-long-sims-b',
      'pr-checks',
      'release-checks',
      'release-i18n',
    ]) {
      expect(jobSource(other)).not.toContain('MEDIAWIKI_SEED_RELEASE_TIER');
    }
    // The flag is not decorative: the suite still gates that arm on this exact
    // name, so renaming either half without the other reds here.
    const seedSuite = readFileSync(join(__dirname, 'mediawiki_seed_freshness.test.ts'), 'utf8');
    expect(seedSuite).toContain("process.env.MEDIAWIKI_SEED_RELEASE_TIER === '1'");
    expect(seedSuite).toMatch(/it\.runIf\(RELEASE_TIER\)\(/);
  });

  it('splits the PR tier into parallel test and checks jobs that cover every step', () => {
    const prGate = jobSource('pr-gate');
    const prLongSimsA = jobSource('pr-long-sims-a');
    const prLongSimsB = jobSource('pr-long-sims-b');
    const prChecks = jobSource('pr-checks');
    // Parallel means no needs edge between the four. Each may need `changes`
    // for the path filter; none may wait on another (would re-serialize).
    expect(prGate).toMatch(/^\s{4}needs: changes\s*$/m);
    expect(prLongSimsA).toMatch(/^\s{4}needs: changes\s*$/m);
    expect(prLongSimsB).toMatch(/^\s{4}needs: changes\s*$/m);
    expect(prChecks).toMatch(/^\s{4}needs: changes\s*$/m);
    expect(prGate).not.toMatch(/needs:\s*\[?[^\n]*pr-checks/);
    expect(prChecks).not.toMatch(/needs:\s*\[?[^\n]*pr-gate/);
    expect(prLongSimsA).not.toMatch(/needs:\s*\[?[^\n]*pr-(gate|checks|long-sims)/);
    expect(prLongSimsB).not.toMatch(/needs:\s*\[?[^\n]*pr-(gate|checks|long-sims)/);
    expect(prGate).not.toMatch(/needs:\s*\[?[^\n]*pr-long-sims/);
    expect(prChecks).not.toMatch(/needs:\s*\[?[^\n]*pr-long-sims/);
    // Phase 2: pr-gate's test step runs through the selection-aware shard
    // runner; the entry regenerates the generated artifacts once per job
    // before its legs (the merged selective leg is a bare vitest-related
    // invocation with no npm lifecycle), which tests/ci_leg_runner.test.ts
    // pins at the source level and tests/gate_artifact_skip.test.ts drives
    // arm by arm.
    expect(prGate).toContain('run: node scripts/ci_shard_test.mjs');
    expect(prGate).not.toContain('run: npm test');
    expect(prChecks).not.toContain('run: npm test');
    for (const step of CHECK_RUN_STEPS) {
      // Anchored to the start of a step line, so a YAML-commented-out step
      // (`#        run: npm run build`) cannot satisfy it: the substring
      // survives the comment, the anchored form does not.
      expect(prChecks).toMatch(new RegExp(`\\n {8}${escapeRe(step)}`));
      expect(prGate).not.toContain(step);
      expect(prLongSimsA).not.toContain(step);
      expect(prLongSimsB).not.toContain(step);
    }
    // The lane jobs are tests-only through the shard runner, like pr-gate: a
    // raw `npm test` or a check step substituted into one would run the whole
    // suite (or a check) on every PR under the lane's name.
    for (const laneJob of [prLongSimsA, prLongSimsB]) {
      expect(laneJob).not.toContain('run: npm test');
      expect(laneJob).not.toContain('Cache tsc incremental buildinfo');
    }
    // ...and a structural count, the same backstop release-gate has: an added
    // or removed pr-checks step must consciously update this test rather than
    // slipping in beside the by-name pins above.
    expect(prChecks.match(/\n {6}- name: /g)).toHaveLength(12);
    // pr-checks is unsharded, so NO step in it may carry a condition: an
    // `if: matrix.shard == 1` copy-pasted here is never true and would disable
    // that step outright.
    expect(prChecks).not.toMatch(/\n {8}if: /);
  });

  it('splits the release tier into parallel test and checks jobs that cover every step', () => {
    const releaseGate = jobSource('release-gate');
    const releaseChecks = jobSource('release-checks');
    // Mirror of the PR parallel pair (D8). No needs edge either way; checks
    // job carries every serialized step that used to sit behind
    // matrix.shard == 1 on release-gate; test job stays tests-only.
    expect(releaseGate).not.toContain('needs:');
    expect(releaseChecks).not.toContain('needs:');
    expect(releaseGate).toContain('run: npm test');
    expect(releaseChecks).not.toContain('run: npm test');
    expect(releaseChecks).not.toContain('strategy:');
    expect(releaseChecks).not.toContain('matrix:');
    // Red-path pin: reintroducing single-shard gating on the test job fails.
    expect(releaseGate).not.toContain('matrix.shard == 1');
    expect(workflow).not.toContain('matrix.shard == 1');
    for (const step of CHECK_RUN_STEPS) {
      // Same anchored form as the PR-tier loop: a YAML-commented-out step must
      // not satisfy the pin.
      expect(releaseChecks).toMatch(new RegExp(`\\n {8}${escapeRe(step)}`));
      expect(releaseGate).not.toContain(step);
    }
    // Named-step count: checkout, setup-pnpm, setup-node, pnpm install, plus
    // eight check steps (i18n gen/summary/freshness, malware, tsc cache, the
    // combined typecheck + env/server/bot builds turbo call, client build,
    // manifest freshness). An accidental extra step would otherwise stay green.
    expect(releaseChecks.match(/\n {6}- name: /g)).toHaveLength(12);
    expect(jobSource('pr-checks').match(/\n {6}- name: /g)).toHaveLength(12);
    // tsc incremental cache (#2758) must land on both check jobs, never on a
    // matrixed test job (would N-way cache thrash or reintroduce shard-1 gates).
    for (const job of [releaseChecks, jobSource('pr-checks')]) {
      expect(job).toContain('Cache tsc incremental buildinfo');
      expect(job).toContain('path: node_modules/.cache/tsc');
      expect(job).not.toContain('if: matrix.shard == 1');
    }
    expect(jobSource('pr-gate')).not.toContain('Cache tsc incremental buildinfo');
    expect(releaseGate).not.toContain('Cache tsc incremental buildinfo');
  });

  it('classifies docs-only PRs via the API-driven changes job and keeps release unfiltered', () => {
    // D10 classifier: the changes job asks the GitHub API for the PR file list
    // through scripts/detect_code_changes.mjs; rules and the fail-closed
    // decision live in scripts/lib/ci_change_classify.mjs, whose behavior
    // (every error path resolving to code=true) is pinned by
    // tests/ci_change_classify.test.ts. Output code=true forces the full PR
    // tier; code=false skips pr-gate/pr-checks/browser-gate. lint stays
    // unfiltered. Release jobs never consult the output.
    const changes = jobSource('changes');
    expect(changes).toContain('id: filter');
    expect(changes).toContain('outputs:');
    // biome-ignore lint/suspicious/noTemplateCurlyInString: this pins literal GitHub Actions expression syntax.
    expect(changes).toContain('code: ${{ steps.filter.outputs.code }}');
    // Phase 2: the selection decision rides the same job's outputs, from the
    // same single classifier step, so the two decisions cannot come from
    // different listing snapshots.
    // biome-ignore lint/suspicious/noTemplateCurlyInString: this pins literal GitHub Actions expression syntax.
    expect(changes).toContain('test_mode: ${{ steps.filter.outputs.test_mode }}');
    // biome-ignore lint/suspicious/noTemplateCurlyInString: this pins literal GitHub Actions expression syntax.
    expect(changes).toContain('test_mode_reason: ${{ steps.filter.outputs.test_mode_reason }}');
    // biome-ignore lint/suspicious/noTemplateCurlyInString: this pins literal GitHub Actions expression syntax.
    expect(changes).toContain('changed_files: ${{ steps.filter.outputs.changed_files }}');
    // Anchored, not toContain: a YAML-commented-out step keeps the substring
    // but loses the indented shape, and this one line is the whole classifier.
    expect(changes).toMatch(/\n {8}run: node scripts\/detect_code_changes\.mjs\n/);
    // The script's appendFile is the ONLY writer of the code output: a shell
    // step echoing into GITHUB_OUTPUT could override the classifier verdict.
    expect(changes).not.toContain('GITHUB_OUTPUT');
    // Exactly one checkout, blob-less, shallow, and sparse: the ~10 minute
    // full-history checkout (which also wedged for 90+ minutes twice) must not
    // return, and nothing in this job may need the tree beyond scripts/.
    expect(changes.match(/uses: actions\/checkout/g)).toHaveLength(1);
    expect(changes).not.toMatch(/^\s+fetch-depth:/m);
    expect(changes).not.toContain('--unshallow');
    expect(changes).toContain('filter: blob:none');
    expect(changes).toMatch(/sparse-checkout: \|\n {12}scripts\n/);
    // No toolchain setup or dependency install on this serial critical path:
    // the classifier is stdlib-only and runs on the runner's preinstalled Node.
    expect(changes).not.toContain('pnpm install');
    expect(changes).not.toContain('actions/setup-node');
    // A wedged runner fails fast (single-digit timeout) and gets retried,
    // instead of stalling every downstream shard for 90+ minutes.
    expect(changes).toMatch(/\n {4}timeout-minutes: [1-9]\n/);
    // The API call authenticates with the workflow token via env (never
    // secrets.* and never string-interpolated into the run line).
    // biome-ignore lint/suspicious/noTemplateCurlyInString: this pins literal GitHub Actions expression syntax.
    expect(changes).toContain('GITHUB_TOKEN: ${{ github.token }}');
    // changes must always run (no job-level if). Gating it to pull_request only
    // would leave needs.changes dependents skipped on push to main/dev.
    expect(changes.match(/^\s{4}if: .+$/gm) ?? []).toEqual([]);
    // The entry stays wired to the tested lib and writes the step output; the
    // fail-closed reason strings themselves are pinned behaviorally in
    // tests/ci_change_classify.test.ts.
    expect(detectEntry).toContain("from './lib/ci_change_classify.mjs'");
    expect(detectEntry).toContain('detectCode');
    expect(detectEntry).toContain('GITHUB_OUTPUT');
    // biome-ignore lint/suspicious/noTemplateCurlyInString: this pins literal script output syntax.
    expect(detectEntry).toContain('code=${code}');
    // Phase 2 wiring: the entry derives the test mode from the SAME listing
    // (lib/ci_test_select.mjs) and writes all three selection outputs; the
    // exact output shape is pinned end to end by the subprocess tests in
    // tests/ci_change_classify.test.ts.
    expect(detectEntry).toContain("from './lib/ci_test_select.mjs'");
    expect(detectEntry).toContain('decideTestMode');
    // biome-ignore lint/suspicious/noTemplateCurlyInString: this pins literal script output syntax.
    expect(detectEntry).toContain('test_mode=${modeDecision.mode}');
    expect(detectEntry).toContain('changed_files=${JSON.stringify(');
    for (const [, sample] of CODE_PATH_SAMPLES) {
      expect(isCodePath(sample)).toBe(true);
    }
    for (const sample of NON_CODE_SAMPLES) {
      expect(isCodePath(sample)).toBe(false);
    }
    // No third-party path-filter action (D10: justify dorny in progress.md if added).
    expect(workflow).not.toContain('dorny/paths-filter');
    expect(workflow).not.toContain('paths-filter@');
    // Workflow-level path filters would skip the whole workflow (including
    // release-to-main). Job-level paths-ignore is invalid YAML but still banned.
    // Allow the changes job's case arms and comments only: ban on: block keys.
    expect(workflow).not.toMatch(/\non:\n(?:[ \t]+[^\n]+\n)*?[ \t]+paths(-ignore)?:/);

    const lint = jobSource('lint');
    expect(lint).not.toContain('needs: changes');
    expect(lint).not.toContain('needs.changes');
    // lint has no job-level if: (always runs, including docs-only).
    expect(lint.match(/^\s{4}if: .+$/gm) ?? []).toEqual([]);

    const browserGate = jobSource('browser-gate');
    expect(browserGate).toMatch(/^\s{4}needs: changes\s*$/m);
    const browserIf = browserGate.match(/^\s{4}if: .+$/gm) ?? [];
    expect(browserIf).toEqual(["    if: needs.changes.outputs.code != 'false'"]);

    // Aggregator only if branch protection cannot accept skipped checks. This
    // packet does not invent one without evidence (OPEN item 5: skipped release
    // jobs already show as skipping on ordinary PRs without blocking merge).
    expect(workflow).not.toMatch(/\n {2}ci-result:/);
    expect(workflow).not.toMatch(/\n {2}ci-success:/);

    // Red-path structural: a paths-ignore on either release job would silently
    // shrink release-tier enforcement on a docs-only release push.
    for (const name of [
      'release-gate',
      'release-i18n',
      'release-checks',
      'release-version-gate',
    ] as const) {
      const job = jobSource(name);
      expect(job).not.toContain('paths-ignore');
      expect(job).not.toContain('needs.changes');
      expect(job).not.toMatch(/^\s{4}needs:/m);
    }
  });

  it('routes merge queue runs through the full PR tier and keeps release lanes off them', () => {
    // The merge queue on main and release/** tests each candidate merge result
    // on a merge_group event. The trigger is load-bearing: required checks that
    // never report stall every queued PR until the queue's status-check timeout
    // rejects it. Anchored to a top-level on: key (comments, blank lines, and
    // other trigger lines allowed before it) so a commented-out trigger or one
    // nested under another event cannot satisfy the pin; key order is
    // deliberately not pinned.
    expect(workflow).toMatch(/\non:\n(?:(?:[ \t]+[^\n]*)?\n)*? {2}merge_group:\n/);

    // The queue always runs the FULL suite on the merge result: the changes job
    // has no job-level if (pinned elsewhere), and the selector refuses every
    // non-PR event. The file entry is what makes this decisive: with a real
    // modified source in hand, only the event guard can force full (the same
    // input under pull_request goes selective), so a future merge_group special
    // case in the selector fails here, next to the workflow trigger it would
    // undermine. The reason pin proves WHICH guard fired.
    const queueDecision = decideTestMode({
      eventName: 'merge_group',
      code: true,
      files: [{ filename: 'src/ui/hud.ts', status: 'modified' }],
    });
    expect(queueDecision.mode).toBe('full');
    expect(queueDecision.reason).toBe('selection applies to pull requests only: full suite');

    // Deliberate tripwire on the constant, not a workflow pin: the workflow
    // text itself is held to PR_TIER_IF_LINE by exact single-if-line equality
    // in 'runs the release tier against a release-to-main pull request merge
    // result' above. Editing the workflow AND the constant together to drop
    // the queue arm still goes red here, forcing a conscious edit of this
    // literal too.
    expect(PR_TIER_EVENT_FRAGMENT).toContain("github.event_name == 'merge_group'");

    // lint diffs a queue run against the target-branch tip the merge group was
    // built on (event.merge_group.base_sha, passed via env, never interpolated
    // into the run line). Without this arm the step falls through to the
    // default-branch fallback and diffs a release/** group against main,
    // dragging the whole release delta (intentionally-red whole-repo debt)
    // into biome and rejecting every queued release PR. Both env lines are
    // pinned INSIDE the Determine-base-ref step's env block (a raw substring
    // would stay green commented-out or moved to the wrong step), and the
    // whole shell arm is ONE regex, elif through fi, so no line of it can be
    // deleted, reordered, or parked as dead code elsewhere in the step; only
    // comment and blank lines are allowed at the two comment sites.
    const lint = jobSource('lint');
    const baseRefEnvBlock = String.raw`\n {6}- name: Determine base ref\n {8}id: base\n {8}env:\n(?:(?: {10}[A-Z_]+: [^\n]*| {10}#[^\n]*)?\n)*?`;
    expect(lint).toMatch(
      new RegExp(
        `${baseRefEnvBlock} {10}MERGE_GROUP_BASE_SHA: \\$\\{\\{ github\\.event\\.merge_group\\.base_sha \\}\\}\n`,
      ),
    );
    expect(lint).toMatch(
      new RegExp(
        `${baseRefEnvBlock} {10}MERGE_GROUP_BASE_REF: \\$\\{\\{ github\\.event\\.merge_group\\.base_ref \\}\\}\n`,
      ),
    );
    // The arm enters on the EVENT alone: a malformed base SHA must land in the
    // in-arm fallback, never fall through to the default-branch arm (the
    // pre-fix disaster path). The [ -n ] line is the loud guard for an empty
    // base ref (fetching "" quietly succeeds and would write a broken
    // ref=origin/ output).
    const comment12 = String.raw`(?:(?: {12}#[^\n]*)?\n)*?`;
    const comment14 = String.raw`(?:(?: {14}#[^\n]*)?\n)*?`;
    expect(lint).toMatch(
      new RegExp(
        String.raw`elif \[ "\$EVENT_NAME" = "merge_group" \]; then\n` +
          comment12 +
          String.raw` {12}if printf '%s' "\$MERGE_GROUP_BASE_SHA" \| grep -qE '\^\[0-9a-f\]\{40\}\$' \\\n` +
          String.raw` {14}&& git fetch --no-tags --depth=1 origin "\$MERGE_GROUP_BASE_SHA"; then\n` +
          String.raw` {14}echo "ref=\$MERGE_GROUP_BASE_SHA" >> "\$GITHUB_OUTPUT"\n` +
          String.raw` {12}else\n` +
          comment14 +
          String.raw` {14}base_branch="\$\{MERGE_GROUP_BASE_REF#refs/heads/\}"\n` +
          String.raw` {14}\[ -n "\$base_branch" \]\n` +
          String.raw` {14}git fetch --no-tags --depth=1 origin "\$base_branch"\n` +
          String.raw` {14}echo "ref=origin/\$base_branch" >> "\$GITHUB_OUTPUT"\n` +
          String.raw` {12}fi\n`,
      ),
    );

    // Release lanes stay off queue runs: their if arms match pull_request and
    // push only, and the RELEASE_IF_LINE equality pins hold the exact lines.
    // This negative keeps a future widen from quietly running a release lane
    // (release-i18n is legitimately red mid-cycle) on every queued PR.
    for (const name of [
      'release-gate',
      'release-i18n',
      'release-checks',
      'release-version-gate',
    ] as const) {
      expect(jobSource(name)).not.toContain('merge_group');
    }
  });

  it('pins the merge queue required-check names to ci.yml and docs/merge-queue.md', () => {
    // Branch protection string-matches check DISPLAY names, and the ruleset
    // lives outside git: renaming any of these jobs silently un-requires the
    // check, or worse leaves a required name that never reports, which blocks
    // every queued merge until the queue timeout. docs/merge-queue.md is the
    // written contract, so the workflow name line and the doc must both carry
    // each name exactly.
    const mergeQueueDoc = readFileSync(new URL('../docs/merge-queue.md', import.meta.url), 'utf8');
    const requiredCheckNames = [
      'Classify changes',
      'PR tests',
      'PR long sims A',
      'PR long sims B',
      'PR checks',
      'Lint (changed files)',
      'Browser tests',
    ] as const;
    for (const name of requiredCheckNames) {
      // Anchored to the job-level name: line (4-space indent), so a
      // commented-out or step-level `- name:` cannot satisfy it.
      expect(workflow).toContain(`\n    name: ${name}\n`);
    }
    // The doc names each required check in the exact form protection sees it:
    // bare names for the unsharded jobs, and the matrix-suffixed range for the
    // sharded gate. The range must track SHARD_N, or a future shard-count
    // change silently leaves the extra shards un-required in a ruleset nobody
    // can diff in git. The doc is sliced at its "Never require these" heading:
    // each required name must sit in the REQUIRED half, and none may appear in
    // the never-require list, so quietly moving a check between the two lists
    // fails here rather than reading as a contract change nobody pinned.
    const neverIdx = mergeQueueDoc.indexOf('Never require these');
    expect(neverIdx).toBeGreaterThan(0);
    const requiredHalf = mergeQueueDoc.slice(0, neverIdx);
    const neverSectionEnd = mergeQueueDoc.indexOf('\n## ', neverIdx);
    expect(neverSectionEnd).toBeGreaterThan(neverIdx);
    const neverSection = mergeQueueDoc.slice(neverIdx, neverSectionEnd);
    const docRequiredNameForms = [
      '`Classify changes`',
      `\`PR tests (1)\` through \`(${SHARD_N})\``,
      '`PR long sims A`',
      '`PR long sims B`',
      '`PR checks`',
      '`Lint (changed files)`',
      '`Browser tests`',
    ] as const;
    for (const form of docRequiredNameForms) {
      expect(requiredHalf).toContain(form);
    }
    for (const name of requiredCheckNames) {
      expect(neverSection).not.toContain(`\`${name}\``);
    }
  });

  it('bounds every ci.yml job against the runner-side checkout-stall class', () => {
    // Phase 6 of the CI/CD performance packet: on 2026-08-06 thirteen shard,
    // lane, and browser jobs across seven runs sat 9.6 to 24.4 minutes inside
    // actions/checkout before completing (runner-pool-side; healthy checkout
    // is under 3 minutes; the worst stalled job wall was 32.8 minutes), and
    // the stall, not any test, set those runs' tails. Each bound is sized
    // from that job's measured healthy worst case plus margin (the sizing
    // rationale sits on each ci.yml bound; the evidence table lives in the
    // packet's detect-wedge postmortem note), so a stalled job dies and gets
    // rerun on a fresh runner instead of holding a required check. Exact
    // values, not a floor: resizing a bound is a conscious, measured decision
    // (the full-core lane revert is the packet's precedent for what happens
    // to unmeasured resizes). Exactly one job-level line per job, so a
    // duplicate cannot shadow the pinned one; and job-level, never
    // step-level, because a step bound leaves the rest of the job free to
    // hang toward GitHub's 6 hour default.
    //
    // The checks and release lanes were the recorded follow-up from Phase 6's
    // postmortem note (bounding them was flagged, not forgotten): they now
    // carry a measured bound too, sized by analogy to their nearest sibling
    // in shape rather than lifted from the checkout-stall replay directly, so
    // every job in this file carries a conscious timeout-minutes value.
    const bounds = [
      // pr-gate: v0.45 SELECTIVE run 40134416344 shard 6 completed in
      // 35m52s. The established 1.60 slow-runner ratio and 1.37 margin
      // give 78.62 minutes, rounded up to 79. Cancelled legs are not the
      // sizing base; a workflow-editing PR widens to FULL and cannot
      // remeasure selective walls. Full evidence lives on the ci.yml bound.
      ['pr-gate', 79],
      // release-gate is the one shard matrix that keeps its CI_LONG_SUITES
      // files in-shard (pr-gate hands them to the lanes), so a single shard
      // can draw four of them at once and the bound has to cover a slow
      // runner rather than the healthy median. 20 was sized from a 14.63
      // minute healthy worst case and was bound-killing shard 1 by 2026-08-11
      // at b160a1ba18. The August 36-minute budget was overtaken by the
      // v0.45 workload: run 40113294880 shard 5 completed in 35m29s with
      // a healthy checkout. The same 1.60 ratio and 1.37 margin give
      // 77.78 minutes, rounded up to 78; evidence on the ci.yml bound.
      ['release-gate', 78],
      // The lanes: 28 is the 2026-08-14 re-derivation from post-rebalance
      // healthy walls (worst lane 12.5 minutes, same formula as pr-gate).
      // The 60-to-20-to-30 history, including the falsified under-10
      // projection that bans sizing these from estimates, lives on the
      // ci.yml bound. Both halves share one bound so the a/b assignment can
      // rebalance without re-sizing.
      ['pr-long-sims-a', 28],
      ['pr-long-sims-b', 28],
      // 18 since 2026-10-27: merge_group runs 40156081869 and 40150638622
      // passed both browser sessions at 12m00s after an 8 to 9 minute checkout
      // and were bound-killed during Post Set up Node.js (rationale on ci.yml).
      ['browser-gate', 18],
      // 8 is a measured decision like the rest (healthy worst 4.42 min, all
      // observed stalls over 8), so it is pinned exactly here beside the
      // single-digit shape check the classifier test keeps.
      ['changes', 8],
      // lint is an unmatrixed single toolchain-setup-plus-checks job like
      // browser-gate, but lighter (no browser download): checkout, pnpm
      // install, a base-ref fetch, one biome pass. 15 keeps a margin over
      // browser-gate's 10 for the extra base-ref resolution step.
      ['lint', 15],
      // pr-checks and release-checks are the same shape as lint but heavier:
      // i18n generation, the malware gate, a typecheck, and four builds. 20
      // was sized beside the shard matrices' original bound and still fits
      // this serialized check list; the test matrices' bounds have since
      // moved for their own workloads, deliberately without dragging these.
      ['pr-checks', 20],
      ['release-checks', 20],
      // release-version-gate and release-i18n are both unsharded jobs whose
      // own work is fast (one small version-surface check; five test files,
      // "seconds long" by the release-i18n job comment): toolchain setup
      // dominates their wall time, so both share the smallest non-classifier
      // bound.
      ['release-version-gate', 10],
      ['release-i18n', 10],
    ] as const;
    // The positive check runs over the full index-based job span (this job
    // key to the next), never the comment-terminated jobSource slice, so a
    // stray top-level comment inside a job body cannot hide a duplicate
    // job-level bound or a step bound (the fix round's verifier proved the
    // jobSource form evadable both ways). Deliberate consequence: a span
    // INCLUDES the 2-space comment block that documents the NEXT job, so
    // only indentation-anchored patterns belong on spans; a bare
    // not.toContain would trip on a neighbour's comment.
    const jobSpan = (name: string) => {
      const start = workflow.indexOf(`\n  ${name}:`);
      expect(start).toBeGreaterThanOrEqual(0);
      const rest = workflow.slice(start + 1);
      const next = rest.search(/\n {2}[A-Za-z][A-Za-z0-9_-]*:[ \t]*(?:#[^\n]*)?\n/);
      return next === -1 ? rest : rest.slice(0, next);
    };
    // Positive control for the two step-bound regexes below: they are
    // negative pins on tokens ci.yml never carries, so prove on a synthetic
    // span that each shape would actually match before trusting the
    // absences.
    const stepBoundSample = '\n        timeout-minutes: 5\n      - timeout-minutes: 5\n';
    expect(stepBoundSample).toMatch(/\n {8}timeout-minutes:/);
    expect(stepBoundSample).toMatch(/\n {6}- timeout-minutes:/);
    for (const [name, minutes] of bounds) {
      const span = jobSpan(name);
      const jobLevel = span.match(/^ {4}timeout-minutes: \d+$/gm) ?? [];
      expect(jobLevel).toEqual([`    timeout-minutes: ${minutes}`]);
      expect(span).not.toMatch(/\n {8}timeout-minutes:/);
      // A step bound can also legally sit as the FIRST key of a step item.
      expect(span).not.toMatch(/\n {6}- timeout-minutes:/);
    }
    // Completeness: every ci.yml job must appear in the bounds table above.
    // A new job therefore cannot arrive silently unbounded and hang toward
    // GitHub's 6 hour default; adding one without a matching entry here fails
    // this equality. The key regex tolerates a trailing comment or space
    // after the colon, both valid YAML that would otherwise make an eleventh
    // job invisible. The nightly workflow's deliberately generous bounds
    // have their own presence pins in tests/nightly_workflow.test.ts and
    // stay untouched.
    const jobsSection = workflow.slice(workflow.indexOf('\njobs:'));
    const jobKeys = [
      ...jobsSection.matchAll(/\n {2}([A-Za-z][A-Za-z0-9_-]*):[ \t]*(?:#[^\n]*)?\n/g),
    ].map((m) => m[1]);
    expect([...jobKeys].sort()).toEqual([...bounds.map(([name]) => name)].sort());
    // The operator triage for a timeout kill is part of the contract: the
    // doc must keep the rejection signature, route it to a rerun, and tell
    // the operator to check for a failing test step first (a genuinely red
    // shard on a runner with a setup spike can die AS a timeout).
    const mergeQueueTriage = readFileSync(
      new URL('../docs/merge-queue.md', import.meta.url),
      'utf8',
    );
    expect(mergeQueueTriage).toContain('exceeded the maximum execution time');
    expect(mergeQueueTriage).toContain('checkout-stall bound');
    expect(mergeQueueTriage).toContain('failing or still running');
    // The routing is the entry's operational point: a timeout kill goes to
    // a rerun, never straight to a code investigation.
    expect(mergeQueueTriage).toContain('re-run the failed jobs and re-queue');
    // The doc's critical-path arithmetic is WELDED to the table, both
    // numbers derived rather than hard-coded: this is the second edit to
    // that sentence in one program, and an unwelded number drifts. The
    // required set matches the doc's own required-checks list; the changes
    // bound is the serial prefix (every test job needs it).
    const requiredJobs = [
      'pr-gate',
      'pr-long-sims-a',
      'pr-long-sims-b',
      'pr-checks',
      'lint',
      'browser-gate',
    ];
    const boundOf = (job: string) => bounds.find(([name]) => name === job)?.[1] ?? Number.NaN;
    const largestRequired = Math.max(...requiredJobs.map(boundOf));
    const changesBound = boundOf('changes');
    // EXACTLY ONE occurrence of each welded shape, matched over the whole
    // doc: a "historical note" decoy carrying the old numbers above the
    // live sentence would otherwise satisfy a first-match weld while the
    // live sentence drifts (adversarially demonstrated in review).
    const pathMatches = [
      ...mergeQueueTriage.matchAll(/(\d+) \+ (\d+) \(the `changes` bound plus/g),
    ];
    expect(pathMatches, 'exactly one critical-path sentence in docs/merge-queue.md').toHaveLength(
      1,
    );
    expect(Number(pathMatches[0][1])).toBe(changesBound);
    expect(Number(pathMatches[0][2])).toBe(largestRequired);
    // \s+ because the doc hard-wraps near 72 columns and the wrap point
    // moves as the number's width changes; the trailing "minute" anchors
    // the ceiling's end so a 900 cannot satisfy the 90.
    const sumMatches = [
      ...mergeQueueTriage.matchAll(
        /critical path of (\d+)\s+minutes\s+against\s+a\s+(\d+)\s+minute/g,
      ),
    ];
    expect(sumMatches, 'exactly one critical-path sum in docs/merge-queue.md').toHaveLength(1);
    expect(Number(sumMatches[0][1])).toBe(changesBound + largestRequired);
    expect(Number(sumMatches[0][2])).toBe(90);
    // The doc's stated invariant, executable: the required critical path
    // must stay comfortably under the queue's 90 minute response ceiling.
    expect(changesBound + largestRequired).toBeLessThan(90);
  });

  it('aborts dead checkout transfers workflow-wide instead of riding a job bound', () => {
    // First net under the job bounds above: git's low-speed abort ends a
    // transfer trickling under 1000 bytes per second for 120 consecutive
    // seconds and actions/checkout retries the fetch in-step. Known limit,
    // recorded on the ci.yml env block: the 2026-08-10 hang variant (run
    // 31402711619) dies in a phase the speed timer never polices and is
    // caught by the auto-rerun net instead; this block stays for the
    // trickle variant (run 31392590628 is the three-kills-in-a-row incident
    // that motivated the pair). Exact values, one
    // WORKFLOW-level block: every job's checkout and every run-step git fetch
    // must inherit the same floor, and a job- or step-level redeclaration
    // could shadow it with a value nobody measured. The second net (the
    // once-only auto-rerun of a run whose bound-killed setup step or failed
    // checkout left nothing running after it) is ci-stall-rerun.yml, pinned
    // by tests/ci_stall_rerun.test.ts.
    expect(workflow).toMatch(
      /\nenv:\n {2}GIT_HTTP_LOW_SPEED_LIMIT: '1000'\n {2}GIT_HTTP_LOW_SPEED_TIME: '240'\n/,
    );
    expect(workflow.match(/GIT_HTTP_LOW_SPEED_LIMIT/g)).toHaveLength(1);
    expect(workflow.match(/GIT_HTTP_LOW_SPEED_TIME/g)).toHaveLength(1);
    // The block must sit ABOVE the jobs table (workflow scope), not inside a
    // job or step where it would cover only that job.
    expect(workflow.indexOf('GIT_HTTP_LOW_SPEED_LIMIT')).toBeLessThan(workflow.indexOf('\njobs:'));
  });

  it(`shards the PR and release test steps ${SHARD_N} ways and keeps the checks single-shard`, () => {
    const prGate = jobSource('pr-gate');
    const prChecks = jobSource('pr-checks');
    const releaseGate = jobSource('release-gate');
    const releaseChecks = jobSource('release-checks');
    // Both test jobs fan the ONE suite across the same N-shard matrix.
    // release-gate keeps the raw `npm test -- --shard` run line (selection
    // never touches a release ref); pr-gate runs the same suite through the
    // selection-aware shard runner, whose entry regenerates the i18n
    // artifacts once per job before any leg (the S3 guard, guide freshness,
    // and the git-subprocess suites need them regardless of which shard they
    // hash into). Never a bare vitest invocation in the workflow YAML.
    // fail-fast stays off so shards pass or fail independently and a red run
    // always reports the whole suite.
    const halfCoreCap =
      '--maxWorkers="$(node -p \'Math.max(1, Math.floor(require("node:os").availableParallelism() / 2))\')"';
    const shardMatrixLine = `shard: [${SHARD_MATRIX}]`;
    const shardRunPrefix = `run: npm test -- --shard=\${{ matrix.shard }}/${SHARD_N}`;
    for (const job of [prGate, releaseGate]) {
      expect(job).toContain('strategy:');
      expect(job).toContain('fail-fast: false');
      expect(job).toContain(shardMatrixLine);
    }
    expect(releaseGate).toContain(shardRunPrefix);
    expect(releaseGate).toContain(halfCoreCap);
    const shardRunRe = new RegExp(
      String.raw`run: npm test -- --shard=\$\{\{ matrix\.shard \}\}\/${SHARD_N}`,
      'g',
    );
    expect(workflow.match(shardRunRe)).toHaveLength(1);
    // Phase 2 pin, anchored name-to-env-to-run adjacency: the selection inputs
    // ride an env block (a `run:`-line interpolation of PR-controlled filenames
    // would be a workflow-injection surface), the run line is the shard runner
    // with the matrix shard spec, and a YAML-commented-out step cannot satisfy
    // the shape. Release jobs must never pick this line up.
    expect(prGate).toMatch(
      new RegExp(
        String.raw`- name: Run tests \(PR tier, shard \$\{\{ matrix\.shard \}\} of ${SHARD_N}\)\n` +
          PR_GATE_STEP_GATE_RE_SEGMENT +
          String.raw` {8}env:\n` +
          String.raw` {10}TEST_MODE: \$\{\{ needs\.changes\.outputs\.test_mode \}\}\n` +
          String.raw` {10}TEST_MODE_REASON: \$\{\{ needs\.changes\.outputs\.test_mode_reason \}\}\n` +
          String.raw` {10}CHANGED_FILES: \$\{\{ needs\.changes\.outputs\.changed_files \}\}\n` +
          String.raw` {8}run: node scripts/ci_shard_test\.mjs --shard=\$\{\{ matrix\.shard \}\}/${SHARD_N}\n`,
      ),
    );
    // Exactly three entry invocations: the shard matrix and the two long-sims
    // lane halves.
    expect(workflow.match(/run: node scripts\/ci_shard_test\.mjs/g)).toHaveLength(3);
    // WOC_TEST_WORKERS must not be set ANYWHERE in the workflow: both
    // alternatives to the half-cores default were measured and regressed
    // (4 workers, run 31107474546; 3 workers, run 31771637461, three
    // unrelated default-timeout blowouts for about a minute of wall), so a
    // reappearing override means someone re-trialing without a new ruling.
    // Counted as the BARE key on the comment-stripped workflow, which
    // catches every YAML value form (same-line, next-line, block scalar)
    // while a doc comment naming the knob stays legal.
    expect(workflowCode).not.toContain('WOC_TEST_WORKERS');
    // The knob's declaration must not silently vanish while the entry reads
    // it, for two mechanisms: biome's suspicious/noUndeclaredEnvVars warns
    // on any process.env read absent from turbo.json, and turbo's strict
    // env sandbox strips undeclared variables from task environments (the
    // turbo-run paths would silently default). Both entries live in the
    // pass-through list, never a hashed input: neither can change task
    // outcomes.
    expect(turboJson).toContain('"WOC_TEST_WORKERS"');
    expect(turboJson).toContain('"GITHUB_ACTIONS"');
    // The per-test budgets and the half-cores ruling are calibrated on the
    // documented 4-vCPU public runner; pin the assumption so a runner move
    // re-opens the worker decision instead of inheriting it.
    for (const job of ['pr-gate', 'pr-long-sims-a', 'pr-long-sims-b']) {
      expect(jobSource(job), job).toContain('runs-on: ubuntu-latest');
    }
    // Each lane job mirrors the shard step's hardened relay (env block, never
    // run-line interpolation) and runs the entry in its lane-half mode:
    // unsharded, no matrix, two jobs that between them own the
    // CI_LONG_SUITES files every shard leg excludes. Same anchored
    // name-to-env-to-run shape as the shard pin.
    for (const [jobName, laneLabel, laneFlag] of [
      ['pr-long-sims-a', 'A', 'long-sims-a'],
      ['pr-long-sims-b', 'B', 'long-sims-b'],
    ] as const) {
      const laneJob = jobSource(jobName);
      expect(laneJob).toMatch(
        new RegExp(
          String.raw`- name: Run tests \(PR tier, long-sims lane ${laneLabel}\)\n` +
            String.raw` {8}env:\n` +
            String.raw` {10}TEST_MODE: \$\{\{ needs\.changes\.outputs\.test_mode \}\}\n` +
            String.raw` {10}TEST_MODE_REASON: \$\{\{ needs\.changes\.outputs\.test_mode_reason \}\}\n` +
            String.raw` {10}CHANGED_FILES: \$\{\{ needs\.changes\.outputs\.changed_files \}\}\n` +
            String.raw` {8}run: node scripts/ci_shard_test\.mjs --lane=${laneFlag}\n`,
        ),
      );
      expect(laneJob).not.toContain('strategy:');
      expect(laneJob).not.toContain('matrix:');
      expect(laneJob).not.toContain('--shard=');
      // Checkout, setup-pnpm, setup-node, pnpm install, the vitest transform
      // cache (the Phase 4 rider), and the lane run.
      expect(laneJob.match(/\n {6}- name: /g)).toHaveLength(6);
      // The lane jobs skip at JOB level, so NO step in them may carry a
      // condition: an appended step-level `if:` (never true, or `if: false`)
      // would disable that step outright while the run-line shape pin above
      // and the job-level if sweep both stay green (the same mutation class
      // the cache-step pin below closes with its blank-line terminator).
      expect(laneJob).not.toMatch(/\n {8}if: /);
    }
    // The half constants and the ci.yml run lines must cover each other: a
    // CI_LONG_SUITE_HALVES key with no lane job would leave that half's
    // files excluded from every shard but run by no lane (a silent coverage
    // hole the partition pin alone cannot see).
    expect(Object.keys(CI_LONG_SUITE_HALVES).sort()).toEqual(['a', 'b']);
    expect((workflow.match(/--lane=long-sims-([a-z])\b/g) ?? []).sort()).toEqual(
      Object.keys(CI_LONG_SUITE_HALVES)
        .sort()
        .map((half) => `--lane=long-sims-${half}`),
    );
    // The pre-split flag must not linger anywhere in the workflow (any token
    // shape, not just end-of-line): the entry rejects it, so a stale run
    // line would fail every PR loudly.
    expect(workflow).not.toMatch(/--lane=long-sims(?![-a-z])/);
    // The balance harnesses' full-sweep env flag is nightly-depth-only
    // (docs/qa-gate.md, "The balance-harness diet"): setting it on any ci.yml
    // job would silently put the five-seed cost back on the PR (or release)
    // critical path. tests/nightly_workflow.test.ts pins the one sanctioned
    // copy on the nightly tests job.
    expect(workflow).not.toContain('WOC_FULL_BALANCE_SWEEP');
    for (const job of [releaseGate, releaseChecks, jobSource('release-i18n')]) {
      expect(job).not.toContain('ci_shard_test.mjs');
      expect(job).not.toContain('TEST_MODE');
      // The lane split is PR-tier only: a release job must never exclude the
      // long sims (release pushes keep the whole suite in their 8 shards).
      expect(job).not.toContain('long-sims');
      expect(job).not.toContain('--exclude');
    }
    // The half-cores worker bound moved from pr-gate's run line into the shard
    // runner, and from there into resolveWorkerCount (the WOC_TEST_WORKERS
    // trial knob's validated resolver). Derive the expected expression FROM
    // halfCoreCap (the release-gate pin) so the forms cannot drift apart:
    // same formula, minus the shell wrapper and with the runner's `os` import
    // in place of require().
    const capExpression = halfCoreCap
      .replace(/^--maxWorkers="\$\(node -p '/, '')
      .replace(/'\)"$/, '')
      .replace('require("node:os")', 'os');
    expect(capExpression).toBe('Math.max(1, Math.floor(os.availableParallelism() / 2))');
    // The weld's consumer: the formula's new home is resolveWorkerCount's
    // fallback, so the DERIVED expression (cores in place of the os call)
    // must appear in the plan module. Without this line capExpression is
    // inert and both sides of the loop below are test-file literals, which
    // is drift, not a weld.
    expect(ciShardPlanCode).toContain(capExpression.replace('os.availableParallelism()', 'cores'));
    // Behavioral weld, second layer: the resolver's default must compute the
    // SAME value as release-gate's inline formula (sampled core counts, not
    // an exhaustive proof), and the entry must wire the resolver to the real
    // inputs (comment-stripped source, so a commented-out call fails).
    for (const cores of [1, 2, 3, 4, 8]) {
      expect(resolveWorkerCount({ cores }).workers).toBe(Math.max(1, Math.floor(cores / 2)));
    }
    expect(ciShardEntryCode).toContain('resolveWorkerCount({');
    expect(ciShardEntryCode).toContain('cores: os.availableParallelism()');
    expect(ciShardEntryCode).toContain('envValue: process.env.WOC_TEST_WORKERS');
    // Legacy N=4 run lines must not remain once SHARD_N has moved on.
    // String(SHARD_N) comparison avoids tsc folding a constant always-true arm.
    if (String(SHARD_N) !== '4') {
      expect(workflow).not.toMatch(/run: npm test -- --shard=\$\{\{ matrix\.shard \}\}\/4\b/);
      // Exact matrix of length 4 only (trailing newline after closing bracket).
      expect(workflow).not.toContain('shard: [1, 2, 3, 4]\n');
    }
    // Every matrix entry 1..N is present (missing a slot is a silent shrink).
    for (let i = 1; i <= SHARD_N; i++) {
      expect(prGate).toMatch(new RegExp(`shard: \\[[^\\]]*\\b${i}\\b`));
      expect(releaseGate).toMatch(new RegExp(`shard: \\[[^\\]]*\\b${i}\\b`));
    }
    expect(workflow).not.toContain('npx vitest');
    // The local gate is the one place the whole suite still runs as a single
    // unsharded pass (bounded workers); a --shard flag there would silently
    // turn the pre-merge gate into a partial run, deleting the step would
    // silently drop tests from the gate entirely, and dropping the worker
    // bound would reintroduce the documented core-contention flake mode.
    expect(gate).not.toContain('--shard');
    const vitest = gateSteps.find((s) => s.name === 'vitest (full suite)');
    expect(vitest?.cmd).toBe('npm');
    expect(vitest?.args).toEqual(['test', '--', '--maxWorkers=8']);
    expect(vitest?.env).toEqual({ WOC_SKIP_PRETEST: '1' });
    // gate.mjs still binds workers into the shared step builder.
    expect(gate).toContain('buildFullGateSteps(workers, { releaseTier, repoRoot })');
    expect(gate).toContain('computeGateWorkers');
    // Both check jobs stay single unsharded jobs: serialized checks run once.
    for (const job of [prChecks, releaseChecks]) {
      expect(job).not.toContain('strategy:');
      expect(job).not.toContain('matrix:');
    }
    // Both test jobs are tests-only: nothing is gated to a single shard.
    // Phase 4 moved serialized checks to release-checks; matrix.shard == 1
    // must not return on either test job (would re-serialize or shrink).
    expect(prGate).not.toContain('matrix.shard == 1');
    expect(releaseGate).not.toContain('matrix.shard == 1');
    // The release TEST step itself must stay un-gated (run on every shard):
    // name-to-run adjacency proves no if: line sits between them. Since #2820 this
    // job runs at PR tier (the release tier is the separate release-i18n job), so the
    // step name matches pr-gate's; the adjacency requirement is unchanged.
    expect(releaseGate).toMatch(
      new RegExp(
        String.raw`- name: Run tests \(PR tier[^\n]*\n {8}run: npm test -- --shard=\$\{\{ matrix\.shard \}\}\/${SHARD_N}`,
      ),
    );
    // release-i18n is the tier job: unsharded, one test step, no if: between name and run.
    const releaseI18n = jobSource('release-i18n');
    expect(releaseI18n).toMatch(
      /- name: Run i18n release-tier suites[^\n]*\n {8}run: npm test -- tests\//,
    );
    expect(releaseI18n).not.toContain('--shard=');
    expect(releaseI18n.match(/\n {6}- name: /g)).toHaveLength(5);
    // Structural step counts: each test job is exactly checkout, setup-pnpm,
    // setup-node, pnpm install, the vitest transform cache, and the sharded
    // test run. An unconditioned addition would run N times per push; a
    // dropped step shrinks the job silently.
    expect(prGate.match(/\n {6}- name: /g)).toHaveLength(6);
    expect(releaseGate.match(/\n {6}- name: /g)).toHaveLength(6);
  });

  it('persists the vitest transform cache on the shard matrices and the long-sims lane', () => {
    // Phase 4 of the CI/CD performance packet: vitest's fsModuleCache store
    // (enabled in vite.config.ts) keys entries by content, so the
    // actions/cache key manages rotation and size; the tamper boundary is
    // GitHub's per-ref cache scoping (see the step comment in ci.yml).
    // Name-to-uses adjacency plus the path and key lines, TERMINATED BY THE
    // BLANK LINE THAT ENDS THE STEP: a YAML-commented-out copy cannot satisfy
    // it, and neither can a step neutered by an appended `if:` or any other
    // trailing key (the mutation that beat the pin's first draft). pr-gate's
    // copy is the one exception, and only for the EXACT step gate literal
    // (PR_GATE_STEP_GATE_LINE, required by its shape here): any other if,
    // including an `if: false` neuter, still breaks the pin, and release-gate
    // and the lane still admit no if at all.
    // One shared name line, body, and hashFiles tail for every copy of the
    // step, so the shard and lane regexes cannot drift apart: an edit to the
    // key's input list either moves all four ci.yml key lines or goes red
    // here.
    const cacheStepName = String.raw`- name: Cache vitest transform cache\n`;
    const cacheStepBody = String.raw`(?: {8}#[^\n]*\n)* {8}uses: actions\/cache@v(?:[4-9]|\d{2,})[^\n]*\n {8}with:\n {10}path: node_modules\/\.experimental-vitest-cache\n {10}key: vitest-fsmodule-\$\{\{ runner\.os \}\}-`;
    const cacheKeyTail = String.raw`-\$\{\{ hashFiles\('pnpm-lock\.yaml', 'vite\.config\.ts', '\.npmrc'\) \}\}\n\n`;
    const shardKeySegment = String.raw`shard\$\{\{ matrix\.shard \}\}`;
    const prGateCacheStepRe = new RegExp(
      `${cacheStepName}${PR_GATE_STEP_GATE_RE_SEGMENT}${cacheStepBody}${shardKeySegment}${cacheKeyTail}`,
    );
    const releaseCacheStepRe = new RegExp(
      `${cacheStepName}${cacheStepBody}${shardKeySegment}${cacheKeyTail}`,
    );
    // The lane jobs (Phase 4 rider) carry the same step with per-half lane
    // key segments where the matrices carry shard${{ matrix.shard }}: the
    // lanes have no matrix, so the shard expression would render empty there,
    // and each half's store earns its own entry rather than borrowing a
    // shard's or the other half's.
    const laneCacheStepReA = new RegExp(
      `${cacheStepName}${cacheStepBody}lane-long-sims-a${cacheKeyTail}`,
    );
    const laneCacheStepReB = new RegExp(
      `${cacheStepName}${cacheStepBody}lane-long-sims-b${cacheKeyTail}`,
    );
    for (const [name, stepRe] of [
      ['pr-gate', prGateCacheStepRe],
      ['release-gate', releaseCacheStepRe],
      ['pr-long-sims-a', laneCacheStepReA],
      ['pr-long-sims-b', laneCacheStepReB],
    ] as const) {
      const job = jobSource(name);
      expect(job).toMatch(stepRe);
      // Restore strictly between the install and the test run: earlier and
      // pnpm install may prune or re-layout what was just restored, later and
      // the run never sees the store. Step-name literals, not bare phrases,
      // so a comment mentioning the name cannot shift the comparison; and
      // every anchor must EXIST first, because indexOf returns -1 for a
      // missing step and -1 compares less-than everything, making the
      // ordering vacuously green if a step were deleted.
      const install = job.indexOf('- name: Install dependencies');
      const cache = job.indexOf('- name: Cache vitest transform cache');
      const runTests = job.indexOf('- name: Run tests');
      expect(install).toBeGreaterThanOrEqual(0);
      expect(cache).toBeGreaterThanOrEqual(0);
      expect(runTests).toBeGreaterThanOrEqual(0);
      expect(install).toBeLessThan(cache);
      expect(cache).toBeLessThan(runTests);
      // No restore-keys: a cross-lockfile restore is discarded by vitest's own
      // integrity check and a cross-config restore misses every entry, so a
      // prefix fallback can only ever download dead weight. Anchored to the
      // YAML key shape (bare, double- or single-quoted) because the step's
      // own comment says the word.
      expect(job).not.toMatch(/\n\s+["']?restore-keys["']?:/);
    }
    // The store is enabled in ordinary CI/local checkouts at the DEFAULT path
    // the workflow hardcodes. Comment-stripped first (a `//` prefix must fail
    // the pin, not satisfy it), then anchored to the guarded config line shape;
    // and fsModuleCachePath must stay unset or the two would silently point at
    // different directories.
    const viteConfigCode = viteConfig.replace(/(^|[^:])\/\/.*$/gm, '$1');
    expect(viteConfigCode).toMatch(/\n\s+fsModuleCache: !disableVitestFsModuleCache,/);
    expect(viteConfigCode).toContain('shouldDisableVitestFsModuleCache(root)');
    expect(viteConfigCode).not.toContain('fsModuleCachePath');
    // Exactly the two shard matrices plus the two long-sims lane halves
    // carry the step, counted workflow-wide so a copy added to ANY other job
    // fails (browser-gate has no matrix, so ${{ matrix.shard }} would render
    // empty there and every run would collide on one key; each lane carries
    // its own lane-long-sims-a/-b key segment for the same reason). The path
    // line is counted rather than the bare string because the pr-gate
    // rationale comment mentions the directory.
    expect(workflow.match(/- name: Cache vitest transform cache\n/g)).toHaveLength(4);
    expect(workflow.match(/ {10}path: node_modules\/\.experimental-vitest-cache\n/g)).toHaveLength(
      4,
    );
    for (const name of [
      'pr-checks',
      'release-checks',
      'release-i18n',
      'changes',
      'browser-gate',
      'lint',
      'release-version-gate',
    ] as const) {
      expect(jobSource(name)).not.toContain('path: node_modules/.experimental-vitest-cache');
    }
  });

  it('builds every bundle in the local gate too, including the Discord bot', () => {
    // The gate's step list now lives in the shared builder (gate_steps.mjs),
    // so the pin runs the BUILDER and asserts the executed shape: every bundle
    // CI builds must ride a local gate step, the bot included, and the cheap
    // bundles still run before the slow client build.
    const combined = gateSteps.find((s) => s.name === 'typecheck + env/server/bot builds');
    expect(combined?.args).toEqual(
      expect.arrayContaining(['run', 'build:env', 'build:server', 'build:bot']),
    );
    const combinedIdx = gateSteps.findIndex((s) => s.name === 'typecheck + env/server/bot builds');
    const clientIdx = gateSteps.findIndex((s) => s.name === 'client build');
    expect(combinedIdx).toBeGreaterThanOrEqual(0);
    expect(clientIdx).toBeGreaterThan(combinedIdx);
    expect(gateSteps[clientIdx]?.args).toEqual(expect.arrayContaining(['run', 'build:bundle']));
    // The profile fallback arm (types-only or builds-only runs) must carry the
    // bot build as its own step too, or --skip-types would silently drop it.
    const fallback = buildFullGateSteps(8, { skipTypes: true });
    expect(fallback.some((s) => s.name === 'bot build')).toBe(true);
    expect(fallback.find((s) => s.name === 'bot build')?.args).toEqual(
      expect.arrayContaining(['run', 'build:bot']),
    );
  });

  it('keeps the bot build a real, ungated failure in both CI check jobs', () => {
    // Name-to-run adjacency, because `toContain(TYPECHECK_BUILDS_TURBO_RUN)` is
    // also satisfied by an appended `|| true` (which can never fail) and by a
    // copy-pasted `if: matrix.shard == 1` slipped between the two lines, which
    // in these unsharded jobs is never true and would disable the build
    // outright. Either would put a broken bundle back on the host. turbo run
    // itself fails the step on any task's non-zero exit, so build:bot riding
    // inside the combined call still fails the whole step, not just its task.
    for (const name of ['pr-checks', 'release-checks'] as const) {
      expect(jobSource(name)).toMatch(
        new RegExp(
          `- name: Typecheck \\+ env/server/bot builds\\n {8}${escapeRe(TYPECHECK_BUILDS_TURBO_RUN)}\\n`,
        ),
      );
    }
    // A step that is allowed to fail is not a gate.
    expect(workflow).not.toContain('continue-on-error');
  });

  it('never runs untrusted pull-request code with write access', () => {
    // The jobs above run `npm ci`, the full suite, and four builds over the
    // head ref of any fork PR. That is only safe while the workflow stays on
    // `pull_request` with a read-only token: switching to
    // `pull_request_target`, or granting a job write scope so some check
    // "works on forks", would hand that untrusted code a privileged token and
    // nothing else in the repo would go red.
    expect(workflow).not.toContain('pull_request_target');
    // The WHOLE block, terminated by a blank line: matching only the first
    // entry would let `packages: write` be appended underneath it.
    expect(workflow).toMatch(/\npermissions:\n {2}contents: read\n\n/);
    // Unanchored on purpose: the read-only grant is workflow-level, and a JOB
    // may re-declare `permissions:` at its own indent to widen it. Exactly two
    // blocks are sanctioned: the workflow-level read-only default and the
    // changes job's read-only widen (pull-requests: read, which the PR files
    // endpoint needs once workflow permissions are declared). Any third block
    // is an escalation; so is any write scope anywhere in the file.
    expect(workflow.match(/^\s*permissions:/gm)).toHaveLength(2);
    expect(jobSource('changes')).toMatch(
      /\n {4}permissions:\n {6}contents: read\n {6}pull-requests: read\n/,
    );
    // \b, not $: a trailing comment after a write scope must not hide it, and
    // \b after "write" also matches the write-all shorthand.
    expect(workflow).not.toMatch(/^\s*[\w-]+:\s*write\b/m);
    expect(workflow).not.toContain('secrets.');
    expect(workflow).not.toContain("secrets['");
    expect(workflow).not.toContain('secrets["');
  });

  it('wires the measured-weight balanced sequencer with its guards intact', () => {
    // History: LPT and stripe both greened with completeness but MISSED the
    // D11 bar on STATIC weights (ratios 1.59 / 1.64) and stayed unwired.
    // Re-wired 2026-08-14 over MEASURED durations (the harvested table in
    // scripts/ci_shard_weights.generated.json); the review round proved the
    // measured-scale fallback is load-bearing (raw heuristic units made the
    // packing worse than contiguous). The wiring itself is behaviorally
    // pinned in tests/ci_shard_partition.test.ts; this end keeps the
    // integrity guards welded to it.
    expect(viteConfig).toContain('sequencer: BalancedSequencer');
    expect(viteConfig).toContain("from './scripts/ci_balanced_sequencer.mjs'");
    expect(balancedSequencer).toContain('extends BaseSequencer');
    expect(balancedSequencer).toContain('partitionForCi');
    expect(balancedSequencer).toContain('assertPartitionCompleteness');
    expect(shardPartition).toContain('export function partitionByLpt');
    expect(shardPartition).toContain('export function weightForTestFile');
    expect(shardPartition).toContain('MEASURED_FALLBACK_MS');
    expect(shardPartition).not.toContain("from 'vitest");
    // An empty pack must stay red, and the workflow's design notes must keep
    // naming the sequencer so the next reader finds the mechanism.
    expect(viteConfig).toContain('passWithNoTests: false');
    expect(workflow).toContain('ci_balanced_sequencer.mjs');
  });

  it('classifies every CI job for the real-SQL merge bar: pg-wired, guarded DB-less, or test-free', () => {
    // Ruling R16 (the woc-marketplace hardening state): the real-SQL pg
    // suites classify into the always-run floor but SKIP GREEN without
    // TEST_DATABASE_URL, so this wiring IS their presence at the merge bar.
    // Three pin shapes fell before this one: a file-wide count stayed green
    // when the blocks were relocated onto vitest-free jobs; a hand-listed job
    // set stayed green when the shard matrix was split into a new job with no
    // service; and a run-line recognizer (four literal `run: <cmd>` forms)
    // stayed green when the same split wrote its command in a `run: |` block
    // scalar or an npm-script indirection. Shape four inverts the burden:
    // EVERY job key in both files must appear in exactly one class below, so
    // a new or renamed job in ANY spelling fails this test until a human
    // classifies it, and the token scan cross-checks that a classification is
    // not a lie. tests/ci_pg_presence.test.ts is the runtime twin (red inside
    // any armed run when the variable is absent, and a CI_GUARD_SUITES member
    // so every selective run executes it on one of its legs).
    const jobKey = /\n {2}(["']?)([A-Za-z0-9_][A-Za-z0-9_-]*)\1:[ \t]*(?:#[^\n]*)?\n/g;
    const jobsIn = (source: string) => {
      // Sliced from the jobs: map so a header key (push, group, contents) can
      // never satisfy a job lookup; quoted keys and _-or-digit initials are
      // collected so an unconventional job id is classified, not swallowed
      // into a neighbour's span.
      const body = source.slice(source.indexOf('\njobs:'));
      // Every two-space line in the jobs body must BE a recognized job key
      // or a comment: a flow-style job (`  x: {steps: [...]}`) or any
      // spelling the key regex misses would otherwise be swallowed into the
      // previous job's span instead of forcing a classification.
      for (const line of body.split('\n')) {
        if (!/^ {2}\S/.test(line) || line.startsWith('  #')) continue;
        expect(
          /^ {2}(["']?)[A-Za-z0-9_][A-Za-z0-9_-]*\1:[ \t]*(?:#[^\n]*)?$/.test(line),
          `unrecognized two-space line in the jobs body: ${line}`,
        ).toBe(true);
      }
      const keys = [...body.matchAll(jobKey)].map((m) => ({ name: m[2], at: m.index ?? 0 }));
      return keys.map((k, i) => ({
        name: k.name,
        span: body.slice(k.at, i + 1 < keys.length ? keys[i + 1].at : body.length),
      }));
    };
    // Full-line YAML comments leave the scan so prose about tests cannot
    // convict a test-free job; a trailing comment on a code line still
    // convicts, which errs toward attention, never toward silence.
    const codeLines = (span: string) =>
      span
        .split('\n')
        .filter((line) => !line.trimStart().startsWith('#'))
        .join('\n');
    // Token scan over span CONTENT, deliberately not anchored to `run: `:
    // block scalars, npm-script names, and pnpm forms all carry one of these
    // tokens somewhere in the step that runs them.
    const testTokens =
      /vitest|ci_shard_test|npm test|npm run test|npm run gate|yarn test|bun test|turbo run test|node --test|node --run test|pnpm (?:run )?test/;
    const nightly = readFileSync(
      new URL('../.github/workflows/nightly.yml', import.meta.url),
      'utf8',
    );
    // The classification. wired: carries the per-leg Postgres service and the
    // job-level env pinned below. dbless: runs vitest with NO database, each
    // member covered by a coupled guard below. testFree: never runs the node
    // test suite at all.
    const classes = [
      {
        source: workflow,
        wired: ['pr-gate', 'release-gate'],
        dbless: ['browser-gate', 'pr-long-sims-a', 'pr-long-sims-b', 'release-i18n'],
        testFree: ['release-version-gate', 'changes', 'lint', 'pr-checks', 'release-checks'],
      },
      {
        source: nightly,
        wired: ['tests'],
        dbless: ['browser'],
        testFree: ['targets', 'checks', 'report'],
      },
    ];
    for (const { source, wired, dbless, testFree } of classes) {
      const jobs = jobsIn(source);
      // COMPLETENESS, the load-bearing assertion: a job key missing from the
      // three lists (new, renamed, or spelled in a way no recognizer guessed)
      // fails here, toward a human decision, never toward a silent skip.
      expect(jobs.map((j) => j.name).sort()).toEqual([...wired, ...dbless, ...testFree].sort());
      for (const { name, span } of jobs) {
        const code = codeLines(span);
        // An expression-valued run COMMAND could smuggle a test invocation
        // past the token scan; no job uses one today, so novelty is refused
        // in every spelling: inline (quoted or bare) and as the first token
        // of any line (the block-scalar form). Mid-line expressions in
        // ARGUMENTS stay legal; the shard index rides one.
        expect(
          /run:\s*["']?\$\{\{/.test(code),
          `${name}: expression-valued run lines are refused`,
        ).toBe(false);
        expect(
          /\n\s*["']?\$\{\{/.test(code),
          `${name}: a line may not begin with an expression`,
        ).toBe(false);
        // A job-level uses: (reusable workflow) is unclassifiable here: its
        // tests live in another file this pin never reads. None exists
        // today, so novelty is refused; a future one must extend this pin
        // with the called workflow's own classification first. (Step-level
        // `- uses:` actions sit at deeper indent and stay legal.)
        expect(/\n {4}uses: /.test(span), `${name}: a job-level uses is refused`).toBe(false);
        if (testFree.includes(name)) {
          expect(
            testTokens.test(code),
            `${name} is classified test-free but its span carries a test token; wire it or exempt it above`,
          ).toBe(false);
          continue;
        }
        // Both test-running classes must LOOK like it, so a runner migration
        // that the token scan cannot see fails loudly here instead of
        // silently reclassifying the job.
        expect(testTokens.test(code), `${name} is classified test-running`).toBe(true);
        if (!wired.includes(name)) continue;
        // One container per wired job leg (isolated fixed-name databases);
        // the health gate lives in the service options because a wait STEP
        // would break the step-count pins above.
        expect(span, name).toContain('    services:\n      postgres:\n');
        expect(span, name).toContain('        image: postgres:16-alpine\n');
        expect(span, name).toContain('--health-cmd "pg_isready -U postgres -d wocc_ci"');
        expect(span, name).toContain('          - 5432:5432\n');
        // The JOB-LEVEL env lines (a step-level copy would not cover the
        // leg); other job env keys may precede either one. WOCC_EXPECT_PG
        // arms the runtime twin on ANY runner, so the sentinel that demands
        // the database URL travels in the same pinned block as the URL.
        expect(span, name).toMatch(
          /\n {4}env:\n(?: {6}\S[^\n]*\n)*? {6}TEST_DATABASE_URL: postgres:\/\/postgres:postgres@127\.0\.0\.1:5432\/wocc_ci\n/,
        );
        expect(span, name).toMatch(/\n {4}env:\n(?: {6}\S[^\n]*\n)*? {6}WOCC_EXPECT_PG: '1'\n/);
        // Exactly ONE occurrence of each variable in the job's code: a
        // second copy at any indent is a step-level or matrix-conditional
        // override that could blank the URL on a subset of legs while the
        // job-level pin above stays satisfied.
        expect(code.match(/TEST_DATABASE_URL/g) ?? [], name).toHaveLength(1);
        expect(code.match(/WOCC_EXPECT_PG/g) ?? [], name).toHaveLength(1);
      }
    }
    // THE FORCING FUNCTION for the DB-less class: membership alone would be
    // the one unguarded door (classify a new pg-suite job "dbless" and it
    // skips green forever), so every dbless member must name its coupled
    // guard here, and the label set is pinned to the guards implemented
    // below; a new exempt job cannot land without a human writing what
    // makes its DB-lessness safe.
    const dblessGuard: Record<string, string> = {
      'pr-long-sims-a': 'lane',
      'pr-long-sims-b': 'lane',
      'release-i18n': 'i18n-tier',
      'browser-gate': 'browser',
      browser: 'browser',
    };
    expect(Object.keys(dblessGuard).sort()).toEqual(classes.flatMap((c) => c.dbless).sort());
    expect(new Set(Object.values(dblessGuard))).toEqual(new Set(['lane', 'i18n-tier', 'browser']));
    // The coupled guards for the DB-less classes (labels "lane" and
    // "i18n-tier"). Lanes and the i18n tier:
    // no member file may gate on TEST_DATABASE_URL (a pg suite becoming
    // lane-resident would skip green in the DB-less lane forever). KNOWN
    // LIMIT, recorded: this is a literal scan of the suite files themselves,
    // blind to a gate reached through a helper import (today every pg suite
    // inlines the variable; if the shared pg-gate helper follow-up ever
    // lands, this guard must move to the helper's importers in the same
    // change), and stripComments treats a /* inside a string literal as a
    // block opener, which here blanks code toward a false pass.
    for (const file of [...CI_LONG_SUITES, ...I18N_RELEASE_TIER_SUITES]) {
      const gated = stripComments(
        readFileSync(new URL(`../${file}`, import.meta.url), 'utf8'),
      ).includes('TEST_DATABASE_URL');
      expect(gated, `${file} must not gate on TEST_DATABASE_URL (its job has no Postgres)`).toBe(
        false,
      );
    }
    // The browser jobs run vitest through npm run test:browser against a
    // separate config (label "browser"); the guard pins the whole chain: the
    // script targets the browser config, that config collects only
    // tests/browser, and no file there gates on TEST_DATABASE_URL.
    const pkg = readFileSync(new URL('../package.json', import.meta.url), 'utf8');
    expect(pkg).toContain('"test:browser": "vitest run --config vitest.browser.config.ts"');
    // RAW read on purpose: the include glob's /**/ parses as a block comment
    // to every stripper in this repo (the documented string-literal caveat in
    // helpers/strip_comments.ts), so stripping would blank the very line this
    // asserts on.
    const browserConfig = readFileSync(
      new URL('../vitest.browser.config.ts', import.meta.url),
      'utf8',
    );
    expect(browserConfig).toContain("include: ['tests/browser/**/*.browser.test.ts']");
    const browserFiles = tsFilesUnder(fileURLToPath(new URL('../tests/browser', import.meta.url)));
    expect(browserFiles.length).toBeGreaterThan(0);
    for (const { file, full } of browserFiles) {
      const gated = stripComments(readFileSync(full, 'utf8')).includes('TEST_DATABASE_URL');
      expect(gated, `tests/browser/${file} must not gate on TEST_DATABASE_URL`).toBe(false);
    }
    // FILE-WIDE dead-letter negatives, deliberately on the RAW text (a
    // commented-out 5433 mapping should red, the safe direction): 5433 is the
    // dev-compose port that vite.config's intended-dead fallback DATABASE_URL
    // names; a service mapping it ANYWHERE in CI (any job, quoted or
    // host-bound) would turn the deliberately-dead unit-suite URLs into live
    // connections. Positive controls first: the matchers must fire on every
    // shape they exist to catch, so they cannot rot into unmatchable.
    const portMap5433 = /5433:\d/;
    const url5433 = /:5433\//;
    expect(portMap5433.test('- 5433:5432')).toBe(true);
    expect(portMap5433.test('- "5433:5432"')).toBe(true);
    expect(portMap5433.test('- 127.0.0.1:5433:5432')).toBe(true);
    expect(url5433.test('postgres://u:p@h:5433/db')).toBe(true);
    for (const source of [workflow, nightly]) {
      expect(source).not.toMatch(portMap5433);
      expect(source).not.toMatch(url5433);
    }
    // The classification covers the two vitest-carrying workflow files;
    // every OTHER workflow must stay free of test invocations, and the
    // corpus is the git index (the shared-walker doctrine), so a NEW
    // workflow file forces a decision here instead of running tests nobody
    // classified.
    const listed = spawnSync('git', ['ls-files', '.github/workflows'], {
      cwd: fileURLToPath(new URL('..', import.meta.url)),
      encoding: 'utf8',
    })
      .stdout.trim()
      .split('\n')
      .sort();
    const testFreeWorkflows = [
      '.github/workflows/audit.yml',
      '.github/workflows/ci-stall-rerun.yml',
      '.github/workflows/desktop-publish.yml',
      '.github/workflows/ota-publish.yml',
    ];
    expect(listed).toEqual(
      ['.github/workflows/ci.yml', '.github/workflows/nightly.yml', ...testFreeWorkflows].sort(),
    );
    for (const file of testFreeWorkflows) {
      const text = codeLines(readFileSync(new URL(`../${file}`, import.meta.url), 'utf8'));
      expect(
        testTokens.test(text),
        `${file} carries a test invocation; classify it in this pin first`,
      ).toBe(false);
    }
  });
});
