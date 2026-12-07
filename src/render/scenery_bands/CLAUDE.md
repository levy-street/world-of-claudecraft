# Scenery distance bands

Production port of the selected scenery experiment in
`scripts/lib/scenery_quality_experiment.mjs`. The saved experiment is the
behavior and throughput reference, not an import dependency of the client.

- Full-detail culling and cheap replacement populations are one policy. Never
  replace this with simplification that keeps the original distant population.
- Whole placements own zone scenery boundaries; foliage follows its authored
  origin-distance shader. Near scenery, actors and gameplay remain intact.
- Replacements batch by material. Low uses the selected prototype's Lambert
  replacements with source maps and alpha cutouts. Preserve source material
  hooks, textures and lighting on Medium and above.
- Prepare geometry and GPU resources through the existing scheduler and reveal
  gates. Dispose owned resources without disposing borrowed source resources.
- On Low no band switches on or off: each dissolves in at its near line and out at its
  far line on a shared screen door (`../distance_fade_core.ts`, `attachBandFade`), and
  `lowSceneryBandMask` holds an item in two bands while they trade. Keep a band's far
  limit where the switch was; only its near limit moves in, by the fade and its margin.
- A zone root's instanced batches are ended by distance one instance at a time only if
  the root is in `near.ts` `PACKED_ROOTS` (the jungle, the garden). A root that is not
  draws every instance whole from anywhere in its zone: count the zone's triangles on Low
  before adding instanced scenery to a zone feature. A painted model's stand-in should
  take the `stored` cut (the level its file carries); the run-time cuts scramble paint.
- Expose the renderer adapter through `index.ts`; keep policy, collection,
  geometry, batching and atlas ownership in small independently tested modules.
