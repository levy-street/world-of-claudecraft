# Boss mechanic clips

The in-game boss guide shows a short silent clip under each raid mechanic: the
warning, the correct response and the result. Clips are filmed from the real
offline client, so nobody records them by hand, and only a mechanic that changed
needs a new one.

## How it fits together

| Piece | Where |
|---|---|
| One scene per mechanic | `scripts/mechanic_clips/scenarios/<boss>.ts` |
| Filming | `scripts/mechanic_clips/capture.mjs` |
| What is filmed, and its state | `src/ui/boss_journal/mechanic_clip_manifest.ts` |
| Outdated-clip report | `scripts/mechanic_clips/report.mjs` |
| Upload | `scripts/mechanic_clips/upload.mjs` |
| Guide player | `src/ui/boss_journal/mechanic_clip_view.ts`, `mechanic_clip_player.ts` |

The video files are not in git. They live in the bucket behind
`updates.worldofclaudecraft.com`, under `mechanic-clips/`, named by content hash.

Each manifest row has a status. Players see `published` clips only. The dev
client also shows `filmed` ones, from the gitignored `tmp/mechanic_clips/`. An
`outdated` clip is hidden everywhere, and the mechanic shows its text alone.

## When a clip is outdated

Each row stores two fingerprints:

- **behaviour**: the scene is replayed without graphics, and the boss's events
  and everyone's positions are hashed. Timing, range and script changes show here.
- **looks**: the scene's camera and cast, the boss's models and the boss's own
  render files (`scripts/mechanic_clips/looks.ts`).

Shared renderer code is left out on purpose, because it changes every release
and would outdate every clip. After a change to the overall look of the game,
film them all again. `tests/mechanic_clips.test.ts` prints outdated clips as a
warning. It fails only when a scene no longer plays out, or when a live raid
mechanic has neither a scene nor a written reason in `NO_CLIP`.

## Release step

Run this on the release branch. It never blocks a release.

1. `node scripts/mechanic_clips/report.mjs --hide` lists the outdated clips and
   hides them from the guide.
2. Film them with the command the report prints. This needs a computer with a
   GPU, and runs one clip at a time.
3. Watch every new clip. A `.sheet.jpg` beside each file shows its frames.
4. `node scripts/mechanic_clips/upload.mjs` shows what would be uploaded. Add
   `--publish` to upload. This needs the bucket access described in
   `docs/ota-updates.md`, "One-time setup".
5. Commit the manifest. If steps 2 to 4 have to wait, commit it after step 1:
   the guide then shows text for those mechanics.

A file name carries a hash of the video and its poster, so uploaded files are
never changed or deleted: older app versions keep the
clips they were built with. The desktop app plays clips only from a build whose
security policy lists the folder (`CSP_ORIGINS.clips` in
`electron/shell_guards.cjs`).

## Adding a scene

Add a record to the boss's scenario file and register new bosses in
`scripts/mechanic_clips/scenarios/index.ts`. The scene starts the mechanic with
a dev trigger (`/dev nyx`, `/dev ignivar trigger`, `/dev varkhul trigger`), and
`verify` says what must be true at the end, so a scene that stops working fails
its test instead of filming nonsense. Then run
`npx vitest run tests/mechanic_clips.test.ts` and film it with
`node scripts/mechanic_clips/capture.mjs <part of the id>`.
