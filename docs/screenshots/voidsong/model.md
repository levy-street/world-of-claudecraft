# Voidsong, Grace of the Sundered Veil

The approved [concept sheet](../../achievements/voidsong-mace-2026-12-13/concept.png) shows the hero view, side profile, reverse and grip. OpenAI image generation used the [inventory master](../../achievements/voidsong-mace-2026-12-13/accepted-art.json) as its only image input. The owner selected this design for the golden sunburst, amethyst and distinct winged reverse. The cropped hero silhouette cleared reference admission after masking the sheet's dark background and typography. The unmodified sheet remains the source for all four views.

- Input master SHA-256 `147624e3a7c869fccb62b6916201bf513c6d84269f99cb16df668ca00b3630b2`
- Concept PNG SHA-256 `cd1bde9b2055afd46981566a230fb85495d7007331b5b2eb48ca84c866163a34`

## Exact concept prompt

> Create a polished landscape 3:2 game art director's concept sheet for the ORIGINAL fictional legendary one-handed healer mace in this reference icon. Title 'VOIDsong' rendered as uppercase 'VOIDSONG' and smaller subtitle 'Grace of the Sundered Veil' in elegant gold classical serif at top left. This is a beautiful production painting with different views of ONE consistent enchanted relic, not a screenshot or an inventory icon. Background matte smoky desaturated deep blue charcoal illustration board, fine faint pencil arcs and understated gold hairlines, painterly rim lighting and excellent separation.
>
> On left 60 percent of canvas one large luminous FULL LENGTH hero three-quarter painting, diagonal from lower left pommel to upper middle head facing us. Both ends entirely inside with padding. Reproduce the supplied silhouette faithfully: chunky radiant golden sunburst disk, seven individually sculpted curved gold flame petals surrounding a huge round brilliant faceted royal purple amethyst with a white star of light suspended inside. Plum enamel ring visible in open spaces between petals, beautiful hammered and burnished gold raised ridges. Lower eighth sector flows into sculpted gold collar with diamond purple jewel, short rich violet leather wrapped one-hand grip with slender spiral gold binding, and ornate gold lotus-bud pommel inset with a kite-shaped amethyst. Compact, ceremonial, powerful, warm and restorative. Chunky classic high-fantasy MMO silhouettes, hand-painted bevels, deep purple shadows, broad and readable at game scale. Do not turn it into a staff or axe. Keep magic subtle so physical contours are fully visible.
>
> Right side neatly spaced smaller design studies, separated from main painting by negative space: a straight side profile of the full mace standing vertically, showing the rounded thickness of the sun disk and domed gemstone; alongside it a close head-only rear view showing a beautiful raised gold two-winged drop motif set on deep plum enamel with concentric gilt rings, inspired by healing, same flanged outline. Below rear view a tight detail painting of the leather and jeweled pommel. Small understated captions 'PROFILE', 'REVERSE', 'GRIP' accurately positioned. Three subtle round material samples along bottom right for gold, violet leather, faceted amethyst. Composition editorial and precise, no other text, measurement lines, people, hands, game UI, logos or watermark. Aim for a premium art book plate with excellent material realism in a stylized painterly fantasy style.

## Game asset

The [factory](../../../scripts/assets/voidsong/model.js) builds the seven curled lobes and the reverse feathers from tapered sections. The disk and grip use turned profiles. The star is static geometry over the faceted center. The handheld origin is at Socket_Grip with +Y up and +Z toward the gem. The right hand turns the gem outward.

The target was 3,600 triangles with limits of 5,400 triangles, 100,000 bytes, three opaque material groups and 1.5 units tall. The extra triangles retain depth on the petals, collar, wings and spiral binding. The finished model uses 4,184 triangles and 96,524 bytes with no textures. The [decoded asset test](../../../tests/voidsong_asset.test.ts) pins the output and source hashes.

```sh
node scripts/assets/voidsong/export_voidsong.mjs
node scripts/assets/compress_glb_textures.mjs
node scripts/build_media_manifest.mjs generate
mkdir -p tmp/voidsong-preview
cp public/models/weapons/hammer_legendary_voidsong.glb tmp/voidsong-preview/
npx esbuild scripts/weapon_render_entry.js --bundle --format=iife --define:import.meta.url='"http://127.0.0.1/"' --outfile=tmp/weapon_render_bundle.js
node scripts/render_weapon_icons.mjs tmp/voidsong-preview public/ui/weapons 128
```

## Verification

Matched desktop Ultra [before](model/before-desktop-ultra-held.png) and [after](model/after-desktop-ultra-held.png) and emulated mobile Low [before](model/before-mobile-low-held.png) and [after](model/after-mobile-low-held.png) show the change from the temporary Spring mace. The [capture helper](../../../scripts/voidsong_held_shot.mjs) documents both server URLs. Extra equipment assertions were added after capture.

The exporter reproduced identical bytes. Both raw and optimized files passed glTF validation with zero errors and warnings. The validator does not decode Meshopt, so the asset test checks the decoded geometry separately. Frontend and coverage reviews led to an explicit assertion that the grip suite includes Voidsong.

```sh
for asset in tmp/asset_src/voidsong/voidsong-final.glb public/models/weapons/hammer_legendary_voidsong.glb; do
  node_modules/.bin/gltf-transform inspect "$asset"
  node_modules/.bin/gltf-transform validate "$asset"
done
node scripts/asset_pipeline/pipeline.mjs preview-held --file public/models/weapons/hammer_legendary_voidsong.glb --family hammer --out tmp/voidsong/held
node_modules/.bin/vitest run tests/{voidsong_asset,voidsong,voidsong_tooltip,glb_texture_compression,held_weapon_models,epic_weapon_models,authored_surfaces,weapon_skins,back_grips,pack_weapon_hand_seat,weapon_icons,media_manifest}.test.ts --maxWorkers=4
node_modules/.bin/vitest run tests/{visual_manifest,field_weapon_models,monolith_budget,architecture}.test.ts --maxWorkers=3
npx tsc --noEmit
node_modules/.bin/turbo run build:bundle
npm run security:gate
npm run ci:changed
npm run gate
node scripts/asset_budget.mjs --json
```

The two Vitest runs passed 156 and 182 tests across 15 files. TypeScript, bundle and security checks passed. The changed-files command selected zero files, so the edited sources also received direct Biome checks. The full gate stopped at i18n freshness because regenerated translations remain unstaged. The aggregate asset check exceeds existing budgets, including 18.352 MiB of weapon models against 1 MiB.

## Echo of Grace

[Desktop Ultra](model/echo-desktop-ultra.png) and [emulated mobile Low](model/echo-mobile-low.png) show a self-heal event in the offline renderer with the effect held at 0.32 seconds. The gold rune and violet wave use the existing terrain-following player pools. The 8 to 16 particles can play while those pools warm up. Healing rules and the mace geometry are unchanged.

The renderer change required refreshing Eastbrook provenance with `node scripts/assets/eastbrook_grand_armoury/remint_polish_provenance.mjs`. The original town captures remain unchanged. All 421 checks in the following run passed, along with TypeScript, the bundle and security checks. The full gate still stops at translation freshness.

```sh
node_modules/.bin/vitest run tests/{heal_glow_map_eviction,architecture,monolith_budget,spell_effects_switch,voidsong,voidsong_asset,metamorph_renderer_lifecycle,ability_vfx_cast_gate,eastbrook_polish_capture_contract,eastbrook_polish_artifact_integrity,ability_vfx_draped_pools,floor_vfx_layer,cast_vfx_spawn_gate}.test.ts --maxWorkers=3
```
