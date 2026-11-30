# The Smith's Heart: raid design

Status: phase 1 (playable blockout), phase 2A (the structure: the final boss in a
separate room reached by a portal, bigger themed guardian rooms, the structural VFX) and
phase 2B (the Hammer vein dressed: its Blender kit, its floor, air and light, the Hammer
guardian's and the Slab's effects, section 5.9) and phase 2C (the Hammer vein's polish
round and the North Stair, section 5.10), through the Breath (phase 2G, section 5.14), the
Quench (phase 2H, section 5.15), the Heat, now the Hearth (phase 2I, section 5.16), the Heart (phase 2J) and the Hammer Council's playable prototype (the first boss as three, sections 5.18 and 7.1) implemented on `feature/smith-heart-raid`, dev builds only. The per-room phases (Blender
kits, own creatures, set pieces, boss kits), the quest and the loot are specified here
and not built. The name is provisional; it and the raid's other proper nouns were web-checked on 2026-11-05 (`docs/design/naming-audit.md`, "The Smith's Heart raid").

At a glance: a ten-player level 20 raid (2 tanks, 2 healers, 6 damage), one
instance slot inside Stormcrag holding two areas no floor joins: the main map (the
Cleft, the four guardian rooms round the Ring, the heart seal on its dais) and the
Heart (the final room). Five boss fights: the Hammer Council (the Guardian of the Hammer and
the Seam Singer, section 7.1) always first, then the
Breath, Quench and Heat guardians in any order; with all four lit and the Ring clear
the heart seal crystal on the dais is charged, and the first raider to step onto the
dais bursts it into a portal to the Heart and the final boss. Twenty mandatory trash
packs. Target clear: 90 to 120 minutes on normal.

Sources of truth, in order:

1. The owner-approved design pages (Spanish, outside the repo): the map design
   ("El Corazon del Herrero") and the lore and final-boss page ("Tres raids
   elementales", option A "La Confluencia" chosen), plus the phase 1 brief.
2. The phase 1 code, which this doc MATCHES. Where the code deviates from the pages,
   section 3.6 says so and why.

| Piece | Where |
|---|---|
| Field: coordinates, heights, surfaces, props, anchors, light rivers, vein colours | `src/sim/content/smith_heart_layout.ts` (`SMITH_HEART_FIELD`, `SMITH_HEART_HEIGHTS`, `SMITH_HEART_ANCHORS`, `LIGHT_RIVERS`, `SMITH_HEART_VEIN_COLORS`) |
| Mobs (sketch kits), spawns, packs, gates, seal markers, `DungeonDef`, door | `src/sim/content/smith_heart.ts` (`SMITH_HEART_MOBS`, `SMITH_HEART_SPAWNS`, `SMITH_HEART_PACKS`, `SMITH_HEART_GATES`, `SMITH_HEART_SEAL_MARKERS`, `SMITH_HEART_DUNGEON_DEFS`, `SMITH_HEART_DOOR_POS`) |
| Gating readout, the heart seal's veins, charge and portal bit | `src/sim/encounters/smith_heart/seal.ts` (`smithHeartProgress`, `tickSmithHeart`, `SMITH_HEART_PORTAL_BIT`, `SMITH_HEART_READY_BIT`) |
| The heart seal crystal: the object, its wall, the trigger and the burst | `src/sim/encounters/smith_heart/seal_crystal.ts` (the claim object, held inert, the wall, the middle-circle trigger `sealCrystalTriggered`), `seal.ts` (the burst in the seal's tick), `seal_burst.ts` (`burstSmithHeartSeal`, the forced burst); `SEAL_CRYSTAL` and `SEAL_DAIS` in the layout, `SMITH_HEART_SEAL_CRYSTAL_TEMPLATE` in `content/smith_heart.ts` |
| The portal hop (both ways) | `src/sim/encounters/smith_heart/portal.ts` (`tickSmithHeartPortal`) |
| Areas (score, fog, sky) | `smithHeartAreaAt` in the layout; `src/game/smith_heart_music.ts`; `src/render/smith_heart/heart_environment.ts` |
| Dev-only entry | `src/sim/encounters/smith_heart/entry.ts` (`SMITH_HEART_PLAYABLE`, `smithHeartEntryOpen`) |
| Gate collision and state engine (shared) | `src/sim/instances/dungeon_gates.ts` |
| Authored open-air field engine (shared) | `src/sim/instances/authored_field/` (see its `CLAUDE.md`) |
| Placeholder looks (the one list phase 2 replaces) | `src/render/characters/smith_heart_placeholder_looks.ts` |
| The Hammer Vein Warder's own body, the first row replaced (Tripo P2, a 1024 ETC1S atlas painted over in ChatGPT, a stone rig and clips built in Blender, the tracks that only hold the rest pose dropped at build), its template slowed to the pace that run keeps its feet on the floor at | `public/models/creatures/heart_hammer_warder.glb` from `scripts/assets/specs/heart_hammer_warder.json`, `smith_heart_hammer_warder` in `src/render/characters/manifest.ts`, pinned by `tests/smith_heart_hammer_warder_body.test.ts` |
| The Hammer Vein Warders lie dormant until the raid reaches them: heaps of stone on their landings (a Sleep loop that starts and ends on Awaken's first frame), still hostile and attackable, that stand up over Awaken when a player comes within their aggro radius, strikes one or pulls its pack, holding still for 3.4 s and taking 95 percent less damage (the Dormant ward) until they are up; an evade home, a rise that finds nobody to fight or an in-place respawn lays them down again, a corpse is never asleep, and a trash kit waits for the rise | `MobTemplate.dormant` on `heart_hammer_warder` in `src/sim/content/smith_heart.ts`, `src/sim/mob/dormant.ts` and `dormant_state.ts`, the `sleep` and `wake` clips in `src/render/characters/manifest.ts`, pinned by `tests/smith_heart_dormant_warder.test.ts`, `tests/smith_heart_dormant_wire.test.ts` and `tests/smith_heart_hammer_warder_body.test.ts` |
| The Guardian of the Hammer's own body, the model first built for the Slabwright (Tripo P2, a painted 1024 ETC1S atlas, a stone rig and 16 clips built in Blender, the tracks that only hold the rest pose dropped at build), worn by the Council's main boss since the two-boss rework at the borrowed golem's height: Hammerfall and the Rush's wind-up on its swings, Hammer's Weight and Mountain's Wrath striking on their bars' ends | `public/models/creatures/heart_slabwright.glb` from `scripts/assets/specs/heart_slabwright.json`, `smith_heart_hammer_guardian` in `src/render/characters/manifest.ts`, pinned by `tests/smith_heart_hammer_guardian_body.test.ts` |
| The Seam Singer's own body, the Council's second (Tripo P2 from the concept sheet, a painted 1024 ETC1S atlas, a stone rig and 15 clips built in Blender, Seam Bolt leaving its hand at the end of the bar and the song's note and the Wrath's burst at the end of theirs, the tracks that only hold the rest pose dropped at build), its provisional pieces no longer drawn while their dust and rings still play | `public/models/creatures/heart_seam_singer.glb` from `scripts/assets/specs/heart_seam_singer.json`, `smith_heart_seam_singer` in `src/render/characters/manifest.ts`, `COUNCIL_MODELLED` in `src/render/smith_heart_fx/council_bodies_core.ts`, pinned by `tests/smith_heart_seam_singer_body.test.ts` |
| The Quench's trash, both its own bodies of bright glacier ice that pop against the Quench's night (ChatGPT turnaround sheets, Tripo P2, the atlases repainted in ChatGPT, a glow map each: the crack lines, eyes, heart crystal and orbs hot, the rest of the ice softly lit, going out as they die). Both rigs are rigid ice plates on one welded skin: every plate on one bone, only the seam vertices shared by the bones either side, so no seam opens into a gap and no plate stretches (pinned on the shipped GLBs). The Quench Vein Warder is the Hammer Warder's body plan and body language on its own joints, with an ice creak in its idle, a death that drops it on its face, Rime Sweep flaring its cracks, and a skating chase (looks only: the template keeps its 7.2 yd/s, the gliding foot slides by design). The Quench Vein Caller floats on a robe of ice shards with a frost orb over each palm (modelled in Blender); Rime Bolt draws both orbs into one point of cold between its hands and flings them at the end of the 2 s bar, locked to it | `public/models/creatures/heart_quench_warder.glb` and `heart_quench_caller.glb` from `scripts/assets/specs/heart_quench_warder.json` and `heart_quench_caller.json`, `smith_heart_quench_warder` and `smith_heart_quench_caller` in `src/render/characters/manifest.ts`, pinned by `tests/smith_heart_quench_warder_body.test.ts` and `tests/smith_heart_quench_caller_body.test.ts` |
| The rest of the raid's trash and adds, each its own body in its vein's paint (the Quench's pipeline: ChatGPT turnaround sheets, Tripo P2 kept low at the Quench bodies' face limits, the atlases repainted in ChatGPT, a glow map each going out as it dies, rigid plates on one welded skin): the Ring Forge Warder in grey-mauve masonry with its four element runes; the Breath Vein Warder and Caller, the Gale Sentinel and the Gale Mender in storm slate and cyan lightning; the Heat Vein Warder and Caller, the Wellspawn, the Wellkeeper and the Seedflame in sooted basalt over molten seams with white-gold cores; the four Splinters of the Masterless Strength, one shard-brute body plan in each vein's stone and crystal. The warders and the Sentinel swing their template's arc cleave at 1.0 s; the casters' bolts, the Mender's Mending Gale and the Splinters' Shearing Blow, Gale Pounce and Rime Toll are cast clips locked to their bars, each key pose on the bar's end; the Wellkeeper's Kindling Mark and the Heat Splinter's coal throw from their bellies. Every body that arrives mid-fight climbs out of the floor on its fight's cue (the Splinters out of their quarters over the rise, the Wellspawn and Wellkeepers over the Hearth's rim, the Seedflame out of its seed, the Sentinel and Mender onto their isle), through a presentation module that moves nothing in the fight. Looks only: every template keeps its scale, reach, speed and abilities | `public/models/creatures/heart_<name>.glb` from `scripts/assets/specs/heart_<name>.json` (sources `docs/design/raid/kit/raid_mobs_src/`), `src/render/characters/smith_heart_trash_looks.ts`, `src/render/smith_heart_fx/trash_gestures_core.ts` and `trash_gestures.ts`, pinned by `tests/smith_heart_trash_bodies.test.ts` and `tests/smith_heart_trash_gestures.test.ts` |
| The Hammer vein's Blender kit (sources, build, plan, painter) | `docs/design/raid/kit/build_smith_heart_hammer_kit.py` (the sculpted quarry rock: `hammer_cliff.py`), `scripts/assets/smith_heart_hammer_kit/build.mjs`, `src/render/smith_heart/hammer_kit_plan_core.ts`, `src/render/smith_heart/heart_kit.ts` |
| The Hammer vein's painted rebuild (the owner's style guide: the mountain, the risers, the walk, the arena's ruins, the floors and the sky, section 5.22) | `docs/design/raid/kit/build_smith_heart_hammer_env_kit.py` (sources `docs/design/raid/kit/hammer_env_src/`; the Quarry's statues `hammer_colossi_src/`), `scripts/assets/smith_heart_hammer_env_kit/`, `scripts/assets/smith_heart_hammer_colossi/`, `src/render/smith_heart/hammer_env_plan_core.ts`, `hammer_env_kit.ts`, `hammer_env_rock_paint.ts`, pinned by `tests/smith_heart_hammer_env.test.ts` and `tests/smith_heart_hammer_colossi.test.ts` |
| The Quench vein's painted rebuild (the ice realm from the owner's arena concept: the glacier, the floors, the props, the fight's four swords, the aurora night, section 5.24) | `docs/design/raid/kit/build_smith_heart_quench_env_kit.py` (sources `docs/design/raid/kit/quench_env_src/`), `scripts/assets/smith_heart_quench_env_kit/`, `src/render/smith_heart/quench_env_plan_core.ts`, `quench_env_kit.ts`, `quench_env_rock_paint.ts`, `smith_heart_fx/quench_blades_fx.ts`, pinned by `tests/smith_heart_quench_env.test.ts` and `tests/smith_heart_quench_sword.test.ts` |
| The Hammer vein's air and light | `src/render/smith_heart/hammer_air_core.ts`, `src/render/smith_heart/heart_environment.ts` (`smithHeartHammer`) |
| The mountain's rock kit (sources, build, plan, painter) | `docs/design/raid/kit/build_smith_heart_rock_kit.py` (the sculpts: `rock_sculpt.py`), `scripts/assets/smith_heart_rock_kit/build.mjs`, `src/render/smith_heart/heart_rock_plan_core.ts`, `src/render/smith_heart/heart_rock.ts` |
| The Gallery's walk (paving, kerb, chain rail, fallen blocks) | the `paving` ground (`field_textures.ts` `pavingDetail`), `docs/design/raid/kit/walk_pieces.py`, `src/render/smith_heart/hammer_walk_plan_core.ts`, `sh_fallen_block` in the layout |
| The Hammer guardian's and the Slab's effects | `src/render/smith_heart_fx/` (`HammerFx`) |
| The Quench vein's Blender kit (sources, build, plan, painter) | `docs/design/raid/kit/build_smith_heart_quench_kit.py` (the pieces: `quench_pieces.py`), `scripts/assets/smith_heart_quench_kit/build.mjs`, `src/render/smith_heart/quench_kit_plan_core.ts`, `src/render/smith_heart/quench_kit.ts` |
| The Quench vein's floors, frost, air and light | `rime`, `lake_ice` grounds, `src/render/smith_heart/quench_lake_ice.ts`, `quench_frost_core.ts`, `quench_air_core.ts` / `quench_air.ts`, `heart_environment.ts` (`smithHeartQuench`) |
| The Quench guardian's effects | `src/render/smith_heart_fx/quench_fx.ts` (`QuenchFx`) |
| The Heat vein's Blender kit (sources, build, plan, painter) | `docs/design/raid/kit/build_smith_heart_heat_kit.py` (the pieces: `heat_pieces.py`), `scripts/assets/smith_heart_heat_kit/build.mjs`, `src/render/smith_heart/heat_kit_plan_core.ts`, `src/render/smith_heart/heat_kit.ts` |
| The Heat vein's floors, basalt, air, light and the pour | the `hearth` ground, `src/render/smith_heart/heat_hearth_floor.ts`, `heat_soot_core.ts`, `heat_air_core.ts` / `heat_air.ts`, `heat_pour_core.ts` / `heat_pour.ts`, `heart_environment.ts` (`smithHeartHeat`) |
| The Heat guardian's effects | `src/render/smith_heart_fx/heat_*.ts` (`HeatBody`, `HeatFx`, `HeatFightFx` with its parts `heat_well_fx.ts` and `heat_cinder_fx.ts`), its sounds `src/game/smith_heart_heat_audio*.ts` |
| The Hammer Council (the first boss: two members, the pillars) | `src/sim/encounters/smith_heart/council*.ts` (`tickHammerCouncil`, `COUNCIL_TUNING`, `COUNCIL_DIFFICULTY`); its look `src/render/smith_heart_fx/council_fx.ts` and `council_bodies.ts`; no on-screen alert (the team's feedback of 2026-11-17: every mark reads in the world) |
| Dev commands | `src/sim/dev/smith_heart_dev.ts` (`/dev heart`) |

## 1. Summary and lore

Built on what the world already says (`docs/design/world-lore.md`, "Thornpeak
Heights: the Jailer's Body"): the Smith bound his eldest dragon Korzul beneath a
range raised for the purpose, then lay down and became Thornpeak. The storms and
elementals of Stormcrag are his unquiet strength; Thunzharr is his splintered wrath.

The new piece: before he lay down, the Smith split his strength in four so the
seal would hold for centuries. They are the four acts of his craft, the same four
as the Sanctum's rune creed:

| Strength | Element | Vein | Colour (`SMITH_HEART_VEIN_COLORS`) |
|---|---|---|---|
| The Heat of the forge | fire (the first flame: white-gold, never volcanic) | west, the Hearth, level | `0xffe6a0` white-gold |
| The Breath of the bellows | storm | north, climbs to a cornice | `0x5ab8e8` storm blue |
| The Hammer that shapes stone | earth | south, the entrance, descends | `0xc8903c` ochre |
| The Quench of the cold water | frost | east, descends to a frozen lake | `0x9ad8ff` ice pale |

Each strength sleeps in a vein of the mountain that runs down to its heart, and
each vein has a guardian. Players have just fought Korzul in the Gravewyrm
Sanctum; the mountain stirred and the four strengths woke. Without their master,
each guardian carries out its last order with blind force: seal, crush, freeze,
burn whatever enters. In the Heart the pieces are gathering into a mindless forge
body, the strength without its master, which wants to finish the Smith's last job:
seal the mountain forever, with everything that breathes inside.

The four altars in the Heart are the mouths of the four veins: drag the final boss
onto one and it drinks that strength. That is why the final boss works.

Quest giver: the Vigil of Highwatch. Captain Thessaly's order has watched a wall
for forty generations without knowing why; here she learns her order was posted to
watch the mountain, not what comes from outside.

Duskwick, the dusk flame, is the Smith's last ember, the one he left burning when he
lay down, like a candle left lit on going to sleep. The final boss drops it, so the
staff needs no dusk altar of its own.

Fire is one strength of four and never the lead: Ignivar is already the fire raid.
The Heat vein is the Hearth (phase 2I, the owner's decision; section 5.16): the Smith's
first flame, white-gold fire sealed in living crystal and in the mountain's dark basalt.
It is no smithy (no anvil, bellows, crucible, chain, coal or tool) and never lava; the
Smith never appears as a character. Varkhul's Last Flame was a spark stolen from this
vein: a scorched, empty socket in the Hearth's crystal shows where.

## 2. Instance facts

| Fact | Value | Source |
|---|---|---|
| Dungeon id | `smith_heart` | `SMITH_HEART_DUNGEON` |
| Instance band | overflow `index` 15; the whole field (both areas) stays inside one slot (abs x under 300, abs z under 250) | `SMITH_HEART_DUNGEON_DEFS` |
| Field bounds | see `SMITH_HEART_FIELD.bounds` (the Smith's Forge reaches furthest west, the Basin and the Heart furthest east) | `SMITH_HEART_FIELD` |
| Claim footprint | its own half width, wider than the generic envelope and still inside the 600 yd band | `instanceHalfWidthOf` (`src/sim/instances/instance_footprint.ts`) |
| Void | height `SMITH_HEART_VOID_HEIGHT`, map void `mist`, `cliffStep` 1.1 | `SMITH_HEART_FIELD` |
| Group | `suggestedPlayers` 10; raid-only claim | `RAID_ALLOWED_DUNGEON_IDS` (`src/sim/instances/dungeons.ts`), `RAID_REQUIRED_DUNGEON_IDS` (`src/sim/instances/reset_cooldown_policy.ts`) |
| Interior key | `smith_heart` (authored field) | `src/sim/instances/authored_field/registry.ts` |
| Flags | `areaCastsPlant` on; `bossChainPull` off (a raid pulls each guardian on its own, `tests/smith_heart_pull.test.ts`); `guideVisible` false | `SMITH_HEART_DUNGEON_DEFS` |
| Entry, exit | the Cleft (`SMITH_HEART_ANCHORS.entry`, `.exit`) | `SMITH_HEART_ANCHORS` |
| Boss exit portal | on the Anvil of the World, opens when the final boss dies | `bossExitPortal` |
| Entry gate | dev builds only while `SMITH_HEART_PLAYABLE` is false | `entry.ts` |

Axes: instance-local yards, north +z, east +x, heights in yards with the Ring at 0.
Compass angles are degrees clockwise from north (`ringPoint`).

## 3. Layout

Open air throughout: every vein is a fissure open to the storm sky, never a roofed
tunnel, so the camera never meets a vault (the reworked dungeons' authored-field
precedent: Hollow Crypt, Wildheart Basin). Floors end in cliffs that drop into the
misted void; cliffs are walls, nobody falls, with one exception: the Storm Cornice's open
rim (`CORNICE_OPEN_RIM` and the six channel throats `CORNICE_GAPS`: every lip but the climb's
head since the rework of 2026-11-03), where the lip lies open to the void for the Guardian
of the Breath's fight (section 7.2). A body walked or blown off it falls and dies, on every
difficulty
(`tests/smith_heart_route.test.ts` pins that the void is open there and nowhere else, and
that neither the walk to the guardian nor the corpse run crosses a gap).

```
                    b3 (+40) ---- CORNICE CLIMB ---- STORM CORNICE (+60)
                    /  wind bridge                    Breath guardian
          b2 (+16) - chimney - b1 (0)                          THE HEART (separate area,
                                 |                             north-east corner, walled
 SMITH'S FORGE (0) - casting - forge hall -( RING 0 )- q1 (-8)  off by the mountain):
 Heat guardian      f2 f3      f1           seal dais     q2 (-16)   ARRIVAL TERRACE (+4)
 great hearth, anvil                        (-4, portal)   SINGING ICE (-24, q3)  | bridge
                                            GRAND STAIR       QUENCH BASIN (-30)  ANVIL OF THE WORLD (0)
                                            BALCONY (+20)     Quench guardian     final boss, 4 altars,
                                              |  the Slab                          4 roots, the core 
 CLEFT (+44) - h1 (+40) - h2 (+34) - h3 (+28) - SMITH'S QUARRY (+14)
 world entrance           the Hammer Gallery    Hammer guardian (always first)
```

### 3.1 The main map

Every constant lives in `src/sim/content/smith_heart_layout.ts`; the table names them
rather than repeating numbers that would rot.

| Section | Shape | Constant |
|---|---|---|
| The Cleft (entrance landing) | disc, south-west corner | `CLEFT` |
| The Hammer Gallery | three landings joined by descending paths | `GALLERY_LANDINGS` |
| The Smith's Quarry (Hammer arena) | a carved ellipse about 92 by 80 yd, deep under four stepped terraces on its east and south sides (unreachable ledges, each several bodies tall), the colossi carved out of the terraces, kneeling on the first step (`QUARRY_COLOSSUS_OUT`) so the play camera on the pit floor frames them | `HAMMER_PIT`, `QUARRY_TERRACES` |
| The Slab, the Balcony | stair from the Quarry up to the Balcony | `SLAB`, `BALCONY` |
| The Grand Stair | one broad stair (16 yd) from the Balcony's tip down across the chasm to the dais | `GRAND_STAIR` |
| The North Stair | the dais's second way in (phase 2C): a broad stair (16 yd) from the Ring's inner edge at its north (the Breath's mouth) straight down across the chasm to the dais, a gentle fall from the Ring to the dais | `NORTH_STAIR` |
| The East and West Stairs | the dais's third and fourth ways in (the owner's review of 2026-11-18): the North Stair turned a quarter each way, a broad stair (16 yd) from the Ring's inner edge at its east (the Quench's mouth) and at its west (the Heat's mouth) straight down across the chasm to the dais, walkable, carrying those two rivers down their chutes | `EAST_STAIR`, `WEST_STAIR` |
| The Ring | flat annulus sector round the seal, two curved stairs to the Balcony | `RING`, `RING_ARC` |
| The Seal Dais | a round island a little below the Ring, floating over the chasm; the seal's crystal at its centre (footprint 8.5 yd, `SEAL_CRYSTAL`), the portal under it | `SEAL_DAIS`, `HEART_SEAL`, `SEAL_CRYSTAL`, `RING_PORTAL` |
| The Breath | b1, the chimney, b2, the Wind Bridge, b3, the climb | `BREATH`, `WIND_BRIDGE` |
| The Storm Cornice (Breath arena) | a cracked plateau about 100 by 80 yd at the very top of the mountain (its shoulders fall away into a sea of cloud on every open bearing), its rim cut by six wind channels; the whole rim is an open lip to the void, on every difficulty (the west, where the climb comes up, keeps its wall); two floating isles hang high over its south rim (`BREATH_ISLES`) | `BREATH.cornice`, `CORNICE_CHANNELS`, `CORNICE_GAPS` (field `lipOpenings`) |
| The Quench | q1, q2, the Singing Ice, the lake descent | `QUENCH` |
| The Quench Basin (Quench arena) | a rock shelf about 96 by 92 yd with the frozen lake on it | `QUENCH.shelf`, `QUENCH.lake` |
| The Heat | the hall, the casting floor, the Pour Channel, the bridge (the layout's ids keep their forge names: `forge_hall`, `anvil_bridge`) | `HEAT`, `POUR_CHANNEL` |
| The Hearth (Heat arena, the layout's `smiths_forge`) | an eight-sided hall about 82 by 92 yd, the Hearth's mouth in its west wall, the wellspring in the hall with its shore all the way round (the great altar-stone that stood behind it went with Jose's playtest of 2026-11-25) | `HEAT.forge`, `GREAT_HEARTH`, `HEARTH_WELL` |

Each room reads its theme by shape first (kit placeholders in
`src/render/smith_heart/heart_plan_core.ts`): the Quarry's kneeling colossi, cut blocks,
derrick, ochre geodes and the five columns (the Hammer Council's starting pillars, section 7.1);
the Cornice's lightning rods and stone wind-horns (phase 2G, section 5.14; gone from the
Cornice since the rework of 2026-11-03, their pieces live on in the guardian's body); the Basin's great
blades of ice sunk in the lake, heaped old ice, steaming vents and carved fire bowls (phase 2H,
section 5.15); the Hearth's mouth framed by radiating basalt columns (its altar-stone, on
the old anvil's footprint, is gone since 2026-11-25: the shore runs all the way round the
guardian), the ember boulders, the clusters of
the first flame's crystal and the seams of fire in its floor (phase 2I, section 5.16).

### 3.2 The Heart (the separate final room)

| Section | Shape | Constant |
|---|---|---|
| The Arrival Terrace | a small round island, a little above the platform, south-west of it | `HEART_TERRACE`, `HEART_ARRIVAL` |
| The return portal | on the terrace's west side, beside the arrival (never behind it) | `HEART_RETURN_PORTAL` |
| The Heart Bridge | a short bridge from the terrace onto the platform; its gate seals while the final boss fights | `HEART_BRIDGE_GATE`, gate `heart_bridge` |
| The Anvil of the World | the final boss's round platform (120 yd across since phase 2M), held over the chasm; four elemental quarters set in a pinwheel round a central circle, one common floor with each element on its edges (section 5.21) | `HEART_ROOM`, `HEART_QUARTERS` |
| The four altars | at the platform's compass points, each gripped by its root of the mountain | `HEART_ALTARS` |
| The chasm | open air round the platform, down to the Smith's glowing heart | `HEART_ROOM_CHASM_R` |

**Why a platform over a glowing core.** The brief offered a chamber inside the mountain
or a platform over a core; the Heart is both: the platform is held by four colossal
roots of the mountain over the Smith's own heart, a bed of white-gold crystal beating
deep in the chasm, inside a crown of mountain rock open to a sky of embers and stars.
It reads as its own place (no vein's colours dominate; the four meet here), it keeps
the open-air rules (no ceiling, the camera never meets rock), the roots give the room
its silhouette and carry each vein's light down into its altar (the altars' meaning in
the final fight), and the chasm round the platform gives every drag and every
knockback a wall, never a fall (the platform's lip is a balustrade cliff). Until phase
2J the roots were four iron chains; the raid has no metal (section 5.17).

**Separate, not walkable, not visible.** No floor joins the Heart to the main map; the
portal is the only way in. The mountain's crown round the Heart is deeper and taller
than the veins' rock, and no line of sight crosses from any main-map eye into the Heart
(pinned, section 10).

### 3.3 The route, in order

1. **The Cleft**, the **Hammer Gallery** (h1, h2, h3), the **Pit Mouth**, the
   **Smith's Quarry**: the Hammer Council, always first.
2. **The Slab** breaks when the whole Hammer Council has fallen; the Slab Stair climbs to **the
   Balcony**, the first view: the Grand Stair falling to the seal on its dais, the Ring
   round it, the three vein mouths.
3. **The Ring** (four packs, half the old eight since the team's doc of 2026-11-17:
   one in each stretch between its ways, out toward the rim, `RING_PACKS`) by the two
   Balcony Stairs; then in ANY order the
   **Breath** (to the Storm Cornice), the **Quench** (to the Quench Basin) and the
   **Heat** (to the Hearth), each behind its own three packs.
4. Each guardian's death lights its vein's **light river**; the river runs to the seal
   and its quarter fills. With all four lit and the Ring clear, the **heart seal
   crystal** is charged (the four Ring packs, r1 to r4, must be down too; only the
   four guardians' deaths light the veins, pinned by
   `tests/smith_heart_seal_four_bosses.test.ts`).
5. Down the Grand Stair (or the North, East or West Stair, from the Ring) to the dais:
   the first tick a living player stands on it (the middle circle, the dais's own
   radius) the charged crystal **bursts into the portal**; there is nothing to press
   (the owner's call of 2026-11-18). Into the portal: the raid lands on the Heart's
   **Arrival Terrace**, crosses the **Heart Bridge** to the **Anvil of the World** and
   the final boss. The exit portal opens there when it dies.

Corpse run: a released spirit rises at the graveyard outside (the instance death
model), runs back and walks in through the raid's door, which resurrects it,
penalty-free, at the raid's **death checkpoint** (section 3.3.1). Before any guardian
falls that is the entrance: from there it walks the main map (Gallery, Quarry, Slab,
Balcony, Grand Stair) to the dais and steps through the portal, which stays open for
the claim's life once the crystal has burst (a raid whose crystal is charged but still
standing bursts it on the way, by stepping onto the dais). The return portal walks the
raid back to the dais at any time.

#### 3.3.1 Death and the run back: the checkpoints

The five-mans' death checkpoints (`instances/dungeon_checkpoints.ts`), with the
raid's own rule for WHICH room, because the three later guardians fall in any order
and "the deepest room cleared" means nothing here:

- **No guardian down yet:** the entrance (the Cleft).
- **One or more down:** the room of the guardian the raid killed **last** (the most
  recent kill in this claim). The Hammer counts once the whole council has fallen.
- **All four down** (only the Masterless Strength left, or the raid cleared): the
  Heart's **Arrival Terrace**, but only once the heart seal crystal has burst and the
  portal stands open (`smithHeartProgress().portalOpen`, the markers' kept bit): all four
  lit and the seal charged is not enough, so a raid whose crystal still stands gets the
  last guardian's room.
- The point is the claim's, shared by the whole raid, never a player's own.
- A point is offered only while it is safe, by the same door-side rules as the
  five-mans: every gate on the walk from the Cleft to it is open, no idle mob could
  pull the arrival, no lingering ground zone covers it, nothing blocks it, and no mob
  of the claim is in a fight (a return during a pull gets the entrance). A refused
  point gives way to the kill before it, then the entrance.

Each point stands at its room's **door**, never on its fighting floor
(`content/smith_heart_checkpoints.ts`):

| Room | Point | Why there |
|---|---|---|
| Quarry (Hammer) | (-44, -188), just past the Pit Mouth on the Gallery's descent | 55 yd from the pit's middle, outside the council's reach (`COUNCIL_ARENA_R`) |
| Storm Cornice (Breath) | (-68, 192), the climb's top, on its landing (no gate on the climb since 2026-11-25) | west of the arena's line (`CLIMB_ARENA_X`), on the walled west side: no open lip near it |
| Quench Basin | (183, -52), the shelf just past the Lake Mouth | off the lake's ice (its holes stay for the claim's life) and outside the shore ice's ring |
| Hearth (Heat) | (-171.5, 0), the bridge just past the Hearth Mouth | short of the Hearth's floor and its fires |
| The Heart | the Arrival Terrace (`HEART_ARRIVAL`) | where the portal sets the raid down, outside the Heart Bridge and the boss's reach, clear of the return portal |

The kill order is the one fact the roster cannot answer (a corpse keeps no time of
death), so the seal's tick records it (`encounters/smith_heart/checkpoint_order.ts`):
a vein joins the order the first tick it is won, in vein order within one tick, and
leaves it if its fight stands up again. It is keyed by the claim and its exit, so a
fresh claim starts empty. No rng, no clock: identical on every host. Pinned by
`tests/smith_heart_checkpoints.test.ts` (each order, the Heart, the portal's
condition, the fallback, the fresh claim, the shared point, each point's clearance and
route on the real colliders, and the same result through the server).

To try it in a dev build: `/dev heart enter`, `/dev heart kill trash`,
`/dev heart kill hammer`, then any guardians in any order (`/dev heart kill breath`,
`quench`, `heat`), then `/dev die`, release the spirit, and `/dev heart enter` again
(the dev door stands in for the walk back while the raid is a blockout). With all four
down, add `/dev heart portal` (a forced burst of the heart seal crystal) before dying
for the Heart's terrace (or step onto the dais): unburst, the spirit rises in the last
guardian's room.

### 3.4 Heights

| Area | Heights (yards) | Feel |
|---|---|---|
| Hammer | Cleft 44, Gallery 40 to 28, Quarry 14 under terraces to 42, Balcony 20 | the descent from the entrance into a deep pit |
| Ring and dais | Ring 0, dais -4 | the Ring looks down onto the seal |
| Breath | 0, 16, 40, Cornice 60 | climbs into the wind, a summit |
| Quench | -8, -16, -24, Basin -30 | sinks into the cold |
| Heat | 0 throughout | the Hearth's level |
| Heart | terrace +4, platform 0 | the arrival looks down onto the platform |

Every path's slope stays under the authored field's limit
(`src/sim/instances/authored_field/CLAUDE.md`); `tests/smith_heart_route.test.ts` proves
no walked step exceeds `MAX_STEP_HEIGHT` or `cliffStep` on either area.

### 3.5 Sightlines and the reveals

- **The Balcony.** The Slab splits and opens onto the Balcony: the Grand Stair falls
  straight to the seal, the dais's four tines round it, the Ring beyond, the vein
  mouths. The rivers already lit cross the chasm to the seal.
- **The seal from the Ring.** The dais floats in an open chasm a little below the Ring:
  nothing stands between any Ring point and the seal or the portal's eye; the tines
  stand on the diagonals, between the rivers and clear of every ray (pinned). The four
  stairs that cross the chasm (the Grand Stair from the Balcony; the North, East and West
  Stairs from the Ring) fall gently enough to stay under every Ring eye's line to the
  seal (pinned in `tests/smith_heart_walls.test.ts`).
- **The portal opening.** Seen from anywhere on the Ring and from the Balcony: the
  tines charge, a pillar of light stands up, a four-colour shockwave races across the
  chasm to the Ring, and the vortex and its funnel grow out of the parted seal.
- **The arrival.** The terrace faces the platform across the short bridge: the boss at
  its centre, the four altars, the roots rising into the crown, the core's light from
  below, the ember sky above.
- **Lighting.** One light zone per section (`SMITH_HEART_FIELD.lightZones`), each vein
  keyed in its colour; the Heart lit from below by its core.

### 3.6 World entrance

`SMITH_HEART_DOOR_POS` in Thornpeak Heights (`src/sim/content/zone3.ts`), at the foot of
the Stormcrag cliffs past the end of the Stormcrag road, north-east of Highwatch;
leaving sets the raid down to the west, away from the rock face. While
`SMITH_HEART_PLAYABLE` (`src/sim/content/smith_heart.ts`) is false the door is NOT built
(`overworldDoor` follows the flag), the raid is entered only through `/dev heart`, and
any other entry is refused with `SMITH_HEART_CLOSED_TEXT`.

### 3.7 Deviations from the approved pages

| Pages | Code | Why |
|---|---|---|
| One stair from the Balcony to the dais | The Grand Stair plus the North Stair from the Ring's north (owner, phase 2C) | A raid finishing in the north (the Breath, the vein mouth furthest from the Balcony) reaches the portal without walking round the Ring. |
| Balcony +25, Pit +20 | Balcony +20, Quarry floor +14 | The curved Balcony Stairs exceed the slope limit from +25; the Quarry drops with it. |
| One wide stair from the balcony to the Ring | Two curved stairs along the Ring's circle | ONE floor height per point: the Ring cannot pass under the Balcony. |
| Ring 14 yd wide | 16 yd | Room for packs of three plus a raid passing; see open questions. |
| The final room on the main map (the heart caldera) | A separate Heart reached by a portal from the seal (owner, phase 2A) | The final fight gets its own identity and room; the seal stays the main map's centrepiece. |
| One altar before each vein mouth | The four altars ring the Heart's platform, each gripped by its root | The altars moved with the final boss. |
| Map about 420 by 420 yd | the slot's whole width | Bigger themed rooms and the Heart; still one instance slot. |
| About 22 packs | 20 (3 + 8 + 3 x 3) | The pages' figure was an estimate. |

## 4. Packs

Every pack is three elites held in formation until pulled (`idleStationary`), level
20, sketch numbers. Trash composition per vein: Hammer and Ring are three warders;
the other veins are warder, caller, warder.

| Pack | Location | Floor | Composition | Gate that waits on it |
|---|---|---|---|---|
| h1 | Gallery landing h1 | +40 | 3 Hammer Vein Warder | `hammer_pit_mouth` |
| h2 | Gallery landing h2 | +34 | 3 Hammer Vein Warder | `hammer_pit_mouth` |
| h3 | Gallery landing h3 | +28 | 3 Hammer Vein Warder | `hammer_pit_mouth` |
| r1 to r8 | Ring at the eight `RING_PACK_DEGREES` | 0 | 3 Ring Forge Warder | the portal (with the four guardians) |
| b1, b2, b3 | Breath landings | 0, +16, +40 | 2 Breath Vein Warder, 1 Breath Vein Caller | none (the climb lost its gate on 2026-11-25: its standing stones read as walls on the ramp) |
| q1, q2 | Quench landings | -8, -16 | 2 Quench Vein Warder, 1 Quench Vein Caller | `lake_mouth` |
| q3 | the Singing Ice | -24 | same | `lake_mouth` |
| f1 | the forge hall | 0 | 2 Heat Vein Warder, 1 Heat Vein Caller | `anvil_mouth` |
| f2, f3 | the casting floor, either side of the Pour Channel | 0 | same | `anvil_mouth` |

Trash sketch kits: warders swing a frontal arc cleave every third swing (Stone,
Forge, Gale, Rime, Ember Sweep); callers cast a two-second school bolt (Gale Bolt
nature, Rime Bolt frost, Ember Bolt fire). Phase 2 rule (dungeon rework README,
"Binding principles"): trash TEACHES its vein's guardian in a friendlier form.

## 5. Gating

### 5.1 Gate states

Every gate is a `DungeonGateDef` driven by the shared engine
(`src/sim/instances/dungeon_gates.ts`): closed until every listed pack and boss is
dead; sealed once the listed boss has fought for `BOSS_ROOM_SEAL_DELAY_SECONDS`
and while it stays engaged; open otherwise. Every gate is at least 12 yd wide.

| Gate id | Kind | Where | Waits on | Seals for |
|---|---|---|---|---|
| `hammer_pit_mouth` | `stone_slab` | the Pit descent, near its top | packs h1, h2, h3 | the Hammer Council (either of the two fighting: `sealWithBodies`) |
| `the_slab` | `stone_slab` | the Slab Stair | bosses: the Hammer Council's two | nothing |
| `lake_mouth` | `forge_seal` | the lake descent | packs q1, q2, q3 | Quench guardian |
| `anvil_mouth` | `forge_seal` | the anvil bridge | packs f1, f2, f3 | Heat guardian |
| `heart_bridge` | `forge_seal` | the Heart Bridge | nothing (the portal is its door) | final boss |

`the_slab` carries the `openText` line the raid reads when it opens. Gate entities are
spawned by `SMITH_HEART_GATE_OBJECTS`.

The `forge_seal` look (phase 2J; it read as a bronze sill with light bars, metal in every
vein): the Smith's carved granite threshold across the passage with crystal growing in a
channel down its top, a rough-hewn standing stone with a crystal crown at each end (the
gate kit, `public/models/props/smith_heart_gate_kit.glb`, from
`docs/design/raid/kit/build_smith_heart_gate_kit.py`), and a curtain of crystal light
rising out of the channel in the vein's colour (the Breath's teal, the Quench's ice, the
Heat's white-gold; the Heart Bridge's braids all four round a white-gold heart,
`heartGateTint`). Shut it burns, sealed it flares and beats, opening it drains into its
channel and the threshold sinks. Visual only: the ids, the states, the colliders and the
timing are the gate engine's as before; the curtain is light (never a solid in the
sightline pins), blended over the scene so it reads over the pale Breath and the dark
Hearth alike, and drawn the same on every tier.

### 5.2 The heart seal and the portal

The seal is a lit-vein mask, one bit per dead guardian (`SMITH_HEART_VEIN_BITS`):
Hammer 1, Breath 2, Quench 4, Heat 8; `SMITH_HEART_SEAL_FULL` is 15. Four more bits ride
the same value:

| Bit | Value | Meaning | Kept or derived |
|---|---|---|---|
| `SMITH_HEART_PORTAL_BIT` | 16 | the heart seal crystal has burst: the portal to the Heart stands open | KEPT (sticky): set only by a burst, never by the veins and the Ring |
| `SMITH_HEART_AWAKE_BIT` | 32 | a living player has stood in the Heart (the arrival scene, section 5.17) | KEPT |
| `SMITH_HEART_EXIT_BIT` | 64 | the Masterless Strength has fallen: the Heart's exit portal is open | derived |
| `SMITH_HEART_READY_BIT` | 128 | all four veins are lit AND the Ring is clear: the crystal is charged and can be burst | derived (like the veins), so it stays set after the burst |

The veins, the charge and the exit are derived every tick from the claim's roster
(`smithHeartProgress`), never a timer; a lit vein stays lit because dead instance mobs
stay dead. `tickSmithHeartSeal` writes the value into the template id of every seal
marker (`smithHeartSealTemplate`, prefix `smith_heart_seal_`), so every client mirrors
the seal, the charge and the portal with no wire change; the renderer reads it back
with `smithHeartSealMaskOf` (a marker is told by that parse, never by the prefix alone:
the crystal shares the prefix). The markers (`SMITH_HEART_SEAL_MARKERS`) are spread so
every floor of both areas stands within the client's interest radius of at least one
(pinned), and they are held non-lootable: inert anchors nobody presses or clicks. Each
newly lit vein sends its line from `SMITH_HEART_VEIN_LIT_LOG`.

**The crystal** (`seal_crystal.ts`) is one claim object, template
`smith_heart_seal_crystal` (`SMITH_HEART_SEAL_CRYSTAL_TEMPLATE`), named "The Heart Seal
Crystal", at the dais centre (`SEAL_CRYSTAL`: instance-local (0, 0), footprint radius
8.5 yd, the plinth's reach), appended LAST to the dungeon's objects (object order feeds entity ids). The
tick keeps it inert: never `lootable` (there is no press, so no client offers it a click
or the interact key), and its `respawnTimer` is held at infinity so the generic object
sweep never re-arms it. While it stands it is SOLID: a
round combat wall (`instances/combat_wall_state.ts`, the same mechanism as the Hammer
Council's pillars: the wall state is given to the object once and the trash engine
publishes it each tick; the online client rebuilds the wall from the mirrored entity,
`net/combat_wall_wire.ts`). A body that finds itself inside the circle (a dev jump, the
first tick of a claim) is pushed out by the ordinary depenetration, never held in it; no
death checkpoint, landing or dev anchor stands inside it (pinned).

**The burst** (the owner's call of 2026-11-18: no press, the raid arriving in the middle
sets it off). Once the crystal is charged, the first tick a living player stands in the
middle circle bursts it: the dais itself, `SEAL_CRYSTAL_TRIGGER_R` (= `SEAL_DAIS.r`, 19 yd
from the centre, inclusive), where all four stairs land, so stepping off any stair onto
the dais is the trigger (`seal_crystal.ts` `sealCrystalTriggered`, read by `seal.ts`
`tickSmithHeartSeal` only while the crystal is charged and standing). A corpse and a
released spirit never count; the circle is each claim's own (claims stand hundreds of
yards apart); a raider already standing on the dais when the last vein lights bursts it
on that very tick; the pickup command and the interact key do nothing to it. The tick
then (1) writes the PORTAL bit onto every marker, so the same tick's portal hop already
finds the way open; (2) retires the crystal: its wall goes the same tick and
the entity is DROPPED from the claim (the online mirror's wall leaves with the entity
one snapshot later, the pillars' contract), so the portal's trigger at the dais centre is
reachable (the portal's whole 4 yd trigger stands under the crystal and a body standing
against the wall is about 9 yd from the centre, so nobody reaches the portal before the
burst and it is a short run in after it); (3) sends `SMITH_HEART_PORTAL_OPEN_LOG` once to the claim's players
(re-localized by `src/ui/sim_i18n.ts`). `/dev heart portal` is the same outcome forced
(`seal_burst.ts` `burstSmithHeartSeal`, which writes the bit and retires the crystal at
once, charged or not). The bit is kept for the claim's life: walking off the dais and
back finds no crystal, and a guardian that stands up again (a dev reset) darkens the
veins and the charge but never closes the portal. A fresh claim (the markers back at
`smith_heart_seal_0`, a new crystal) starts shut again. Nothing here draws rng.

### 5.3 The portal hop

`tickSmithHeartPortal` (`src/sim/encounters/smith_heart/portal.ts`), once a tick per
live claim, draws no rng and uses the shared displacement recipe (`displacePlayer`):
a living player standing in the Ring's portal (`RING_PORTAL`) once the crystal has
burst (the PORTAL bit) is set down at `HEART_ARRIVAL`, facing the platform, far outside
the final boss's reach; a player standing in the return portal (`HEART_RETURN_PORTAL`)
is set down at `RING_PORTAL_LANDING` on the dais, facing the Grand Stair, clear of the
portal. The return portal always works (the Heart is only ever reached through the open
portal). A corpse never crosses. Each crossing sends its own line
(`SMITH_HEART_PORTAL_HOP_TEXT`, `SMITH_HEART_PORTAL_RETURN_TEXT`). The corpse run needs
nothing more: a released spirit walks the main map to the dais and steps through, because
a burst crystal never stands again.

### 5.4 The derived readout

`smithHeartProgress(ctx, inst)` returns `SmithHeartProgress`:

| Field | Meaning |
|---|---|
| `mask` | lit-vein mask |
| `slabOpen` | Hammer bit lit: the Slab is split, the Ring and the three veins open |
| `sealLit` | mask is full: all four colours burn |
| `ringClear` | packs r1 to r4 are dead (the Ring's four since the team's doc of 2026-11-17: at 45, 120, 240 and 315 degrees, 72.5 yd out, about the middle of each stretch between the mouths, the stairs and the Balcony Stairs' feet) |
| `ready` | `sealLit` and `ringClear`: the heart seal crystal is charged (the markers' `SMITH_HEART_READY_BIT`, 128) and a living player stepping onto the dais bursts it |
| `portalOpen` | the crystal has burst: the markers' kept `SMITH_HEART_PORTAL_BIT` (16), read off the claim's markers so every consumer sees the sticky value (the death checkpoints' Heart point included); set only by the burst (a living player on the dais while charged) or by `/dev heart portal` (a forced burst), never by `sealLit` and `ringClear` alone |

The marker values that matter to a reader: all four veins lit and the Ring clear but the
crystal still standing is 143 (15 and 128); burst is 159 (15, 128 and 16); the arrival adds 32
and the exit 64 (255 at most).

### 5.5 Free order, proved

- Only `the_slab` lists a guardian among the gates, and only the Hammer. The crystal's
  charge waits on all four. No gate orders the Breath, Quench and Heat against each other.
- Each arena mouth waits only on its own vein's three packs, and those packs stand on
  floor reachable from the Ring once the Slab is open.
- Pinned by `tests/smith_heart_route.test.ts`, "the Slab open: the Ring, the dais and
  all three veins in any order", and by `tests/smith_heart_gating.test.ts`.

### 5.6 Reset

Dead instance mobs stay dead for the claim's life, so a lit vein stays lit, a burst
crystal stays burst (the portal stays open, its bit being kept) and an opened gate stays
open (a corpse run always has a path). A fresh claim respawns everything: every gate
closes, a new crystal stands dark and solid, and the markers start at
`smith_heart_seal_0`. The dungeon is in `RAID_REQUIRED_DUNGEON_IDS`, so a replacement
claim skips the five-minute reset cooldown; the raid lockout is the rate limit (wired
later, see the Shipping checklist).

### 5.7 The structural VFX (phase 2A)

Every piece is built with the interior, so the renderer's compile gate links its
programs before the first frame (a hidden mesh's material links too); none reads a
texture, nothing is added to the scene later, no light but the budgeted point lights.
The seal, the portal, the bursts and the hop draw on every graphics tier (they show
progress and the way); only cosmetic motes and embers thin on the low tier
(`heartPortalMoteCount`, `heartEmberCount`, read from the static preset).

| Moment | Look | Where |
|---|---|---|
| A vein lights | its river runs to the seal; its quarter fills rim to centre behind a white-hot front; a column of its colour stands up off it | `heart_rivers.ts`, `heart_seal.ts` (`heartSealQuarterFill`, `heartSealColumn`) |
| The seal opens | the tines charge and arc, a pillar of light and a bloom stand up, a four-colour shockwave races across the chasm to the Ring, the quarters part | `heart_portal.ts` (`heartPortalStage`) |
| The living portal | a floor vortex of four spiral arms round a white-gold eye, a funnel of light over it, motes spiralling up | `heart_portal.ts`, `heart_fx_materials.ts` |
| The hop | a column and a floor ring at the landing, a brief white-gold wash over the view, the sky turning (storm to ember night) | `heart_portal.ts`, `heart_sky.ts` (`heartHopLanding`, `heartAreaBlend`) |
| The areas' light cross-fade (the team's doc of 2026-11-17) | Walking (or hopping) from one of the raid's rooms to another no longer snaps the fog and the light rig: the fog, the key and fill lights' colours and strengths, the sky's reflection and the rim crossfade over a second from the look the scene showed (see 5.8); leaving or entering the raid from outside still cuts | `src/render/fog_scene_fade_core.ts` (pure), `fog_scene_fade.ts`, renderer settle (pinned by `tests/fog_scene_fade.test.ts`, `tests/fog_scene_fade_core.test.ts`) |
| The Heart | the core beating in the chasm, its shafts, the chains, each vein's pour down its chain, the rune rings, rising embers | `heart_room.ts` |

### 5.8 Areas: score, air, sky

`smithHeartAreaAt` names the area of any point (hammer, ring, breath, quench, heat,
heart). The score follows it (`SMITH_HEART_AREA_MUSIC`): every area plays the raid's own
halls theme (`dungeon_smith_heart`), kept per area so a vein can get a variation later.
Each boss fight takes over with its own cue (`src/game/smith_heart_boss_music.ts`): the
Council's two members share one, the three guardians one each, and the Masterless
Strength follows its phase aura (the quarter fight and its intermissions; the 15 percent
stride and final phase; Mythic's kneel, rebirth and collapse), a stage change
crossfading the two loops (`BossLoopTrack`, 2.5 s). A kill hands the mix back at once;
a wipe or reset after the usual 10 s aggro-gap grace. The tracks are generated
(`scripts/generate_smith_heart_music.mjs`) and mastered into seamless loops
(`scripts/master_music_loop.mjs`); pinned by `tests/smith_heart_boss_music.test.ts`. The Heart has its
own fog and light state, `smithHeartCore` (`heart_environment.ts`), and so does the
Hammer vein, `smithHeartHammer` (phase 2B: a warm quarry dusk, the key low from the
south-west raking the terraces, the realm's blue sky light all but off), the Ring
(`smithHeartRing`, phase 2F), the Breath (`smithHeartBreath`, phase 2G) and the Quench
(`smithHeartQuench`, phase 2H), and so does the Heat (`smithHeartHeat`, phase 2I).
Since 2026-11-19 every room lights from one sun, `SMITH_HEART_KEY_DIRECTION` (low in the
south-east, the Quench's and the Heat's own angle), so walking between rooms never moves
a shadow (the owner's call; the per-room key angles in the phase records below are
superseded). Moving from one of these rooms into another (walked, or the hop into the
Heart) never snaps either: the fog, the key and fill lights' colours and strengths, the
sky's reflection and the rim crossfade over a second from the look the scene showed
(`src/render/fog_scene_fade_core.ts`), about the time the sky's own area blend takes; the
way into the raid and out of it still cuts.

### 5.9 The Hammer vein dressed (phase 2B)

| Piece | Look | Where |
|---|---|---|
| The Cleft | two flanks of ochre granite leaning together to a crack open to the sky, a chockstone jammed in it, the way back to the world cut as a doorway of the Smith's dressed stone (jambs, a lintel with the hammer rune, steps), the vein's glow at its foot | `Kit_CleftGate` on `sh_cleft_mouth` |
| The Gallery | quarried lips leaning out over the void along every ledge, chain hoists hung off them, the Smith's rough statues on the rims (one standing, one kneeling, scaffold poles), geodes of amber crystal, chips on the landings | the edge plan, `sh_rough_statue`, `sh_geode` |
| The collapse spot (6.1) | a great flake of rock split from the mountain hanging out over the lower Gallery nine yards up, iron straps across its crack, chains back to the rock, the masons' red warning chevrons, grit trickling steadily onto the walk | `Kit_CollapseOverhang` at `collapseSpot()`, `hammer_air_core.ts` |
| The Smith's Quarry | three colossi in the Smith's likeness carved out of the terraces (the Vigil kneels with his hammer planted, the Waking heaves himself out of the step on his hands, the Bearer kneels with the hammer on his shoulder), worked quarry faces on every riser and a flat worked rim round the pit floor, a cut-bedrock floor (`quarry` ground), carved columns in square sockets (made to sink: the rising and falling columns of 7.1 stand in them), cut blocks, the derrick, a scaffold against the Vigil, spoil heaps on the steps (the colossi drawn now by the painted rebuild's statues, section 5.22) | `planHammerKit()` |
| The Slab | a frame of dressed monoliths with the Smith's tools and the hammer rune; the slab itself two carved halves with the hammer rune across its split | `Kit_SlabFrame`, `Kit_SlabHalfL`, `Kit_SlabHalfR` |
| The Balcony | two lookouts, kneeling Smiths on corbels at its sides holding bowls of the vein's coals toward the heart | `Kit_LookoutStatue` |
| The air | dust in the low sun, grit off the terrace lips and the colossi, a warm haze over the pit, the geodes' halos | `hammer_air.ts` |

Effects (`src/render/smith_heart_fx/`, presentation only, the sim untouched):

| Moment | Look |
|---|---|
| Mountain's Wrath, on its bar | molten cracks race out from the guardian's feet, loose stones lift and hang round it, dust is drawn in toward it, grit shakes down |
| Mountain's Wrath, landing | a wall of rock dust rides the sight field's wave out to the nova's radius, the floating stones and a spray of rubble fly outward, shock rings, a flash, grit pours off the terraces, the quarry shakes |
| Hammerfall | a fan of cracks torn open in its arc, rubble and dust thrown along it, a short shake |
| The Slab breaking | the split flares, the stone bursts both ways along the stair, a dust cloud rolls out, shock rings, grit pours off the lintel while the halves part and sink |
| The Pit Mouth sealing | a dust skirt along its foot as it slams shut behind the raid |

Readability: the telegraph of Mountain's Wrath stays the trash engine's sight field (the
nova's ring and the hatched safe shadow behind each column) on every graphics tier; the
cracks draw over its fill, under its wave. The effects, the air and the rubble are
cosmetic and thin on the low tier and under reduced motion. Everything is built with
the interior or under one compile-gated root, so nothing links on first use. Kit piece
names (Vigil, Waking, Bearer, lookout) are internal node names, never shown to a player. The sky blends from storm to the
Heart's ember night as the camera arrives.

### 5.10 The Hammer vein's polish round and the North Stair (phase 2C)

The owner's review of 2B: the vein read monochrome (floor, walls, statues and light all one
orange-tan), the quarry's back wall read as stacked boxes, the colossi were crude up close,
the floor read as big flat tiles and the Cleft (back to the sun) was too dark. The round
follows the painted world's look bar (warm key, cool blue-violet shadows never black, a
three-value read, muted stone with few rich accents; detail at medium frequency).

| Piece | Now | Where |
|---|---|---|
| The grade | A strong warm low key, a slate-violet sky fill and a dark ground bounce, a neutral grey dust for the fog and the pit's haze: shadows fall cool, the lit faces, the vein's glow, the geodes and the colossi's warm rims pop | `smithHeartHammer` (`heart_environment.ts`), `hammer_air.ts` |
| The stone | Stormcrag's cool grey granite, warm and cool grey beds mixed, crevices dark but never black; the warm lives in the light, the dust and the accents (bronze, vein light, braziers) | `shkit.py` palette, `heart_mountain.ts`, `heart_cliff_paint_core.ts` (the vein's cliff faces) |
| The back wall | Every terrace riser, the pit's rim and the Gallery's lips are sculpted rock cut in benches (wide blocks, faint partings, a few deep cracks, an overhang, spoil at the foot), and great cliffs of the mountain itself, cut in giant benches with a block half split out on its drill line and a seam of the vein's light, crown the top step behind the colossi and break the skyline | `hammer_cliff.py`, `Kit_QuarryFace*`, `Kit_QuarryRim*`, `Kit_QuarryLip*`, `Kit_GreatCliff*` (`HAMMER_CROWN`) |
| The colossi | A finer head (its own sculpt field): a knitted brow, heavy lids and drilled pupils, crow's feet, the nose's wings, a lower lip, a beard of carved locks ending in plaited braids; hands with fingers (stacked on the pommel, flat and heaving, hanging, gripping the haft); claw-chisel strokes and pointing holes where the carving stops | `hammer_sculpt.py` |
| The floor | Bedrock panels of every size on a broad tile, faint partings with a few open ones, the point's pocking and short claw scars, worn patches, wandering cracks, warm dust drifts in the vertex paint; fine fracture inlays on the pit floor (under the telegraphs' lift) | `paintQuarry` (`field_textures.ts`), `quarryColor`, `Kit_FloorCrack*` |
| The Cleft | Two braziers flanking the doorway, amber crystals breaking out of the flanks' foot, shafts of late sun through the crack with dust in them, the door's glow and a warm bounce on the flanks. The lights stand past the landing's lip at the landing's height (`HeartLightSpot.y`): 2B's door light had been planted on the void's height | `cleft_gate` (kit), `planHeartLights`, `planCleftShafts` |
| The North Stair | The dais's second way in, from the Ring's north (section 3.1) | `NORTH_STAIR` |

Readability: unchanged. The sight field of Mountain's Wrath is the trash engine's on every
tier; the floor's crack inlays stay under its lift (pinned), and the new dressing (cliffs,
cracks) is cosmetic and shed on the low tier.

### 5.11 The Hammer vein's last weak points (phase 2D)

The owner's ask after 2C: no weak point left in the Hammer vein. Every item 2C flagged, and
what a walk with the play camera (Cleft, Gallery, descent, pit, Slab) found next to the
Wildheart Basin and the Gravewyrm Sanctum:

| Weak point | Now | Where |
|---|---|---|
| The terrace faces read as a wall of blocks from the side and far | Each riser is a few continuous lifts at the SAME heights on every module (the benches run on unbroken round the quarry), the beds in one strata tone per lift, splits cut into the rock instead of gaps between boxes, the lip broken by spalls, rare wide bosses; the spoil lies flat | `cut_benches` (`hammer_cliff.py`), `Kit_QuarryFace*`, `Kit_QuarryRim*`, `Kit_QuarryLip*` (whose lower rock is now tall leaning shards) |
| The crown cliffs' crests ran straight like a broken wall | A mountain crest on each: low shoulders at both ends, a few asymmetric domed peaks, notches, a jagged ridge, the summit falling back from the face, an overhanging slab, scree laid on the benches where the rock is flat; pinned by the crests' silhouette test | `great_cliff` (`hammer_cliff.py`), `tests/smith_heart_hammer_kit.test.ts` |
| The Waking's braids read as beads on his chest | True three-strand plaits (a long one in the middle, shorter ones at the corners) gathered out of the beard, each with one snug bronze cuff and a combed tassel; every bronze part of the figures is now its own crisp shell, so no band breaks into a zigzag | `plait`, `bronze_shell` (`hammer_sculpt.py`) |
| The descent's foreground rock was too dark | The vein's grade lifts its fill to a slate-violet shadow (never black), the field's cliff faces and the shared strata texture take a true mid granite and soft relief, so the rock frames the pit | `smithHeartHammer` (`heart_environment.ts`), `heart_cliff_paint_core.ts`, `strataDetail` |
| The Cleft's shafts were too subtle | A fan of shafts of late sun (a broad one, lesser ones beside it, thin blades) with bright dust hanging in them, warm pools where they land, the amber crystals at the gate's foot glowing with halos and two small lamps | `planCleftShafts`, `HEART_CLEFT_CRYSTALS` (`hammer_air_core.ts`), `HEART_CLEFT_GLOW_LIGHTS` |
| The Gallery walked between smooth sandy slopes of the shared mountain and prism crags | In the Hammer vein the mountain climbs in flat ledges and sheer risers (never above the smooth slope, so no clearance moves), banded in granite beds, risers a value darker, each step its own shade; the crags are no longer drawn deep in the vein | `heartHammerTerrace` (`heart_mountain_core.ts`), `hammerRockBed`, `hammerRiserShade`, `heart_props.ts` |
| The cut blocks were pale boxes; the Slab a white board | The cut blocks are split stone with drill flutes down a fresh face; the Slab's halves are carved granite (a raised border round a pick-dressed field, the rune cut deep with the light in its groove, the split torn rough) under a sculpted frame | `cut_stone`, `slab_half_sculpt`, `slab_frame_sculpt` (`hammer_cliff.py`) |
| Small things | Motes fade near the lens (never blots), the grit falls as tight threads (never rain), the floor cracks lie paper thin (never sticks) | `hammer_air.ts`, `floor_crack` |

Readability: unchanged. The new light is grade only (Mountain's Wrath's sight field is the
trash engine's on every tier); the Cleft's lamps sit inside its light zone's budget; the
stepped mountain only ever stands lower than the smooth one.

### 5.12 The mountain's rock and the Gallery's walk (phase 2E)

The owner's ask: "AAA, and the Hammer not weak". After 2D the mountain's walls, every
room's, were still the heightfield's huge flat facets, and the Gallery walked on a plain
pale slab.

**The rock kit, and why bands on the heightfield.** One Blender kit of sculpted granite
(`rock_sculpt.py`): tall faces, faces, crests (broad low peaks), a rib standing out of
the face, boulders, and the lips that hang under the walks. Each face is the band's own
mass with the beds' plates stacked on it, each plate broken to its own outline, dipping
and overlapping (never a grid), cracks through them, an overhang now and then, the crest
falling back into the mountain, scree on the ledges; the weather paints big value groups
(pale worn crests, mid faces, cool joints never black, rain streaks under ledges, dust
and lichen only on the tops). 2D's sculpted walls were buried because they stood at a
fixed height at the walk's edge while the mountain climbed a hundred yards behind them.
Here the heightfield stays (the clearance, the open air and the sightline pins rest on
it) and becomes the dark mass BEHIND the rock: the plan (`planHeartRock`) lays the pieces
in bands along contours of the clearance (the yards past it), each piece's front plane
on its contour, its foot sunk into the slope, scaled so its crest reaches past the slope
behind it to the next band (its beds never stretched past half again), and a second pass
fills the bends a broad face cannot take with narrower pieces. The slope itself steps
back behind the first band, a ledge under the floor (`HEART_MOUNTAIN_RECESS`,
`HEART_MOUNTAIN_LEDGE`), so the first faces stand clear instead of buried. Rejected:
rebuilding the mountain from the kit (it would move the clearance every pin rests on,
for no visible gain).

**The walks' sides.** Every walk falling into the chasm (not the floating islands) takes
a hanging lip under its brink (`planHeartLips`): the same granite, leaning out over the
void past the field's own flaring face, following a stair's slope, its brink under the
lowest floor along it, and none where it would stand through another floor. The
quarried lips of 2B and 2D gave way to them (their worked face stood inside the field's
rock and never read); the chain hoists hang where they were.

**The Gallery's walk.** Its paths and landings are paved (`paving`): dressed flags in
courses, each its own tone, worn arrises, chipped corners, a crack here and there, dust
in the joints. A worn kerb runs along every lip over the chasm, broken into a rubble edge
about one module in four, and the masons' chain rail stands past it over the drop (none
where the lip bends onto another floor). Three blocks fallen from the Smith's work lie at
the walk's edges, on colliders (`sh_fallen_block`).

**Budget and tiers.** The rock is one lit material for the whole mountain (a heavier
triplanar fracture, a broad tile), instanced per piece in wide culling cells: measured
from the play camera the whole mountain adds about 75 to 85 draws and 1 to 1.4 million
triangles (the Ring view: about 410 draws and 3.2 million triangles in all, under the
Gravewyrm Sanctum's court's draws and half the Wildheart Basin's triangles). The bands
from the fourth up draw far builds of the same sculpts at about a third of the
triangles; the low tier keeps the first two bands (the walls the walks see) and sheds
the rest. The rock casts no shadow. Its material and its program warmers link with the
interior (the kit is awaited with the Hammer kit), so nothing compiles on first view.
The rock is cut away within a few yards of the camera (`heart_rock_cutaway.ts`), so a
camera zoomed out past an arena's rim never sees a wall: cosmetic, every tier.
Readability unchanged: no light, nothing over a walked floor, every key sightline pinned
with the rock in it.

### 5.13 The Ring, the seal and the portal (phase 2F)

The owner's ask: the Ring is the hub every vein crosses and the place of the raid's
biggest reveal; make it the raid's best space. Everything the Ring had was the field's
own geometry (a slate annulus, two ramps, a disc) and box placeholders (bronze tines,
forge pillars). Now it is one Blender kit (`docs/design/raid/kit/ring_pieces.py`,
`ring_sculpt.py`, built by `build_smith_heart_ring_kit.py` and shipped as
`public/models/props/smith_heart_ring_kit.glb`), primal and divine: living granite and
crystal, no metal, no machinery (the raid's line against Varkhul's).

| Piece | Look | Where |
|---|---|---|
| The Ring's walk | Dressed granite flags in nine courses round the seal, every course's joints staggered at the modules' ends, a band of dark basalt running the whole circle, worn arrises, chipped corners, a crack here and there, grit in the joints; a 6 degree module each, Start and End closing the arc square | `Kit_RingPave*`, `planRingPaving` |
| The Ring's edges | Over the chasm a curb under a hand on a carved fascia three lifts deep; against the mountain a gutter of setts and the scree and fallen blocks heaped at the rock's foot | `Kit_RingCurb*`, `Kit_RingFoot*`, `planRingEdges` |
| The light-rivers | A channel inlaid where each river crosses the Ring (two carved lips, a polished dark bed the ribbon burns on), the dais's four channels from its rim to the seal's notches, a chute down the middle of every stair | `Kit_RingChannel`, `Kit_SealDais`, `Kit_StairChute` |
| The four stairs | The Grand Stair, the North Stair and, since the owner's review of 2026-11-18 ("the bridges are too thin, lets have the same bridges as the other two"), the East and West Stairs (`EAST_STAIR`, `WEST_STAIR`: the North Stair turned a quarter each way, walkable like it, carrying the Quench's and the Heat's rivers where thin conduit spans crossed the chasm before) laid tread by tread: two or three blocks a tread, worn hollow, nosings rounded and chipped; every tread's top on the walked ramp at its middle (half a riser either way), short treads on the Grand Stair, long low ones on the three gentle Ring stairs (16 yd broad each); carved stringers three lifts deep and a low coped parapet (0.8, with newels) down both sides of every stair to the seal (the Balcony Stairs keep their field ramp and take the parapets) | `Kit_StairTread*`, `Kit_StairParapet*`, `planRingStairs`, `planRingStairSteps` |
| The Seal Dais | Its walk in courses round the seal (the seal's basalt ring first), the four stairs' landings out to their first treads, a rim of carved face and a low coped parapet open where the stairs land; under it an inverted mountain some 46 yards deep, ledged and fissured, the four veins' crystal breaking out of it under each channel and crystal hanging from its root | `Kit_SealDais` |
| The crystal | One crystal at the dais's centre that holds all four elements (the owner's ask of 2026-11-18, replacing the four granite quarters and the four spires): a white-gold heart shaft standing straight up, the Hammer's chunky amber prisms south, the Quench's ice east, the Breath's storm north and the Heat's flame-horns west grown round it, on a broad plinth of dark slabs spread to the seal's inner circle (8.5 yd, 18.85 yd tall). It is the Tripo build of the owner's approved ChatGPT sheet (`public/models/props/smith_heart_ring_crystal.glb`, sources `docs/design/raid/kit/ring_crystal_src/`), cut into the plinth's six sectors, the heart's shaft and the crystal's own prisms, each its element's (Tripo's thousand shells are its UV seams: welded, the model is a dozen solids whose skin parts into prisms at the inward folds where one meets the next, each prism keeping its painted faces and only its base capped), every vertex carrying its element weights and light path. One unlit material (`ring_crystal_material.ts`, the look in `RING_CRYSTAL_LOOK`): dormant is the painting dimmed and cooled, each element lights as its river arrives and climbs its own crystals behind a white-hot front, the heart glows with the four, ready makes the whole crystal breathe, and the painting's four colours are kept throughout | `ring_crystal.ts`, `ring_crystal_core.ts`, `ring_crystal_material.ts`, `heart_seal.ts` |
| Its entity | The crystal is also a claim object (section 5.2), never lootable: there is nothing to press or click, so its entity's view is the empty reporting anchor the seal markers use (the trash-engine arm of `gate_objects.ts`), and the ring kit paints the crystal itself | `gate_objects.ts` |
| The pack spots | A cairn at the rim behind each of the eight packs (`sh_ring_cairn`, collider 2): a block fallen from the mountain with a crystal lamp in a rock cradle, or a toppled standing stone broken in two with its lamp in the break, rubble round both | `Kit_RingCairn*` |
| The standing stones | The forge pillars became rough-hewn standing stones, chevrons carved in a band, a warm crystal lamp in the cleft of each one's head; the one that stood on the east Balcony Stair's edge is gone | `Kit_RingMonolith` |
| The vein mouths | A threshold of dark stones flush across each mouth and a pair of standing stones flanking it, each its vein's: the Breath's slender, twisted and holed by the gale, a pale teal crystal in its crown; the Quench's squat, frost-cracked, ice crystal growing out of its seams; the Heat's dark and sooted, split by seams of white-gold fire, a crystal ember at its head; the Hammer's (`sh_hammer_jamb`, on colliders at the Grand Stair's head on the Balcony) broad and heavy with ochre geodes broken open in it | `Kit_Jamb*`, `Kit_RingSill`, `planRingMouths` |

**How it sits on the field.** The field keeps every floor the sim walks; the kit
draws over it. The Ring's, the dais's and the four stairs' field tops are left out once
the kit has landed (`RING_KIT_OMIT_TOPS`, the field terrain's `omitTops`: neither drawn
nor cutting the ground under them), so the paving's joints show its own grit and the
treads never fight a ramp; the paving lies a breath over the walk, the curbs and
thresholds under a hand, the parapets, fascias, feet and mouth stones past the lips,
and every solid a body can touch on a layout collider (pinned against the shipped
GLB). Without the kit (it failed to land) the field's tops, its keel under the dais and
the placeholders stand, as before. The mountain's hanging lips start under the
fascias and stringers (`RING_KIT_FASCIA_DEPTH`).

**The Ring's rock (the 2E kit seen from the Ring).** Close up it read as squared slabs
with hooked cut-outs and saturated navy shade. The plates are now broken every way and
crossed by a second block turned its own way (never a rectangle), spalls knocked off
them, the weather deeper; the lips' brink no longer cut flat at the walk's height (its
cross-sections were the hooks): it rounds over and falls away out over the void. The
navy was light, not paint: the storm sky's reflection and joints sinking to black.
The rock's material keeps a shade floor of its own colour, a breath cooler, that no
occlusion takes away (`HEART_ROCK_SHADE_FLOOR`), the sky's reflection is a trace in the
Hammer's grade, and the Ring has its own state (`smithHeartRing`, out to
`SMITH_HEART_RING_LIGHT_R` past its rim): the same low warm sun as the quarry over a
neutral grey sky fill. The crest gained its landmarks: up to nine needles of stacked
beds (`Kit_RockNeedle*`, `planHeartNeedles`) on the deepest points of the mountain
round the Ring, 60 to 100 yards tall. A band piece whose body would reach over a walk
behind it is never placed (`backOverFloor`).

**The moments (VFX).** Every material is built with the interior (the crystal's pieces
share one material whose painting uploads with the interior's gate; a crystal that lands
after the interior was built arrives under the same group through the live compile gate),
no light is added; all draw on every tier but the shake (reduced motion).

| Moment | Look | Where |
|---|---|---|
| A guardian falls, in its own arena | at the head of its vein's river (the first point of `LIGHT_RIVERS`: under the Hammer's and the Quench's guardians, past the Heat's wellspring lip, on the Breath's landing) a low collar of dark slabs has covered the ribbon's bare end from the start, its seams dimly lit; as the guardian dies a small crystal of its element grows up out of the collar (a rise with a small overshoot, a flare, then at rest; whole for a late arrival): the seal's own four crystals in small, one element each (the owner's ask of 2026-11-26; sheets `docs/design/raid/kit/vein_crystals_src/`). No collider: it stands where the guardian fell, after its fight | `vein_crystal_core.ts`, `vein_crystal.ts` |
| A colour arrives | the river's ribbon flows toward the seal with a white-hot surge riding the light's front (`heartRiverSurgeHead`); its element's crystals light foot to tip behind a white-hot front (`ringCrystalState`, from `heartSealQuarterFill`), the heart glowing a little more; its column stands up; a shockwave of its colour runs out across the chasm and the whole Ring (`heartSealArrivalWave`); the camera thuds | `heart_rivers.ts`, `ring_crystal.ts`, `heart_seal.ts`, `seal_shake.ts` |
| The crystal is ready | all four lit and the Ring clear (the markers' ready bit): once the slowest element has finished filling the whole crystal breathes with a thin white-gold rim, the sign that the first raider onto the dais will break it | `ring_crystal_core.ts` (`ringCrystalState`), `ring_crystal_material.ts` |
| The crystal bursts | a living player steps onto the dais once it is charged (section 5.2): it overloads and whitens (`HEART_PORTAL_OPEN.charge`), then shatters into a blinding pillar standing up off the seal (`flash`), a beam stands up out of the seal to the sky (`HEART_PORTAL_SKY_BEAM`), the crystal's pieces fly outward tumbling (`ringCrystalPiecePose`) and the plinth's slabs crack apart and sink into the dais, a four-colour ring wave and a wall of light ride out across the whole Ring, the camera trembles, jolts on the flash and shakes again as the pieces climb (`HEART_PORTAL_SHAKES`) | `heart_portal.ts`, `ring_crystal.ts`, `seal_shake.ts` |
| The living portal | the vortex and the funnel in the four colours, a slower wider sleeve round them, the crystal's pieces settling over every head for good: each element's prisms hang together in its own vein's quarter round the funnel (the owner's calls of 2026-11-18: chunks of each element's crystal floating, solid crystals, not random pieces or flat faces), upright, their outer faces outward, the whole formation turning slowly as one, the white-gold heart upright on the axis crowning the funnel (`ringCrystalOrbitSlot`); a thin beam to the sky marking it from the whole main map | `heart_portal.ts`, `ring_crystal.ts` |
| The hop | the arrival's column and ring, and the four colours whirling up round whoever arrives | `heart_portal.ts` |

### 5.14 The Breath vein (phase 2G)

The owner's ask: the Breath to the Hammer's level and above, primal and divine (living
granite, crystal and storm; nothing metal, no machinery). Before it the vein walked the
borrowed storm grade on slate, its props boxes and gold poles. Now it is one Blender kit
(`docs/design/raid/kit/breath_pieces.py`, built by `build_smith_heart_breath_kit.py` and
shipped as `public/models/props/smith_heart_breath_kit.glb`), its own floor, light, sky and
weather, and its guardian's effects.

| Piece | Look | Where |
|---|---|---|
| The floor | Every Breath walk from the mouth to the Cornice is storm-scoured pale granite: broad slabs parted by narrow cracks, wind flutes polished down the prevailing wind, wet hollows, sparse lichen; cooler and a value paler than the quarry | `scoured` ground (`paintScoured`, `scouredColor`) |
| The lightning rods (gone from the Cornice since the rework of 2026-11-03; the piece lives on in the guardian's body) | Five great drums of granite stacked and turned, leaning in one arc, the wind's bores through two, the Smith's carved collar of chevrons, a forked crown of two horns cradling a cluster of the vein's crystal, the strikes' fused glass running down in dark veins; a star of fused glass at each foot | `Kit_StormRod`, `Kit_StrikeScar` on `sh_lightning_rod` |
| The wind-horns | The "broken bellows" became two great stone horns lying on cradles, their bells (rolled lips) open to the rim, two carved bands of chevrons, a slow growth flute, the body curling up and over into a coil; the vein's light deep in the throat. The wind sounds them | `Kit_WindHorn` on `sh_broken_bellows` |
| The wind channels | Each notch in the Cornice's rim flanked by two cheek stones (tall blades fluted by the updraft, bored near the head, a crystal shard in the crown, on colliders) and a groove the Smith cut in the floor leading the updraft in toward the middle | `Kit_ChannelJamb` on `sh_channel_jamb`, `Kit_WindGroove` |
| The Wind Bridge | A natural arch of the mountain's granite under the ramp: its rib stepping out bed by bed as it falls, a great wind-eye under its middle, its legs flaring into the mist; the field keeps only a shallow keel under the deck and no mountain lip hangs there. Its two shelters are thick windbreaks on footings, scalloped on the windward face, the Smith's chevron in the lee | `Kit_WindBridge`, `Kit_WindShelter` on `sh_wind_shelter`, `BREATH_KIT_SHALLOW` |
| The low walls | Every Breath lip over the void, the bridge and the Cornice's rim included, takes a knee-high wall of rough storm granite under rounded pale copings (a coping blown off now and then), walked along the lip in short modules past its bow, never over a walk | `Kit_BreathWallA`, `Kit_BreathWallB`, `planBreathWalls` |
| The landings | Wind-carved standing stones at the landings' rims (twisted, scalloped, bored, a crystal crown, on colliders), the cracked plateau's fissures on the Cornice and the landings (flat, every telegraph draws over them) | `Kit_StormStone` on `sh_storm_stone`, `Kit_PlateauCrack*` |
| The light | Its own state, `smithHeartBreath`: a cold teal-white key high in the north-west over a neutral grey fill and a cool storm air, so the pale granite's shade is a cool grey, never navy; it wins north of the Ring's mouth (the first landing and the chimney), the Ring keeps its rim | `heart_environment.ts` (`SMITH_HEART_BREATH_LIGHT`, `inBreathLight`) |
| The sky | The summit inside the storm: a paler, lower deck racing in from the north-west, a rift where the key breaks through, lightning walking the cloud and, every few seconds, a distant bolt | `heart_sky.ts` (`setBreath`) |
| The weather | The gale's streaks and the grit it carries over every Breath walk; cloud banks rolling past under the Cornice's rim and through the bridge's chasm; the bridge's gusts in a steady rhythm (a band of wind sweeping down the ramp from the summit, a curtain on its front, the streaks surging); since the third pass the Cornice's streaks run thicker and longer, and the sea of cloud and the far peaks lie past its open rim (the rods' strikes went with the rods) | `breath_air.ts` (`breathGustAt`), `breath_summit.ts` |

Effects of the Breath guardian (`src/render/smith_heart_fx/breath_fx.ts`, presentation
only, the sim untouched):

| Moment | Look |
|---|---|
| Bellows Gust, on its bar | its footprint (a ring at the gust's exact radius) fills with the bar; the breath is drawn in along the floor from past the ring, loose stones lift into a whirl that tightens and quickens, a funnel of wind twists up round the guardian |
| Bellows Gust, landing | a wall of wind rides out past the ring to where the shove ends, the stones and a spray of grit flung outward, streaks bursting out, two rings, a short shake |
| Storm Lance, on its bar | its footprint (a lane at the lance's exact length and width, aimed where the bar locked it) fills; lightning crackles round the guardian, sparks run down the lane |
| Storm Lance, landing | a bolt falls from the cloud onto the guardian and a spear of lightning runs down the lane (never past its width), the stone scorched along it, smouldering a few seconds |

Readability: the two footprints are the shared floor telegraph (threat colour `danger`,
the vein's teal as the accent) on every graphics tier; before 2G these casts had only
their bars. The wind, the lightning, the debris, the clouds and the gusts are cosmetic:
the low tier keeps a third of the particles, reduced motion drops the shake. The wind
bridge's gusts are its set piece's look only (section 6.2's mechanic is not built). Every effect is built with the interior or
under one compile-gated root, so nothing links on first use. The new cheek stones and
standing stones stand on layout colliders at the rims, clear of every walking line. No
boss mechanic and no number changed.

### 5.15 The Quench vein (phase 2H)

The owner's ask: the Quench to the Breath's and the Hammer's level and above, primal and
divine (living granite, ice and the cold; nothing metal, no machinery). Before it the vein
walked the borrowed storm grade on plain snow and ice, its props boxes and steel bars. Now
it is one Blender kit (`docs/design/raid/kit/quench_pieces.py`, built by
`build_smith_heart_quench_kit.py` and shipped as
`public/models/props/smith_heart_quench_kit.glb`), its own floors, light, sky, frost and
weather, the Singing Ice's look and its guardian's effects. The kits gained a third slot,
KitIce (`heart_kit.ts`'s ice slot, `heart_ice_sheen.ts`: glossy, a cold sheen at grazing
angles and a breath of inner light, so thick ice never reads as blue stone).

| Piece | Look | Where |
|---|---|---|
| The floors | Every Quench walk from the mouth to the shelf is frost-bound granite: the freeze's slabs parted by joints packed with rime, long frost cracks, a hoar film, soft snow drifts in the vertex paint. The Frozen Lake and the Singing Ice are clear lake ice drawn with depth: dark water under it, bubbles at three depths and old straight-run cracks shifting with the view, the pale sky at grazing angles, paler over the shallows, snow drifted in at every edge; the Singing Ice crazed with fine frost cracks and rougher (no sun glare over a telegraph) | `rime` and `lake_ice` grounds (`paintRime`, `paintLakeIce`, `rimeColor`), `quench_lake_ice.ts` (the field terrain's `topMaterial` seam) |
| The fire bowls | The four braziers are the Smith's carved fire bowls: a stepped plinth, a fluted pedestal, a wide bowl with a rolled rim, the chevrons cut round it and four lugs, a bed of live coals; the rime melted off its top and its rim sooted, its meltwater frozen under the belly. Body-wide colliders (1.5); a warmer budgeted light each | `Kit_LakeBrazier` on `sh_brazier` (`LAKE_BRAZIERS`) |
| The sunk blades | The Smith's great blades of ice sunk point first in the lake: a broad flat blade, deep blue in its thick heart and milky at its keen chipped edges, a fuller down both faces with the vein's light in it, a crossguard of two swept horns of ice, a frost-wrapped grip, a crystal pommel; the lake heaved up round each in broken plates | `Kit_SunkBlade` on `sh_sunk_blade` |
| The heaped ice | Old lake ice shoved up against the basin's walls past the shelf's rim: broken plates lying low in front and upended in a jagged crest behind, dust-banded, snow in their hollows, icicles under their brows, a glacier tongue plunging into the mist | `Kit_IceShelfA`, `B` on `sh_ice_shelf` |
| The landings | Frost-cracked standing stones on the landings' rims (two blocks, a chevron band, ice grown in three wandering cracks, a crystal deep in one, snow on the head, on colliders), and low walls along every Quench lip over the void (frost granite a knee high under snow-pillowed copings, icicles off the outer face; the Breath's lip planner, now shared: `lip_walls_core.ts`), snow banked at their foot on the flat floors | `Kit_FrostStone` on `sh_frost_stone`, `Kit_QuenchWallA`, `B`, `planQuenchWalls`, `Kit_SnowDriftA`, `B` |
| The vein's walls | Frozen falls hung on the mountain's first band of rock where it climbs well over a Quench walk: fused columns of ice bulging in freeze rings, deep blue in their grooves, an icicle beard, a frozen splash at the foot, a snowy notch of rock at the head | `Kit_FrozenFallA`, `B`, `planQuenchFalls` (`QUENCH_FALL_RULES`) |
| The vents and the Singing Ice | The shelf's vents are rings of wet dark stone the steam keeps free of frost, pale mineral crust, a faint light down the throat; the Singing Ice takes crack webs and long cracks (flat inlays) and two clusters of blades heaved up through it | `Kit_SteamVent` on `sh_steam_vent`, `Kit_IceCrackA`, `B`, `Kit_IceBlade` on `sh_ice_blade`, `planQuenchDressing` |
| The rock's frost | The mountain stays calm (2G's big masses): in the Quench its rock, its heightfield and the field's own cliffs take frost in big value groups only, a cold film a value paler and bluer, rime and old snow on every ledge in broad drifts, faint glaze streaks down the faces | `quench_frost_core.ts` (`quenchFrostWeight`, the rock material's `quenchFrostGlsl` from the slot's origin, `quenchCliffPaint`) |
| The light | (The aurora night since the painted rebuild, section 5.24.) Its own state, `smithHeartQuench`: a pale cold sun low in the south-east through a thin overcast, a pale blue-grey sky fill over a cool ground bounce, so the frost reads pale and every shade a clean cold blue-grey, never navy; a pale-blue mist thin across the lake. It holds east of the Ring as soon as the camera is past its rim | `heart_environment.ts` (`SMITH_HEART_QUENCH_LIGHT`, `SMITH_HEART_QUENCH_FOG`, `inQuenchLight`) |
| The sky | (The painted aurora night once the painted kit has landed, section 5.24.) Calm and cold: a pale overcast thinning to a wash of cold blue overhead, high thin veils and cirrus drifting slowly, the low sun behind them with the ice crystals' 22 degree halo round it | `heart_sky.ts` (`setQuench`) |
| The weather | Snow drifting down over every Quench walk with frost motes glinting in it, steam rising off the vents and out of the rock past the rim, a pale mist lying in the void under the walks; each fire bowl burning a tall flame with embers, a halo that marks it from across the lake and a warm pool on the snow (the one warm thing in the cold) | `quench_air.ts` (`planQuenchAir`) |
| The Singing Ice | Its set piece's look (section 6.3's mechanic is not built): every few seconds a crack creaks out across the sheet (a dark seam opening under a white-hot line of the vein's light, brightest at its running front) and bursts into frost at its end; the creaks wear the vein's pale light, never a threat colour, and lie under every telegraph | `quench_air.ts` (`quenchCreakAt`, `quenchCreakLook`, `planSingingCracks`) |

Effects of the Quench guardian (`src/render/smith_heart_fx/quench_fx.ts`, presentation
only, the sim untouched):

| Moment | Look |
|---|---|
| Quenching Breath, on its bar | its footprint (a cone at the breath's exact angle and range, aimed where the bar locked it) fills with the bar; the cold is drawn in to the guardian's maw, frost creeps out over the cone's floor under the fill, glints wink in it |
| Quenching Breath, landing | a freezing gust of mist sweeps out to the cone's end, ice rips up out of the floor behind its front and shatters, glints are flung out, the floor stays frosted a few seconds (plates of crust, feathers of hoar), a ring, a short shake |
| Tempering Strike | (a swing cleave with no bar, like Hammerfall) spikes of ice thrust up out of the floor in its arc and reach, hold, then shatter into shards and mist; the floor frosted where it struck, a ring, a short shake |

Readability: the cone is the shared floor telegraph (threat colour `danger`, the vein's pale
ice as the accent) on every graphics tier; before 2H the breath had only its bar. The frost,
the mist, the ice, the snow, the steam, the creaks and the fire are cosmetic: the low tier
keeps a third of the particles (the fire and the creaks stay), reduced motion drops the
shake. Every effect is built with the interior or under one compile-gated root, so nothing
links on first use; the creaks and the fire pools are floor marks on the ground rung, the
frost on the encounter band under the telegraph's fill front. The new stones stand on
layout colliders at the landings' rims, clear of every walking line; the braziers' colliders
grew to a body's width. No boss mechanic and no number changed.

### 5.16 The Heat vein, now the Hearth (phase 2I)

The owner's decision (2026-10-25, the "no repetir a Varkhul / Ignivar" note of the
design decisions): the Heat is no longer a forge. It is the Hearth, the Smith's first
flame: white-gold fire (never volcanic red) sealed in living crystal and in the
mountain's dark basalt, cooled into the bundled hexagonal columns the whole vein is known
by. No anvil, bellows, crucible, chain, coal or tool; the Smith never appears. Visual
only: every layout id, constant, collider, gate, pack spot and mechanic the sim uses
keeps its place (`HEAT`, `HEAT.forge`, `GREAT_HEARTH`, `GIANT_ANVIL`, `POUR_CHANNEL`,
`sh_pour_crucible`, `anvil_mouth` and the rest keep their forge names); only what the
player sees changed. The kit is `docs/design/raid/kit/heat_pieces.py`, built by
`build_smith_heart_heat_kit.py` and shipped as `public/models/props/smith_heart_heat_kit.glb`
(two slots: KitStone, KitGlow).

| Piece | Look | Where |
|---|---|---|
| The floors | Every Heat walk is the heads of the basalt columns (a jittered hexagonal lattice, a yard and a half to two across, each its own warm dark grey, worn to a low dome), deep joints with ash packed into stretches of them, and in a few wandering bands the joints burn: the floor's material finds their painted hue and lights them with the first flame, breathing slow and uneven (never a pulse that reads as a warning), the heads either side baked umber. The cliffs under the floors are rock, not masonry | `hearth` ground (`paintHearth`, `HEARTH_SEAM_PAINT`, `hearthColor`), `heat_hearth_floor.ts` (the field terrain's `topMaterial` seam) |
| The Hearth's mouth | The old great hearth: a vast natural mouth in the mountain behind the Forge's west wall, framed by a fan of basalt columns radiating round its pointed arch (as basalt cools round a vent), soot climbing the face over it; its throat full of the first flame's crystal, great white-gold prisms rising from its floor, hanging from its roof, crowding a faceted heart burning at the back. By the left jamb, a cluster of crystal with its heart torn out, its socket scorched black and cracked: the spark Varkhul's Last Flame was. Render only, past the floor's lip, no shadow | `Kit_HearthMouth` on `sh_great_hearth` |
| The altar-stone | On the old giant anvil's footprint and height: a dolmen of the mountain's basalt, three pairs of columns in a bed of stumps carrying one great capstone, a crack of white-gold fire down its table and over its edges, crystal breaking out of its north end (where the anvil's horn was) and rising under it from the ground | `Kit_AltarStone` on `sh_giant_anvil` |
| The wellspring | The pour crucible's spot: a cracked mound of column stumps brimming with the first flame (a low dome of white-gold fire, crust riding on it), crystal crowding its back, its lip split toward the Pour Channel where a tongue of fire spills down a chute to the channel's head | `Kit_Wellspring` on `sh_pour_crucible` (`HEAT_WELL_FIRE`) |
| The Pour Channel and its spill | The groove the fire has worn across the casting floor (its bed one dark glassy skin of the cooled pour, a residue glowing faint down its middle, worn lips of the floor's columns a hand proud), and at the floor's south lip the notch it pours through, cheek stones either side and the glaze the pours ran down the cliff in | `Kit_PourChannel`, `Kit_PourSpill`, `planHeatChannel` |
| The crystal, the boulders | The old crucibles are clusters of the first flame's crystal on beds of column stumps; the old bellows long boulders of basalt split open by a seam of fire, crystal grown in the split; the old casting channels seams of fire laid along the Forge's floor | `Kit_FireCrystalA`, `B`, `Kit_EmberBoulder`, `Kit_FireCrackA`, `B` |
| The hall's sides | Bundles of basalt columns rising out of the chasm at ten of the Forge's corners (the two by the mouth are its jambs), their heads stepped, fire in a joint, crystal breaking out of a side: the eight-sided hall as carved mountain. Past the lips, never over a walk | `Kit_HearthPillar`, `planHeatPillars` |
| The bridge and the walls | The anvil bridge stands on a natural arch of columnar basalt, its eye glazed warm by the chasm's fire (the field keeps only a shallow keel under the deck, `HEAT_KIT_SHALLOW`, and no mountain lip hangs there); every Heat lip over the void takes a rank of basalt columns, their heads a knee high, ash on them, never across the spill; drifts of ash banked at their feet | `Kit_HeatBridge`, `Kit_HeatWallA`, `B`, `planHeatWalls`, `Kit_AshDriftA`, `B` |
| The mountain | Calm (2G's big masses): in the Heat its rock, its heightfield and the field's cliffs turn to sooted basalt in big value groups only, broad vertical bands of its columns, faint soot up the faces, ash on the ledges | `heat_soot_core.ts` (`heatSootWeight`, the rock material's `heatSootGlsl`, `heatCliffPaint`) |
| The light | Its own state, `smithHeartHeat`: a warm white-gold key low from the west (the Hearth's side), over a cool slate smoke fill and a dim umber bounce (the fire below), so the basalt's shade is a cool dark grey, never black, and the warm lives in the key and the fire; a smoke haze a breath of grey-brown. The Hearth's own point light lays its gold across the Forge; another burns deep in the chasm under the bridge | `heart_environment.ts` (`SMITH_HEART_HEAT_LIGHT`, `SMITH_HEART_HEAT_FOG`, `inHeatLight`), `heart_plan_core.ts` (`hearth`, `chasm:heat`) |
| The sky | The smoke of the first flame climbing out of the fissure and drifting east in slow billows, lit gold from below near the rim, a hazy white-gold sun low in the west behind it, a deep warm slate overhead | `heart_sky.ts` (`setHeat`) |
| The weather | Embers rising over every Heat walk and out of the chasm, thick in the Hearth's throat; tall tongues of the first flame among its crystal; smoke climbing out of the chasm and off the Hearth's crown; the fire deep in the chasm glowing under the walks; a halo round every cluster of crystal; the heat's shimmer over the mouth, the wellspring and the bridge's chasm | `heat_air.ts` (`planHeatAir`), the shared fire shaders `heart_fire_glsl.ts` |
| The pour | The set piece's look (section 6.4's mechanic is not built): every 26 seconds the wellspring brims and glows, the channel's bed lights from its head to the lip, then white-gold fire runs down it, fills it, falls off the lip into the chasm and drains, cooling dark | `heat_pour.ts` (`heatPourLook`, `HEAT_POUR`) |

Effects of the Heat guardian (`src/render/smith_heart_fx/heat_*.ts`, presentation only,
the sim untouched; rebuilt with the fight on 2026-10-27, section 7.4):

| Moment | Look |
|---|---|
| The giant | `heat_body.ts`: the provisional body (Heart kit colossus basalt, Heat kit crystal) drawn 2.8 times its frame (`HEAT_BODY_SCALE`), sunk to its waist in the wellspring; lava drips off it, its fire whitens phase by phase; the manifest's bodyless `smith_heart_heat_guardian` (height 4.3 at scale 3) carries its plate and click capsule over the visible part |
| The first wellspring | `heat_well_fx.ts`: the pool at `HEARTH_WELL` (molten, boiling deeper each phase), a ring of basalt lip stumps, its burning rim; overflowing it heaves over its lip in slow swells |
| Basalt Fist, on its bar | the giant rears its right fist over its head; the spot (the shared floor telegraph, `lethal`, its exact radius) fills with the bar, cracks of light race under it; the three lanes (`danger`) fill with it, clipped where the Hearth's floor ends (`floorReach`); a giant fist of basalt and crystal hangs in the smoke over the spot and plunges through the bar's last part |
| Basalt Fist, landing | a white flash, rings, basalt flung up, a crater of molten cracks cooling over 6 s, a shake |
| Molten Swell | a curling wall of molten rock about three players tall down each lane at the wave's own speed, filling the sim's box exactly (the lane's width, the wall's depth): a deep red face hollowing under a white-gold lip that hooks to the front line, skins of crust riding up the face, warped crust plates on its back, drops and blobs torn off the lip, drips off the face, a churning foot throwing droplets, a faint heat haze; behind it the lane's warning clears and a scorched trail stays, dark cooling crust with ragged glowing cracks (never the lane's paint), fading over 5 s |
| Hearth Flare | a bolt of the first flame from the giant to each far player, sparks where it strikes |
| The overflow | the giant plunges under with a splash (it climbs back out sheeting lava); each river's lane fills over its warning, then the fire runs down it and dies |
| Wellspawn, Wellkeepers, Seedflames | placeholder bodies (`mob_elemental`, `mob_glimmerwisp`) with a gold glow; a Kindling Mark's sigil over the marked player; Cinder Trail patches |
| Hearthseeds | a crystal seed throbbing faster to its burst, its core and its reach on the floor (every tier) |
| Wakefire | each band a ring on the floor at its exact radii, building over its warning, erupting in a sheet of flame, dying down |
| Rolling Cinder | its fall's spot fills while the fireball plunges out of the smoke; the great ball of fire rolls (its own bodyless look, `smith_heart_rolling_cinder`), its track on the floor, chevrons over its quarry, a crust while it is held |
| The entrance | `heat_entrance_fx.ts` over `heat_entrance_core.ts` (its look held for the body and the wellspring, `heat_entrance_state.ts`): cold, a spiral trail of ash and dark coals round a crusted wellspring, thin smoke, the giant's model dimmed to cold grey coal; the wake, the fire racing in along the spiral to the wellspring and the body catching fire from its foot to its crown; on the line's first sentence (contempt) a crown of flame, a heat shimmer and rising sparks; on the second (anger) fire pouring off its shoulders and arms, glowing seams cracking out across the floor and a rain of embers, its Cast gesture; on the shout ("Then burn with it!", its Throw landing on the word) a twisting column of fire to the sky, a ring of fire racing across the floor past the raid (cosmetic, no damage), a wave on the floor, the camera's thud and a brief orange flash; then full blaze. The beats ride the clip's own turns (`HEAT_INTRO_VOICE`, measured on the shipped clip). Every tier plays every beat (the low tier thins embers and particles); reduced motion drops the thud and the flash |

Readability: every footprint (the fist's spot, the lanes, the lava waves' walls and corridors, a seed's reach, every
band, a fall, every burning patch) is the shared floor telegraph or a floor mark at its exact
size on every graphics tier; only sparks, spray, smoke, haze and the shakes thin on the low
tier, and reduced motion drops the shakes. Every effect is built under one compile-gated root
(fixed pools, no light), so nothing links on first use.

Player-visible text: the old knell and pour are gone with the trash kit; the fight's names
are section 7.4's (the English source in `heat_ids.ts` `HEAT_NAMES`, re-localized through
`src/ui/sim_i18n.ts` and `src/ui/i18n.catalog/merge.ts`). The anvil bridge's gate reads
"Hearth Mouth" (it read "Anvil Mouth"; its id `anvil_mouth` unchanged).

### 5.17 The Heart, the final room (phase 2J)

The owner's ask: the separate final room to the raid's level, primal and divine, its own
light and sky, and the APPROVED arrival scene (DECISIONES_DISENO.md, "jefe final"): the
heart rising, tearing rocks out of the room and binding them into the colossus. The room
is one Blender kit (`docs/design/raid/kit/heart_pieces.py`, built by
`build_smith_heart_heart_kit.py` and shipped as `public/models/props/smith_heart_heart_kit.glb`;
three slots: KitStone, KitGlow, KitIce), placed by `heart_room_kit_plan_core.ts` and painted
by `heart_room_kit.ts`; the body and its effects are `../smith_heart_fx/final_fx.ts`.

| Piece | Look | Where |
|---|---|---|
| The Anvil of the World | (Its walk rebuilt as the four quarters in phase 2K, section 5.21; the rim, fascia and keel stand.) A vast carved rock disc: dressed granite flags in courses round a basalt hub, three bands of dark basalt where the rune rings burn (14, 26, 38.5), four channels from the hub to the altars carrying each vein's light, a carved fascia two lifts deep and a coped balustrade round the lip (newels crowned with crystal lamps, open where the bridge lands); under it the mountain's rock as an inverted peak, a carved drum of the Smith's chevrons under the fascia, buttressed under each altar, each vein's crystal breaking out of it under its altar, crystal hanging from its root (cut along the quarters for Mythic's hidden phase, section 7.5) | `Kit_AnvilFloor`, `Kit_AnvilKeel`, each with a `<Vein>` piece |
| The Arrival Terrace | The same carved disc, smaller, its keel, the return portal's basin and kerb with crystal studs, two tall standing stones past the lip behind it | `Kit_TerraceFloor`, `Kit_TerraceKeel` |
| The Heart Bridge | A carved stone bridge: its deck in courses down the field's own ramp, a coped parapet each side (a gap for the gate's stones), a segmental arch of voussoirs with a crystal keystone, its spandrels in courses, its abutments falling into the keels | `Kit_HeartBridge` |
| The altars | On a shared stepped plinth carved with chevrons, each in its vein's stone: the Hammer's ochre granite split round a geode, the Breath's twisted storm stone bored by the wind with two blades over its crystal, the Quench's frost granite under three fused columns of clear ice (the ice slot), the Heat's bundled basalt bursting with fire crystal. Taller than their colliders (r 3, never wider), so a body hidden behind one reads hidden from Forge Wrath. Their crystal lights and dims per vein (`setVein`, for the later altar drags) | `Kit_Altar*`, `heart_room_kit.ts` |
| The roots | The four chains are gone (my call: the raid is primal and divine and has no metal). Four colossal roots of the mountain, braided strands of rock knotted where they bind, rise out of each altar's crown, their fingers gripping it, and arch out over the walk (well over head height) into the crown's rock, their crystal veins carrying the vein's light down into the altar | `Kit_HeartRoot`, `HEART_ROOT_SPINE` |
| The heart's bed | Deep in the chasm, a crater of the deep's dark rock lined with white-gold crystal round the hollow the heart rises from, drawn past the platform's lip so a raid looking over the balustrade sees it burning; its crystal dims when the heart dies | `Kit_CoreBed`, `HEART_CORE_BED_SCALE` |
| The crown | The mountain round the chamber in a dark warm granite, a breath of violet in its shade, thin veins of crystal wandering through its faces in each quarter's vein colour, the heart's light from below on every face turned down to it | `heart_crown_core.ts` |

The field omits the tops the kit paves (`HEART_KIT_OMIT_TOPS`), keeps a shallow keel under
the bridge (`HEART_KIT_SHALLOW`) and drops the lathe keels the kit replaces; without the kit
the blockout stands as before. Every piece a body can touch is on a layout collider (the
altars) or past a lip; no new collider.

**Light and sky.** The ember-violet night with its slow stars (`setCore`) stays; the key now
falls high from the terrace's side (`SMITH_HEART_CORE_LIGHT.keyDirection`), so the raid
crossing the bridge sees the colossus lit and the crown in shade; each altar's budgeted light
reaches its quarter; the core's light rises from the bed, the shafts climb out of the chasm.

**The arrival.** The one sim signal: the first tick a living player stands in the Heart the
seal markers take the arrival bit (`SMITH_HEART_AWAKE_BIT`, 32) and keep it for the claim's
life (`tickSmithHeartSeal`; no rng, no clock, no mob touched; `/dev heart arrival` replays it).
The renderer's seal memory reads it (`awakeSince`): seen waking, the scene plays from there;
first seen awake (a late arrival, a reconnect) it is long past and the boss stands. Online it
rides the markers' template id like the veins (no wire change). The scene (Jose's approved
concept of 2026-11-09, which replaced the flying-rock rebuild; `final_arrival_core.ts`, painted
by `final_arrival_beam.ts`, the body by `final_body_fx.ts`), `ARRIVAL_END` long (inside the
approved eight to twelve seconds, pinned) with no camera takeover: the boss kneels on the Anvil dormant, a cracked stone statue (its
still `Dormant` clip, its colour dulled and its cracks black through a glow pulse); the four
altars' veins light in their element colours in quick succession and their light runs down
the four vein grooves carved in the floor (`heart_vein_groove_core.ts`: swept like the ridges,
one four-armed spiral; a playtest note of 2026-11-10 asked the light to follow the floor's
markings), leaping the central ring's kerb and spiralling in to it; the four streams meet under it and fuse into one giant beam
of light, a white-hot core in a swirl of the four colours, shooting far up into the sky
(`ARRIVAL_BEAM`, many times the room's width) (the floor's shockwave in the four colours, the camera's thud, the sky flaring round the
beam, `heart_arrival_light_core.ts`); the beam falls back down into the boss, its cracks fill
with light and its eyes ignite; it pushes up off its knee (its `Rise` clip, authored on the
rig) and roars (its `Shift` clip) with a
four-colour shockwave out over the raid. The sim says the waking whisper as it opens and the
roar's line on the roar (`final_voice.ts` `ARRIVAL_LINE_AT`, pinned to `ARRIVAL_VOICE`); the
rising line is no longer said over it (the whisper alone fills most of the scene and a queued
line goes stale). There is no sim hold: a pull during the scene runs it on to its end in under
a second, so the fight never waits on a show and the boss is never fought while it reads
dormant. Every material is built under the effects' root before its gated attach.

**The body.** (Replaced by its own rigged model in phase 2O, `final_body_fx.ts`; the rock
pieces' body and their joints are gone since the 2026-11-09 arrival.) Rebuilt on 2026-11-26
(the owner's ask: a last boss that reads as the master of all four elements) as the
four-element titan: a towering stone titan-king quartered between the elements round a
white-gold heart crystal, a crown of four crystal tines, a halo ring of stone with a crystal
per element. ONE mesh and UV set in five paintings (`final_body_core.ts` `FINAL_BODY_FORMS`):
the base form in the ring, at the arrival and on the pull, and one element over the whole body
in each quarter; a form change swaps the painting and its glow map, never the model (the GLB
lists the body as five mesh nodes over the same vertex data, pinned by
`tests/smith_heart_final_body.test.ts`). Its clips keep the first model's names and beats; the
arrival's `Dormant` and `Rise` are authored on the rig. Since the owner's playtest of 2026-11-26 its
swings alternate two blows (`Attack`, the right fist's hammer; `Attack2`, the left fist's low
backhand, on the same beat) and Call of the Quarters holds its own loop (`Channel`: braced wide,
hauling strength up and driving it back down) in place of the generic cast's throw. Sources:
`docs/design/raid/kit/final_boss_src/README.md`. As first built: a
bodyless target with a colossus of the kit's rock pieces bound to the crystal heart, some
twenty yards tall, hovering and breathing.

| Moment | Look |
|---|---|
| A swing (the tank) | one arm swings down at the tank |
| Forge Fist (arc cleave) | both fists up and down into the floor ahead: dust, broken stone thrown out across its arc, a ring, a short shake |
| Forge Wrath, on its bar | the arms flung up, the pieces parting off their joints, the heart blazing, the room's light drawn into it (the sight field telegraph is the trash engine's, every tier: hide behind an altar) |
| Forge Wrath, landing | a blinding flash from the heart, sparks flung out, a wall of light riding out on the engine's wave clock to the nova's radius, a shake |
| Forge Pour, on its bar | its cone at the exact range and arc through the shared floor telegraph on EVERY tier (threat colour `danger`, white-gold accent; before 2J it had only its bar); the body leans in, hands cupped |
| Forge Pour, landing | a torrent of white-gold fire out of the hands down the cone, the floor burning in it behind its front (never past its arc or range), crusting dark and smoking |
| The death | the threads snapping, every piece falling, crumbling to rubble on the platform or tumbling off the lip into the chasm, the heart flickering as the veins go out and sinking dark into its bed; the room goes dark with it (the bed, the core, the rune rings, the altars, the roots and the channels, `heart_final_core.ts`) |

Readability: the Pour's cone and the Wrath's sight field draw on every tier; the dust, sparks,
trails and smoke thin on the low tier; the shakes go under reduced motion. No mechanic and no
number changed; no player-visible text added.

### 5.18 The Hammer Council's look (prototype)

The council's effects are `src/render/smith_heart_fx/council_fx.ts` (pure plan
`council_fx_core.ts`) and its two new bodies `council_bodies.ts` (pure plan
`council_bodies_core.ts`), both hosted by `rift_death_zone.ts` and read from IWorld only.

| Moment | Look |
|---|---|
| The Seam Singer | Provisional body of the kits' own stone, floating pieces stitched by ochre threads of the vein's light like the Heart's colossus (the Slabwright's broad, blocky body left with it in the two-boss rework; its model is the Guardian's body now, and the Singer wears its own, the pieces its fallback): the Seam Singer tall and slender with glowing amber seam crystals; both about 2 to 2.5 times a player. Idle breath, a swing, cast poses (the Slabwright raises its arms and slams for Wake the Stone and the rock; the Singer lifts its arms and its crystals flare with the bar), a hunch and white-gold threads when one holds the Wrath, a fall into rubble. Their joints are kept apart from the pieces, so the official pipeline's models replace the pieces only |
| The entrance, "The quarry wakes" (2026-11-10) | `council_entrance_fx.ts` over `council_entrance_core.ts`, with its two parts `council_entrance_stone.ts` (the Guardian's rock) and `council_entrance_crystal.ts` (the Singer's vein): asleep, the Guardian is fused into a spur of the quarry's sandstone at its own spot (a crag of slabs about 12 yd high, a gap at its chest toward the raid where its dark shape shows, a slow light breathing deep inside), and the Seam Singer sleeps curled inside a vein of amber crystal glowing faintly; both rigs on their Dormant clips (`scripts/build_council_entrance_anims.mjs`, each sampled off its own Awaken) and held dark (a glow pulse on the rig's clones, never their material). The thrum: the floor's pebbles hop, dust trickles off the terraces, a low rumble and a tremor, and the five carved columns light one by one from the Pit Mouth inward (seams of light climbing each face, a ring at the foot). On "Strangers in the Quarry." burning cracks race up the spur from its foot to its crown, the light inside swelling through the gaps; in the breath after it the Guardian tears itself out on its Awaken: every slab flung out and up, tumbling, landing in a puff of dust and sinking into the floor, a hail of rubble, a cloud of dust, a thud. On "flesh" it punches the ground (CastWake): a rolling wall of dust and grit races out past the raid with the floor's wave (cosmetic: no damage, no knockback), stone thrown up, the pebbles kicked as it passes, the heavy thud. The crystal rings like a rising note, rings of resonance pulsing off it faster and faster, the vein trembling and brightening; in the breath after "Hear the seam sing?" it shatters in a bright burst (shards flung, a flash on her, never a white-out) and she floats out on her Awaken, shards of crystal gathering into an orbit round her, her own amber light about her. On "voices" she hits her high note (CastSong): a curtain of light races out across the quarry, every crystal in the room (the geodes, the columns' crowns) flaring as it passes, her shards flung out with it; then the fight is hers. The beats ride the two clips' words (`COUNCIL_INTRO_VOICE`, measured on the shipped clips). Every tier plays every beat (the low tier thins the particles, rubble, shards and pebbles; the spur's slabs never); reduced motion drops the thuds and the flash and caps the added light |
| The pillars | The quarry's carved columns (the Hammer kit's) and the risen stone (the rock kit's needles), each drawing its integrity on the model: a network of seams cracking open and burning hotter, a growing lean, and its pips round its foot: an arc of light on the floor for each piece it started with and, on it, a carved stone socket holding a gem of the vein's light (a spent one a dark stone; the last one throbs; a flash as one is lost) |
| A pillar rising | Bursting out of the floor in under a second with a shudder, a ring of dust, shards thrown out and a shock ring at the knockback's reach |
| A pillar losing a piece | Its seams flash, chips and dust off its face, a short shake |
| A pillar falling | It tips, breaks and sinks into the floor in a cloud, shards flung; its rubble then lies as a hazard footprint (the danger colour) with the kits' rubble pieces until it is gone |
| Mountain's Wrath | 2B's (cracks, lifted stones, dust wall) for whichever member holds it; the sight field (the trash engine's, every tier) shows the hatched safe shadow behind each pillar, faded out right at the camera's lens; over it, the REAL shadow behind each pillar the Wrath cannot see past: a strong dark wedge on the floor (between the two tangents from the caster, from the pillar's far face out to the reach, a hair inside the sim's own cover) with a bright pale rim and a faint curtain of light standing along its edges, so a player at ground level reads exactly where they are safe (`council_shelter_fx.ts`) |
| The energy | A gauge on the floor round the holder filling with the energy (white-hot past 80) and a glow over its head with rising embers |
| Hammer's Weight | A slab of stone dropping onto the tank and shattering (a lethal-coloured ring), then the tank's mark: a ring at its feet showing the time left and a stone hanging over its head |
| Wake the Stone | The circle round its player at the knockback's reach (the control colour, ochre accent), filling with the mark, and the ghost of the pillar growing in it |
| The heir's rising stone | The same circle locked on the floor (the danger colour) for its 2 s |
| Falling Rock | The soak round its player (gold: gather in it) filling with the mark, motes drawn in; a thick bright rim at the soak's edge cut into one segment per second, each going dark as its second runs out, a white head sweeping to the end; a beacon of gold light over its player; the boulder hanging high over the soak from the moment the mark goes on, sinking, then dropping over its last 1.2 s while its shadow on the floor grows and darkens; the impact's dust, shards and rings (`council_soak_fx.ts`) |
| Seam Bolt | An ochre crystal shard thrown on an arc with sparks, bursting on its mark |
| Resonance | A notched ring round the player at the 3.5 yd reach and a shimmer round the body; while it cracks a pillar, a thread of light to that pillar and the pillar humming (shaking, its seams glowing) |
| The stone remembers | A river of beads of stone light arcing from the fallen to each survivor, a flare on arrival |
| Heroic pulse | A ring out to each pillar's reach every 2 s |
| Mythic: the soul taking the stone | A river of beads in the soul's own colour from the fallen into the most intact pillar, a flare as it tears free, and on arrival the stone wakes: a burst of its light and two shock rings |
| Mythic: a soul pillar | Its cracks always open and burning in the soul's colour (the Guardian an ember red-orange, the Seam Singer sky blue: none of them a mark's colour), a sheath of that light climbing the stone, three soul pips in it round the foot, motes rising off it; it brightens as its behaviour charges |
| Mythic: a pip struck off | The stone flashes and chips, the pip's light tears out of its foot in sparks and a ring |
| Mythic: a soul pillar bursting | A flare of the soul's light, a slow column of it climbing away (the soul dissipating), rings, then the usual fall into rubble |
| Mythic: Echo of Wrath | While its bar runs: a lethal ring out to the Echo's 45 yd filling with it, the real shadow behind every other pillar as the Wrath's (a dark wedge with a bright rim and a light curtain, never wider than the sim's cover), embers drawn into the pillar; on landing rings race out, a wave of dust rolls over the floor, a flash and a shake |
| Mythic: the Endless Song | A notched ring on the floor round the pillar that widens and brightens with every pulse sung, a clock ring closing on the stone until the next pulse, and the pulse's sound rings racing out over the whole Quarry, more of them and brighter as the song grows |

Readability: every footprint (the floor telegraph), ring, gauge, pip, crack and lean draws
on every tier; the static preset sheds only dust, grit and debris; reduced motion drops the
shakes. On mythic the soul colours, the sheath, the soul pips, the Echo's ring and its
shelter wedges and the song's rings draw on every tier too (which
pillar holds a soul is never shed); only the motes, embers and dust thin. Every material is built with the effects' root under one gated attach (the kits'
pieces draw with their shared slot materials, warmed with the interior), no light, fixed
pools. The council's own cues are claimed (`councilClaims`), so no generic burst doubles
them; the marks and cues are mirrored entity state, so online looks the same. The Hammer
kit's plan keeps only the columns' sockets: the column itself is the council's.

**Sound and voice (the polish pass, 2026-10-26).** The council's moments have their own
sampled sounds (`heart_council_*`, ElevenLabs through `scripts/gen_sfx.mjs`, catalogued in
`docs/design/sound_effects.md`), played by `src/game/smith_heart_council_audio.ts` off the
council's own cues, bars and marks (the HUD's generic nova never doubles them): the Wrath's
charge fitted to its bar and its blast, a pillar rising, cracking and falling, the rock's fall
as it drops and its impact, the Seam Bolt, the song's swell; on mythic the soul flowing in,
the Echo's charge and blast, Mountain's Rush striking home, the cursed pillar's rise, hum and
break, Resonance's ring, the Quarry's collapse, each Endless Song pulse louder and deeper as it grows, a pip struck, a soul pillar bursting.
The heroic pulse is one soft hum, cooled. The members speak as boss yells
(`council_voice.ts`, `hudChrome.council.say.*`) in two voices of their own (section 7.6, the
voices).

### 5.19 The Guardian of the Breath's look (prototype)

The fight's effects are `src/render/smith_heart_fx/breath_fight_fx.ts` (pure plan
`breath_fight_fx_core.ts`) and its body's wind `breath_body.ts` (pure plan
`breath_body_core.ts`; since 2026-11-06 the solid pieces are its own rigged model,
`characters/smith_heart_boss_looks.ts`, and this module draws the living wind between
them and the storm of phase 2), both hosted by `rift_death_zone.ts` beside `BreathFx` (which keeps
Storm Lance and Bellows Gust) and read from IWorld only. The vein's art rule holds: living
granite, crystal and storm, no metal, no machinery; the "bellows" is a creature that
breathes (the old brass chains are gone with 2G's rule).

| Moment | Look |
|---|---|
| The body | A living bellows of storm granite and crystal, about 3.5 players tall: a barrel chest between two bellows plates that swell and empty, a wind-horn mouth, fluted wind-blade wings, crystal spines, rock arms ending in wind-carved claws, a whirl of loose stones for legs, held by threads of the vein's teal. Built from the Breath and Heart kits' pieces; its joints are kept apart from the pieces so the official pipeline's model replaces the pieces only |
| Its motion | Idle breathing, a swipe on each swing; as a blow gathers it turns its mouth to the coming bearing and fills, through the blow it exhales down it; it swells past full on the indrawn breath and hunches, then throws itself wide, on Bellows Gust; on its casts it raises one arm and thrusts the other |
| The storm breaks | On its bar it draws the wind in, freezes with every seam blazing, then tears open: from then on every stone rings in three orbits round a core of living lightning (a storm figure, two lightning wings, a white heart, arcs to the shards). A player arriving late sees the storm body whole at once; on its fall the pieces drop |
| The wind | The wind itself, never arrows (Jose's playtest: the first chevron field read as a UI graphic): sand snakes and sheets of dust streaming over the whole Cornice floor with their bright heads downwind, and streaks of wind racing through the air over all of it, white heads and slate tails (`breath_wind_streaks.ts`); leaves torn off the ledges, grit and rags of mist flung along. Every tier keeps the dust streams and some streaks (the low tier fewer streaks, fewer leaves and less mist): the direction never thins. During the gather (the last 2.5 s of the calm) the dust starts to stream toward the coming bearing behind a rolling front of dust, the first streaks stir, the guardian turns its mouth that way and the gather's sound rises; through the blow it all races; it dies in the calm; while it draws breath (and while the storm breaks) the dust and the streaks run inward to the guardian |
| The open lip | A lethal red light curtain and floor band on the rim's open lip (read off the field's own open cliff runs), on every tier, flaring when the wind blows toward it; past the lip, broken wall stubs, a coping block tumbled over the edge, flat chips |
| Pinned | A danger arc at the player's feet facing the wall, grit off the coping |
| Thessaly's circle | Its footprint at its exact radius in mint (the shared floor telegraph): filling while it lands under a falling beam of light, then holding with a pip for each seat still free, dim when spent; a calm dome on the high tier. An anchored player wears a mint ring; a mint arc of light runs from Thessaly as the anchor takes them |
| The indrawn breath | The vortex at its exact radius (danger), the inward field, the streaks drawn in |
| The storm's strikes | Each spot at its exact radius (danger), filling with its warning; then a bolt from the sky, a scorch, sparks and a ring |
| Leaping Bolt | Its 8 yd jump reach round its first target while the bar runs; jagged beams leg by leg |
| Thunder's Cradle | The cradle spot while the bar runs, then the gather circle at its exact radius in the soak's gold, filling with the hold, and a crown of storm round the lifted player; the discharge's bolt and ring |
| Drawn Lightning | A red ring and a tall lightning beacon on the conductor, each strike's warning at their feet, the charged ground at its exact radius (danger) |
| The swelling storm | A ring across the whole Cornice each pulse and a lightning flicker over the floor that grows with the stacks |
| Heroic | The loose gales' footprints at their exact radius (control) under translucent funnels; the storm gusts as a blow |

Readability: the wind's direction, the gaps' lips, every footprint and every mark draw on
every tier; the low tier sheds only particles, the dome and the streaks' detail; reduced
motion drops the shakes. Everything is built in the constructors under one gated root
(`attachSceneGroupGated`, the kits' program warmers), fixed pools, no light. The fight's
cues are claimed so no generic burst doubles them (Bellows Gust stays `BreathFx`'s).

**Sound.** Sampled cues through the SFX pipeline (`heart_breath_*`, catalogued in
`docs/design/sound_effects.md`), played by `src/game/smith_heart_breath_audio.ts`: the
gather's call before each blow, the gale's loop through it and a sigh into the calm, the
indrawn breath and the storm's breaking fitted to their bars, the exhale, the tear, a
strike, the Leaping Bolt, the discharge, a loose gale's loop at the nearest, a toss, the
circle landing, the swell, a fall over the lip. The guardian's and Thessaly's lines are
boss yells (`breath_voice.ts`, `hudChrome.breathGuardian.say.*`), voiced (section 7.6).

### 5.20 The Guardian of the Quench's look (prototype)

The fight's effects are `src/render/smith_heart_fx/quench_fight_fx.ts` (pure plan
`quench_fight_fx_core.ts`), the Smith's four blades `quench_blades_fx.ts`, and her body's
cold `quench_body.ts` (pure plan `quench_body_core.ts`; since 2026-11-08 her body is her own
rigged model, `characters/smith_heart_boss_looks.ts`, and this module draws the cold and the
light round it), hosted by
`rift_death_zone.ts` beside `QuenchFx` (which keeps Quenching Breath's and Tempering
Strike's own looks and lends them to the echoes, `echoAt`), all read from IWorld only. The
vein's art rule holds: living stone, ice and the cold, no metal, no machinery (the old
"black iron plates" are gone).

| Moment | Look |
|---|---|
| The body | The owner's ice queen, "the Quencher", on the official pipeline (a T-pose turnaround, Tripo3D Smart Mesh P2.0, a skeleton built for the mesh in Blender with hand-solved weights, every clip authored at 30 fps): a regal giantess of dark polished blue-slate stone with fine glowing frost cracks, her crown of tall ice shards some eleven yards over the lake (near six players), glowing eyes, a star-shaped heart blazing in her chest, long hair of deep lake-water blue falling to the floor in a few great locks, a gown of layered ice panels deepened in its depths so she never melts into the pale lake (bright edges, dark hair and skin framing her), thick ice bracers on both forearms (she fights with her fists), bare feet. Her gown rides eight bone chains and her hair five, their sway and follow-through baked into every clip. Her body radius (2 yards) is the column of her gown: her fists settle the tank at its edge (3.5 yards out) and short-reach abilities reach her from it; plain melee keeps its 5 yards from her pivot |
| Her motion | A regal idle (a slow breath, a plume of frost on every out-breath, hair and gown drifting); a slow walk with a step under the gown, the hem trailing; a right backhand and a left hook, the ice bracers leading; Tempering Strike drives both fists down on the ice; Quenching Breath rears her back through its 2.5 s bar, heart blazing and the cold drawn into her mouth, then throws a dense blast of freezing wind, snow and ice shards down the cone on the bar's end; the Blades Wake raises both arms to the sky through its 4 s bar, a column of cold light and snow spiralling round her, then throws them down, a frost wave and a bright line racing to each blade; the Blades Hunt holds them up; she taunts at the pull and points a blade on at each slash; dying, she sinks to her knees and the frost climbs her from the feet up into an ice statue (her own material, the cold's glaze), her light going out |
| Always on | Frost mist rolling off her hem across the ice in a wide ring, snow and ice glitter drifting round her, frozen vapour off her hair's tips, the heart's light bleeding round her chest wrap, her crown and bracers alight (brighter while the blades are awake), and the lake freezing into rime under her steps (`quench_rime_steps.ts`) |
| Her round 2 (2026-11-08) | The Blades Wake is a beam of cold power: a bright cyan core from over her crown into the dark inside a deep blue shell that stands dark on the white lake, ribbons of light and snow winding up it, a ring flashing at its foot; thrown down, a frost shockwave races over the lake with ice spikes erupting behind its front and a jagged cyan line in a deep blue edge runs to each blade, crystals sprouting along it, each blade flaring as it arrives (`quench_wake_fx.ts`, `quench_wake_throw.ts`). Quenching Breath's blast reads ice blue under the Quench grade (its round-1 white came out cream) and is thin at her, thick down the cone, with streaks of freezing wind (`quench_breath_streaks.ts`), so her face and heart stay seen. Tempering Strike is read before it lands: the fight cues her wind-up a second ahead of the cleaving swing (`encounters/smith_heart/quench_strike_windup.ts`), her fists rise over her head as the cold gathers on her bracers (StrikeWind) and slam on the cleave, the lake cracking open from a crater (`quench_strike_cracks.ts`). Her face reads as a queen's (a soft cold fill in her emissive map, clean cyan eyes); the chest star's light lives only in the emissive map and dies under the statue's ice; she kneels with both knees under the gown at her death. |
| Her round 3 (2026-11-08) | Tempering Strike's wind-up reads from every angle: her fists rise high over her crown (StrikeRaise) while a frost ring closes on her over the ice, the cleave's own arc frosts over in front of her and cold light spirals up both forearms into her flaring fists, on every graphics tier (`quench_strike_windup_fx.ts`). The gesture follows what happens: the cleave slams the raised fists on the ice (StrikeSlam); a dodged, parried or missed cleaving swing (the sim's `strikeSpent` cue) brings them down as a plain backhand and the gathered cold falls away. The strike's cracks open first and its spikes ripple out behind them, slimmer, so both read. The Blades Wake's beam flares in a corona of rays where it leaves her crown, so a close or low camera reads it. Her face was softened (the head's front smoothed, an oval jaw, a repainted calm and regal face, its colour and emissive maps raised to 2048 for the face's texels: some 4 to 8 MB more GPU memory once transcoded, loaded with the raid's arrival, never at game entry). |
| The cold | Frost crystals climbing every player's body with their bar, a rime ring under them, pulsing past three quarters (every tier); the personal cold bar docked on the player frame as a compact frost bar (icon, colour, small title; `src/ui/hud/dungeon/quench_alert_view.ts` docked by `dungeon_prompts.ts` `quenchDock`, never in the screen's middle, never hidden by the hints setting) |
| The warmth | A warm gold glow under every huddled player, threads of warm light between them, embers rising (the one warm colour on the lake); one ring of warm light round each huddle linking its members (`quench_frost_fx.ts`) |
| The icy aura (pass of 2026-11-04) | A glaze of rime climbing each cold body with its bar, a bright ragged lip at its front, glints, pulsing past three quarters; breath vapour off every cold body, thicker as it freezes; frost veins biting across it and motes drawn in while the body hides in an immunity (every tier but the vapour and motes; `quench_frost_fx.ts`, pure plan `quench_frost_fx_core.ts`) |
| Encased in Rime | A faceted crystal of lake ice closed round the frozen player (`quench_encase_fx.ts`): frost fog in its heart, a web of cracks spreading over it toward the shatter, and the countdown in the ice itself (deep blue time left draining down under a band of cold light, throbbing faster to the end); jagged rime spikes bursting out of the ice round its foot, a ring of frost racing out as it slams shut, the shatter's splash ring at its exact radius filling to the shatter (every tier); the shatter's shards, mist, rings and chunks of ice thrown tumbling across the lake; a shard of ice flying to each ally the splash struck (the sim's Rime Splash mark says who), bursting on them and flaring their own glaze; an immunity cracked by the rime bursts in shards |
| The ice | A crack's footprint at the hole's exact radius (danger) under a web of cracks racing out with light in them; the hole: dark deep water, slush and floes, a thin lip of broken white ice; a trapped player held to the waist in churning water; the plunge's and climb's splashes |
| The blades | The kit's sunk blades (the painted rebuild's great sword of ice since, section 5.24); waking, they tremble, light runs up their fullers, they are wrenched up out of the ice (the lake bursting upward, their points shown) and stand upright floating, a blue light in each, their broad faces turned the way the echoes run with a chevron of light on the ice before them, blazing while an echo is held; a ring of broken ice where each was sunk; flying (heroic) they lean into the flight with a wake of frost |
| The echoes | Each footprint at the echo's own arc and reach at its blade (`echoReach`: wider than the attack it repeats), in danger with a hot edge, filling to its landing; no safe ring is drawn (Jose's playtest: a mint lee beside the danger footprint read alike, so only the danger is drawn and the lee is learned, its rule unchanged); landing, the guardian's own gust or ice over the echo's whole reach |
| The crossing | The lane between the two blades (danger) through its warning, the flight's wake, then the cracks along it |
| The shore ice | Slabs of jagged lake ice heaving up round the lake at the pull, standing through the fight, sinking at its end; the lake refreezing in a wave of frost at the guardian's fall |
| The entrance, "Under the ice" (2026-11-09) | `quench_entrance_fx.ts` over `quench_entrance_core.ts` (her look held for her body, `quench_entrance_state.ts`): dormant, she lies on her back under a sheet of clear faceted lake ice (her own model on its Frozen clip, `scripts/build_quench_guardian_entrance_anims.mjs`), dim and grey (a glow pulse on the rig's clones, never her material), her eyes shut, a faint light beating slow under her and a breath of frost drifting off the ice over her mouth; the wake, her eyes opening sharp under the ice before "Hush..."; on "the lake was sleeping" a web of cracks racing out from her across the lake toward the raid (a dark fracture with cold light leaking up through it, motes rising off it), frost creeping over the ice, cold mist, snow thickening into a flurry, the ice cracking deep (her own samples); in the line's held breath the sheet crazes and trembles as the light under it swells; on "woken" she bursts up through it (her Emerge clip): a fountain of chunks and shards, a geyser of ice and cold light, a frost shockwave racing out over the raid (cosmetic: no damage, no knockback), the camera's thud and a burst of light at her (never a white-out); she rises slowly to her full height, arms climbing to the sky; from "and the cold" her conjured swords of ice (the Smith's blades' own section) rise out of the lake one by one round her and circle her; on "forgive" they turn and point each at one of the raid as she throws her arms down; after she is handed back they burst into small shards of ice. The beats ride the clip's own words (`QUENCH_INTRO_VOICE`, measured on the shipped clip). Every tier plays every beat (the low tier thins particles and chunks); reduced motion drops the thud and the burst of light |

Readability: the frost on bodies, the cold bar, every crack, hole, echo footprint, lane
and the splash ring draw on every tier; the low tier sheds only particles (mist, embers,
glints, splashes); reduced motion drops the shakes. Everything is built in the
constructors under one gated root (`attachSceneGroupGated`, the kits' program warmers,
staged kit swaps through the compile gate), fixed pools, no light.

**Sound.** Sampled cues through the SFX pipeline (`heart_quench_*`, catalogued in
`docs/design/sound_effects.md`), played by `src/game/smith_heart_quench_audio.ts`: a
freeze, a shatter, a crack groaning, a hole opening, a plunge and a climb, the awakening's
charge fitted to its bar and the blades tearing free, an echo, the crossing, the shore ice
heaving, and a frosty breath in the player's own ear as their bar passes three quarters.
The guardian's lines are boss yells (`quench_voice.ts`, `hudChrome.quenchGuardian.say.*`),
voiced (section 7.6).

### 5.21 The Anvil of the World's four quarters (phases 2K to 2N)

The owner's decision (27 Oct 2026): the final boss fights on the Anvil of the World split
into FOUR QUARTERS by four curved ridges set in a pinwheel round a CENTRAL RING. Each quarter
belongs to one vein; the quarter the Masterless Strength stands in is the active strength (its
floor wakes, the other three go dark); the central ring is where it goes for the final 15
percent, when all four light at once. The owner's top-down reference came from another game:
only the idea is used (a ring, four curved ridges, four tinted quarters), built in our painted
style with our own veins and the Heart kit. This phase is the room and its look only: no
mechanic and no number changed.

**The geometry core.** One pure, host-agnostic module, `src/sim/content/smith_heart_quarters.ts`,
answers which quarter (or the ring) a point is in (`heartQuarterAt`); the renderer and the
later fight both read it. The quarters in bearing order are the Breath (north), the Quench
(east), the Hammer (south) and the Heat (west), each holding its altar at the rim
(`HEART_QUARTER_ORDER`). Ridge k runs between quarter k and k + 1 (`heartRidgeBearingDeg`):
swept back by `HEART_QUARTERS.sweepDeg` where it leaves the ring, running straight out to the
rim, where it ends `rimOffsetDeg` past the diagonal between its two altars (clear of the Heart
Bridge's landing and of every altar). Unwinding a point's bearing by the sweep at its radius
leaves four straight sectors, so the test is exact and rotation-invariant; a point on a
ridge's line reads the clockwise quarter. Pinned by `tests/smith_heart_quarters.test.ts` (the
ring's edge, the ridge lines, a quarter turn turning the quarter by one, the altars clear of
every ridge, the bridge clear of every ridge's end, the preview spots).

**The floor (the Heart kit: `docs/design/raid/kit/quarter_pieces.py`, its numbers
`quarter_geom.py`).** The kit's walk is rebuilt; `Kit_AnvilFloor` keeps only the grit bed, the
fascia and the balustrade (open where the bridge lands and where each ridge rises into its
horn, its newels and their crystal lamps moved to flank them).

| Piece | Look |
|---|---|
| `Kit_QuarterHammer` | heavy slabs of ochre-gold granite laid in rows across the quarter, many dressed with the mason's hammer (bands of tool grooves), wide joints, tremor cracks of light running through some |
| `Kit_QuarterBreath` | the wind-scoured storm stone (violet and teal greys) in lanes of long flags running out along the pinwheel's own spiral, split in two past mid-way; long spiral scorings (the wind's lines, lit when the quarter wakes) and pale scour streaks across them |
| `Kit_QuarterQuench` | frost stone in an irregular crazy paving, nearly half of it glazed under ice (the ice slot), frost veins of light branching across it |
| `Kit_QuarterHeat` | the tops of basalt columns (hexagons) with wide joints, some dusted with ash, fissures of white-gold fire crystal running out from the ring |
| `Kit_HeartRidgeA`, `B` | one ridge cut down its line, a half to each of its two quarters (the runtime turns them a quarter for each of the four): a low spine of dark rock on the walk, knuckles of the same rock half sunk along its flanks, its vein of crystal in a groove down its crest; past the lip it rises off the fascia and curls on along the pinwheel's turn into a hooked horn of rock, a seam of crystal up its inner face |
| `Kit_HeartDais` | the central ring: the basalt hub the body hovers over, a rosette of the heart's crystal, rays of crystal toward the four quarters and the four ridges, the rune band (the runtime's one ring of runes, `HEART_DAIS_RUNE_R`), and a low carved kerb with a crystal channel and studs |

Every quarter's joints show a sheet of pale crystal laid just under its paving (its glow
slot), so its seams ignite as one network when it wakes. **The ridges are low enough to walk
over** (at most 0.25 yd on the walk, no collider: they are visual borders, not walls; the
horns stand only past the lip), and the quarters' paving stays under the floor telegraphs'
lift, so no footprint is hidden under a quarter (a ridge covers at most a narrow strip of one,
the same on every tier). **The four altars stay**, one per quarter at its rim, each 30 degrees
or more from the nearest ridge: they are the later altar drags' targets and Forge Wrath's
cover, and they crown their quarters. The arrival's torn rocks rest inside the quarters, never
on a ridge (the two shoulders moved), and their scars are drawn smaller so the quarters read
from above. Pinned against the shipped GLB by `tests/smith_heart_quarters_kit.test.ts` (each
quarter's stones in its own quarter by the core, its tops under the telegraphs, the ridge low
on its line, the horn past the lip, the dais in the ring, no collider, the torn rocks off the
ridges).

**The quarter awake (`src/render/smith_heart/heart_quarters.ts`; its pure state
`heart_quarters_core.ts`; its shaders `heart_quarters_glsl.ts`).** The final boss's effects
(`final_fx.ts`, which read the boss from IWorld) note where it stands each frame once the
arrival's shockwave has passed and while it stands (`noteHeartQuarterBoss`); the interior's
frame driver steps the room's light from it with the geometry core (presentation only, the
same online and offline; no wire change):

| State | Look |
|---|---|
| A quarter awake | its seams ignite in its vein's colour, the flood running out of the ring to the rim with a bright front, its light washed over its stones; its element rises off it: the Breath's wind streaks along the spiral (its dust devils left the dressing on 2026-11-19: a whirlwind there is the boss's Dust Devil, which throws), the Hammer's ochre-gold grit and a tremor running out through its slabs every few seconds (the grit hopping, dust lifting), the Quench's frost mist and crystal growing along its frost veins as the flood reaches them, the Heat's embers off its fire crystal and molten light flowing out along its seams; the ridges bordering it glow in its colour, a curtain of light rising off their veins |
| The other three | dark: their stones dimmed (a multiply shade under the wash), a faint glow left in their seams so the room still reads as four quarters |
| A crossing | the old quarter's light drains back into the ring (a pulse through the dais), the new one floods out of it a breath later, and a shockwave races both ways along the ridge the boss crossed from where it crossed, its curtain flaring tall, sparks thrown up and falling back |
| The final look | the boss in the ring with a fight on: all four quarters awake at once, the ring blazing (the dais's crystal, a column of its light standing over every head, slivers of the four veins spiralling up out of its kerb) |
| Resting | the boss in the ring before the pull: every quarter's seams breathing faintly, the ring warm |
| Asleep, fallen | before the arrival's shockwave and once the heart goes dark: all of it dark with the room |

Which quarter is awake reads on every tier: the seams, the floods, the shades, the washes, the
ridges and their curtains, the shockwave and the ring draw everywhere; the low tier keeps about
a third of the cosmetic air (`HEART_QUARTER_LOW_SHARE`). Every material is built with the
interior (the compile gate links it), no light, no texture; the shades and the washes are floor
marks on the ground rung (3 and 4, over the dais's runes on 2), registered strict in
`tests/floor_vfx_layer.test.ts`; every shader places its points through `modelViewMatrix`
(camera-relative). Pinned by `tests/smith_heart_quarters_look.test.ts`. The straight channels
and the two outer rune rings of phase 2J are gone with the kit (the blockout keeps its three).

**Preview.** `/dev heart final quarter <breath|quench|hammer|heat|ring>`
(`src/sim/dev/smith_heart_final_dev.ts`, dev-gated with every other `/dev heart` verb) moves
the boss and its home into the middle of that quarter, or onto the ring's centre (`ring` also
pulls it onto the player: the final look is a fight's). Pinned by
`tests/smith_heart_final_dev.test.ts`.

**Phase 2L: the polish round (the owner's lead's review of 2K).** Every point below replaced
what 2K shipped; the layout, the geometry core, the preview verb and the gameplay are unchanged.

- **Painted stone, never tile.** Each quarter is repainted in the style guide's language
  (`quarter_pieces.py`): large irregular stones (the Hammer a random ashlar of hammer-dressed
  blocks cut by hand-skewed lines; the Breath irregular flags drawn out along the wind's
  spiral; the Quench and the Heat irregular Voronoi stones from darts, part relaxed, never a
  honeycomb), every outline bent by one smooth shared field (nothing ruler-straight, every
  joint closed), each stone a dense painted top (`painted_slab`: colour drifting between its
  warm and cool companions, brush strokes along its long axis, a painted light across it, a
  worn pale lip, dirt toward its joints) over a worn arris; broken stones (split in two along
  a jagged line, each half settled on its own) and missing ones (rubble in the hole). The
  joints show each quarter's own dirt, always darker than its stones (`joint_bed`, in
  `Kit_AnvilFloor`): no lit grid anywhere. The element lives in the stone: the Hammer's
  tremor cracks and tool grooves, the Breath's scour streaks and spiral scorings, the
  Quench's rime on the arrises, frost veins and sheets of ice glazed over the joints (glow
  faces painted blue: the runtime draws them as deep ice asleep, lit from inside awake), the
  Heat's molten fissures (a bed of fire under each, the plates split along them, their lips
  glowing, the stone scorched round them, ash on the plates).
- **Fire reads as fire.** The Heat is dark cooled basalt with red-orange fissures (the Heat
  guardian's hearth, never gold), smouldering even asleep; the Hammer is sand and ochre
  granite with a sand-amber light. The four read apart in value too (the Quench palest, the
  Hammer, the Breath, the Heat darkest). Each quarter's light is `HEART_QUARTER_PALETTE`
  (`heart_quarters_core.ts`: colour, white-hot, idle smoulder, gains, its dimming asleep).
- **Ridges are spines.** `Kit_HeartRidge` is now a sculpted spine of rock (vertebrae fused on
  a broad back, faceted, chipped, a groove down its crest with the vein's light in it, cracks
  across its notches, knuckles at its foot), its crest about half a yard; `Kit_HeartRidgeHorn`
  carries it on past the rim into the horn. **Walkable everywhere, no collider** (the visuals
  match: a border a body steps over). It never hides a floor telegraph: the platform's floors
  draw first, then each spine with no depth write and its light over it
  (`HEART_PLATFORM_ORDER`, the kit's `spine` material), so a telegraph (depth-tested against
  the floor) always shows over a spine, and a body crossing one stands on it.
- **Sockets, not stains.** The arrival's scars are carved into the quarter each rock lay in
  (`quarter_geom.SOCKETS`, the colossus's list): the paving broken round a jagged pit, its
  fragments tipped toward it (some missing, the grit showing), its walls of fresh broken stone
  falling to rubble about half a yard down, a crack of the vein's light at its bottom. The
  runtime's `Kit_TornSocket` is gone.
- **The air reads from the raid camera.** Each quarter's air is layered and larger
  (`HEART_QUARTER_AIR`): the Hammer's floating grit and stones, chips thrown up and dust
  bursting where each tremor runs; the Breath's wind streaks and low veils of dust (no dust devils
  since 2026-11-19: a whirlwind is now the boss's Dust Devil); the Quench's mist banks, rising rime and taller crystals; the Heat's embers, columns
  of haze, flames licking out of its fissures and lava pulses running out along them (its
  floor's own). A crossing's curtain flares about seven yards and its ridge throws sparks and
  bursts of dust; the final look's column and blaze are larger. The low tier keeps a share of
  the air; which quarter is awake draws on every tier.
- **The Quench wakes.** Asleep it is dimmed hardest (its pale stone) with its ice deep; awake
  its ice lights from inside, its wash is stronger, and rime rises off it.
- **The final look only in the final phase.** `heartFinalPhase` (the sim's core,
  `HEART_FINAL_PHASE_SHARE` = 15 percent of its health) gates it: a boss in the ring above that
  share wakes no quarter (the room rests, its seams barely breathing), so the pull at the
  ring's centre no longer shows the final look. `/dev heart final quarter ring` forces it by
  setting the boss to that share before the pull (pinned by `tests/smith_heart_final_dev.test.ts`).

Pinned by `tests/smith_heart_quarters_kit.test.ts` (the value ladder, the painted tops, the
dirt darker than the stones, the ice tag, the fire bed, the spine's height and line, the horn,
the sockets against the colossus's list and carved as pits) and
`tests/smith_heart_quarters_look.test.ts` (the palette's hues, the draw order and the spine's
depth write, the layers of air, the final phase's gate).

**Phase 2M: the great room (the owner's verdict on 2L: "No me gusta mucho la sala").** The
owner sent the top-down reference again (another game's room: only its composition is used,
never copied). What it asks for, and what replaced 2K and 2L:

- **A bigger room.** The Anvil of the World is 120 yd across (`HEART_ROOM.r` 60, was 42). The
  chasm round it grew with it (`HEART_ROOM_CHASM_R` 88: the rim plus the old 28 yd of air), the
  crown of rock moved out with it (`HEART_CROWN` 76 to 127) and the Heart's area is
  `HEART_ROOM_AREA_R` 128 (the Quench's lake shelf is the nearest main-map floor, 130 out, so
  it can grow no further). The Arrival Terrace, the arrival and the return portal moved 18 yd
  out along the bridge's line, so the bridge keeps its length, its ramp and its gate
  (`towardHeart` unchanged). The geometry core grew with it (`HEART_QUARTERS`: the ring 16,
  the seam's foot 1.8, the preview spot 34; the sweep, its fall-off and the rim offset as
  before), the altars stand at `HEART_ALTAR_R` 54, the colossus's rocks and their sockets moved
  out in proportion (the same bearings), the heart rises past the far rim 12 yd out, the core's
  and the key's lights reach the whole floor. **One number of the fight changed, on purpose:**
  Forge Wrath's radius 40 became 57 (it covered 40 of 42 yd; it covers 57 of 60 now, so it
  still reaches every altar and hiding behind one still matters).
- **One common floor.** The four quarters' 2L materials are gone. The whole walk is one
  hand-painted warm stone (`quarter_pieces.py` `floor_cells`, `StonePainter`): large irregular
  slabs laid once over the platform (the same seeds and the same per-stone draws for every
  quarter, so a stone cut by a seam is the same stone on both sides), worn arrises, painted
  light and shadow, dust, old stains, hairline cracks, a few broken and missing stones. Each
  quarter only drifts a few percent toward its element (`QUARTER_TINT`: the Breath a breath of
  violet, the Quench of cold blue, the Hammer of ochre, the Heat of ember red); its joint dirt
  drifts with it.
- **The central circle.** `Kit_HeartDais` is now a raised rim of dark rock (crest about 0.6 yd,
  between the well's edge 13.4 and the ring's 16.4, walkable, no collider, drawn like a seam's
  spine so a telegraph always shows over it), its light in its crest's groove and its notches in
  the colour of the quarter each side opens onto. `Kit_HeartWell` is the well's floor, flat on
  the walk (bodies stand on it), painted with the mist tag: the runtime draws a sunken well
  under it (`heart_landmarks_glsl.ts` `wellFrag`: the eye's ray carried down into a cylinder
  3.2 yd deep, meeting the dark rock of its wall with veins of each quarter's light or its bed of
  crystal round the heart's light, through drifting layers of mist). The one ring of runes floats
  on the mist (`HEART_DAIS_RUNE_R` 11.4).
- **Four dividing curves.** The four seams (the 2L spines, rescaled) only divide: low, dark,
  walkable. Each quarter carries a thin border light along both its seams at the spine's foot
  (its glow slot, `BORDER_TAG`), so every seam is edged in the tints of the two quarters it
  bounds.
- **The element on the edges.** At the circle's rim each quarter bursts with its element
  (`_rim_crackle`): the Breath's forked violet storm crackle, the Quench's pale-blue frost cracks
  branching at a frost fern's angles, the Hammer's ochre-gold earth fissures with gold glints,
  the Heat's red-orange molten cracks over a bed of fire, each over its scar in the stone, fading
  as they run 6 to 13 yd out. At the wall each quarter has its landmark past the rim, behind its
  altar (`landmark_pieces.py`, `Kit_Landmark*`): the Heat's molten outcrop of heaved basalt
  columns with a crater of lava, lava spilling down its face to the lip and falling into the
  chasm; the Hammer's crag of ochre granite blocks split by great clusters of golden crystal; the
  Quench's faceted ice spires (the ice slot) leaning together over frost granite, rime and
  icicles; the Breath's storm stone wrung into tall twisted horns crowned with violet crystal.
  Each stands on a heaved foot buttressed into the keel, never over the walk; the balustrade
  opens across its foot. The roots of the mountain now rise out of the landmarks behind the
  altars (`HEART_ROOT_OUT` 18), never across them, so each landmark reads from above.
- **The awake quarter, re-aimed.** The 2K/2L state is kept (the flood out of the ring, the drain,
  the crossing's shockwave, the final phase only in the final phase, nothing awake at the start).
  What it lights changed: the quarter the boss stands in blazes its rim crackle with its
  element's life (`quarterGlowFrag`: the storm's forks flashing and a jolt running out, the
  frost's glints and spreading rime, the tremor through the fissures, the lava's pulses), its
  border lights run with its light out along its seams, its floor's tint deepens a little (more
  toward the rim and the wall), its ambience rises, and as the flood reaches the wall its
  landmark erupts (`heartLandmarkLit`): the Heat's lava flowing, an ember plume and smoke off
  its crater; the Hammer's crystal breathing with glints running up it and gold motes rising;
  the Quench's frost shimmering, rime swirling and mist off its feet; the Breath's veins
  flickering and violet lightning arcing between its horns' tips and down into its quarter
  (`heartBreathBolts`); each with a great glow on its spot. The other three keep their quiet
  tint (no quarter is darkened any more, `HEART_QUARTER_PALETTE.shade` at least 0.85), their
  crackle, border lights and landmarks glowing softly. The final phase blazes the well (its
  mist and bed white-gold, the column and the motes of the four veins) and wakes all four
  edges and all four landmarks.

Gameplay neutrality and the GPU rules stand: which quarter is awake (the crackle, the border
lights, the landmarks' light and glow, the bolts) draws on every tier, the low tier keeps a share
of the motes; every new material is built with the interior (a hidden carrier links the well's
and the landmarks' glows even before their pieces are in view), no light, no texture; every
shader places its points through `modelViewMatrix` (the well reads the eye's direction through
`transpose(mat3(modelViewMatrix))`, camera-relative); no new floor rung (the well draws as the
platform's floor, under every telegraph). The kit's budget grew with the room (285k triangles,
6.25 MB). Pinned by `tests/smith_heart_quarters.test.ts` (the core at the new size),
`tests/smith_heart_quarters_kit.test.ts` (one floor within a few percent, each drifted toward
its element, the crackle at the rim, the border lights on both seams, the circle and its well,
the landmarks past the rim at their quarters' middles), `tests/smith_heart_quarters_look.test.ts`
(no quarter darkened, the landmarks erupting with their floods, all four in the final look, the
well and the rim's draw, the spots and the bolts), `tests/smith_heart_heart_kit.test.ts` (the
roots out of the landmarks, the bridge at the new terrace) and the areas, route and render-core
tests at the new size.

**Phase 2N: the finish raised to AAA (the owner's verdict on 2M: "Hazlo mas AAA").** The
composition, the sizes, the geometry core, the states, the dev verbs and the fight are 2M's;
only the finish changed, point by point:

- **The floor.** 2M's Voronoi stones (about 6.4 yd apart, every joint the same dark line) read
  as pink tiles. Each quarter's share of the one floor is now one flat sheet
  (`quarter_pieces.py` `_floor_sheet`, `SHEET_Z`) carrying only the broad paint (`sheet_paint`:
  a warm neutral stone drawn from 2M's pink toward a sandy grey, its big value groups, the
  light pooled across each quarter's open middle, soot fanned round the circle, dust drifted
  toward the wall), and the stone is painted on it at runtime (`heart_floor_glsl.ts`, the
  material `heart_floor.ts`, `HEART_FLOOR_LOOK`): fewer, much larger slabs of varied sizes
  (a weighted cell field about 8.4 yd across over a bowed plan, laid once over the whole walk
  so the joints run on across the seams); joints thin and inconsistent (a share fading away
  along their run, a few deep cracks, the rest broken here and there, chipped where an arris
  broke); each slab its own value and a touch of hue, a soft pillow of light, a painted light
  across it, a pale worn arris on its lit side and a darker one away from it, brush strokes
  along its grain, now and then a hairline crack, a slab broken in two or a patch of small
  mended stones; worn paths polished pale (round the circle, in from the bridge, out to each
  altar), soot smudges, dust in the joints toward the wall. On the standard tier the arris and
  the cracks bend the lit normal and the paths are a touch glossier; the fine detail fades
  with the pixel's footprint, so the raid camera sees a calm floor and a close one holds
  detail. Room-local (the vertex's own position), only on the flat sheet (the sockets' tipped
  fragments keep their own paint); the low tier drops the strokes and the hairlines, the
  Lambert tier keeps the slabs and the joints.
- **The wall landmarks.** Each is now its quarter's outer wall (`landmark_pieces.py` `SPAN`,
  `HEART_LANDMARK_SPAN`): a long broken cliff of the mountain's rock running along the rim from
  just past the seam's horn behind it nearly to the next (68 degrees of the rim; the Hammer's
  53, stopping short of the Heart Bridge), low at the lip and climbing back to the crown (20
  to 30 yd), great heaved blocks of every size staggered and leaning back, its foot heaved down
  into the chasm under the lip. The Heat: four bundles of basalt columns, the tallest round a
  crater of lava, lava running down four channels to the lip and falling into the chasm, more
  lava pouring off both flanks (five falls), veins of fire in the rock. The Hammer: a stepped
  cliff of ochre granite split by four great clusters of golden crystal (the greatest, 16 yd,
  bursting toward the platform behind the altar), gold seams down its faces. The Quench: a
  frost-granite cliff under a forest of fourteen ice spires (up to 30 yd), four frozen falls of
  long icicles hanging down its face, over the lip and on down the keel. The Breath: storm
  stone split down its middle, the split's walls veined violet, its halves rising into two
  great twisted horns (31 and 29 yd) curling toward each other over the split, four lesser
  horns along the wall, the lightning arcing across the split between the great pair, between
  the others and down into the quarter (`heartBreathBolts`, thicker and more often). The
  balustrade opens along each landmark's whole run, so the cliff meets the walk. Awake, the air
  is heavier and reaches higher (more embers, smoke and motes, taller plumes, broader halos).
- **The central circle.** The rim is layered (a lower course of broken rock round its outer
  foot, the crest, an inner lip a step under it) and chipped all round, and where each
  quarter's element touches it the rock is cracked through and lit (forked cracks climbing its
  outer face, in the colour of the quarter each side opens onto, blazing with it). The well is
  marched down a funnel of rock 9 yd deep falling away in seven broken courses, each course's
  lip catching the heart's light from below (from above the courses read as rings stepping down
  into the dark), the heart's glow welling up the shaft and pulsing with its beat, six layers of
  mist (four on the low tier) each drifting and turning its own way, warmer the deeper. The
  crackle out of the rim is wider and reaches further (8 to 17 yd), with frost crystals at the
  Quench's forks and gold at the Hammer's, and each quarter's wash carries its element's own
  life layered under it round the rim (`washFrag`: the storm's forks flashing, frost glinting and
  spreading, the tremor's rings with gold glinting in them, molten glow flowing out with
  embers).
- **The seams.** A chipped spine (plates of rock heaved up along the crest, bites knocked out
  of both arrises), and each quarter's border light a bright core over a softer halo
  (`BORDER_HALO`), so every seam reads crisp from above in the colours of the two quarters it
  bounds.
- **The room around.** With the landmarks as the quarters' walls, the rest of the frame closes
  in (`heart_surround.ts`): the abyss's glow under the platform's lip (a warm skirt of light hung
  under the rim, brightest deep down, and a broad pool of it far below), and a ring of warm dusk
  haze between the room and the crown so the crown steps back in layers; the core's shafts of
  light rise close round the lip in the gaps the landmarks leave by each seam's horn
  (`HEART_CORE_SHAFTS`), never through one.
- **The crossing and the final phase.** The crossing's wall of light along the seam stands
  nearly twice as tall and its shockwave is broader. The final phase's column of heart light is
  no longer one flat cylinder (`heart_ring_column.ts`): three nested sheaths, each narrowing as it
  rises and turning its own way, streamed with swirling bands that climb, a pulse running up
  them with every heartbeat, crystal shards torn off the heart riding the column up in spirals,
  flashing as they turn; the rim, the well, all four edges and all four landmarks blaze with it.

The rules stand: which quarter is awake draws on every tier (the low tier keeps a share of the
air and the shards); every new material is built with the interior (no light, no texture, no
new floor rung: the floor paint is the floor's own material, opaque, under every telegraph);
every point goes through `modelViewMatrix` or the vertex's own room-local position. The kit
stays inside its 2M budget (285k triangles, 6.25 MB): the floor's slabs left the geometry for
the shader, which paid for the bigger landmarks. Pinned by
`tests/smith_heart_room_aaa.test.ts` (the floor's paint, the washes, the well, the column, the
surround, the shafts in the gaps, the landmarks' runs and the Breath's horns against their
Blender pieces), `tests/smith_heart_quarters_kit.test.ts` (one flat sheet per quarter, the
landmarks as the quarters' walls, the crackle's longer reach) and
`tests/smith_heart_quarters_look.test.ts` (the spots along each landmark's run).

**The AAA pass, first batch (1 Nov 2026, the items of the visual audit that needed no Blender).**
Render only. The rest of the room's weak points (wall landmarks, roots, rock under a fallen
quarter, the Anvil) wait for the Blender batch.
- **The room's rock.** Its thousands of white and gold dots were the crown's crystal veins: a
  position read through each face's normal at this slot's world coordinates (a hundred thousand
  yards out), so a slightly bent face turned the thin vein line to speckle. The navy came from
  the Heart's light itself: the world's blue sky map at 0.26 on every shaded face (the same cause
  2F fixed in the Ring). The crown now paints big value groups on the room's own round coordinates,
  each quarter's colour a broad wash low on the rock, the shared fracture calmed
  (`heart_crown_core.ts`); the sky map is a trace, the fill a grey violet
  (`SMITH_HEART_CORE_LIGHT`).
- **The Quench and the Cornice.** The crown covered their far walls too. It now paints only for a
  camera in the Heart (`uHeartCore`, the sky's own area blend, `setHeartRockCore`), and the Quench's
  frost takes those walls for every other camera.
- **The red zigzag.** It was a fall of lava of the Heat's landmark (`Kit_LandmarkHeat`, its flank
  fall, `landmark_pieces.py` `_fall`), one flat sheet of the glow slot. The shader paints every fall
  in streams of crust and fire breaking up as they drop (`HEAT_FALL`, `heart_landmarks_glsl.ts`).
- **The well.** The stepped mosaic was the fixed walk down the funnel. It now finds the wall exactly
  (a coarse walk, then halving the step, `wellOutside`), with a course's strokes on the point it
  found, facets of crystal on its bed, and a final phase that lifts it without burning it out.
- **The column.** It says that the last act has begun, over the ring, seen from anywhere in the room
  over every head. Each sheath is now a lathe (flaring out of the well, a waist over the boss's head,
  opening above), its light gone at its silhouette and in strands winding up it, thin below
  `HEART_RING_COLUMN.clear`: the boss and a falling quarter stay in plain view. Its diamonds are
  thin splinters, the kerb's balls thin slivers in the four veins' colours (`BLAZE_FRAG`).
- **The cracks asleep.** The flat ribbon with a black band round it (its glow ribbon and its scar in
  the floor's slot) is now a cut in the stone: the ribbon's shade gives each side as a wall of a V
  (one facing the floor's painted light, one in shadow) down to a dark throat with a thread of the
  quarter's glow (`quarterGlowFrag`), and the scar is cut away to the odd chip until the flood
  reaches it (`heartFloorScar`). A crack the flood has reached is exactly what it was.
- **The floor and the shadow.** The smoke on the floor and the cobalt in the player's shadow were the
  same sky map. The floor's strokes are broader and each slab's value varies more. The shadow's rough
  edge is the game's shadow map, global, and stays.

Pinned by `tests/smith_heart_final_room_aaa.test.ts`.

**The fight on the quarters (the final boss, mechanics part 1, 28 Oct 2026).** The room now
carries its fight: the quarter the boss stands in is the strength it drinks and its kit, the
four Overload bars, Vein Shock on Heroic and Heart
Unbound in the central ring (above its final 15 percent), each quarter's kit on Normal,
Heroic and Mythic, its raid HUD and its look on the floor (section 7.5 has the whole of it).
The geometry core (`heartQuarterAt`) is the fight's own: a zone changes once the boss is 3
yd past a ridge's line (`final_rules.ts` `ZONE_HOLD`). The altars stay as the quarters'
crowns; the altar drags and Forge Wrath's cover behind them are superseded by the approved
design and gone with the sketch kit. The quarter awake and the crossing's shockwave (above)
now read with the fight: the boss's seams take its quarter's colour, the switch throws a
shockwave in the four veins' light over the Anvil.

### 5.22 The Hammer vein's painted rebuild

The owner's ask: rebuild the Earth section to the painted style guide (slate-violet
stacked cliffs with moss caps, a paved walk behind heavy chains, a ruined amphitheatre
under a painted dusk), low poly with the paintings doing the work, the look only and
no mechanic moved, and the rock around the mobs a cool foil to their warm ochre stone.
Nothing here touches `src/sim/`.

**Sources.** ChatGPT painted every texture and a FRONT, LEFT and BACK sheet for each
big model; Tripo P2 built the four models from those sheets; Blender stands them on the
kit's frame and builds the rest as low-poly masonry and iron. The Quarry's three statues
have their own file and sources (`docs/design/raid/kit/hammer_colossi_src/README.md`). The texture sizes follow
what the eye gets: the floors, the two great cliffs and the arcade at 1024, the
outcrop and the tiles at 512, the moss and the iron at 256, and nothing past
1024. Prompts and Tripo task ids: `docs/design/raid/kit/hammer_env_src/README.md`.

| Piece | Now | Stands in for |
|---|---|---|
| The mountain | Painted cliff stacks, bluffs and outcrops on the old plan's own spots and contours, brush strokes from the cliff painting laid over each atlas in world space so a sixty yard face stays painted up close | `Kit_Rock*` in the vein (`fitHammerEnvRock`, `fitHammerEnvLip`, `fitHammerEnvNeedle`) |
| What the kit leaves bare | The heightfield and the field's cliff faces wear the cliff painting and moss, faded by `hammerEnvWeight` so the other veins draw as they did | `hammer_env_rock_paint.ts` |
| The terraces | Risers as the amphitheatre's seats, a stair down one in nine, the pit's retaining wall coursed cut stone, flush with its lip | `Kit_QuarryFace*`, `Kit_QuarryRim*` |
| The arena's back | A ring of broken arcades on the top step with banners on their piers, whole and broken columns stepping up the seats, fallen drums, rubble, iron rings, fire bowls | `Kit_GreatCliff*`, `Kit_RubblePile`, `planHammerEnvArena` |
| The walk | Painted flags on the Gallery, the Cleft and the stairs (`HAMMER_ENV_PAVED`, drawn only: the layout keeps its grounds), a chunky kerb, a heavy rusted chain on iron posts, moss-capped boulders on the fallen blocks' colliders | `Kit_WalkCurb*`, `Kit_WalkRail`, `Kit_FallenBlock*` |
| The air | The dome wraps the painted dusk in the vein (`inHammerSky`), the fog and fill go cool violet, the sun a paler gold | `heart_sky.ts`, `smithHeartHammer` |
| The colossi | Three statues from the owner's turnaround sheets, on the old colossi's exact spots: the Keeper with his hammer planted on a plinth with a glowing forge door, the Waking smith half carved out of the quarry rock with molten seams, the Bearer with an anvil across his shoulders. Tripo P2 with the sheets painted on, recoloured in ChatGPT to the cliffs' slate grey and moss, one 1024 painting each (`smith_heart_hammer_colossi.glb`). If the file has not landed the old colossi draw. | `Kit_ColossusVigil`, `Kit_ColossusWaking`, `Kit_ColossusBearer` |
| The far skyline | The neighbouring veins' rock behind the vein, for a camera in the vein, wears a broad low-contrast paint and loses light with distance (`HEART_ROCK_FAR_PAINT`, `HAMMER_ENV_DEPTH` in `src/render/smith_heart/heart_rock_cutaway.ts`). The vein's own rock, its floors and its fog are untouched. | A busy, evenly lit pattern that sat on one plane with the near rock |

**Frozen.** What a mechanic hangs on stays the old kit's
(`HAMMER_ENV_FROZEN`): the Council's pillars and sockets, the Slab and its frame, the Pit
Mouth and the collapse spot's overhang. The owner updates those separately (the colossi
were first, in the table above).
The old kit's GLB is unchanged: the Council's bodies are built from its pieces.

**Budget.** A swapped piece is a tenth of what it replaces (a riser 240 triangles from
2,350, a rail 440 from 2,180, a great cliff gone from 13,000; the colossi, painted where
they were sculpted, about two thirds: 36,000 triangles from 58,000). The kit is fetched when the
raid's interior is built, never at boot. If it has not landed in time the old look draws
until the interior is next built: a slower look, never a missing wall. Readability: the
floors are low contrast and cool so telegraphs and the warm mobs read over them; every new
solid stands on a terrace nobody reaches or past a lip, in the sightline pin
(`hammerEnvSolids`). The low tier sheds the ruins and upper bands, never the floors' paint.

### 5.23 The Breath vein's painted rebuild

The owner's ask: the zone after the Earth section in the same painted style, its element kept.
The Breath stays the storm on the summit (living granite, crystal and storm, nothing metal), now
painted: storm granite carved by the gale into leaning blades, bluffs of slanting beds and wind
arches, sky-blue crystal that glows, pale sea-green lichen, a painted storm sky. The look only:
no walk, lip, collider or mechanic moves, and nothing here touches `src/sim/`.

**Sources.** ChatGPT painted the floor, the cliff, the masonry and the sky, and a FRONT, LEFT
and BACK sheet for each big model, each with the Hammer's rebuild's own image of the same
thing attached as the style; Tripo P2 built four models from the sheets; Blender stands them on
the kit's frame and builds the walls and shelters as low-poly masonry. The Tripo atlases are
graded onto the storm's ramp (`scripts/assets/smith_heart_breath_env_kit/prepare_sources.mjs`).
Textures: the three stacks and the floor at 1024, the stone, cliff, masonry and relief at 512,
the sky at 1024 by 512. Prompts and Tripo task ids: `docs/design/raid/kit/breath_env_src/README.md`.

| Piece | Now | Stands in for |
|---|---|---|
| The mountain | Wind-carved spires, bluffs and arched crags on the old plan's own spots and contours (the Hammer's fit: as tall and as deep, never wider than the old front past the clearance), the cliff painting's strokes over each atlas | `Kit_Rock*` bands in the Breath and facing its walks (`breathEnvOwnsRock`, `fitBreathEnvRock`) |
| The crest needles and the Cornice's far peaks | Spires on each needle's foot, as tall and as broad | `Kit_RockNeedleA`, `Kit_RockNeedleB` (`fitBreathEnvNeedle`) |
| The lips and the great hung faces | Kept as the rock kit's sculpts (their brinks tucked under the Cornice's open rim stay exactly where Jose's playtest put them), wearing the cliff painting's hue and a share of its strokes over their own value | painted through the rock's material (`heartRockBreathGlsl`) |
| What the kit leaves bare | The heightfield and the field's cliff faces wear the same paint, faded by `breathEnvWeight` (where the storm granite held) | `breath_env_rock_paint.ts` |
| The floors | Every scoured walk painted as storm-scoured slabs with wind streaks and lichen in the cracks, with relief from the painting | the `scoured` top family |
| The standing stones | A twisted monolith bored by the wind, a chevron band, a crown of glowing crystal, as tall as the old one and inside its collider | `Kit_StormStone` (and the chips of it at the Cornice's gaps) |
| The low walls and the shelters | Dry-laid storm granite in the masonry painting under pale copings, on the old modules' lip frame | `Kit_BreathWallA`, `Kit_BreathWallB`, `Kit_WindShelter` |
| The flat inlays | Gone: the painted floor carries its own cracks | `Kit_PlateauCrack*`, `Kit_WindGroove` |
| The sky | The painted storm wrapped on the dome over the Breath, streaming with the gale; the lightning and the distant bolts still walk it | `heart_sky.ts` `breathSky` |

**Kept.** The Wind Bridge's arch (the field keeps a shallow keel under its deck), the floating
isles (the fight's own rock) and the Breath's air, light and weather are unchanged. If the kit has
not landed, the old Breath draws as it did until the interior is next built.

**Budget.** The kit is 4.8 MB, fetched at the raid's door with the old Breath kit, never at boot.
A stack is under 3,400 triangles near and 1,600 far; the stone 2,700 (the old 2,380); a wall
module under 400 (the old 730). The stacks are tuned to the Hammer's value range: the storm's
paintings came back about twice as bright, so their albedo and the floor's gain are brought down,
the stone a value over the quarry and never white (`BREATH_ENV_ALBEDO`, `BREATH_ENV_FLOOR`).
The low tier sheds nothing new: no swapped piece is cosmetic past what it replaced.

### 5.24 The Quench vein's painted rebuild

The owner's ask: the ice realm (the whole Quench, from the Ring's mouth down both landings
and the Singing Ice to the Frozen Lake) in the painted style the Earth section set, every piece
made again through the same process (ChatGPT, Tripo, compressed), the fight's four swords
included, the bosses and every mechanic untouched, and the environment contrasting with the
bosses. First an arena concept in ChatGPT in the earth room's concept's style
(`docs/design/raid/kit/quench_env_src/concept/`): a dark frozen lake ringed by glacier, frozen
falls and crystal under an aurora night, the four swords sunk in the lake, the carved fire
bowls the one warm thing. Nothing here touches `src/sim/`.

**Sources.** ChatGPT painted the lake, the frost-bound flagstones, the frozen cliff, the
masonry, the snow and the aurora sky, and a FRONT, LEFT and BACK sheet for each of eight models,
each with the Breath's rebuild's own image as the format and the aurora concept as the look;
Tripo P2 built the eight (880 credits); Blender stands them on the old kit's frames and builds
the walls, the vents and the swords' collars and fuller strips as low-poly pieces on the
paintings. The atlases are graded by what a texel is (rock onto a deep slate ramp, ice richer,
snow cooled, coals warm: `scripts/assets/smith_heart_quench_env_kit/quench_grade.mjs`); the
stone paintings, painted a saturated cobalt, are taken toward the slate. Textures: the glacier,
the sword and the two floors at 1024, the rest at 512, the floors' relief at 256, the sky at
1024 by 512. Prompts and Tripo task ids: `docs/design/raid/kit/quench_env_src/README.md`.

| Piece | Now | Stands in for |
|---|---|---|
| The mountain | Glacier stacks (dark slate under fused columns of ice, frozen falls, icicle beards, crystal crowns), glacier bluffs and spires of ice crystal on the old plan's own spots and contours (the Hammer's fit), the frozen cliff painting's strokes over each atlas; the walls north of the lake too (they stand in the Heart's area but face the Quench: left bare they read as a naked wall round the arena), never rock facing the Heart's own floors | `Kit_Rock*` bands in the Quench and facing its walks, its crest needles (`quenchEnvOwnsRock`, by the floor a piece faces; `fitQuenchEnvRock`, `fitQuenchEnvNeedle`) |
| The great frozen fall | The concept's centrepiece: the frozen fall two times over, hung on the tall mass across the lake from the way in, its front behind the rock's own; in the sightline plan | new (`planQuenchEnvGreatFall`) |
| The ring | The concept's near tier (the owner's note: more snowy-topped rock round the outside, closer to the concept): glacier stacks round the basin on the mountain past the shelf, facing the lake, overlapping into one wall of snow-ledged rock and ice, their whole footprint off every walk (the way in down the lake descent stays open), none in front of the great fall; in the sightline plan | new (`planQuenchEnvRing`) |
| The lips and the hung faces | Kept as the rock kit's sculpts, wearing the cliff painting's hue and a calm share of its strokes over their own value, snow on their ledges | painted through the rock's material (`heartRockQuenchGlsl`) |
| What the kit leaves bare | The heightfield and the field's cliff faces wear the same paint where the frost held, by the painting's own value (they have no carved form to keep, and their own tint by the Heart is the crown's near-black), yielding to the Hammer's paint on the skyline over its arena and fading toward the Heart only for a camera in it | `quench_env_rock_paint.ts` (`quenchEnvWeight`, `QUENCH_ENV_FIELD_BASE`) |
| The floors | The mouth, the landings, the stairs and the shelf: dark slate flagstones with snow in their joints, with relief; the Frozen Lake and the Singing Ice: the painted lake (dark teal under pale cracks) as the ice's face, the bubbles and old cracks under its clear ice, the edge snow and the Singing Ice's crazing kept; both read twice, turned, so the repeat never lines up | the `rime` top family (`quenchEnvFloorMaterial`), `lake_ice` (`quench_lake_ice.ts`, painted) |
| The fire bowls | The Smith's carved bowl: a chevron band, a fluted pedestal, a stepped plinth, a bed of coals the flame burns in (`QUENCH_BRAZIER_FIRE`), inside its collider | `Kit_LakeBrazier` |
| The standing stones, the Singing Ice's crystal | A chevron monolith with cyan ice in its cracks, as tall as the old stone; a cluster of crystal spires, as tall as the old blades | `Kit_FrostStone`, `Kit_IceBlade` |
| The heaped ice, the falls, the walls, the vents | Upended plates of lake ice in the old heap's box; frozen falls hung from their heads as far as the old; dry-laid slate a knee high under snow copings, icicles off the outer face, on the old modules' lip frame; rings of wet dark stone round a dark throat | `Kit_IceShelfA`, `B`, `Kit_FrozenFallA`, `B`, `Kit_QuenchWallA`, `B`, `Kit_SteamVent` |
| The fight's four swords | The painted great sword of ice (horned crossguard, frost-wrapped grip, crystal pommel, the fuller's strips lit per blade) in the old sunk blade's frame, its own point under the ice (the old tip never draws), the painted collar of heaved plates at each home; the fight's motion, sockets, light and timing unchanged | `Kit_SunkBlade` (`smith_heart_fx/quench_blades_fx.ts`) |
| Gone | The flat crack inlays and the drifts: the painted floors carry their own cracks and snow | `Kit_IceCrackA`, `B`, `Kit_SnowDriftA`, `B` |
| The light and the sky | The aurora night: a cold moon low in the south-east (the dome draws it, haloed), a deep blue fill, an aurora-teal rim; the painted aurora wrapped on the dome, its ribbons rippling, stars twinkling between them | `smithHeartQuench` (`heart_environment.ts`), `heart_sky.ts` `quenchPaintedSky` |

**The contrast.** The guardian and its adds are pale frost and dark stone; the realm is dark
slate and dark teal ice, its light a deep blue night, so the pale guardian stands out on the
lake and the dark adds on the ice. The ice itself is luminous (`env_kit_look.ts`'s ice layer:
the teal and cyan of every atlas shines past its own colour, the rock never) and the snow on
every ledge kept bright (its snow layer), the arena concept's look (the owner's note: brighter
ice, like the concept), and the fire bowls are the one warm thing.

**Kept.** The Quench's air and weather (`quench_air.ts`), the creaks, the guardian's and its
adds' bodies and every effect of the fight, the shore ice it raises, the blades' sockets and
light. If the kit has not landed, the old Quench draws as it did until the interior is next
built.

**Budget.** The kit is 8.4 MB, fetched at the raid's door with the old Quench kit, never at
boot. A glacier piece is under 3,200 triangles near and 1,600 far; every swapped prop fewer
than the one it replaces (a bowl 2,718 from 4,694, a heap of ice 2,189 from 6,749, the sword
4,256 from 5,204). The low tier sheds nothing new: no swapped piece is cosmetic past what it
replaced.

### 5.25 The Heat vein's painted rebuild

The owner's ask (2026-11-10): the 4th section, the Heat, rebuilt the way the ice was, fire and
molten "a mix with molten but don't overdo it", the mobs and the fight untouched. First two
arena concepts in ChatGPT in the earth room's concept's style
(`docs/design/raid/kit/heat_env_src/concept/`): a great hall of sooted columnar basalt over a
chasm, the Hearth's crystal-throated mouth, the dolmen altar-stone, the first flame's white-gold
crystal, and molten only in the wellspring's pool, the channel, a few seams and one far fall.
The build follows the smoky dusk (`fv_arena_dusk`). This amends section 5.16's "white-gold,
never volcanic red" for the environment: the molten accents are red-orange, under the red-orange
guardian, and the crystal keeps the white-gold. Nothing here touches `src/sim/`.

**Sources.** ChatGPT painted the floor of column heads, the basalt cliff, the stacked stumps and
the smoky sky, and a FRONT, LEFT and BACK sheet for each of eight models; Tripo P2 built the
eight (880 credits); Blender stands them on the old kit's frames and builds the walls. The
atlases came back dark with the sheets' orange rim light baked onto every rock edge, which read
as fire everywhere: the grade (`scripts/assets/smith_heart_heat_env_kit/heat_grade.mjs`) puts
rock on a sooted basalt ramp and keeps a warm texel's fire only inside a broad warm region (a
crystal's faces, a fall's ribbon) or as the molten's own saturated core, so a rim's thin line
goes to the basalt. Prompts and Tripo task ids: `docs/design/raid/kit/heat_env_src/README.md`.

| Piece | Now | Stands in for |
|---|---|---|
| The mountain | Tall basalt cliff stacks and broad bluffs of fused columns, soot down their faces, ash on the ledges, a thin molten seam in a few deep joints, on the old plan's own spots and contours (the Hammer's fit), the cliff painting's strokes over each atlas; only a band whose faced surface is a Heat walk and that stands where the basalt holds (the surface's id, never the area: the Quench's blocking finding), so the bands facing the Ring keep the rock kit | `Kit_Rock*` bands facing the Heat's walks (`heatEnvOwnsRock`, `fitHeatEnvRock`) |
| The molten fall | The concept's far fall: one stream of molten rock down a basalt cliff into a pool at its foot, swapped in place for the band at the chasm's north head (seen from the bridge, out of the guardian's backdrop, far from the pour's own fall) | one `Kit_Rock*` band (`heatEnvFallHost`) |
| The ring | Tall stacks round the hall on the mountain past its walls, facing it, their whole footprint off every walk, the way in from the casting floor open; in the sightline plan | new (`planHeatEnvRing`, `heatEnvSolids`) |
| The lips | Kept as the rock kit's sculpts, wearing the cliff painting's hue and a calm share of its strokes over their own soot, ash on their ledges | painted through the rock's material (`heartRockHeatGlsl`) |
| What the kit leaves bare | The heightfield and the field's cliff faces wear the same paint where the basalt soot held, by the painting's own dark value | `heat_env_rock_paint.ts` (`heatEnvWeight`, `HEAT_ENV_FIELD_BASE`) |
| The floors | The hall, the casting floor and the Forge: the heads of basalt columns, six-sided, about two strides across, ash in the joints, with relief, read twice so the repeat never lines up | the `hearth` top family (`heatEnvFloorMaterial`) |
| The Hearth's mouth | The fan of basalt columns round its pointed arch, its throat crowded with the first flame's crystal, on a basalt foot down into the mountain as the old mouth was | `Kit_HearthMouth` |
| The altar-stone, the boulders, the crystal | The dolmen (three pairs of columns, a capstone cracked by white-gold fire, crystal out of one end); boulders split by a molten seam; clusters of white-gold prisms on column stumps; each inside the old piece's box | `Kit_AltarStone`, `Kit_EmberBoulder`, `Kit_FireCrystalA`, `B` |
| The hall's column bundles | Bundles of fused columns with stepped heads, a crystal on one side, their shafts down into the chasm, inside the old pillars' reach | `Kit_HearthPillar` |
| The walls | Stacked basalt stumps a knee high on two lifts of the cliff, on the old modules' lip frame | `Kit_HeatWallA`, `B` |
| Gone | The ash drifts: the painted floor carries its own ash | `Kit_AshDriftA`, `B` |
| The sky | The painted smoky dusk wrapped on the dome, drifting with the smoke, the hazy white-gold sun still drawn where the warm key comes from | `heart_sky.ts` `heatPaintedSky` |

**Kept.** The fight: the wellspring the guardian stands sunk in and its pool and lip
(`smith_heart_fx/heat_well_fx.ts`), every footprint and effect; the pour's channel, spill and
wellspring (`heat_pour.ts`); the anvil bridge's arch under its deck; the seams of fire on the
floor (the molten accents); the Heat's air (`heat_air.ts`). If the kit has not landed, the
old Heat draws as it did until the interior is next built.

**The contrast.** The guardian is red-orange molten; the hall is dark sooted basalt, its fire
held to the crystal, the altar's crack, the seams and one far fall (`env_kit_look.ts`'s gold
glow: the backdrop's at less than half the hall's own lit pieces'), so the guardian stands out
against its own hall.

**The dressed pass (2026-11-10).** The owner's paint-over concept
(`heat_env_src/concept/fv_arena_dressed.webp`: the hall's screenshot repainted richer) set the
target, "as close as possible, as good as the ice". Procedural molten veins in the rock's
shader were tried and rejected; six more Tripo models of the concept's own cliffs replaced
them (seamed basalt stacks and bluffs, a thin fall, the great fall cliff, the tiered cliff
wall, a molten shore; their molten graded a deep orange so the guardian pops). Round the hall:
- **The open region** (`HEAT_ENV_OPEN`, `env_area_clip.ts` `heatBand`): from inside the Heat the
  old mountain, the rock kit and every vein's painted rock between 54 and 150 yd of the forge
  (further on the far bearings) dissolve on the rock's camera dither, so the new pieces stand
  free; from anywhere else nothing changes. The tiers and the concept's pieces are drawn only
  from the Heat (`heatRing`).
- **The tiers and the concept's pieces** (`HEAT_ENV_TIERS`, `HEAT_ENV_CONCEPT_PIECES`): pillars,
  a molten shore, plain cliffs behind the guardian, a crown and a far ring at natural scale,
  each stack jittered by hand (never into the way in); two great falls and four cliff walls
  where the concept paints them.
- **The set** (`heat_env_set_core.ts`, `heat_env_set.ts`): a crusted magma lake round the hall
  under every tier, the great falls' flowing ribbons laid on their painted rivers (measured off
  the models, `HEAT_FALL_RIBBON`) and flowing down, a glow where each lands and round the
  cliffs' feet, smoke climbing between the tiers; all drawn only from the Heat.
- **The light**: the key low in the south-east, raking the walls a raid facing the guardian
  looks at (from the west it backlit every one of them black), a dim ember bounce from below, a
  mauve-grey haze (`SMITH_HEART_HEAT_FOG`), the painted sky graded to the concept's smoky mauve,
  the shade floor lifted: the palette measured against the concept, the molten the only bright
  warm thing in it.

**Budget.** The kit is 8.4 MB (fourteen Tripo atlases), fetched at the raid's door with the old
Heat kit, never at boot.

### 5.26 The Ring's and the Heart's painted pass, and the four-way skies

The owner's ask (2026-11-11): "do the rest of the environments", the Ring and the Heart, and
"with the last environment it's all the elements combined, so we can reuse": no new model, the
four veins' painted kits reused. Concepts and sky paintings, prompts:
`docs/design/raid/kit/heart_env_src/`. Nothing here touches `src/sim/`.

| Piece | Now | Where |
|---|---|---|
| The Ring's stone | The Ring kit's paving, curbs, stairs, parapets, dais and standing stones in the concept's pale grey-mauve, graded from the kit's own vertex paint so every slab's value, the joints and the wear survive | the kit's `ringStone` material (`ring_stone_look.ts`), `ring_kit.ts` |
| The pit's mist | Three sheets of mist drifting round the pit between the dais and the Ring's wall, each its own way, every sheet under the walks (no eye's line to the seal crosses one); the low tier two | `ring_set_core.ts` `RING_MIST`, `ring_set.ts` |
| The runes | Each vein's rune carved on the stones at its mouth (the Breath's storm bolt north, the Quench's star of ice east, the Heat's flame west, the Hammer's sun on the jambs at the Grand Stair's head), glowing low while the vein sleeps and blazing once it is lit (the seal's own memory: the runes say what the seal and the rivers already say); every tier | `ring_set_core.ts` `planRingRunes`, `ringRuneLevel` |
| The Ring's light | The key from the north-east, low (the concept's: from the North Stair's head the Grand Stair's quarry cliffs stand lit gold), a dusk-violet shade | `SMITH_HEART_RING_LIGHT` |
| The Heart's crown | Behind each landmark, out of the chasm, its element's great cliffs from its vein's own kit in two tiers (the Breath's storm spires north, the Quench's glacier east, the Hammer's quarry cliffs south, the Heat's seamed basalt and its great fall west), clear of every walk, no bluff grown past its cap; drawn only from the Heart, the mountain's heightfield opened round them from inside it | `heart_env_dress_core.ts`, `heart_env_dress.ts`, `env_area_clip.ts` `heart` |
| The Heart's sky | The four-way night: one painting of the whole sky seen straight up, its middle the zenith, a quarter over each element's quarter, all four swirling together overhead, lightning walking the storm's quarter | `heart_four_sky.ts`, `heart_sky.ts` `heartFourSky` |
| The main map's sky | Wherever no vein's own sky holds (the Ring, at the middle of the four), the same four skies as a horizon panorama, each vein's quarter over its way out, its foot pressed down behind the Ring's cliffs, all four blended into one violet overhead | `heart_sky.ts` `ringFourSky` |

**Kept.** The landmarks and their eruption (which quarter is awake is read off them), the
seal, the rivers, the portal and every walk; a vein's own sky still takes over inside it. If a
kit or a sky has not landed, that part draws as it did.

**The colour.** The owner's "less colourful": both skies at a third to a half of their
paintings' saturation (the game's grade gives some back), the Ring's darker than the Heart's.

**Budget.** The two skies are 1.1 MB and 2.3 MB of KTX2, fetched with the kits at the raid's
door, never at boot.

### 5.27 The taste pass

The owner's ask (2026-11-19): rate the raid as it stands and raise its taste, without touching a
mechanic. The measure is a fixed camera route through one raid clear (every room and every
fight, the HUD on, the same spot and angle every run), so a before and an after differ only by
the change. Nothing here touches `src/sim/`: no placement, collider, telegraph or timing moved.

#### The Breath's storm

Seen still by still beside the other rooms, the Breath was the one vein at a single pale value:
its floor, its rock and its sky all sat high and close together, so the guardian, its lightning
and every telegraph had nothing dark to stand against, where the Quench's night and the Heat's
basalt both sit a value under their guardians. This pass gives the Breath the same footing.

| Piece | Now | Where |
|---|---|---|
| The storm's air | A dark slate, neutral (never navy), the far crests sinking into the weather; the sky's horizon is the same colour | `SMITH_HEART_BREATH_FOG` |
| The storm's light | The key dimmed to an overcast's and the fill thinned, the fill's colour kept the pale neutral grey; the rim raised so a body still reads off the slate | `SMITH_HEART_BREATH_LIGHT` |
| The scoured floor | The same painting at a gain well under one: a dark storm slate under the guardian, the lightning and every telegraph; matte | `breath_env_kit.ts` `BREATH_ENV_FLOOR` |
| The sky | The painted deck hung low, its dark bellies at the horizon where a play camera looks, pressed to a thunderhead with its lit tears kept; a cold rift low on the one sun's own bearing | `SMITH_HEART_BREATH_STORM_SKY`, `heart_sky.ts` `breathSky` |

**Kept.** The painting and the kit, every placement, the lightning in the cloud and the distant
bolts, the gusts, the cloud sea, the open rim and its red edge, the one sun.

**Tried and dropped.** A stronger key over a smoother, wet slab: its sheen read as snow, which is
the Quench's.

Pinned by `tests/smith_heart_breath_air.test.ts` and `tests/smith_heart_breath_env.test.ts`.

#### The light-rivers as veins of light

On the route's stills three of the four rivers read as flat translucent bands laid on the floor
(on the Grand Stair, from above, a wide flat stripe), where the Heat's already was the Hearth's
own mark, a seam of fire burned into the stone. The other three now follow it.

| Piece | Now | Where |
|---|---|---|
| The dim ribbons (the Hammer's, the Breath's, the Quench's) | A groove cut the ribbon's width into the floor, a wash of the vein's colour across it (what the flat band was, so it is found from as far), and a thread of that colour wandering down its middle, asleep until the vein's guardian falls: nothing in it moves, its glow lies uneven along the line and never goes out, never drawn thinner than a pixel and a half; one touch each: the Hammer's ore glints in the groove, the Breath's thread is kinked and beaded like static caught in a crack, the Quench's lips are rimed | `river_vein_look.ts` `RIVER_VEIN_LOOKS`, `RIVER_VEIN_LIGHT`, `RIVER_VEIN_REST`, `riverVeinAcross` |
| The bright ribbon (all four) | Its light pooled in the channel: full across its middle half, a hotter line down its middle, streaks drawn out along the flow, its lips feathered to nothing instead of a hard edge; brighter and steadier than the band it replaces | `heart_fx_materials.ts` `heartRiverSurgeMaterial`, `RIVER_LIT_POOL`, `riverLitAcross` |

**Kept.** Every river's line, width, lift and rung (the ground band, under every telegraph),
the light's run from the arena to the seal and its surge, every tier, the vein colours (never a
threat colour), the Heat's seam.

**Dim against lit.** Which veins are lit is the raid's progress, read off these ribbons, so the
gap between the two states is pinned, not left to the eye: averaged across the ribbon the bright
twin adds more than three times the light of the dim one at its brightest (the flat bands stood
under that), and the dim thread's own crest stays under the bright ribbon's middle. The first
cut of this pass let the thread peak as bright as the lit ribbon, so the two differed mostly in
width; the review caught it.

**Asleep until the guardian falls** (the owner's call of 2026-11-20). The first cut ran pulses
along each dim thread toward its guardian and re-kinked the Breath's static several times a
second, so a vein nobody had won yet already looked alive. A dim ribbon now reads no clock at
all: its glow, its kinks, its beads and the Hammer's glints are held where they lie. Motion is
the bright twin's alone, so a river that moves is a river whose guardian has fallen. The Heat's
seam (section 5.25) is older work and keeps its own pulses.

Pinned by `tests/smith_heart_river_veins.test.ts`.

#### The main map's sky under the cliffs' line

The panorama's foot is pressed down behind the Ring's cliffs (section 5.26), which hide the
sky under about 25 degrees. Down a vein's mouth and from the Balcony the sky does show under
that line, and there the pressed mapping ran off the painting's last row: a flat brown band
where the Ring's concept has dusk cloud. Under the cliffs' line the painting's own low clouds
are now eased down to the horizon (`heart_four_sky.ts` `HEART_RING_SKY` `cliff`, `foot`, `ease`,
`ringSkyV`; `heart_sky.ts` `ringFourSky`). Over the cliffs nothing moves: the painting sits
exactly where it did, at the saturation and value the owner set. Pinned by
`tests/smith_heart_ring_heart_env.test.ts`.

## 6. Set pieces (phase 2 specs)

None of these is built in phase 1; their floors, props and anchors are. Every
hazard telegraphs through the shared ground-cue vocabulary (warning phase, then
hazard phase) and is deterministic (`Rng` only).

**Readability at every tier (binding).** The hazard decal, its warning phase and
any cast bar render identically at every graphics preset; presets may shed only
cosmetic richness (dust, sparks, snow, smoke, bloom). Tier knobs read the static
preset (`src/game/ui_effects_profile.ts`), never the FPS governor
(`docs/design/graphics-settings-fairness.md`). Vein dressing never out-glows a
telegraph, and a hazard colour is never the vein's ambient colour (the Buried Hoard
room rule, `docs/design/boss-rooms/README.md`).

### 6.1 Hammer: the collapsing gallery

- Where: the Gallery from h2 to h3 (`gallery_middle`, `gallery_lower`).
- Trigger: once per claim, when the raid passes h2 after pack h2 dies.
- Behaviour: rock overhangs (the fissure is open to the sky, the rims are not)
  shed falls in marching bands BEHIND the raid, pushing it forward like a short
  flight. A band telegraphs as a ground strip before it lands; a hit hurts and
  briefly slows, never kills from full health.
- Rule: rubble never blocks the path for good (the gate engine's corpse-run
  promise); it settles to the rims or clears after the chase.
- Low tier: dust and debris particles shed; the strip and its warning stay.

### 6.2 Breath: the wind bridge

- Where: `wind_bridge` (13 yd wide, +24 to +36). Its two `sh_wind_shelter` slabs were
  removed on 2026-11-25 (Jose's playtest: two walls in the middle of the way up); the kind
  stays in the kit for any later use.
- Behaviour: gusts arrive in a steady rhythm across the arch. A gust pushes players
  toward the windward shelters, never off the arch; a player behind a shelter is
  not pushed. Cross between gusts. Balustrade edges plus field cliffs mean nobody
  falls on the bridge (the only falls in the raid are the Storm Cornice's open rim,
  section 7.2). When it is built it rides the same kernel wind as the Cornice
  (`src/sim/wind_drift.ts`).
- Telegraph: a visible wind band sweeping in plus an audible bellows intake before
  each gust.
- Low tier: cloud and spray shed; the band and audio cue stay.

### 6.3 Quench: the singing ice

- Where: `singing_ice` (-24), where pack q3 is fought.
- Behaviour: the ice creaks under the raid and cracks spread visibly toward
  players standing close together. If too many stand bunched for too long, a crack
  telegraph resolves into a hole of freezing water that roots and chills for a few
  seconds. It is a hazard zone, never a drop into the void. Teaches spreading.
- Low tier: frost particles shed; the crack decal and its warning stay.

### 6.4 Heat: the pour

- Where: `POUR_CHANNEL` across the casting floor, fed by the wellspring (the layout's
  `sh_pour_crucible`, at (-150, 31)); the Heat light river crosses it at z 0.
- Behaviour: the wellspring brims and pours the first flame's fire down the channel on a
  fixed cycle. Cross between pours, and fight f2 and f3 without standing in the
  channel.
- Telegraph: the wellspring brims and glows and the channel's bed lights from its head
  down to the lip before the flow arrives.
- Low tier: sparks and heat haze shed; the channel's warning glow and the flow stay.
- Look (phase 2I, section 5.16; the mechanic is not built): the whole cycle plays on the
  shared clock (`heat_pour_core.ts`), in the vein's white-gold, never a threat colour.

## 7. Boss kits

All bosses are level 20 elite raid bosses at sketch numbers. Phase 1 ships one or
two readable mechanics each on the shared trash-kit engine (`MobTemplate.trashKit`,
`arcCleave`), enough to walk and pull every fight; none of its casts is in a kick
table. Phase 2 replaces every kit. Tuning follows classic-era raid practice: boss
health from a target fight length times measured raid DPS, damage anchored to the
tanks' mitigated intake and the healers' throughput, every number calibrated with
the meters harness, never shipped unmeasured.

**Pools per tier (the second Heroic pass of 2026-11-05).** The raid has no Heroic tier of its
own yet, so each boss's Heroic health rides its difficulty row (`healthMult`, applied at the
pull by `encounters/smith_heart/tier_health.ts`; Normal keeps the template pool, Mythic uses at
least Heroic's multiplier). Calibrated to a decent human raid with the bot raid
(`scripts/heart_raid.mjs`) as the yardstick: the bots deal about 65 percent of a human raid's
damage, so a human kill takes about 0.65 of the bots' time, and a bot fight on a 0.65 pool
(`/dev heart pool 0.65`, the bots' `POOL=0.65`) runs on a human raid's clock. Normal (fresh
level-20 gear) aims at 4 to 5 minutes for humans (6 to 7 for the bots), held where the bots
still kill it before the soft enrage: the Guardian 64,800, the Seam Singer 55,200, the Breath
96,000, the Quench 134,400, the Heat 92,400, the Masterless Strength 86,400 (template bases,
times the elite factor 2.3 in the world). Heroic (the previous tier's best gear) aims at 6 to 7
minutes for humans: the Hammer Council 2.0, the Breath 1.79, the Quench 2.17, the Heat 1.3, the
Masterless Strength 2.28 (Mythic the same, never less than Heroic). Both rows are the
parse-calibrated pass of 2026-11-16 below. Heroic's key mechanics kill when
ignored: Mountain's Wrath kills whoever no pillar hides (`wrathMult` 6.3 since the owner's
review of 2026-11-09, section 7.1), the Council's soft enrage waits for 8 Wraths (6 on Normal since 2026-11-16,
6 on Mythic), and the Quench's shatter lands twice as hard (`shatterMult` 2, Mythic too). Every
number and why: the pass's notes (E:/woc/entregas/raid_corazon/heroico/NOTAS.md, "Segunda
vuelta", outside the repo).

**The balance pass of 2026-11-12** (the owner-approved proposals,
E:/woc/entregas/raid_corazon/propuestas_equilibrio/PROPUESTAS.md, outside the repo; bot runs in
E:/woc/entregas/raid_corazon/noche_1112/EQUILIBRIO.md). Pools: the Quench 62,000 to 112,000
with Heroic and Mythic 2.2 to 2.0 (both fights ran about half their target), the Heat 64,000 to
77,000 with Heroic and Mythic 1.45 to 1.2 (its Heroic pool stays about where it was). Soft
enrages: the Breath's swelling storm grows 8 percent a pulse on Normal and 4 on Heroic and
Mythic (`swellGrowth`, each tier's row); the Council's comes with the 5th Wrath on Normal (was
the 4th, about 3:56) and the 6th on Mythic (was the 4th, at Heroic's health); the Heat gained
one (its Rolling Cinders fall every 20 s instead of 45 once phase 3 has run 180 s on Normal,
240 s on Heroic and Mythic: `cinderLateAfter`, `cinderLateEvery`). The Council's Stone Thrum
on Heroic and Mythic is Normal's 14 to 16 before the tier's 1.25 (was 19 to 21, 68 percent
over Normal). The Masterless Strength: Normal's Splinters 6,500 to 5,000 (Heroic's were
smaller), Normal's Overload pulse rises by 45 at a full bar (Heroic and Mythic keep 70:
`pulseRise`, each tier's row), Normal's Anvil splits 5,600 (6,600 on Heroic and Mythic: `anvilTotal`, step 2 of the proposal after the bots won 1 Normal fight in 6), and Normal's missed Anvil strikes 1,000 to 1,100 (Heroic and
Mythic keep 1,500 to 1,600: `anvilMissMin`/`anvilMissMax`). The Quench's Mythic shatter is
Heroic's x2 (it had been left at x1).

**The parse-calibrated pass of 2026-11-16** (owner-approved; the parses and the bot runs live
outside the repo, E:/woc/entregas/raid_corazon/parses_varkhul/ and
E:/woc/entregas/raid_corazon/ajuste_1116/INFORME.md). The first real parses of the previous
tier (Varkhul and the Herald, 120 kills each) put a human raid at about 1,400 damage a second on
Normal (eight players) and 1,500 on Heroic (ten), against the about 1,170 this calibration
assumed (the bots' damage over 0.65), and the raid will come in Varkhul's gear: the pools were
short. The same parses put the damage a raid takes there at about 200 a second on Normal and 220
on Heroic for Varkhul, 310 and 345 for the Herald; the bot raid took 165 to 190 on most Normal
fights here, 73 on the Quench (no pressure on its healers). So:

- Health: every boss +20 percent on Normal (the template bases above, 54,000 to 64,800 and so on)
  and +30 percent on Heroic (each `healthMult` times 1.30/1.20: the Council 1.85 to 2.0, the
  Breath 1.65 to 1.79, the Quench 2.0 to 2.17, the Heat 1.2 to 1.3, the Masterless Strength 2.1 to
  2.28), Mythic at Heroic's. The adds whose health is the tier's ride along: the Splinters
  (`addHealth`: Normal 5,000 to 6,000, Heroic 5,500 to 7,150, Mythic's 7,500 kept) and the
  isles' Sentinel and Mender (`addHealthMult`, Normal 1.2 and Heroic and Mythic 1.625; they rode
  `damageMult` before). The bots' `POOL` factor and `tier_health.ts` are untouched.
- Damage the raid takes (each tier's `damageMult`, and the boss's own swing through the new
  `swingMult`, applied at the pull by `encounters/smith_heart/tier_swing.ts`, since the template
  swing is the same on every tier): +15 percent on every Normal fight (the Heat's Normal 1.3 and
  its swing 1.5 on every tier since the team's playtest of 2026-11-25, section 7.4); the Quench's Normal twice as
  hard (her swing, Quenching Breath, Crossing Blade, Freezing Water) so its healers work (the asked
  2.5 times wiped the bot raid at 58 percent, 250 damage a second taken); on
  Heroic the Breath +25 percent, the Quench +25 percent, the Heat +15 percent (no Heroic parse:
  Normal's call), the Council and the Masterless Strength unchanged. The Breath's, the Quench's
  and the Heat's Mythic rows follow Heroic's (each is "Heroic whole"); the Council's and the final
  boss's Mythic are unchanged.
- The lethal punishments stay where they were: each row's `punishMult` (the old `damageMult`)
  carries Mountain's Wrath and its heir's, Falling Rock and its tremor, Thunder's Cradle's
  discharge, the Basalt Fist (the Heat's and the final boss's), Weight of the Anvil and its miss,
  and Shearing Blow; the Quench's Shattering Cold keeps its total through `shatterMult` (Normal
  only +15 percent, Heroic and Mythic unchanged at 2.5 times the tuning); the falls and the
  Rolling Cinder's catch kill on their own. The Overload bursts keep their per-tier numbers.
- The Council's Heroic after the bot check of the same day (the raid wiped short of half the
  Guardian on the new pools): Stone Thrum and the cursed pillar a tenth lighter on Heroic only
  (`risenPulseMin`/`Max` 14 to 16 to 12.6 to 14.4, `cursedPulseMin`/`Max` 40 to 48 to 36 to 43.2;
  Mythic keeps its rows).
- The Council's Normal soft enrage comes with the 6th Wrath (about 5:55; was the 5th, 4:55): the
  bot check wiped right at the 5th Wrath with the Guardian still near full, and the +20 percent
  pools put a decent human raid near that line.
- Every aura tooltip names the resolved Normal value too (`src/ui/*_aura_effect.ts`, Normal's
  factor no longer 1).

**The trash tier rule (owner's call of 2026-11-29: Heroic trash is harder than Normal's).** Until
then the trash spawned as authored on both tiers (the raid claims Heroic through
`SELF_TUNED_HEROIC_DUNGEON_IDS`, with no generic heroic transform). Now a Heroic claim spawns the
eight trash templates of the spawn list (the Hammer, Ring, Breath, Quench and Heat warders and the
three callers) on the raid's own Heroic step, `SELF_TUNED_HEROIC_TRASH_TUNING` in
`src/sim/content/dungeon_difficulty.ts` (applied by `src/sim/instances/difficulty.ts`); no boss
body and no fight's add is named, since those own their tier numbers (the pull's `healthMult` and
`swingMult`, the adds' own rows), so nothing is scaled twice. Health is the bosses' step, Heroic
row over Normal row; damage is the owner's decision:

- Health x1.29: the mean of the five `healthMult` ratios (the Breath 1.09, the Council 1.18, the
  Heat 1.47, the Quench 1.18, the Masterless Strength 1.525).
- Melee x1.29 (the swing cleave follows the swing) and the callers' bolts x1.29
  (`mechanicDamageMult`): the owner's decision of 2026-11-29, Heroic trash must hit harder, not
  only last longer, so the damage step equals the health step. (The bosses' own swing step reads
  lower, the mean `swingMult` ratio of the Breath, the Heat and the Quench about 1.03; the first
  cut of this rule used it and left Heroic trash barely harder hitting than Normal's.)
- The heroic move-speed floor every heroic instance uses (`heroicMoveSpeed`, 8 yd/s): Heroic
  trash cannot be kited on foot. One exemption, the owner's decision of 2026-11-29
  (`keepAuthoredSpeed`): the Hammer Vein Warder keeps its authored 4.2 yd/s on Heroic. It is
  meant to be the slow stone, and its run clip only stretches to about 5 yd/s, so 8 would slide
  its feet. Every other trash template keeps the floor.
- Level and armor stay the template's (no boss row moves either).

Measured on 2026-11-29 with the intake bench of `scripts/healing_montecarlo.ts` (the level-20
best-in-slot prot warrior, buffed, Defensive Stance, threat pinned, every pack of three in melee,
4 runs of 90 s, trash kits inert, so the callers' bolts are not in it), Normal then Heroic, after
the owner's damage step: the tank takes 41 to 44 then 53 to 57 damage a second per pack (the
Hammer and the Ring packs 41 and 44 then 53 and 57, the Breath, Quench and Heat packs 41 then
53; biggest hit 55 then 71; a warder swings 115 to 180 then 149 to 232), the pack's pool is
7,682 to 8,280 then 9,909 to 10,680, about 5.5 to 5.9 then 7.1 to 7.6 seconds of a 1,400 DPS
raid, so a Heroic pull deals the tank about 1.66 times a Normal pull's damage over its life
(1.29 squared). A caller's bolt adds about 23 a second on Heroic (18 on Normal), unmitigated,
to whoever it targets (110 to 140 every 7 s, x1.29: about 142 to 181). Still well under the
five-mans' heroic pack budget (about 250 a second average, 450 at the heaviest, on the same
bench) and within one healer's 150 to 205: a fair pull on both tiers, the Heart's trash a
route, not a check.

Pinned by `tests/smith_heart_heroic_trash.test.ts` (the health derivation from the five rows, the
decided damage step equal to it, and the Hammer Vein Warder's speed exemption included).


**The hard enrage: Forge-Fury (owner-approved, 2026-11-25).** One berserk every boss of the raid
shares on Heroic and Mythic (`encounters/smith_heart/hard_enrage.ts`, its rules and numbers
`hard_enrage_ids.ts`; each coordinator calls `stepHardEnrage` once a tick of its fight, the state
on its fight state, gone with a wipe's reset). Normal has NO hard enrage; every fight's own soft
enrage (the Council's Wraths, the Breath's swelling storm, the Heat's late cinders, the final
boss's) stays untouched on every tier.

| Boss | Heroic | Mythic |
|---|---|---|
| Hammer Council | 8:00 | 9:00 |
| Guardian of the Breath | 9:00 | 10:00 |
| Guardian of the Heat | 8:00 | 9:00 |
| Guardian of the Quench | 8:00 | 9:00 |
| Masterless Strength | 10:00 | 11:00 |

- The clock runs from the pull through every tick of the fight, its scripted downtime included
  (the Heat's overflows, the Breath's isles, the final boss's intermissions and Mythic's hidden
  phase are part of every kill's length, and the timers were set with them in).
- 30 s before: Gathering Forge-Fury on the boss (both Council members), its countdown on the
  boss frame, and one line to everyone in the fight ("Forge-Fury gathers. In 30 seconds it will
  burn the raid away."). No banner (the owner's rule of few banners).
- At the timer: Forge-Fury on the boss (held while the fight lasts) and the line "Forge-Fury is
  unleashed!"; every second it burns everyone in the fight, 40 percent of their maximum health,
  then 80, and the third burn kills them whatever shields them (a game master excepted). The
  raid is down within about 3 s whatever its health.
- Fair: the fury never lands while the boss itself cannot be harmed (`damageImmune`: the Heat
  sunk in an overflow, the Breath's Gale Cocoon, the Quench's Flurry, the final boss's shield, its
  kneel); a timer that runs out then waits for the first tick the raid can strike it again, and
  the fury lands at once. Deterministic: no pick and no rng. Tooltips: `src/ui/hard_enrage_aura_effect.ts`.
  Pinned by `tests/smith_heart_hard_enrage.test.ts`.

**The tank buster alert (the team's feedback of 2026-11-25: "show tank busters on screen, not
only as a debuff").** Each boss's heavy hit on its tank lays one quiet marker on that tank as it
begins (`encounters/smith_heart/tank_buster.ts`, the table `tank_buster_ids.ts`): Hammer's
Weight's bar, Bellows Blow's and Thunder Lash's bars, Tempering Strike told with the Quench's
wind-up (`strikeWindup`, 1 s), Elemental Strike told 1.5 s out (`ELEMENT_TUNING.strikeLead`) and a
Splinter's Shearing Blow bar, and the Guardian of the Heat's Wellspring Brand told
`HEAT_DIFFICULTY` `brand.lead` out (2 s; 1.5 s on Mythic). Only the tank carrying it sees the hit's name and its countdown on
one compact line with a thin bar under it (the owner's call of 2026-11-27: no banner in the
screen's middle), seated in the tank corner just above the tank swap chip beside the boss's
frame (beside the swap chip on touch), pulsing once as it lands and once in its last second, on every graphics preset and whatever the hints setting
(the tank swap alert's family, `src/ui/hud/dungeon/tank_swap_alert_view.ts`), with the anvil
struck in their ear (`HEART_TANK_BUSTER_SOUND`); the aura strips never show the marker. Pinned
by `tests/smith_heart_tank_buster.test.ts`.

### 7.1 The Hammer Council (always first)

The Quarry's first boss is two stone beings that share the Hammer's strength: the
**Guardian of the Hammer** (`heart_hammer_guardian`, id frozen: the melee tank boss) and the
**Seam Singer** (`heart_seam_singer`: the caster), standing round the Quarry's middle among
its five columns. Designed with the owner (2026-10-25) as three members and reworked to two
from the team's feedback (2026-11-03: "two melee bosses is redundant"): the prototype's
Slabwright (`heart_slabwright`) left the encounter with its Stone Prison, its mythic
Shouldered Stone and its Walking Slab soul; its pillars and its rock went to the Seam
Singer. Every number below is a SKETCH, unmeasured, to be calibrated with the meters
harness.

| Piece | Rule | Where |
|---|---|---|
| One pull | The two are one authored pack (`SMITH_HEART_COUNCIL_PACK`): pulling one pulls both; a member whose foe fell is put back on the fight with its sibling's hate while the other fights | `council.ts` (`keepTogether`) |
| The entrance | The owner's ask of 2026-11-10 ("The quarry wakes", "AAA, powerful VFX"). Until the raid first comes down into the Quarry both members sleep (the Guardian in its spur of rock, the Singer in her crystal): held by the encounter (`encounterHeld`), not hostile, nothing harms them. The first living player within `COUNCIL_INTRO.reach` (58 yd) of the Quarry's middle and `band` (16 yd) of its floor (the Gallery's last flight and the Pit Mouth) wakes it: a scene of `COUNCIL_INTRO.seconds` (14 s) in which BOTH stay untargetable and unpullable (a raider at either one's side pulls nothing), the council's own recorded pull lines said on their beats (the Guardian's at `guardianSpeakAt` as it tears out, the Singer's at `singerSpeakAt` as her crystal shatters; no new voice), then both are handed back and the ordinary aggro takes them. No camera, no control is taken. It plays once per council (a wipe sends them home awake); a fight begun before it woke spends it, as does a dev pull or a forced mechanic; `/dev heart council intro` replays it. The scene's clock rides one aura on each member (`COUNCIL_AURAS.intro`, the shared `Dormant` name), so a late joiner starts where it is and one who joins after sees them standing. The pull's two lines stay quiet within `pullQuiet` s of the entrance (it has just said them); every later pull says them | `council_intro.ts`, `council_intro_plan.ts` |
| One wipe | The fight ends when no living member fights: a fallen member stands up whole at its place (`Entity.regrown`: no reward twice), the five columns stand whole again, the risen and cursed pillars, marks, rubble, Weight and stacks go | `council.ts` (`resetCouncil`), `council_pillars.ts` (`restorePillars`) |
| One kill | Complete only when both are dead: the Slab (`the_slab` waits on `SMITH_HEART_COUNCIL`), the heart seal's Hammer vein (`smithHeartVeinWon`), the death checkpoints and every credit wait on both; the risen pillars sink back into the floor and the carved columns stand in their sockets again | `content/smith_heart.ts`, `seal.ts`, `council_pillars.ts` (`settlePillars`) |
| Pillars | The five carved columns (claim objects at `QUARRY_PILLAR_SPOTS`) plus the risen ones, at most 7 standing (the cursed pillar is outside the cap). A carved column has 2 integrity and a risen pillar 1 (`councilPillarFull`), in its template id; each stands as a round combat wall (`COMBAT_WALL_SHAPES`) that blocks bodies and the Wrath's sight line, offline and online. Cracked to 0 by the rock it falls: rubble lies 8 s and bites 90 to 110 a second. A pillar the Wrath or the Rush takes whole leaves rubble that only looks the part | `council_pillars.ts` |
| Energy | 0 to 100, full in 55 s; the holder's energy bar is its resource; after the 6th Wrath on Normal (the 5th until the pass of 2026-11-16; the 8th on Heroic, the 6th on Mythic: each tier's `enrageAfterWraths`) it fills 2.5 times faster (the soft enrage) | `council_wrath.ts` |
| Mountain's Wrath | At 100 (cast id kept, `heart_mountains_wrath`): a 4 s bar, then 440 to 520 to everyone on the council's floor (ARENA-WIDE since the team's playtest of 2026-11-25: every player within `COUNCIL_ARENA_R`, 52 yd of the Quarry's middle, wherever the caster stands; it was 45 yd from the caster, so a raider on the far rim stood outside it: a pillar's shelter is the only escape) who stands in no pillar's shadow from the caster (since Jose's call of 2026-11-25, in place of the fixed ring round each pillar of 2026-11-17: `inCouncilShelter`, the space BEHIND a pillar on the line from the caster, from its far face `shelterLength` 9 yd on, its half width the pillar's radius plus `shelterWiden` 1.2, so several stand side by side; its sides and the caster's side are open, two shadows that overlap count a player at both; the caster is planted through its bar and the client draws each shadow on the floor from it) (Heroic and Mythic: 3,465 to 4,095, `wrathMult` 6.3; see "The lethal Wrath" below), and then EVERY pillar in the Quarry shatters, carved columns and risen alike (a mythic soul pillar alone stands). The columns teach the first Wrath; it takes them for the rest of the pull (the columns crumble in the world: from now on only pillars raised by Wake the Stone can shield the raid from Mountain's Wrath; no banner says so, by the owner's rule of 2026-11-03). Each landing brings the next Wake due 6 s later (`wakeAfterWrath`) | `council_wrath.ts` (`landWrath`) |
| Narrow Shelter (Normal 5, Heroic 4, Mythic 3) | One pillar shields only so many players from the Wrath; with more behind it each of them takes a share of the blast (each tier's `crowdShare`: half on Normal, a fifth on Heroic and Mythic, 693 to 819, about 50 to 60 percent of a Heroic-geared cloth body: it hurts, it never wipes on its own). A risen pillar's shadow (2.2 yd round) fits five side by side a stride behind it (pinned per tier). The caster wears the limit through its bar (`heart_narrow_shelter`, `value2`) | `council_wrath.ts`, `council_limit_fx.ts` |
| Hammer's Weight | The Guardian's: every 18 s (first at 10) a 1.5 s bar at the tank, then 8 times a swing through armor (2.2 until the tank-damage pass of 2026-11-25) and one more stack of Hammer's Weight, with no limit (45 s after the last Weight: longer than its real cadence, about 26 to 42 s apart, so the stacks build on the tank that keeps her and fall off the one that swapped out). Each stack makes the Guardian's own auto-attacks land `weightStep` harder on that tank (the tank-swap stacks below); the Weight itself never rides them. Swap at `weightSwap` stacks: Normal 3 (+120 percent a stack), Heroic and Mythic 2 (+200 percent a stack). Until 2026-11-28 it was one +100 percent physical-damage-taken debuff, swap after every Weight | `council_wrath.ts`, `swing_stack.ts` |
| Hammerfall | Kept: the Guardian's frontal arc (110 degrees, 9 yd, 0.7 of a swing, every third swing) | template `arcCleave` |
| Mountain's Rush and the cursed pillar | The Guardian's charge. Every 24 s (first at 16) a 5 s bar (`rushCast`, every tier; 3 s until the owner's playtest of 2026-11-12) at one player who is no council member's tank (only tanks on the floor: no Rush); the player wears the mark and the lane is drawn from the Guardian. With the mark he raises ONE cursed pillar (if none stands) on a 15 yd ring round the middle. While it stands it pulses on the whole raid every 2 s: 7 to 9 on normal (a reminder; 14 to 18 until the bot raid of 2026-11-04 measured it as a quarter of the healing when the Rush can not reach it), 36 to 43 on heroic (40 to 48 until the pass of 2026-11-16) and 48 to 56 on mythic before the tier's damage. It shelters nobody from a Wrath (its wall still blocks the sight line), the rock and Resonance never touch it, and only the Rush or a Wrath breaks it. When the bar lands the line is fixed at where the marked player stands; the Guardian plants for a 0.8 s wind-up (`rushWindup`, the `heart_mountains_rush_windup` cue: dust and cracks at his feet, the locked lane still lit) and then charges down it at a heavy run (22 yd a second, `rushSpeed`) and stops at the FIRST pillar on the line: the cursed pillar shatters, the Guardian is stunned 5 s and takes 50 percent more damage for 12 s; a sheltering pillar is taken whole instead and the curse keeps pulsing; a soul pillar stops it and stands. Anyone its body runs through on the way (each once, as it passes) takes 480 to 560 and a 10 yd throw, so a player can still step out of the lane during the wind-up and the run; with no pillar on the line that is the marked player if they stayed on it, and the cursed pillar stays. Mythic only: a miss sets the Quarry collapsing (every 2 s a raid-wide blow of 30 to 36 per stack, one more stack each time, up to 10) until the cursed pillar breaks. The Rush dies with the Guardian, and so does his cursed pillar | `council_rush.ts` |
| Wake the Stone | The Seam Singer's, and KICKABLE (nature, in `COUNCIL_KICK_SCHOOLS`): every 30 s (first at 20, and 6 s after each Wrath lands) a 2.5 s bar, then 2 players (3 on heroic and mythic, never more than the cap allows; never a tank while anyone else stands) wear a circle for 5 s; a fresh pillar bursts out where each STANDS (nudged to the nearest clear spot), 120 to 150 and a throw to everyone within 3 yd. A kick raises NOTHING, and every risen pillar left standing rings Stone Thrum on the whole raid (below), so the kick is a CHOICE since the review of 2026-11-09: let through the one Wake the next Wrath needs (Normal 2 pillars of 5, 10 places; Heroic 3 of 4, 12) and kick the rest. Her kick's silence and lockout hold the Wake too | `council_stone.ts`, `council_pillars.ts` (`raisePillar`) |
| Stone Thrum (the review of 2026-11-09) | Every pillar Wake the Stone raised (hers, or the Guardian's after her) that still stands rings on the WHOLE raid every 2 s, per pillar: 14 to 16 on every tier, then the tier's 1.25 on Heroic and Mythic (17.5 to 20; 19 to 21 before the factor until the balance pass of 2026-11-12). One hit a player a ring (the pillars summed), its clock a second off Restless Stone's. The five carved columns never ring, the cursed pillar keeps its own pulse, and a soul pillar that was a risen one keeps ringing (the soul adds its behaviour, it takes nothing away). A soft ochre ripple rolls off each ringing pillar on every graphics tier (`council_thrum_fx.ts`, its look `council_thrum_core.ts`); the name is `t()`-matched (`mechanic.heartStoneThrum`) | `council_risen_pulse.ts` |
| The Wrath guard | Normal only (`floorAvoidsWrath`): Wake the Stone and the Rush are not due while what they put on the floor would still run when the Wrath's bar begins (their floor time plus 2 s, `wrathGuardPad`), nor while that bar runs: they wait for it to land. Heroic and mythic let them overlap | `council_floor.ts` (`clearOfWrath`) |
| The cover guard (every tier, the team's playtest of 2026-11-25: "after the melee boss died, the giant AoE once in a while came with no pillars") | Every Wrath after the first is owed a Wake: a full Wrath does not begin until a Wake bar has landed (or been kicked) and its marks have risen into pillars, and with NO shelter pillar standing (the rock or the Rush took them) it waits for one more Wake. While it waits the Wake is due at once, past its own clock and Normal's Wrath guard (the floor gap still spaces it). A kicked Wake is the raid's choice and is never replaced. The wait is bounded (`coverHoldMax`, 20 s) and never applies when nobody holds the pillars (the soul still in flight). The first Wrath owes nothing (the carved columns) | `council_cover.ts`, `council_floor.ts` |
| The rock guard | Every tier: Falling Rock is not due while its soak (its bar plus the 5 s mark, `rockSeconds`, plus the same pad) would land inside the Wrath's bar, nor while that bar runs, counting the 3 s a fallen Guardian's soul takes to hand the Singer his energy: it waits for the Wrath to land. The bar is when the raid stands at its cover, so a soak there either breaks the cover or leaves its soakers in the open (the live playtest of 2026-11-24) | `council_floor.ts` (`clearOfWrath(..., true)`, `rockSeconds`) |
| Falling Rock | The Seam Singer's: every 25 s (first at 9) a 1.2 s bar, then one player wears the soak for 5 s; 1,350 split between everyone within 6 yd (fewer than 3 under it: each takes half as much again and the whole raid takes 140 to 170, the Rockfall Tremor); every pillar within 6 yd of its face loses a piece (never the cursed one). Its mark carries the soakers it needs (`value3`, `rockMinSoakers`): the client's soak tell draws that many pips round the rim and lights one for every player inside. Three, checked on 2026-11-25 (the team asked whether it needs only about three): in a raid of ten, two tanks and two or three healers have their own jobs, so three soakers is the most the raid spares without breaking the tanks' or the Resonance carriers' positions; three under it take 450 each on Normal (about 35 percent of a cloth pool, the must-avoid band), two take 1,013 and the tremor (near death), four take 338. So three is the intended number and stays | `council_stone.ts` |
| Seam Bolt | Every 8 s: a 2 s kickable bar at a random player in sight, 300 to 340 nature; it lands only on a player still in sight | `council_song.ts` |
| Song of the Seam | A 3 s kickable bar: sung out, Resonance on 3 players; kicked, on 1. Normal: it starts 1 s after a Wrath lands, so its Resonance is over long before the next Wrath. Heroic: its own clock (first at 20, every 24), so the two may overlap | `council_song.ts` |
| Resonance | A SPREAD (the rock's opposite): 6 s, a 7 yd ring round the player; every second it rings for 150 to 180 nature on every ally inside the ring (never its carrier), so the marked step away from the group until it ends. It never touches a pillar. On heroic and mythic it may overlap a Wrath: a carrier then needs a pillar's shadow away from the others (still counted in its capacity) | `council_song.ts` |
| No proximity ward (Jose's playtest of 2026-11-19) | Bond of the Stone (80 percent less damage while the two stood within 20 yd, plus a growing raid pulse) is REMOVED: with Grieving Fury the goal is to bring the two down together, and the ward pushed the raid to part them instead. The members take full damage wherever they stand | (removed) |
| Floor gap | The floor mechanics (the Wrath and its sight field, the Echo of Wrath, Wake the Stone, Mountain's Rush, Falling Rock) never start within 4 s of each other (`floorGap`). Due together they go in a fixed order (the Wrath, the Echo, the Wake, the Rush, the rock: the cover before the Rush that spends it), one per gap, and each still fires. The seconds a mechanic waited come off its next interval (never below one gap); a held Wrath lands with the waited seconds' worth of energy. Seam Bolt, the song and Hammer's Weight paint no floor and keep their clocks. The `/dev heart council wrath`, `wake`, `rush` and `rock` triggers fire at once, past the gap, and stamp it | `council_floor_gap.ts` (pure), `council_floor.ts` |
| Grieving Fury (the owner's option B of 2026-11-18) | The team's feedback of 2026-11-17: "with separate bars the strat is just kill one ASAP then cruise with the second". Now when one falls its soul streams to the survivor (`COUNCIL_CUES.inherit`) and lands `furyArrive` (3 s) later (`furyWake`, the survivor's "the stone remembers" line). As it lands the survivor heals a share of its maximum health ALL AT ONCE (Jose's playtest of 2026-11-19: one big heal the raid sees, a `furyHeal` flash and a floating number), deals more damage (Memory of Stone, a `buff_dmg_done`), swings, casts and runs every clock and the Wrath's fill faster (the Grieving Fury aura, a `buff_haste` the client lights in the fallen one's colour: value2), and takes up the fallen one's kit at FULL strength (`jobHolder`): the Guardian fallen, the Singer casts his very Mountain's Wrath on the energy he left (and on Heroic and Mythic his Hammer's Weight); the Singer fallen, the Guardian casts her kickable Wake the Stone and her Song of the Seam with its Resonance (and on Heroic and Mythic her Seam Bolt). Mountain's Rush never passes on; the rock only on Mythic. Per tier (`COUNCIL_DIFFICULTY`): Normal heals 10 percent, +20 percent damage, 15 percent faster, the signature only; Heroic 25 percent, +35 percent, 30 percent faster, a second job; Mythic 30 percent, +40 percent, 30 percent faster. A second kill inside the soul's flight costs the raid nothing and one after it the whole heal, so the fight asks for the two to fall together. The fury lasts to the fight's end; a wipe lifts it. In the world, no banner: the soul's stream in the fallen one's colour, then a white-hot flash, shock rings and a burst of embers, the survivor swelling to 1.15 times its size with a heartbeat throb, a column of flame-light round it, a cracked burning sigil under it, torn stone shards orbiting it (`council_fury_fx.ts`) | `council_fury.ts`, `council_scope.ts` (`jobHolder`, `councilHaste`), `council_fury_fx.ts` |
| Heroic | All the above, plus the Wake and the Rush free to overlap the Wrath, Resonance on its own clock, Wake the Stone marking 3, every standing pillar pulsing 60 to 75 nature on whoever stands within 3 yd of its face every 2 s (Restless Stone), the cursed pillar's heavier pulse, and every council number 25 percent higher. The raid has no heroic tier yet (`HEROIC_DUNGEON_IDS`), so a dev run switches it on (`/dev heart council heroic`) | `council_ids.ts` (`COUNCIL_DIFFICULTY`) |
| The readability pass (the team's playtest of 2026-11-25) | The rock and the Wake had read and sounded alike, and the rock's soak was not understood the first time. Now: a shared SOAK / AVOID tell lies over every council circle (`render/floor_telegraph/floor_tell.ts`, the standard other bosses adopt): Falling Rock's gold disc runs chevrons and rings INWARD with a pip round its rim for each of the three soakers it needs, lit one per player inside; Wake the Stone's violet circle and Resonance's ring run them OUTWARD (keep out), the rim throbbing. The rock's mark sounds the raid's gather call (the Anvil's warning, `heart_final_anvil_warn`, heard by everyone round it) instead of the stone sting; the Wake's bar grinds stone up out of the floor (`heart_council_slab_grind`). Mountain's Wrath draws its own arena-wide floor (a faint lethal tint over the whole pit swept out with the bar, a crisp rim; the trash engine's 45 yd sight field with its line-of-sight wedges is off: `ownFloor`), its shelter rings drawn strong from the bar's first moment over it. The Rush's arrow is about two thirds its old size and a little see-through. Grieving Fury's floor (its burn and sigil) is pulled in and dims while any council warning lies on the floor. Every pull opens with the members' war cry (`COUNCIL_CUES.pull`: the Guardian's fists into the floor, a shockwave and dust; the Singer's note; quiet straight after the entrance), a look only. Every piece on every tier | `render/floor_telegraph/floor_tell*.ts`, `render/smith_heart_fx/council_wrath_field*.ts`, `council_pull_fx*.ts`, `game/smith_heart_council_audio_core.ts` |
| No on-screen markers | The team's feedback of 2026-11-17 ("Too many abilities have on-screen markers, remove the UI for all of these"): the council paints nothing on the HUD of its own. The personal alert over the action bar (Falling Rock, Wake the Stone, Hammer's Weight, Resonance) and the Rush's big red call in the screen's upper middle are gone, on every tier and whatever the hints setting; it never called a raid warning banner. Every mark reads in the world alone: the Rush's lane on the floor and the red arrow floating over the marked player (a world billboard the whole raid sees), the rock's gold soak with its boulder hanging overhead and its beacon, the Wake's circle with the ghost pillar growing in it, Resonance's notched ring and the shimmer on the body, the Weight's ring at the tank's feet and the stone over its head, the Wrath's shadows behind the pillars. What stays besides the world: the standard UI every fight has (the casters' bars, the debuff icons with their tooltips), the members' yells in chat and over their heads, and the sounds (the Rush's war horn only in the marked player's own ear). Nothing was both invisible in the world and lethal, so nothing was kept for the affected player only | `src/ui/hud/dungeon/dungeon_prompts.ts` (no council member), pinned by `tests/smith_heart_council_ui.test.ts` and `tests/dungeon_prompt_policy.test.ts` |
| Mythic | A prototype behind a dev switch until the game has a mythic tier: one more `COUNCIL_DIFFICULTY` row (see "Mythic" below) | `council_ids.ts`, `council_soul.ts` |

#### The tank-swap stacks (the owner's brief of 2026-11-28)

Each guardian's tank-buster lays one more stack of its swap debuff on the tank,
with **no limit**: Hammer's Weight (the Hammer Council), Wind-Battered and
Thunder-Laden (the Guardian of the Breath) and Rime-Tempered (the Guardian of
the Quench). Every stack makes **that guardian's own auto-attacks** land the
tier's step harder on the carrier (aura kind `swing_vuln`,
`src/sim/combat/swing_vuln.ts`, read in `damage.ts` for a physical hit with no
ability label from the aura's `sourceId`; `swing_stack.ts` lays it). Nothing
else rides it: the tank-busters themselves, the raid's mechanics, other
attackers and magic keep their plain size. So a tank part-way up the stacks
takes the next tank-buster at its known size and lives; past the swap count
the swings alone outrun a healer, and a tank that stays dies to the regular
attack pattern. The stacks fall off a tank that swapped out (each debuff's own
clock), so two tanks are needed. Heroic and Mythic swap at fewer stacks with a
steeper step: the tier's swing raise alone does not do it (Heroic's swing is
the same as Normal's on the Quench and lower on the Council), so each row sets
both. Each fight keeps its own aura's other jobs on `value2` (the Breath's
next throw, the Leaping Bolt draw, the Quench's cold a stack) and the tier's
swap count on `value3` (the HUD's tank swap alert, `tank_swap_ids.ts`).

| Debuff | Normal: a stack, swap at | Heroic and Mythic: a stack, swap at |
|---|---|---|
| Hammer's Weight | +120 percent, 3 | +200 percent, 2 |
| Wind-Battered, Thunder-Laden | +60 percent, 4 | +100 percent, 3 |
| Rime-Tempered | +50 percent, 4 | +80 percent, 3 |

Calibrated by a Monte Carlo of two Protection paladins in a Heroic Crucible
player's gear (about 2,700 health) against the real guardian swing (the sim's
own swing, hit table, armor and block), the real tank-busters and stacks, the
raid's other mechanics on the tank from the dev parses of 2026-11-25, and a
modelled healer: swapping on time the tank holding the boss takes about the
Normal Crucible's main tank plus a tenth; one tank-buster late is a hard
recovery; never swapping dies inside about two minutes.

**The pillar supply (pinned by simulation, `tests/smith_heart_council_rush.test.ts`).** A
Wrath cycle is about 59 s (55 s of fill and the 4 s bar). Each cycle gets a Wake 6 s after
the Wrath lands and a second on its own 30 s clock, both clear of the next Wrath on normal:
four risen pillars on normal (four times five is twenty places), six on heroic and mythic
(twenty-four and eighteen). A raid that makes no mistakes always has room for ten at every
Wrath. One kicked Wake: normal still shelters ten (two pillars of five), heroic is tight
(three of four, twelve), mythic leaves someone out (three of three, nine). The Rush spends
pillars only when it is aimed badly, and the rock only when the soak stands by cover. After
the soft enrage (the 5th Wrath on Normal) the cycle is about 26 s and only the after-Wrath Wake fits:
the enrage is meant to end the fight. Since the review of 2026-11-09 every risen pillar left standing
rings Stone Thrum on the raid, so the clean play is the minimum: before the first Wrath the
carved columns shelter everyone and every Wake can be kicked; after each Wrath let the first
Wake through (Normal two pillars, ten places; Heroic three, twelve) and kick the one on its
own clock.

**The lethal Wrath (the owner's review of 2026-11-09).** On Heroic and Mythic an unhidden
Wrath kills cloth, leather, mail and a tank without a defensive; a tank under a strong
defensive (40 to 50 percent) lives on a sliver; an immunity (Cold Coffin's stasis, a damage
immunity) takes none of it, the damage pipeline's own rule, as for every other must-avoid hit.
Tuned on the bot raid's Heroic gear (`/dev bis`, measured headless): fire mage 1,335, combat
rogue 1,570, protection warrior 2,732 and paladin 2,658 (Power Word: Fortitude about 3 percent
more). `wrathMult` 6.3 on 1.25: 3,465 to 4,095. The lowest roll in Defensive Stance (10
percent less) is 3,119, past a fortified 2,800 tank; the highest under a 40 percent ward in
stance with Memory of Stone (+15 percent) is 2,543, about 91 percent of it; under Raised
Guard's 50 percent physical cut 1,843 (66 percent). Mythic shares the factor (it was weaker
than Heroic before; Narrow Shelter at 3 is its extra edge). Pinned by
`tests/smith_heart_council_wrath_lethal.test.ts`; Stone Thrum by
`tests/smith_heart_council_thrum.test.ts`.

**Health (sketch, unmeasured).** Planning raid DPS about 600 (ten players at level 20;
Varkhul's measured adds DPS was a median of 696 on heroic), a 4.5 minute fight at about 85
percent uptime: about 137,000 after the elite factor, split by role: the Guardian 32,000
base (73,600), the Seam Singer 27,500 (63,250). The Slabwright's 19,500 went to the two in
proportion, so the fight's length is unchanged. Measured (the bot raid of 2026-11-04,
`scripts/heart_raid.mjs`): ten kit-geared bots dealt about 300 a second, so the pull ran past
the soft enrage; cut 15 percent to the Guardian 27,200 and the Seam Singer 23,400. The
second Heroic pass (2026-11-05, real class kits) raised them to 54,000 and 46,000 (see the
pools per tier above): together about 230,000 after the elite factor (x2.3) on Normal.

**Damage (sketch, unmeasured).** Anchored to the level-20 cloth reference (about 1,135 to
1,345 health, `docs/design/class-health-table-2026-09-11.md`) and the dungeon rework's
bands (a must-avoid hit 35 to 45 percent, a raid pulse 8 to 15): the Wrath about 40 percent
of a cloth pool, the Rush's blow about 42 percent (a must-avoid), a full soak's share about
35 percent with 3 under it, a Resonance ring about 14 percent a second (step out), the
cursed pillar's normal pulse about 1.5 percent (a reminder) and its heroic one about 4.

Kill timing is the strategy since Grieving Fury (2026-11-18): bring both low together and
finish them within the soul's 3 s flight, or the survivor heals, hastens and fights with
both kits. Killed apart, the Guardian first leaves the Singer casting his full Wrath on top
of her own kit (the Rush gone; on Heroic his Weight too, so the tanks still swap); the Singer
first leaves the Guardian his own pressure plus her Wake, her song and on Heroic her bolt
(kicks still matter, on him now). Both orders run to the finish on every tier (pinned in
`tests/smith_heart_council_fury.test.ts`). `/dev heart council hp both <pct>` sets both
members' health to rehearse the together kill.

Role jobs: tanks swap on Hammer's Weight and hold the two where the raid can bring them
down together (Grieving Fury); on Heroic
and Mythic a tank caught in the open by the Wrath (the Singer's keeper) braces a strong
defensive (40 to 50 percent) or dies; healers recover after each Wrath, soak, Rush, the cursed
pillar's pulse and Stone Thrum; damage dealers kick the Song and the bolt, and the Wake by
choice (let through the one the next Wrath needs, kick the rest; before the first Wrath the
carved columns are the cover), put the Wake marks where cover is needed, gather
three for the rock away from cover; a Rush mark leads the charge through the cursed pillar;
Resonance carriers step out of the group.

IP check (2026-10-25, exact phrase plus coined token on the major game wikis): Seam
Singer, Hammer Council, Hammer's Weight, Wake the Stone, Seam Bolt, Song of the Seam,
Memory of Stone, Rockfall Tremor, Crumbled Stone and Restless Stone returned no game use
(CLEAR); Falling Rock (already shipped by the Buried Hoards) and Resonance are generic
English. IP check (2026-11-03, the two-boss rework): Mountain's Rush and Bond of the Stone
returned no game use on the major wikis (warcraft.wiki.gg, Wowhead, the Fandom wikis; the
nearest were Hearthstone's Rush keyword and the Pokemon Sand Rush ability, different
phrases) (CLEAR); Cursed Pillar, Shattered Charge and Quarry Collapse are generic English.
IP check (2026-11-19): Dust Devil is the real-world English name of the weather (generic, CLEAR).
IP check (2026-11-09, the review): Stone Thrum returned no game use on the major wikis (the
nearest were Magic: The Gathering's Thrumming Stone card and ESO's Stonethorn, different
phrases) (CLEAR). IP check (2026-11-18, Grieving Fury): "Grieving Fury" returned no game use
on Wowhead or the Warcraft wiki (the nearest were Echoing Fury and Grievous Whirl, different
phrases); it is generic English (CLEAR).

#### Mythic: Soul in the Stone (prototype, behind a dev switch until the game has a mythic tier)

Designed with the owner (2026-10-26), kept through the two-boss rework with two souls (the
Slabwright's Walking Slab left with it). The game has no mythic tier, so the council's own
difficulty gained a `'mythic'` row reached only through `/dev heart council mythic on`
(dev-gated like `heroic`; turning one on turns the other off). Every number here is a
SKETCH, unmeasured.

| Piece | Rule | Where |
|---|---|---|
| Heroic and more | Everything heroic has: the overlaps, Wake the Stone marking 3, the pillars' pulse, every number 25 percent higher, Narrow Shelter at 3 | `COUNCIL_DIFFICULTY.mythic` |
| Stronger fury | Grieving Fury at its hardest: 30 percent healed, +40 percent damage (pinned at least Heroic's) | `COUNCIL_DIFFICULTY.mythic` |
| The rock never stops | With the Singer fallen the Guardian keeps casting Falling Rock on its timer (`rockOutlivesSinger`, `rockCaster`): the rock is the only thing that breaks a soul pillar, so a living member always supplies it (pinned for both kill orders) | `council_stone.ts` |
| The Quarry collapses | A Rush that hits no pillar while the cursed pillar stands sets the Quarry collapsing (`missCollapse`, the Rush row above) until the cursed pillar breaks | `council_rush.ts` |
| Soul in the Stone | When a member falls (the first of the two: the second fall ends the fight), its soul flows into the most intact standing pillar (highest integrity; on a tie the nearest to the body, then the lower id; never the cursed pillar; `soulHost`). With no pillar standing, a fresh one rises where the body lies. It counts toward the cap of 7 but is never refused | `council_soul.ts` (`takeSoul`) |
| The soul pillar | Its template id carries the soul, the pillar's kind and its 3 soul pips (`councilSoulTemplate`). Immune to every normal blow (`crackPillar` refuses it) and the Wrath leaves it standing when every other pillar shatters. It shields nobody from Mountain's Wrath or the Echo (its wall still stands) | `council_soul.ts`, `council_wrath.ts` |
| Its pips | Only a Falling Rock landing within 6 yd of its face strikes one off (Resonance is a spread now and never touches a pillar) | `council_stone.ts` (`strikeSoulPip`) |
| At 0 pips | It bursts (its soul dissipates, the usual collapse and rubble) and its behaviour stops. No reward: the survivor keeps its Grieving Fury and its inheritance | `council_soul.ts` |
| The end and the wipe | The last fall crumbles every soul pillar with the council. A wipe stands the five columns whole again and the risen ones go | `council_soul.ts` (`crumbleSouls`), `council_pillars.ts` (`restorePillars`) |
| Guardian's soul: Echo of Wrath | Every 20 s (first 12 s after the soul takes the stone) the pillar's own 3 s bar (`heart_echo_of_wrath`, never kicked), then 60 percent of a Wrath's roll on every player within 45 yd with no other (soulless, uncursed) pillar between them and it; each pillar that shields someone loses a piece | `council_soul.ts` (`landEcho`) |
| Singer's soul: the Endless Song | A raid-wide pulse every 3 s (first 3 s after), 45 to 55 nature, each pulse 12 percent of the first louder, capped at 4 times it (`endlessSongMult`). The pulse count is a stack of an aura on the pillar and the clock to the next pulse is the pillar's own bar (`heart_endless_song`) | `council_soul.ts` |

Switched mid-fight (the dev lines), mythic applies whole (`council_soul.ts`
`syncSoulsToTier`): off mythic every soul leaves its pillar, which stands plain, whole and
quiet where it was; onto it the member already fallen takes its soul, and a soul whose
pillar burst is never taken again. `/dev heart council soul guardian|singer` puts a living
member's soul in a pillar too (two souls at once, for a test).

The cover's fairness (polish pass): the line of sight is not widened. The Wrath's cover is the
pillar's wall (radius 2.6 for a column, 2.2 for a risen pillar); the Echo's (`pillarBetween`)
is the wall plus a 0.35 breath.

Deterministic: every pick is ordered (integrity, distance, id); the only rng draws are the
damage rolls, in claim-player order, and only on mythic (no soul pillar ever stands on
normal or heroic, so their draw order is untouched).

IP check (2026-10-26, exact phrase plus coined token on the major game wikis): Soul in the
Stone, Echo of Wrath and Endless Song returned no game use (CLEAR; the nearest were a Hytale
"SoulStone" mod, Hearthstone's Echo keyword, Final Fantasy's Nameless Song, all different).

### 7.2 Guardian of the Breath

**The chasm and the Wind Bridge (the owner's playtest of 2026-11-25, "no safe zones").**
Where it and anything below disagree, this block wins.

- **No safe zone.** A raid could stand against the climb's head, the one walled stretch of the
  Cornice's rim, and never be blown off. The Cornice's west side is now carved back
  (`smith_heart_layout.ts` `CORNICE_WEST_CUT`, 8 yd at the west, easing out over 36 degrees
  either side) and the climb ends on its own landing (`CORNICE_LANDING`, Captain Thessaly at its
  east edge, `breath_geometry.ts` `THESSALY_POST`), a chasm of 14 yd and more short of the rim:
  the WHOLE rim of the Cornice is an open lip (`CORNICE_OPEN_RIM`, no walled bearings; Pressed
  to the Rim never fires), and the fight's floor is the Cornice alone (`inBreathArena`; a target
  on the climb or the landing leaves the threat table, `breath_void.ts` `keepable`).
- **No walls along the approach.** The climb and the landing stand open too
  (`CORNICE_APPROACH_LIPS`): a step off them is the void's, the body laid back on the approach's
  centre line, never over the chasm (`voidCorpseSpot`). The checkpoint stays on the landing.
- **The Wind Bridge** (`breath_bridge.ts`, `breath_bridge_path.ts`, `breath_bridge_ids.ts`;
  Jose's call of the same day, after a walkable strip read flat): a CURVED current of wind
  spans the chasm (`CORNICE_BRIDGE`), up over the void and down, swept sideways at its middle,
  with a swirling mouth on the landing's east edge and one on the Cornice's west rim. Step into
  either mouth (alive, or a spirit on a corpse run) and the wind lifts you and carries you along
  the curve to the far side in 2.7 s, set down softly clear of the far mouth: carried and held
  under the shipped Riding the Gale aura (its wind wrap and sound), so nobody falls mid-ride and
  the online client draws the server's motion (one override edge per ride). It stands while the
  guardian is not fighting; on the pull its look dissolves over 1.5 s, no mouth takes anyone and
  a rider mid-way turns for the nearer end; the chasm is the void's again (a step off the
  landing is a fall). It returns after a wipe's reset or the kill. Its look
  (`render/smith_heart_fx/breath_bridge_fx.ts`): a tunnel of fast-flowing wind streaks along the
  same curve (brighter at its silhouette, so it reads round from any side), gust pulses racing
  along it, a bright core and strands of wind wound round it, small cyan-white lightning arcs
  jumping along and around it, a crackle as it takes a body; the same on every tier, nothing of
  it in the fight. The entrance wakes from the landing (`BREATH_INTRO.reach` 66 yd). The raid
  bots teleport onto the Cornice (`/dev heart tp cornice`). Tests:
  `tests/smith_heart_breath_bridge.test.ts`.


**The Islands of the Wind, the 50 percent phase (the team's design of 2026-11-17, built
2026-11-18).** Where it and anything below disagree (the Gale Bulwark rounds, the Gale Paths,
the Homeward Gales, Windworn, the storm breaking on the mark), this block wins: those are gone.
Every number is a SKETCH; the tier rows are `ISLE_TIERS` and the shared ones `ISLE_TUNING`
(`breath_isle_ids.ts`).

- **The lock.** At half health nothing takes the guardian lower: from the mark it is
  untouchable (`lockForIsles`). A Knotted Gale in play is thrown or bursts first, and no new
  ball falls once the mark is reached: the ball and the phase never meet. Then it closes its
  **Gale Cocoon** (an aura: the Stillstones stilled, of 2) and channels **Skyrend Nova**, a
  long bar that is the phase's clock (Normal 150 s, Heroic and Mythic 125 s). The wind falls
  still, Thessaly's circle, the gales, the sky strikes and the tank swap stop (the fight's
  `half` is `isles`). If the bar ends, the nova kills every player of the claim on every tier,
  whatever shields them (the team's ask of 2026-11-25: a failed DPS check is a wipe; before, Normal
  took 90 percent and survived), and the fight resets (`breath_isles.ts` `novaWipe`).
- **The split.** Captain Thessaly raises two **Updrafts** on the Cornice (east and west): step
  in and the wind carries you on the fixed ride (3.2 s, stunned, `rideArc`) to the first isle
  of that side. Six floating isles (`BREATH_ISLES`), three a side, each a stride higher than
  the last, the two groups across the Cornice from each other with the guardian between
  (Jose's call of 2026-11-18): the east chain hugs the east edge over the Heart's crown (bearings
  66, 91 and 116 from the Cornice's middle, 37, 44 and 51 yd over its floor; swung toward the
  north on 2026-11-20, the owner's call, which is as far from the west chain as the field lets
  it stand: E1's floor and lip stand hard against the field's north bound
  (`tests/smith_heart_breath_summit.test.ts`), and past the crown's ridge an isle would look
  into the Heart's chamber), the west one curls
  round the open south-west rim. Over the crown no isle carves sky out of the rock: the rock
  under each is capped below its crag (`heartIsleRockCap`) and the crown climbs into a ridge
  on the Heart chamber's rim (`heartCrownRidge`), so no isle, ride or rim spot sees into the
  chamber (`tests/smith_heart_breath_isle_crown.test.ts`); a body walked off an isle is the
  void's in a band under its floor (`breath_geometry.ts` `fellFromIsle`), long before the rock.
  (The north, where the open sky is, has no room: the Cornice's north rim stands 14 yd from
  the edge of the raid's instance slot.)
  The two authored isle floors are worn three times each, turned to face the Cornice (the
  Breath kit's sculpts turned with them, `ISLE_KIT`).
- **The isles.** Each isle's adds rise as its Updraft opens; once they are all down Thessaly
  raises the Updraft on to the next isle. A different fight on each (`breath_isle_adds.ts`):
  1. the Gale Sentinel (melee) and the Gale Mender, whose Mending Gale (3 s, every 10 s,
     kickable) mends every add of its isle (20 percent of their health on Normal, 30 on
     Heroic): kick it;
  2. the Gust Herald, whose Shoving Gale (a 2.5 s bar every 9 s at a player who is not its
     tank, the line locked as it begins: 26 yd long, 5 wide) throws everyone in it along the
     line toward the rim (12 yd on Normal, held short of the lip; 20 on Heroic, off it into the
     void): step out of the line; and the Riven Squall, which splits into two Squall Fragments
     as it falls;
  3. the Squall Shieldbearer, whose Squall Ward turns aside 85 percent (Heroic 90) of every
     blow struck from inside its front arc (60 degrees each side, Heroic 70;
     `combat/front_ward.ts`): its tank turns it away, the raid strikes its back.
  Add health (before the tier's add multiplier, x1.2 Normal, x1.625 Heroic), set by the bot
  passes of 2026-11-18 on the human clock (`POOL` = the bots' DPS over 1,400: about 0.35 on
  Normal, 0.5 on Heroic; the first passes at 0.65 overstated it): Normal's two chains cleared
  in 79 s of the nova's 150 (and the boss killed in 3:58, no deaths); Heroic's in 96 s of 125
  (the slower side lost two to Sky's Reckoning; a tight Heroic, as asked):

  | | Sentinel | Mender | Herald | Squall | Fragment | Shieldbearer |
  |---|---|---|---|---|---|---|
  | Normal | 8,050 | 4,550 | 5,250 | 6,000 | 2,300 | 10,550 |
  | Heroic and Mythic | 5,650 | 3,200 | 3,650 | 4,100 | 1,550 | 7,350 |
- **The Closing Storm.** Each isle's storm starts as its first rider lands: a ring closing on
  its floor (Normal 50 s, Heroic 38 s). When it runs out, **Sky's Reckoning** rains a strike
  under every player on that isle every 2.5 s (Heroic 2 s) on a 1.3 s warning, each 16 percent
  of the struck one's health (Heroic 30): keep moving, finish the isle. Painful, never an
  instant wipe on Normal. No strike is laid under a player channeling a Stillstone (a channel
  any hit breaks would be hopeless once the storm closed); the neighbours' strikes still
  reach them.
- **Isle Lightning** (the team's playtest of 2026-11-25: the adds read as a pinata; kept light).
  While an isle's adds stand and its Closing Storm still closes, a volley falls on it every
  `boltEvery` (Normal 8 s, Heroic and Mythic 6 s; the first 5 s after its first landing): one
  strike under a hashed player on it and one hashed on its floor, each on a 2 s warning, within
  3.5 yd, a share of the struck one's health (Normal 20 percent, Heroic and Mythic 30), named Sky
  Strike. Never under a Stillstone's channeler, never once the adds are down or the storm has
  closed (Sky's Reckoning takes over). Every Breath strike draws its own painted footprint at its
  radius (the 2026-11-25 avoid overlay was removed on 2026-11-26). `breath_isle_bolts.ts`,
  `tests/smith_heart_breath_isle_bolts.test.ts`; `/dev heart breath bolt [i]`.
- **The Stillstones.** The last isle of each side holds one, woken when that isle's adds are
  down (Heroic: two Squall Fragments rise to guard it, and it stays locked, caged in its wind,
  until they fall: `KIT_USE_LOCKED_AURA`). Every player on its isle may click it (or target it
  and press interact) at once: Still the Gale, ONE shared channel per stone (Jose's design
  change of 2026-11-18, `breath_isles.ts` `stepStones`). It fills at `stoneRate(n)` = n^0.8 of
  one player's pace (`ISLE_TIERS` `stoneSoloSeconds`: 15 s alone on Normal, 18 s on Heroic and
  Mythic; five together about 4.1 and 5 s), every channeler's own bar showing the shared share
  and the time left at this pace, the stone's crystal turning gold with it (its
  `ISLE_AURAS.stoneCharge`, every client's). A landed hit breaks only that player's channel
  (they click again); the shared progress is kept and never decays (a stone half filled before
  a wipe of its channelers is still half filled). Full: stilled once, every channel on it cut. Jose's playtest of 2026-11-18: no use prompt at all (`promptless`; the cast bar says it),
  the Breath's telegraph objects let the click through (`world_direct_pick.ts` `takesNoClick`),
  a stilled stone is spent (`KIT_USE_SPENT_AURA`: no second channel), and from its stilling a
  beam of gold calm and lightning pours from it into the nova until the cocoon ends
  (`breath_seal_choke_fx.ts`). Over-head arrows (`breath_arrow_core.ts`) rise only for a
  player chosen for a role of their own (Drawn Lightning, the Knotted Gale's marks and carrier,
  Leaping Bolt's target), never for a sky strike or Storm Lance.
  The last isle's adds rise on its near side, clear of the stone. Both stilled: the cocoon shatters, the nova is cut, the adds and pads go, every player on the
  isles rides home, and 4 s later the storm breaks (phase 2, as before).
- **A wipe** brings every body on an isle or in the air back to the Cornice; nothing of the
  phase stays. **Mythic** is Heroic whole for now; ideas for it: a third chain (three groups),
  Windworn back (one ride per player, so the groups cannot merge), the Shieldbearer's ward
  turning on its own, the stones needing two channellers at once, the nova pulsing damage
  that grows as it gathers.
- **The wind's way, on every preset** (the owner's playtest of 2026-11-25: players moved the
  wrong way, and the low and medium presets drew the dust and streaks faint; the floor chevrons
  tried first that night cluttered the Cornice and hid other telegraphs, so Jose approved the
  redesign the same day). A STORM WALL of churning cloud stands on the upwind edge of the
  Cornice, rising out of the void past the floor: the side the wind blows from (a storm at your
  back pushes you forward), swinging round with each turn and fading in the calm. On each turn
  a few small arrows (three a side) light down the Cornice's two sides, the edges parallel to
  the wind, one after another down the flow for about 2 s, then fade (Jose's look of the same
  day: one big arrow in the middle was too big and sat where the raid fights). A few big gust ribbons (eight)
  race over the floor the way it blows, and the blow's sound is heard from upwind of the player
  (`render/smith_heart_fx/breath_wind_cue.ts`, `breath_wind_streaks.ts`, the look in
  `breath_fight_fx_core.ts` `WIND_CUE`). A small badge at the top of the screen turns an arrow
  to where the wind will carry you, up being ahead (`ui/hud/dungeon/breath_wind_view.ts`, the
  heading compass's convention: the player's facing). None of it thins on any preset or hides
  behind the hints setting.
- **What the raid reads.** No banner: the nova's bar and growing light, the pads and their
  routes, each isle's closing ring, the Herald's line, the ward's shield, the stone's glow and
  beam (`render/smith_heart_fx/breath_isles_fx.ts`), Thessaly's lines (`isles`, `updraft`,
  `stone`; unvoiced until the next voice pass) and the aura tooltips.
- Code: `breath_isles.ts` (the phase), `breath_isle_adds.ts`, `breath_isle_geometry.ts`,
  `breath_isle_ids.ts`, `breath_isle_hold.ts`, `breath_isle_dev.ts`. Tests:
  `tests/smith_heart_breath_isles.test.ts` (the phase), `tests/smith_heart_breath_isle_floor.test.ts`
  (the floors), `tests/smith_heart_breath_kit.test.ts` (the sculpts on the floors).

**The rework of 2026-11-03 (the team's feedback, approved by the owner).** Where it and the
table below disagree, this block wins. Every number stays a SKETCH (unmeasured).

- **The entrance, "Calm before the storm"** (the owner's ask of 2026-11-10: "AAA, powerful
  VFX", no voice, wind and thunder only). Until the raid first climbs onto the Cornice the
  guardian is not yet a body: held by the encounter (`encounterHeld`), not hostile, nothing
  harms it, its rig gathered into a speck (`Gathered`, `scripts/build_breath_entrance_anims.mjs`,
  sampled off its Idle). The first living player within `BREATH_INTRO.reach` (58 yd) of its
  spot and `band` (12 yd) of the Cornice's floor (the climb's flat top, some 50 yd west of it,
  far past its aggro reach) wakes it: a scene of `BREATH_INTRO.seconds` (12 s) in which it
  stays untargetable and unpullable. The dead calm: the Cornice's loose stone and dust hang
  still in the air, a dark smudge of cloud high over the middle. The pull: everything drifts,
  then races up into it in tightening spirals, the smudge swelling into a turning eye of storm
  cloud 40 yd up, a rising howl. The funnel: a tornado comes down out of the eye onto the floor
  (a bolt down its heart, a thud and a ring of dust as it touches), torn storm cloud lit from
  within, lightning crawling over it, stone orbiting it, bolts striking the floor at its foot.
  The guardian forms inside it (`Form`, its root grown back about its heart). The burst: the
  funnel blown apart, a ring of gust sweeping the whole Cornice past the raid (cosmetic: no
  damage, no knockback), the stone flung out, the guardian floating where it stood. The finale:
  four strikes round it, then one great bolt onto it and a thunderclap; the fight is its.
  It plays once per guardian (a wipe sends it home awake); a fight begun before it woke, a dev
  pull or a forced mechanic spends it; `/dev heart breath intro` replays it. The clock rides one
  aura (`BREATH_AURAS.intro`, the shared `Dormant` name), so a late joiner starts where it is
  and one who joins after sees it floating; the pull keeps its own lines (the scene said none).
  `breath_intro.ts`, `breath_intro_plan.ts`; the look `render/smith_heart_fx/breath_entrance_*`.
  Every tier plays every beat (the low tier thins particles and the flying stone); reduced
  motion drops the thuds and the flash and caps the added light.
- **The open Cornice.** No wall, rail, rod, horn or cheek stone stands round the Cornice any
  more: the whole rim is an open lip (the layout's `CORNICE_OPEN_RIM`, plus the six channel
  throats `CORNICE_GAPS`), so a body blown or thrown off ANY edge falls and dies, on every
  difficulty. Only the climb's head in the west keeps its wall (`CORNICE_WALLED_BEARINGS`), so
  the walk up and the corpse run never pass an open lip; Pressed to the Rim lives there alone.
  The renderer draws the whole rim's lethal lip in eight stretches, each flaring when the wind
  blows its way.
- **The indrawn breath and the Summit Roar.** The pull draws everyone toward the guardian at
  `BREATH_DIFFICULTY` `pullSpeed` (6.2 yd a second on Normal, 6.7 on Heroic and Mythic since
  Jose's playtest of 2026-11-18, 5.5 before; a run is 7, so running straight out barely gains
  ground and a body that stands is drawn into the vortex); then the Summit Roar (Bellows Gust's id, renamed) throws
  everyone 26 yd away from it (30 on heroic and mythic; since the third pass a wave that
  strikes each as it arrives, below): tanked near the edge, the raid goes over it. `breath_gale.ts`; the streams into the maw `breath_inhale_streams.ts`.
- **Thunder's Cradle, channeled.** The 1.5 s bar, then the guardian CHANNELS the cradle for its
  6 s hold (`heart_breath_cradle_channel`): planted, no swing, no other bar. Heroic and mythic
  lift three players (the marked one and two hashed), each over its own circle wanting 3
  under it (1,900 each); normal one (2,600, wanting 4). `breath_cradle.ts`.
- **The Islands of the Wind** (the owner's idea; a floating-isles concept only as
  inspiration). Two floating isles off the south rim (`BREATH_ISLES`, hidden field floors the
  fight draws). At each mark of the tier (`isleAt`: normal 70; heroic and mythic 80 and 60)
  the guardian stops, roots itself and raises the Gale Bulwark: an absorb of 7 percent of its
  health on a channel bar. Normal wakes one isle (hashed), heroic and mythic both; each woken
  isle raises a Gale Sentinel (1,700) and a Gale Mender (1,150). While any of the round's adds
  lives the Bulwark regrows 5 percent of its whole a second, and every 9 s the Mender channels
  Mending Gale (3 s, kickable) for a third of its whole. A Gale Path on the Cornice by the rim
  facing each woken isle carries whoever steps in on a FIXED scripted arc (3.2 s, 11 yd over
  the higher end, `rideArc`: carried, stunned, no physics) to the isle; when the isle's last
  add falls, a Homeward Gale rises there and carries its riders back beside the path. Heroic:
  the same group may ride again. Mythic: a rider set down home is Windworn for 150 s (no Gale
  Path takes them: it outlasts the next mark), so two groups are needed. Broken, the round ends (any add left dissolves);
  held 75 s it bursts over the Cornice (480 to 560) and ends the same way, so a raid that
  never rides (the bots) still finishes the fight. A wipe brings every rider and every body on
  an isle home. `breath_isles.ts`, `breath_isle_geometry.ts`, `breath_isle_ids.ts`.
- **No raid warning banner.** The fight calls none (the owner's rule: the screen filled with
  messages): every mechanic reads in the world, with the boss's and Thessaly's yells in chat
  and the personal alerts (the Knotted Gale's marks).
- **Phase 2** is unchanged (the team plays the new version before "more chaos").
- **Mythic** keeps the Knotted Gale; its throw is now at any open lip. The carrier walks at half
  a run (`BREATH_KNOT.mythic.walkMult` 0.5, Jose's call of 2026-11-07: a tenth, the value since
  2026-11-04, read as standing still) and the fuse is halved, 20 s to 10 s (`fuse`; the portals
  still open at 5 s, `heartMark`). Its deepest floor is 23 yd from a lip (a 6 s walk) and the
  nearest drop, `heartFar`, a 4 s one. The ball's throb and the fuse's warning wait for its last
  3 s.
- **No portal rule, and the Knotted Gale on Heroic (Jose's calls of 2026-11-08).** The
  portal-gated throw of 2026-11-07 (a ball "loosed" only once carried through a portal) is
  gone on every tier: a carrier may walk the ball to any lip and throw it there, portal or not
  ("si no hace falta portal para tirarla, no hace falta y punto"); the portals stay as an
  optional shortcut. Heroic now carries the Knotted Gale too, softer than Mythic's. Each tier
  is one row of `BREATH_KNOT` (`breath_ids.ts`), read through `BREATH_DIFFICULTY.<tier>.stormHeart`
  (Normal's is null: no ball):

  | | Heroic | Mythic |
  |---|---|---|
  | Fuse | 15 s | 10 s |
  | Carrier's walk (tailwind) | 70 percent of a run (85) | 50 percent (65) |
  | Portals | one pair, A and B, both phases | one pair in phase 1, two (A and B, C and D) in phase 2 |
  | Phase 1 | up to 2 balls, about every 45 s | up to 3 |
  | Phase 2 | one ball at a time, about every 60 s | two at once |

  The marks still run 5 s before their portals open on both. From the farthest drop (23 yd
  from a lip) Heroic's walk to the edge takes about 5 s of its 15 s fuse
  (`tests/smith_heart_breath_heart.test.ts` walks it for real along `edgeWalk`, the floor's
  shortest way, since the climb's head is walled). A start still waits out the indrawn breath
  and the Roar after it, and any time to the next one shorter than a whole fuse.

**The third pass of 2026-11-03 (the owner's review of the rework).** Where it and the block
above disagree, this one wins.

- **An open summit.** Past the Cornice's open rim the mountain falls away under its floor
  (`heart_walls_core.ts` `heartSummitOpen`; the climb's head and the Heart's crown in the east
  keep their rock), and no lower floor's rock stands over the Cornice's horizon within about
  sixty yards of its rim (`heartSummitCap`): a sea of cloud far below, far peaks out of it to
  the north (`breath_summit_core.ts`), the floor's granite drifting warm and cool with moss
  and pale polish. No barrier was added.
- **The Islands of the Wind, high and real.** The isles are the Breath kit's Blender sculpts
  (`docs/design/raid/kit/breath_isles.py`, the AAA pass of 2026-11-03: `Kit_WindIsleA`,
  `Kit_WindIsleB`, each its own shape; a turf walk whose edge is the isle's own field polygon,
  so the visible floor ends exactly where a body may stand; the ruined wind shrine on it, a
  broken ring of flags under the rune ring and the Homeward Gale's dais in a gap of it toward
  the Cornice; runed standing stones, a broken arch (A) or a wind-bent tree (B) past the edge;
  one dominant crag tapering to a leaning point of crystal with lesser spires, a jutting
  shelf and satellite rocks; thick roots and vines; `Kit_IsleShard` drifting round them, in a
  ring past the satellites and under the point). They draw with the kit's `isle` material
  (`heart_isle_fill.ts`: a shade floor and the cloud sea's cool bounce, so the hang reads
  blue-violet from below, never black), and mist streams off each hang, grit and dust fall
  from it (cosmetic, thinned by the tier). They hang 26 and 30 yd
  over the Cornice off its south rim (`BREATH_ISLES`), in open air (no rock under or beside
  them, `heartOpenAir`), inside the field's bounds and the instance slot's band (a body past
  local z 250 would be the next slot's: the north, the only fully open sky, is out of reach).
  They bob on the wind and hold still while the round is on.
- **The isles' organic floors (2026-11-04, Jose's call).** Each isle's walk is no longer a
  near-disc: `content/smith_heart_isle_floor.ts` (`ISLE_FLOOR_SPECS`) gives it an apron toward
  the Cornice (the Homeward Gale's circle stands on it), bays bitten in, broad promontories,
  one narrow rock tongue, a ragged rim, and one ledge (A) or two (B) a stride up on its far
  promontory (under MAX_STEP_HEIGHT and the field's cliffStep: walked up, never a wall). The
  rim lies open (`BREATH_ISLE_LIPS`): a body that walks off falls to the void and dies like a
  fall off the Cornice, its body laid back on the Cornice even when the landing itself killed
  it. The adds are held to their isle's floor (`breath_isle_hold.ts`). The fight's rune ring
  sits inside the deepest bay (`isleRuneRing`). The kit's turf, lip and ledges are these
  polygons exactly (`ISLE_WALKS`, `ISLE_LEDGES`), pinned by
  `tests/smith_heart_breath_kit.test.ts` and `tests/smith_heart_breath_isle_floor.test.ts`.
- **The Summit Roar as a wave.** It no longer strikes the whole Cornice in one tick: its wave
  leaves the maw at 30 yd a second and each player is struck as it arrives, the throw sliding
  out over 0.8 s (`breath_roar.ts`); drawn as a ring with rippling rings and a wind wall at the
  sim's own front, the flung leave trails, the struck get a jolt; the indrawn breath sucks
  debris to the maw and closes wind in at the screen's edges.
- **The Gale Bulwark and the Menders.** The shell is a vortex of three wind bands, a rune ring
  and orbiting stone; its crown and waist peel away as it thins. Each Mending Gale is a bright
  braided beam that parts with sparks when cut. A ride launches from a funnel of wind, trails
  a ribbon and lands with a downdraft.

The Storm Cornice's boss (`heart_breath_guardian`, id frozen: its death lights the Breath
vein and the seal's quarter exactly as before), one body and two halves, with Captain
Thessaly fighting beside the raid. Designed with the owner (2026-10-26) and built as a
playable Normal and Heroic prototype: every number below is a SKETCH, unmeasured, to be
calibrated with the meters harness. The code is `src/sim/encounters/smith_heart/breath*.ts`
(the leaf `breath_ids.ts`: ids, rules, tuning; the geometry `breath_geometry.ts`, pure, for
the bots to reuse later).

| Piece | Rule | Where |
|---|---|---|
| The bellows breathes | From the pull, a calm of 3 s, then the wind's telegraph (2.5 s: the coming bearing drawn across the floor, the guardian turning), a 10 s blow toward one bearing across the whole Cornice, then a calm whose last 2.5 s telegraph the next bearing. The calm (telegraph included) is 5 s at full health and shortens to 3 s at half (`calmSeconds`). The bearings turn through `BLOW_BEARINGS` (182, 22, 300, 128, 332, 75: four at a gap's throat, two at a walled stretch, each a wide turn from the last), the start hashed per pull | `breath_gale.ts` |
| The push | Every non-anchored player on the Cornice (its plateau and the climb's top inside the gate) wears the kernel's wind aura: 3.2 yd a second on normal, 4.4 on heroic and mythic (a run is 7: against the harder wind a run still gains about 2.6 yd a second, with effort; `BREATH_DIFFICULTY` `windSpeed`). The shared motion kernel adds it to the step through the same gates and collision (`src/sim/wind_drift.ts`), so a player walks against it, keeps casting while it carries them (it is no input), and both hosts step the same push: the online client PREDICTS it (only a blow's first and last ticks are ever replayed). Since the owner's playtest of 2026-11-25 ("sliding around"): a body that WALKS on the ground goes where it points, the blow's push along the walk kept whole (a headwind slows it, a tailwind speeds it) and its push across the walk held to `WIND_CROSS_GRIP` (35 percent; `wind_drift.ts` `steerDriftToWalk`), so a walk never crabs sideways like ice; a body that stands is carried whole. And a blow rises over 0.6 s and falls over its last 0.4 s in thirds (`breath_ids.ts` `WIND_RAMP`, `windRamp`), never all at once, so each change the online client meets late is a small one (`tests/wind_drift_online.test.ts`, the ramped blow) | `breath_gale.ts`, `player_motion.ts`, `wind_drift.ts` |
| The rim | Open all round since the rework (above) but the climb's head. Where the wall stands, a body the wind presses against it (the floor ends within 1.3 yd downwind, no gap there) takes 90 to 110 nature every second (Pressed to the Rim). At a gap there is no wall: the body walks off the lip and falls into the void, on every difficulty; a body come to rest down there (a fall, or a throw that carried it over) is dead, in the fight or out of it, whatever shields it (a GM, `/dev god`, an immunity: the void finishes what the fall's hit could not, `breath_void.ts`). The guardian never follows anyone off the Cornice: a target off its floor leaves its threat table, and a step off the floor is undone (`tetherGuardian`) | `breath_gale.ts`, `breath_geometry.ts` |
| Captain Thessaly | The Highwatch captain (an NPC, `heart_captain_thessaly`, no quests) stands at the head of the Cornice climb, inside the gate (the wind never moves her). Through the Wind half only, every 20 s (first at 9) she plants a circle of calm (3.5 yd) 12 yd upwind of the guardian for the blow now blowing or the next: a 2 s telegraph where it lands, then 6 s holding. The first three players to step in are anchored for 15 s: no wind, pull, blast or throw moves them (damage still lands). Then it reads spent. She speaks at the pull, each circle (three lines in turn), the indrawn breath, the storm, a fall, the victory and a wipe | `breath_thessaly.ts`, `breath_voice.ts` |
| The indrawn breath | About every 45 s (first at 38), only between blows: a 5 s bar, planted, the guardian turned toward the raid (the tank aside). The wind turns and draws everyone toward it at the tier's `pullSpeed` (6.2 yd a second on Normal, 6.7 on Heroic and Mythic; the kernel's pull aura, stopping 3.5 yd short; drawn as spiralling ropes of wind and a whirl of dust on the floor round it); a vortex 7 yd before its mouth (4.5 yd) bites 90 to 110 every half second. Then the Summit Roar (Bellows Gust's id), a 1.5 s bar, then its wave leaves the maw at 30 yd a second: each player it reaches takes 160 to 200 and is THROWN straight away from the guardian (Jose's playtest of 2026-11-25: the blast of 2026-11-17 read as walking backwards by itself, slowly): `gustThrow` 16 yd on Normal, 20 on Heroic and Mythic, slid over `roarThrowSlide` (0.8 s, fast off the blow and settling, the body hopping, never walking), and nothing after it (`blastSpeed` 0: no drift lingers). Knockback immunities and resistance hold, a body already sliding is never thrown twice, the anchored keep their feet, and Normal's throw stops short of every lip (`roarSafe`); on Heroic and Mythic a body that stood far out against the pull goes over the rim. Then, as each throw settles, a follow-through GUST blows that body on the same way, out toward the rim (Jose's call of 2026-11-25: real fear of the fall): the kernel's steady wind (`WIND_GUST_AURA`, steered to the walk), `roarGustSpeed` 5 yd a second for `roarGustSeconds` 3 on Normal, 6 for 3.5 on Heroic and Mythic, ramped in and out in half steps over 0.2 s. A run straight back toward the guardian gains about 2 yd a second (Normal) or 1 (Heroic, Mythic); a body left standing is carried some 15 or 21 yards: off the Cornice on Heroic and Mythic, let go 2.5 yd short of an open lip on Normal (`roarSafe`). The anchored and the carrier feel none; the HUD badge, the storm wall, the gust ribbons, the side arrows and the blow's sound from upwind all follow the gust on the local player (`breath_roar_gust.ts`). The wind then comes back from a calm | `breath_gale.ts`, `breath_roar.ts` |
| Storm Lance | Kept, unchanged: the trash kit's own line (34 yd, 2.5 yd half width, every 11 s, 240 to 280), in both halves; the fight's bars wait for it | content `trashKit.line` |
| Bellows Blow (the tank swap, the Wind) | The owner's brief of 2026-11-16: the second tank had nothing to do here. Every 10 s (first at 8) a 1.5 s bar at the tank (planted, the lowest of its bars: a due one waits for a free guardian). While it runs a narrow wedge on the floor runs from the tank straight away from the guardian, as long as the throw (`BREATH_AURAS.blowMark`: its `value` the yards, the lethal tone when it goes off the Cornice). It lands for 800 to 900 Nature (200 to 240 until the tank-damage pass of 2026-11-25) and throws the tank straight away from the guardian, a slide like the Summit Roar's (its own hold aura `blown`, the same hop), then one stack of Wind-Battered, with no limit (25 s, refreshed by each blow, so the stacks fall off a tank the guardian stops striking): each makes the guardian's own auto-attacks land `blowStep` harder on that tank (the tank-swap stacks below; Normal +60 percent a stack, Heroic and Mythic +100). Every blow throws, a fresh tank's too (the owner's call of 2026-11-28: the throw is the kit's, never the debuff's). The throw by the stacks already on: Heroic and Mythic 6, 10, 15, 22 yd, then the fifth blow (four on) goes 4 yd past the floor's edge on its line, slowly, so the body falls by the Cornice and the void kills it: swap at 3. Normal 3, 5, 7, 9, 10, 11 yd, always stopped 3 yd in from any lip (`safeThrowReach`): it displaces, never kills; swap at 4. Thessaly's anchor (and the Knotted Gale's load) keeps the tank's feet: the blow lands and stacks, the throw does not. The storm breaking spends every stack | `breath_blow.ts` |
| The storm breaks | Once the Islands of the Wind are over (2026-11-18; before, at half health), the guardian free: a 4 s bar, planted. The wind stops at once (no blow, pull or circle; the anchors already given run out), the guardian draws it in and freezes, then tears open into its body of lightning (`heart_breath_storm_unbound` on it). For 10 s a volley of strikes every 0.8 s: one on a player where they stand, one hashed over the floor (never at a gap), each a 1.6 s warning, then 320 to 380 within 3.5 yd (Breaking Storm) | `breath_storm.ts` |
| Leaping Bolt | Phase 2, every 22 s: a 2.5 s bar at a hashed non-tank, then 240 to 280 on them, jumping to the nearest player not yet struck within 8 yd, again and again (up to nine jumps): spread | `breath_storm.ts` (`forkPath`) |
| Thunder's Cradle | Phase 2, every 40 s: a 1.5 s bar at a hashed non-tank; they are lifted 5 yd into the storm (carried, an unbreakable stun) over a 6 yd gather circle. 6 s on, the discharge: 2,600 split between everyone under it, the lifted included. Fewer than 4 under it (on heroic and mythic three circles of 1,900 at once, fewer than 3 under each): each share 60 percent heavier and everyone on the Cornice takes 180 to 220 (Cradle Backlash): lethal for one or two. Then they are set down | `breath_storm.ts` (`cradleShare`) |
| Drawn Lightning | Phase 2, every 30 s: a 1 s bar at a hashed non-tank; for 10 s a strike falls where they stand every 2 s (a 1.2 s warning, 280 to 320 within 3 yd), each leaving charged ground (3 yd, 60 to 75 every second for 18 s): they walk the edge to keep the floor clean | `breath_storm.ts` |
| Thunder Lash (the tank swap, the Storm) | The same bar and cadence after the barrage (first 6 s after it): a beam from the guardian to the tank for 840 to 940 Nature (220 to 260 until the tank-damage pass of 2026-11-25) and one stack of Thunder-Laden, with no limit (25 s, refreshed): each makes the guardian's own auto-attacks land `thunderStep` harder on that tank (the tank-swap stacks below; Normal +60 percent a stack, Heroic and Mythic +100). Until 2026-11-28 each stack was more magic damage taken (a `spellvuln`, 8 percent on Normal, 20 on Heroic), which raised the Lash itself. From `thunderDraw` stacks (3 on Heroic and Mythic, 4 on Normal) every Leaping Bolt, after its own path, leaps on to every Thunder-Laden player it missed, one leg each from the last struck (the bolt's path and its pick untouched). Swap at 3 (Normal 4) | `breath_blow.ts` (`drawBolts`, called by `breath_storm.ts` `landFork`) |
| The swelling storm | After the barrage, every 5 s: 35 to 42 nature to everyone on the Cornice, each pulse 8 percent harder than the first on Normal, 4 percent on Heroic and Mythic (each tier's `swellGrowth`, since 2026-11-12), without end (a stack of `heart_breath_swelling_storm` on the guardian): the soft enrage | `breath_storm.ts` (`swellMult`) |
| Heroic | Every number 25 percent higher (the tank swap above has its own rows per tier), the wind 4.4 yd a second and the Roar's throw 30 yd, the Cradle three circles of 1,900 that want 3 each, the swelling storm half as steep (4 percent a pulse), plus: Calm Spent (an anchor that ran out leaves its player unable to take another for 60 s: the raid rotates them); loose gales (three wander the Cornice on deterministic paths for 20 s after each exhale, 120 to 150 and an 11 yd toss to whoever they touch, once per player per gale in 2 s; a toss can carry a body out through a gap); storm gusts (in phase 2, every 24 s: a 2 s telegraph, then a 3.5 s gust toward a bearing, pushing like a blow, no circles). The raid has no heroic tier yet, so a dev run switches it on (`/dev heart breath heroic`); and the Knotted Gale (2026-11-08), softer than Mythic's: a 15 s fuse, the carrier at 70 percent, one pair of portals, two balls in phase 1 and one at a time in phase 2 (its row below) | `breath_ids.ts` (`BREATH_DIFFICULTY`) |
| Mythic | Heroic whole with its own harder Knotted Gale (next row), behind its own dev switch (`/dev heart breath mythic`); the Islands of the Wind are Heroic's for now (ideas in the 50 percent block above). |
| The Knotted Gale (Heroic and Mythic, `breath_heart.ts`; each tier one `BREATH_KNOT` row, Normal none, so Normal never changes by one rng draw) | A ball of compressed storm drops far from the gaps with a fuse (Heroic 15 s, Mythic 10 s); out of time it bursts, and since the team's ask of 2026-11-25 the burst falls off with each player's OWN distance from the ball (`knotBurstShare`, the tier's `burstCore`, `burstFar`, `burstFloor`): within the core (Heroic 8 yd, Mythic 10) it kills whatever shields them; from there its hit falls in a straight line from the player's whole health to the floor (Heroic 15 percent, Mythic 30) at `burstFar` (Heroic 40 yd, Mythic 45) and stays there farther out. Carried far from the raid, a ball out of time costs the carrier and a share of everyone's health instead of the raid. Two non-tanks are marked Portal A and Portal B; after 5 s each portal opens exactly where its player stands (one who fell through a gap opens it at the lip they left). A third player steps on the ball and carries it: Heroic 70 percent of a run, Mythic half (2026-11-07), and no wind, pull, blast or throw moves them. No rule gates the throw on a portal (2026-11-08): the carrier may walk it to any lip inside the fuse, and the portals are a shortcut. Anyone who walks into a portal comes out at its partner, ball or no ball, once per walk in: one portal by the ball and one by a gap lets the carrier go out empty-handed and come back with it (the owner's change of 2026-11-01). The throw is the interact press within 2 yd of a gap's edge (Jose's playtest of 2026-11-02 cut it from 4: the carrier must stand right at the lip). A dead carrier drops it where they fell, still ticking, free to anyone but the marked; a carrier who goes over a lip takes it along, which counts as thrown. Phase 1: from 12 s, about every 45 s, three at most (Heroic two), a start waiting out the indrawn breath and any spell too short for a whole fuse before it. Phase 2 on Mythic: two balls and two pairs of portals (the owner's change of 2026-11-02), 15 s after the barrage and then about every 60 s, never during it: four non-tanks are marked, Portal A and Portal B (the first pair, the storm's teal and violet, four arms in the mouth and a soft beam between them) and Portal C and Portal D (the second pair, spring green and rose, three arms turning the other way inside a doubled rim and a braid of two twisting strands between them, riding higher); each opens at its player's feet after the same 5 s, A links to B only and C to D only, never across the pairs, so the raid works both balls at once. Each marked player's own alert names their letter. Phase 1 keeps its one pair; Heroic's phase 2 drops one ball at a time with the one pair, A and B, on the same clock. A group too small for every mark (only a dev run meets it) still plays: a missing Portal B opens at the lip nearest A; a missing Portal D at the lip nearest C (passing over a lip a portal already holds); with nobody for C either, C opens where the second ball fell. The marked never carry while anyone else is free. A ball alive when the storm breaks keeps ticking. Thessaly's circles do not change. |
| One wipe | The fight ends when the guardian stops fighting: the wind still, every circle, anchor, spent mark, pin, vortex, Roar's wave, gale, strike, patch and cradle gone, the lifted set down, the stone body back. Thessaly stays at her post; the gaps are the Cornice's, they stay | `breath.ts` (`resetBreath`) |

**Health (sketch, unmeasured).** 43,000 base (about 99,000 after the elite factor) for a
4.5 minute fight at about 85 percent uptime and the bot raid's measured 400 to 460 a
second (the council's anchor): the Wind half runs to about 2.2 minutes, the Storm after.

Measured (the bot raid of 2026-11-04, `scripts/heart_raid.mjs`): ten kit-geared bots killed
Normal in 5:38 with no deaths at about 290 a second, and wiped twice to the Swelling Storm
at 6:11 when the isle round ran long; the guardian's base health goes from 43,000 to 38,000
so a sane raid kills it before the soft enrage bites. The second Heroic pass (2026-11-05)
raised it to 80,000 (see the pools per tier above).

**Damage (sketch, unmeasured).** Anchored to the level-20 cloth reference (about 1,135 to
1,345 health) and the dungeon rework's bands: the pin about 8 percent a second (leave the
wall), the vortex about 15 percent a second (never stand before the mouth), a strike about
30 percent (a must-avoid), the Leaping Bolt about 20 percent per player it reaches, a full
Cradle share about 55 percent with four under it, the swell's first pulse about 3 percent
rising without end.

Role jobs: tanks keep the guardian in the middle and turn it from the raid for the indrawn
breath; everyone walks against the blows and keeps off the walls and away from the gaps
the wind points at; three take Thessaly's circle when the wind is strongest (on heroic in
turns); healers recover the exhale and the Cradle; in phase 2 the raid spreads for the
bolt, gathers under the lifted, spreads again, and the marked conductor leads the strikes
to the edge.

IP check (2026-10-27, exact phrase plus coined token on the major game wikis): Thunder's
Cradle, Drawn Lightning, Storm Unbound, Circle of Calm, Anchored in Calm, Calm Spent, Loose
Gale, Breath Vortex, Bellows Wind, Indrawn Breath, Pressed to the Rim, Breaking Storm and
Cradle Backlash returned no game use (CLEAR; the nearest were Pathfinder's spell "Draw the
Lightning", Skyrim's "Unbounded Storms", Guild Wars 2's "Gale Breath", all different).
Swelling Storm appears only as a fan homebrew spell on a D&D blog: generic English, kept.
The bolt's working name "Forking Bolt" sat too close to Magic: The Gathering's "Forked Bolt"
(and its Korean fill matched the shaman's Chain Lightning) and shipped as Leaping Bolt
(CLEAR; the nearest, Baldur's Gate 3's "Leaping Static", is different). The brief's own
warnings were kept: no "Eye of the Storm", "Lightning Rod", "Squall Line", "Static Shock",
"Wind Burst" or "Cyclone". Bellows Gust, Storm Lance, Charged Ground (the Buried Hoard's)
and Captain Thessaly were already shipped.

IP check (2026-11-16, the tank swap; exact phrase plus the coined tokens on the web and the
WoW, PoE, Fandom and other major game wikis): Bellows Blow, Wind-Battered (Windbattered),
Thunder Lash and Thunder-Laden (Thunderladen) returned no game use (CLEAR; the nearest were
Monster Hunter's weapon "Bellowing Blow" and FF and Pokemon "Thunder" spells, all different).
The phase 2 aura's working names were dropped: "Stormcharged" is a Path of Exile 2 passive and
"Storm Brand" a Path of Exile skill.

### 7.3 Guardian of the Quench

The Frozen Lake's boss (`heart_quench_guardian`, id frozen: its death lights the Quench vein
and the seal's quarter exactly as before), "together, but not for too long": warmth comes
from huddling, and huddling breaks the ice. Designed with the owner (2026-10-27) and built
as a playable Normal and Heroic prototype: every number below is a SKETCH, unmeasured, to
be calibrated with the meters harness. The code is `src/sim/encounters/smith_heart/
quench*.ts` (the leaf `quench_ids.ts`: ids, rules, tuning; the geometry
`quench_geometry.ts`, pure, for the bots to reuse later: the huddles, the holes and where a
body climbs out, the guardian's cone, a slash's line). It
avoids the other bosses' patterns: no cover (the Council), no constant movement (the
Breath), no walk to a spot to clear a debuff (Ignivar; the shelf's braziers stay scenery),
no plates broken by the boss's fire (Korzul: here the RAID breaks the ice, in round holes).

| Piece | Rule | Where |
|---|---|---|
| The entrance | The owner's ask of 2026-11-09 ("AAA y powerful VFX", "Under the ice"). Until the raid first steps onto the lake she lies frozen under its ice: held by the encounter (`encounterHeld`), not hostile, nothing harms her. The first living player on the ice (the lake's ellipse grown by `QUENCH_INTRO.reach`, 1 yd: off the rock shelf and onto the ice, some 35 yd from her and over twice her 16 yd aggro reach) wakes her: a scene of `QUENCH_INTRO.seconds` (11.9 s) in which she stays untargetable and unpullable (a raider at her side pulls nothing), her line ("Hush... the lake was sleeping. You have woken the cold, and the cold does not forgive.") yelled at `speakAt`, then she is handed back and the ordinary aggro takes her. No camera, no control is taken. It plays once per guardian (a wipe sends her home awake); a fight begun before she woke spends it; `/dev heart quench intro` replays it. The scene's clock rides one aura (`QUENCH_AURAS.intro`), so a late joiner starts where it is and one who joins after sees her standing. The pull line stays quiet within `pullQuiet` s of the entrance; every later pull says it | `quench_intro.ts`, `quench_intro_plan.ts` |
| The shore ice | At the pull the lake's edge heaves up into a ring of jagged ice (28 slabs, 2.5 s rising, then oriented combat walls), so the whole fight stays on the lake's ice (the shelf's rock never cracks, and a raid could otherwise huddle on it for ever). A body still on the shelf when it closes is set down inside. It falls at a wipe and at the kill | `quench_rim.ts`, layout `QUENCH_RIMEWALL` |
| The cold | Every player in the basin carries a cold bar (0 to 100; an aura whose `value` is the bar and `value2` its trend). Alone it rises 100 / 24 a second (full in about 24 s); within 6 yd of 2 or more other players (a huddle, the warmth aura) it falls 4 a second instead (the team's pass of 2026-11-04; it was 30 s and 6). Frozen and trapped players give no warmth | `quench_cold.ts` |
| Immunities are no warmth | The team's pass of 2026-11-04. The cold is not damage: no damage cut, absorb or cheat-death moves the bar. A body sealed in an immunity (any stasis, such as Cold Coffin or a Temporal Hourglass, or a scripted damage immunity) gives and takes no warmth: its bar rises as if alone. Nothing a player casts clears the cold, the freeze, Frost-Brittle or a splash's mark (all undispellable; the freeze an unbreakable stun). The rime cracks a BREAKABLE stasis as its wearer freezes, every tick they stay frozen (Cold Coffin is usable while stunned) and as they shatter, so no immunity skips the freeze, its double damage or the shatter's hit. An unbreakable stasis (a trinket's death save) stays | `quench_bite.ts` |
| Encased in Rime | At full: frozen solid 6 s (an unbreakable stun; its ring shows the splash on the ice), taking double damage from everything while it holds (Frost-Brittle at 100 percent), and the bar resets. Then the ice shatters: 360 to 400 Frost to them on the plain body (Shattering Cold; never lethal alone on Normal for a topped-up level-20 cloth body), +35 cold to everyone within 6 yd (each struck wears Rime Splash, its cold and whose ice broke, 2.5 s), and Frost-Brittle (+30 percent damage taken, 15 s). A splash that fills a bar freezes that player too (a chain). Bounded: a player takes one splash a tick however many shatter at once (a frozen one takes none, and a splash that adds nothing marks nothing), and a splash never takes a Frost-Brittle player past 80, so one who just shattered has about 5 s alone before a chain can freeze them again and a wave of shatters cannot lock the raid in a burst. A living player who steps off the lake's floor for a moment (still near) keeps their bar where it stood (the pass of 2026-11-04: was 4 s, 220 to 260, +25, +20 percent, unbounded) | `quench_cold.ts` |
| The ice gives way | A huddle (3+ warm players together, `huddlesOf`) strains the ice where it stands; a spot loaded 8 s (its middle within 4 yd of where it began) cracks: 2.5 s of groaning ice (its footprint at the hole's exact 3.5 yd), then a round hole of freezing water. An unloaded spot heals at half a second a second, so a group that keeps moving never breaks through. The holes stay the whole fight (past 30 the oldest skins over), so the safe ice shrinks. Read (the team's playtest of 2026-11-25, "make it MUCH more visible when the ice is about to break and when it breaks"): over the crack's footprint the shared AVOID tell (chevrons pointing out, its rim throbbing outward, `floor_telegraph/floor_tell.ts`), its web and light strobing faster over the last half of its warning (`crackLook` `flash`), the rime's crack snapping four times rising in pitch and loudness to the break (`QUENCH_CRACK_STRAIN`); the break a white flash ring and a slower blue one, slabs of ice and a geyser of water (a floor of 10 each that no preset thins, `HOLE_BREAK_FLOOR`) and a jolt of the ground nearby; the water a clear glacier blue with a cyan band at the walls (it was near black) | `quench_ice.ts`, `quench_fight_fx.ts` |
| Under the Ice | A body whose middle goes inside a hole's rim (walking in, standing where one opens) falls in: held 4 s (an unbreakable root, re-applied if a class escape breaks it), 150 to 180 on the plunge and 100 to 120 each second, +30 cold (the bar stops one short of full in the water), then set on the rim 1 yd past it, with 1.5 s before the water can take it again. The water never kills on its own: its hits stop one point short (`survivableHit`). The guardian walks over the water (its own cold). The body in the water TREADS it for every viewer (the swim's tread pose off the trapped aura, the waterline at the shoulders; it was drawn standing, sunk to the hips, read as sunk into the ground) | `quench_ice.ts`, `render/characters/anim_state_entity_core.ts` (`CHARACTER_EFFECT_TREADING_WATER`) |
| Quenching Breath | Kept: 2.5 s bar every 14 s (first at 6), planted, its 22 yd 70 degree cone locked toward the tank at the start (the tank turns it from the raid), 240 to 280 Frost and +20 cold. The record is encounter-driven now (the fight starts and lands it) | `quench_attacks.ts` |
| Tempering Strike | Kept: the template's swing cleave (every 4th landed swing, 100 degrees, 8 yd). Since 2026-11-16 each one that lands tempers its target (next row) | content `arcCleave`, `quench_attacks.ts`, `quench_temper.ts` |
| Rime-Tempered (the tank swap) | The owner's brief of 2026-11-16: the second tank had nothing to do here and the first little pressure. Each Tempering Strike that lands (read off the swing kernel's count, a reset to 0) adds a stack to its target (25 s, refreshed by each strike: about one every 10 s). Each stack holds the tank's cold bar at least `temperCold` a stack (a huddle warms it no lower; the floor counts at most `temperMax` stacks) and makes the guardian's own auto-attacks land `temperStep` harder on that tank (the tank-swap stacks below; no limit to the stacks: Normal +50 percent a stack, Heroic and Mythic +80). Until 2026-11-28 each stack was more magic damage taken (a `spellvuln`). Since the tank-damage pass of 2026-11-25 the strike also hits its target for `temperHitMin` to `temperHitMax` Frost (before the tier's damageMult), after the new stack; a named blow, it never rides the stacks; the cleave's arc only ever struck the other players, and the dev parses of 2026-11-25 had the tank at 60 to 75 percent of a similarly geared normal Crucible tank's damage taken. Heroic and Mythic: 15 cold a stack, and the fifth stack freezes the tank solid (20 a stack, the fifth holding the bar at 100, until the bot raid of 2026-11-16: with Quenching Breath's +20 cold on top the tank froze at three, before the swap could land) (the fight's own freeze: double damage, the shatter, the splash), the freeze spending the stacks: swap at 3. Normal: 12 cold a stack, the floor six stacks' worth at most (72 cold): never a freeze on its own, the swings force the swap; swap at 4. The cold is no damage (`quench_bite.ts`): the stack lands on a warded tank, the aura is undispellable and the freeze it brings cracks a breakable stasis. Read on every tier: the debuff with its stack count and the tank's own alert, its title the stacks and the swap over the cold bar at the tier's count | `quench_temper.ts` |
| The blades wake | In two steps, each a 4 s bar (planted, arms raised): two opposite blades of the Smith's four (claim objects, round combat walls while sunk) as the shore ice stands, the other two at half health (the second half begins). They tear free and float upright at their places, a blue light in each; objects, never bodies, so nothing can harm them, and awake they are no walls | `quench_blades.ts` |
| The slashes | The owner's change of 2026-11-01, replacing the echoes, the lee, the wandering loop and heroic's crossing, which filled a room the raid must also huddle in (the reference is Sire Denathrius's Impale). Every 20 s with two blades awake, 15 s with four, a round marks non-tanks in a hashed order: 1 then 2 on Normal, 2 then 3 on Heroic, 2 then 4 on Mythic, numbered on an aura. In turn, each mark gets a narrow line (3.6 yd wide) from a blade through them and on across the whole lake (short of the shore ice), however near they stand, which follows them for its warning (3.4 s, 2.7 s, 2.1 s) and locks 1.2 s, 1 s and 0.9 s before the blade flies (the team's playtest of 2026-11-25, "no time to dodge the sword": it was 3, 2.5 and 2 s locking 0.8 s on every tier, so 1.15 s from the lock to the strike; now about 1.55 s, 1.35 s and 1.25 s, the line following its mark exactly as long as before; the lock rides the line's template, so every client sounds and draws it where the sim takes it: its fill completes the moment the blade flies, the edge snaps white-hot at the lock and burns up to the strike, and the line stays, full, fading as the blade runs down it): the marked leave the huddle to aim it clear of the raid, then step off. The 0.35 s flight goes through everyone on the line once: 300 to 350 Frost, +20 cold, moving no one. The blade stays where it lands, across the lake, so the next line starts somewhere new. Normal and Heroic rotate the awake blades; on Mythic one blade makes the round, each slash from where the last ended. A mark gone before the lock is skipped | `quench_slash.ts`, `slashLine` |
| Deepening Cold (soft enrage) | Through phase 2, every 20 s the cold rises 10 percent faster, without end (a stack on the guardian) | `quench_cold.ts` |
| Living Rime (healer check) | The owner's review of 2026-11-09: a heal absorb, NOT a dispel (the `heal_absorb` aura Stone Shell rides, undispellable). Every 25 s (the first 12 s in) she sets it on 1 player on Normal (600 healing to break), 2 on Heroic (900 each), 3 on Mythic (900 each), hashed, never the active tank, the frozen, the trapped, the already rimed or a slash's mark. While it holds its carrier moves 30 percent slower and their cold rises faster, the row's `rimeColdMult`: twice as fast on Normal, 1.5 times on Heroic and Mythic (the owner's call of 2026-11-09; Mythic stays harder than Heroic through its third carrier). Healed through within 10 s: it falls away, nothing else. Not healed through (or its carrier frozen by their own cold first): they are Encased in Rime at once (the cold's own freeze and shatter) and the cold bursts on everyone within 6 yd (the tier's splash cold, 35 or 55, a shatter's bounded splash, so it may chain). Heroic and Mythic: the burst leaps to the nearest other player it may take, with a fresh crust. The tension: leaving the group protects the raid but the carrier's cold climbs alone at the tier's faster pace, so the healers must break it fast. Read on every tier: a crust of ice plates on the body that melts plate by plate as it is healed, its 6 yd burst ring on the ice filling with its clock, a raid-frame debuff badged with the healing left (a percent of the carrier's health), the carrier's own alert (leave the group, the healing left as a number and a bar, the seconds), the frost mark ping in their ear, a crack sound as it closes and falls, a shatter as it bursts | `quench_rime.ts` |
| Living Warmth | The owner's review of 2026-11-09: healing a player RECEIVES lowers their cold, 1 point for every 2 percent of their maximum health healed on Normal, half (1 per 4 percent) on Heroic and Mythic. Only effective healing counts (after any heal absorb and the missing-health clamp, `combat/heal_taken.ts`), so it needs a wound: a full-health loner still freezes, and healing a Living Rime drinks warms nobody. A 400 heal on a 1,200 health body takes about 17 cold off on Normal (about 4 s alone), 8 on Heroic | `quench_life_warmth.ts` |
| Heroic | Every damage number at least Normal's (both 1.75 times the tuning since the tank swap pass of 2026-11-16, Shattering Cold 2.5 times on Heroic and 1.15 on Normal), Rime-Tempered's harder row, contagious cold (a shatter splashes 10 yd and adds 55 cold, was 45, so one careless player sets off a chain) and the slashes' row above | `quench_ids.ts` (`QUENCH_DIFFICULTY`) |
| No banner | The owner's rule of 2026-11-04: the fight calls no raid warning banner. Every mechanic reads in the world (the shore ice, the frost on the bodies, the freeze's block and ring, the cracks, the lines, the blades) with the guardian's yells in chat; each player's own alert (the cold bar, Encased in Rime, Under the Ice, a slash mark, a Rime Splash, Living Rime) stays, as a short title over its bar and number with no sentence under it (2026-11-09: what each asks lives in its tooltip and this journal). None was both without a world tell and lethal if missed, so none was kept | `quench_scope.ts` |
| Mythic | Heroic's numbers and the slashes' row above, plus The Blades Hunt (next row), behind its own dev switch (`/dev heart quench mythic`) | `quench_ids.ts` (`QUENCH_DIFFICULTY`) |
| The Blades Hunt (Mythic) | Once, at a quarter health, a 20 s bar: the guardian stands with its arms raised, past all harm and striking no one, while the four blades cross the lake: a slash every 1.5 s at first and every second by the end, each down a line through a player (the tank too), fixed where it is drawn, 1 s before the blade flies, the same hit with no cold. The cold does not rise (a huddle still warms), the ice does not strain and the cold does not deepen while it lasts | `quench_flurry.ts` |
| One wipe | The fight ends when the guardian stops fighting: every bar, cold mark, crack, hole, slash mark and line gone, the held set out of the water, the blades sunk at home, the shore ice down | `quench.ts` (`resetQuench`) |
| Its fall | The Quench vein and the seal's quarter light as before (seal.ts reads the guardian's death); the shore ice falls and the lake refreezes whole (every hole gone), so the walk back is safe | `quench.ts` (`finishQuench`) |

**Health (sketch, unmeasured).** 43,000 base (about 99,000 after the elite factor), the
Breath's anchor: a 4 to 5 minute fight at the bot raid's measured 400 to 460 a second. The
second Heroic pass (2026-11-05) raised it to 62,000, the balance pass of 2026-11-12 to
112,000 (see the pools per tier).

**Damage per tier (the tank swap pass of 2026-11-16).** The parse pass that morning left Normal
at twice the tuning and Heroic at 1.5625 (its swing 1.25), so a Normal hit outhit a Heroic one.
Both now sit at 1.75 for every mechanic and her swing; Shattering Cold keeps its totals (1.15
on Normal, 2.5 on Heroic and Mythic through `shatterMult`). With the tank taking Rime-Tempered
on top, Normal's raid damage aims back at about 200 a second.

**Damage and cold (sketch, unmeasured).** Anchored to the level-20 cloth reference (about
1,135 to 1,345 health): a shatter about 20 percent (plus Frost-Brittle), the water about
55 percent over its 4 s and never lethal alone, a slash about 27 percent. The cold rewards huddling about a third of the time: an 8 s huddle buys
back about 14 s alone, so the raid huddles, moves, and huddles again.

**The cold's pace (the pass of 2026-11-04, a quick model run, not kept,
over a 270 s fight, phase 2 from 135 s with the deepening).**
Peak cold with the old pace (30 s, fall 6) and the new (24 s, fall 4): a disciplined ranged
player (alone 1 s in every 8.5 s, a 5 s slash mark a minute) 23 to 29; a tank huddling 70
percent of the time and eating every breath 33 to 60; a sloppy player alone 30 percent 28 to
36; a careless one alone 45 percent 28 to 96 (one breath from a freeze); a loner alone 60
percent 76 with no freeze to four freezes. The raid that huddles stays safe; the loner the
old pace forgave now freezes.

Role jobs: the tank keeps the guardian where its breath points away from the raid; everyone
keeps their bar down by huddling in threes and fours and moves the huddle before the ice
gives; nobody stands next to a frozen player; the marked leave the huddle to aim their line
clear of it, then step off; healers cover the water, the shatters and the slashes.

IP check (2026-11-09, Living Rime and Living Warmth): exact phrase on the web and on the
WoW, RuneScape, GW2, PoE and Fandom wikis, plus the tokens: no game use of either. "Rime" is
a Frost death knight talent and "Living X" many things (Living Flame, Living Bulwark, GW2's
Living Ice trophies), both shared vocabulary, never this pair; "Warmth" is a Diablo, Dark
Souls and ESO skill name on its own, generic English. CLEAR.

IP check (2026-10-27, exact phrase plus coined token on the major game wikis): Quenching
Cold, Huddled Warmth, Shattering Cold, Frost-Brittle, Deepening Cold, Crossing Blade and
Encased in Rime returned no game use (CLEAR). Rime Splash (2026-11-04, the splash's mark) is
plain English for a splash of rime (generic, kept).
"Frozen Solid", the first name for the freeze, is a World of Warcraft boss mechanic (the
Frostwrought Dominator's and Melidrussa Chillworn's, the former also a "stand near two
others" rule) and was renamed Encased in Rime before shipping. Under the Ice, Freezing Water,
Groaning Ice, Open Water, Shore Ice, Smith's Blade and The Blades Wake are plain English
(generic, kept). The brief's warnings were kept: no "Frostbite", "Flash Freeze", "Biting
Cold", "Frost Beacon", "Unchained Magic", "Ice Tomb", "Icebound" or "Mirror Image".
Quenching Breath and Tempering Strike were already shipped.

IP check (2026-11-16, the tank swap): "Rime-Tempered" (and "Rimetempered") returned no game use
on the web or the major game wikis (CLEAR; "Rime" alone is a Frost death knight talent and a
Final Fantasy XVI ability, shared vocabulary, never this compound).

### 7.4 Guardian of the Heat

The Hearth's boss (`heart_heat_guardian`, id frozen: its death lights the Heat vein and the
seal's quarter exactly as before), "the well of the first flame". A giant of basalt and
white-gold crystal sunk to its waist in the first wellspring (layout `HEARTH_WELL`),
towering some thirteen yards over the shore (about seven players). It never leaves the
wellspring on any difficulty; the raid fights on the shore all the way round it (the
altar-stone that stood behind it went with Jose's playtest of 2026-11-25, so players stand and
strike from behind too and every mechanic plays out there), and melee reaches it from outside
the lip wall (its body radius a yard past the wall). Rebuilt on
2026-10-27 from the owner's brief (the Ragnaros scale, drawn from his reference: a giant in
its pool, a fist that slams a spot, the pool overflowing and its children walking home);
the first proposal, the heat gauge with its crystals and channel, is gone whole.

**A PROTOTYPE, numbers unmeasured.** Every tunable lives in one table, `HEAT_TUNING` and
`HEAT_DIFFICULTY` in `src/sim/encounters/smith_heart/heat_ids.ts`, so a change is one number.
The code is `src/sim/encounters/smith_heart/heat*.ts`: the coordinator `heat.ts` (the
phases, the overflows' stages, the dev verbs), one module per mechanic, and the pure
geometry `heat_geometry.ts` (the floor, the wellspring, the lanes, the posts) for the bots
and the renderer to reuse.

Three phases on every difficulty, split by two overflows. Heroic and Mythic end with phase 3
like Normal: their extra pressure is the overflows' full adds (Normal has only two slower Wellspawn in the first), the Seedflames, faster cinders, a
quicker Wheel and a quarter more damage, never a fourth phase.

**The rework of 2026-11-18** (Duallam's playtest of 2026-11-17: "you barely need to move",
"replace it with waves of lava from the middle, with gaps to run through"): the Wheel of the
Hearth, Mythic-only before, now turns on every tier and in every fighting phase, its pace per
tier; the overflows' rivers are gone, replaced by the lava waves (rings of lava rolling out of
the wellspring, each parting in two corridors); the waves are drawn as walls of real fire
(`src/render/smith_heart_fx/heat_lava_wall_fx.ts`, the owner's explicit ask). Damage floors at 70 and 40 percent: the
guardian cannot be pushed past an overflow before it happens.

| Piece | Rule | Where |
|---|---|---|
| The entrance | The owner's ask of 2026-11-09 ("AAA y powerful VFX"). Until the raid first comes near, the guardian stands in its wellspring as cold coal: held by the encounter (`encounterHeld`), not hostile, nothing harms it. The first living player within `HEAT_INTRO.reach` (58 yd) of the wellspring, the anvil bridge's east end, wakes it: a scene of `HEAT_INTRO.seconds` (13 s) in which it stays untargetable and unpullable (a raider at its lip pulls nothing), its line yelled at `speakAt`, then it is handed back and the ordinary aggro takes it. No camera, no control is taken. It plays once per guardian (a wipe sends it home burning); a fight begun before it woke spends it; `/dev heart heat intro` replays it. The scene's clock rides one aura (`HEAT_AURAS.intro`), so a late joiner starts where it is and one who joins after sees it burning. The pull line stays quiet within `pullQuiet` s of the entrance (the entrance has just said it); every later pull says it | `heat_intro.ts`, `heat_intro_plan.ts` |
| Phase 1 (100 to 70) | The Wheel of the Hearth, Basalt Fist and its Molten Swells, Hearth Flare, Cinder Grip on the tank | `heat_wheel.ts`, `heat_fist.ts`, `heat_flare.ts` |
| Basalt Fist | Every 22 s (first 8 s in; since pass 5, the owner's call of 2026-11-06, a due fist waits while Wakefire lays its bands or any band warns or burns, and while the next run would begin before its swells are done (since 2026-11-18 the same for the Wheel of the Hearth: `floorHoldsFist`, `FIST_SPAN`); it then comes at once and the wait comes off the next one's, never under 11 s, so it waits at most one run and that lookahead and the fight keeps its 22 s rhythm) a 3 s bar, planted, its facing locked on a spot on the shore where a hashed player (never the tank while anyone else stands) stood. The spot shows at its exact 6 yd radius; whoever is inside when the bar ends takes 2,500 to 2,700 (a kill at level 20). Heroic and Mythic mark TWO players (Jose's call of 2026-11-25, `HEAT_DIFFICULTY` `fistMarks`): a second spot where another marked player stands, at least `FIST_TWIN_APART` (16 yd) from the first, slammed with it and rolling its own three swells, so the raid spreads the two. Phases 1 to 3 | `heat_fist.ts` |
| Molten Swell | 0.6 s after the slam three walls of molten rock roll out of the spot, one straight away from the wellspring and one to either side: 32 yd at 10 yd a second, 11 yd wide and 5 yd deep (pass 5, 2026-11-06, the owner's call: 5 and 2.5 before), 380 to 440 to each player a wall rolls over (once). The lanes show with the spot, so the raid already knows the gaps to stand in (the side toward the guardian is clear 5.5 yd past the spot's line, which near the lip is the wellspring itself: there the gaps are the diagonals). A wave just out of the spot never strikes back past it. Fair at the size: from a lane's middle a player is out in under a second at run speed, and the lanes show 3.6 s before a wave rolls; wherever the fist lands the three lanes and the spot cover under a quarter of the Hearth's floor and under half of the melee ring (pinned in `tests/smith_heart_heat.test.ts`) | `heat_fist.ts` |
| Hearth Flare | Phase 1, every 4 s: everyone farther than 22.5 yd from the wellspring's middle (12 yd past its 10.5 yd lip) takes 260 to 300 and is Flare-Scorched (25 percent more Fire and other magic damage taken, 8 s). The raid fights close. In phases 2 and 3 it strikes only the guardian's own target when that one stands out of reach | `heat_flare.ts` |
| Wellspring Fire | The whole fight: whoever stands inside the lip burns, 120 to 140 every half second | `heat_flare.ts` |
| Cinder Grip | The tank's stacking burn: every landed swing adds a stack (Fire a second each, per tier on `HEAT_DIFFICULTY` `gripPerTick`: Normal 15, Heroic 18, Mythic 21, so 75, 90 and 105 a second at the swap's 5 stacks; 15 s, with no limit to the stacks since the owner's call of 2026-11-30, because at 10 a tank who never swapped held at about 150 a second; `heat_grip.ts` sets the tier's burn on the template's stack each tick. 12 on every tier until the owner's calls of 2026-11-26 found it too light and asked Heroic and Mythic for a little more each; 18 until the bot raid of 2026-11-04 measured both tanks burning 90 a second after a swap at 5, 9 until the team's playtest of 2026-11-25 found the tanks' damage too soft: 60 a second at the swap's 5 stacks). The tanks swap around 5. Its swing rides the tier's `swingMult`: 1.5 on every tier since the same playtest (1.15 before, +30 percent) | content `stackPoison`, `HEAT_DIFFICULTY` |
| Cinder Grip held while it hides | The owner's call of 2026-11-27 (the testers' lull: stacks fell off while the fight went quiet). While the guardian is hidden (sinking, under and rising in an overflow: not hostile, `damageImmune`, no swing), every worn Cinder Grip stands still: neither its time nor its next burn runs down, it does not tick, and the tanks come out with the stacks they went in with. The aura aging runs before the encounter in a tick, so `holdGrip` at the end of the fight's pass gives back the tick the next aging takes (clamped to the whole: at most one tick lost over the whole stretch) | `heat_grip.ts` (`holdGrip`) |
| Wellspring Brand | The owner's call of 2026-11-27, the ranged tank hit that keeps the swap going while the guardian is present but lands no swing. Every tier and every fighting phase, on its own clock (`HEAT_DIFFICULTY` `brand`: first 15 s, then every 25 s on Normal; 12 and 22 on Heroic; 12 and 20 on Mythic), whatever the guardian is doing: meleeing, on Basalt Fist's bar, its tank out of reach. `brand.lead` before it (2 s; Mythic 1.5) the tank is told with the tank buster marker (only their HUD shows it, with the buster's anvil in their ear) and a gathering cue on the guardian (sparks off its body, its cast gesture, a low warning); then it hurls the brand: 440 to 500 Fire times the tier's `damageMult` (572 to 650 on Normal, 633 to 719 on Heroic and Mythic: a Hearth Flare and a little more) and the mark, +100 percent Fire, Frost, Nature, Shadow and Arcane damage taken for 30 s (a `spellvuln`, undispellable; Cinder Grip burns double under it). The mark outlasts the gap (as Hammer's Weight's 45 s outlasts its 18 s), so each brand is a swap: one brand is the tank swap alert's count (`HEAT_TUNING.brandSwap`), the other tank taunts before the next, and a tank still marked takes about twice the brand. It never fires while the guardian is hidden: its clock stands still through an overflow and a tell under way is taken back, told again 1 s after the rise (`BRAND_AFTER_RISE`). A taunt during the tell moves the warning to the new tank. Its target is the guardian's own (`aggroTargetId`) on the Hearth's floor; with none it waits. The numbers follow the encounter's existing damage rule (a tuned range times the tier's factor), no new formula. Bots swap on it (`scripts/lib/heart_raid_heat.mjs` `swapAura`, its count in the mark's `value3`). Name IP check (2026-11-27, exact phrase on the major game wikis): "Wellspring Brand" returned no game use (CLEAR); the working name "Forge Brand" was also clear but the Heat's vein is the Hearth, never a forge, so it gave way | `heat_brand.ts`, `HEAT_DIFFICULTY` |
| The overflows | At 70 and at 40 percent: it sinks 2.5 s into the wellspring (untargetable, nothing harms it), the Hearth overflows with its lava waves, then it rises over 3 s, still out of reach. Every 3 s Falling Cinders strike random players (140 to 170; two on Normal, three on Heroic). The overflow lasts as long as its waves (about 22 to 25 s on every tier, `wavesSeconds`) | `heat_overflow.ts` |
| Lava waves | The rework of 2026-11-18, in place of the rivers. Rings of lava roll out of the wellspring's lip one after another, out past the Hearth's farthest wall (`ringEnd` 54 yd; the floor reaches about 52), each a wall `ringDepth` 2.5 yd deep that strikes whoever it rolls over once (420 to 460 before the tier's factor: about 40 percent of a cloth wearer on Normal, 55 on Heroic). Each ring parts in two corridors a quarter turn apart (`ringGaps`, `gapSpread` 90 since 2026-11-24), laid on the Wellspawn's side of the floor (`WELLSPAWN_BEARING`, the mean bearing of their posts, due east toward the door) on every tier, so from inside a corridor every walking Wellspawn is in a ranged hitter's reach for most of its walk (pinned in `tests/smith_heart_heat_waves.test.ts`); a player standing in one as the wall passes takes nothing (`inRingCorridor`). The next ring's corridors glow on the floor from the moment the guardian is under (the first) or the last ring leaves the lip (each next), so the raid walks to them before the wall comes; each ring's corridors sway a hashed 15 to 25 degrees off that side, the other way from the last ring, so the next corridors stand 30 to 50 degrees round from the last ones (still a walk). Close to the wellspring the walk to the next corridor is a few yards; far out it is long, so the raid fights the waves near the lip. Per tier and overflow (`HEAT_DIFFICULTY` `waves`: rings, first after, then every, speed, corridor half width): Normal 4 rings, 3.5 s, 4.5 s, 8 yd/s, 4.5 yd, then 5, 3.5, 4, 10, 3.75; Heroic 5, 3, 4, 9.5, 3.5, then 6, 3, 3.4, 11.5, 3; Mythic its own since Jose's call of 2026-11-25: 5, 3, 4, 9.75, 3.5, then 6, 3, 3.4, 12, 3. The second overflow is always quicker and narrower, noticeably faster since 2026-11-25 (it was 9, 10.5 and 10.5); a body walking to the next corridor still makes it (pinned) | `heat_waves.ts`, `heat_geometry.ts` |
| Wellspawn (every tier) | Four children of the flame climb out at the room's edge in each overflow on Heroic and Mythic, and walk to the wellspring (2.4 yd a second since 2026-11-18, 3 before; walked by the encounter). Normal since the owner's call of 2026-11-27: two of them (the first two posts) in the first overflow only, walking at 70 percent of Heroic's speed (1.68 yd a second, `spawnSpeedMult`: an untouched one takes about 21 s to the lip against Normal's 22.4 s first overflow, about 15 s on Heroic), and nothing in the second (no Wellkeepers, no Cinder Trails; `HEAT_DIFFICULTY` `overflowAdds`). They slow as they lose health, crawling from half health down (15 percent of their speed), and every slow, root, stun and control works on them. One that reaches the lip feeds the guardian 3 percent of its health and blasts the raid for 380 to 420. They walk while the raid dodges the lava waves (since 2026-11-18 the overflow lasts as long as its waves, no longer until they are dead); survivors dive in when it ends, each feeding it | `heat_wellspawn.ts` |
| Wellkeepers (Heroic, second overflow) | Two keepers rise by the wellspring and must be tanked. Every 10 s each puts a Kindling Mark on a player; 5 s later that player trails fire for 8 s (Cinder Trail: patches 2.5 yd wide that burn 15 s, 80 to 95 a second to allies, and heal a Wellspawn in them 8 percent of its health a second). The marked player leaves the group and the children's path. They sink back when the overflow ends | `heat_wellspawn.ts` |
| Live Coal (Heroic and Mythic) | The owner's design of 2026-11-24 (his "living bomb"; the name is plain English, never the other game's). Every 50 s of fighting (`coalEvery`, first 20 s in; its clock stands still while the guardian is sunk, so never in an overflow, and every coal goes out, nothing bursting, as it sinks) through phases 1, 2 and 3, two hashed players each carry a live coal out of the wellspring: never a tank (the guardian's target, nor anyone who has worn Cinder Grip this pull), never as a Wheel of the Hearth begins (it waits while a Wheel is on the floor or due within 3 s, `coalWheelGap`, and a Wheel waits 3 s after it). The coal is a heal absorb of 420 times the tier's damage factor (604 on Heroic, about a quarter of a 2,150 health raider) and burns its bearer every second (38 to 44, 55 to 63 on Heroic); healing through the absorb puts it out. Another player within 2 yd (`coalLeapR`), never a tank, takes it, the absorb it has LEFT and its fuse with it (nothing resets), and 140 to 160 (201 to 230 on Heroic); just set and after a leap it rests 1.5 s (`coalGrace`: a breath to step out of a clump) and never goes straight back to the one it left within 4 s (`coalBackGrace`). Not out in 12 s (`coalSeconds`), it bursts on everyone within 7 yd (`coalBurstR`), its bearer too (carried off the Hearth's floor alive, it bursts there at once): 640 to 700 times the tier's punishing factor (800 to 875 on Heroic: heavy, never a level-20 cloth wearer's whole health). One aura carries it to every client (`HEAT_AURAS.coal`, a `heal_absorb`: the absorb left in `value`, its whole in `value2`, the fuse in `remaining`); everyone sees a molten arrow over each bearer (every tier, never hidden by a graphics setting), the 2 yd leap ring at their feet and, over the fuse's last 4 s, the burst's reach filling; the bearer's own arrow is half again as large and a small chip beside the action bar gives them the absorb left and the fuse (no banner) | `heat_coal.ts`, `src/render/smith_heart_fx/heat_coal_fx.ts`, `src/ui/hud/dungeon/coal_alert_view.ts` |
| Phase 2 (70 to 40) | Hearthseeds, Wakefire, the fist | `heat_seeds.ts`, `heat_zones.ts` |
| Hearthseeds | Every 30 s (first 6 s in) the guardian scoops molten rock out of the wellspring and hurls a seed where each player stands (at most ten): each spot shows at once, the seed strikes it 2.2 s later (`seedFlight`; the thrown meteors are the seeds). It throbs 10 s, then bursts: up to 520 at the seed, falling off with the square of the distance to nothing at 22 yd. The raid drops them together and runs | `heat_seeds.ts` |
| Seedflames (Heroic) | Each burst hatches a small fire elemental fixed on one hashed player; the raid burns them down together | `heat_seeds.ts` |
| Wakefire | Phases 2 and 3, every 34 s (first 16 s into phase 2): the floor ignites in three bands round the wellspring (from its lip: 10.5 to 21.5 yd, 21.5 to 33.5, 33.5 and out), always from the guardian outward (melee, casters, the far shore). Each band warns 4 s, ignites (900 to 1,000 to everyone in it) and burns 2 s more (220 to 260 every half second); the next begins its warning 2.5 s after the last, so the raid steps into the band that has just burned | `heat_zones.ts` |
| Phase 3 (40 to 0) | The Rolling Cinders, Wakefire, the fist | `heat_cinders.ts` |
| Rolling Cinder | Every 45 s (first 8 s in) a great living fireball falls on the shore, anywhere round the wellspring since 2026-11-25 (`SHORE_POINTS`, kept off the lip wall and the hall's crystal clusters and ember boulders; east of the well only before) (2 s of warning, 300 to 340 within 4 yd, the spot burning 8 s; at most six burn at once, the oldest going out), then rolls after one hashed player (Hunted shows who; 3.2 yd a second on Normal, 4.4 on Heroic, nothing slows it). If it reaches them they die and those within 3 yd take 600 to 700; the cinder is spent. Its quarry gone, it picks another. It is a ward: any strike lands one point and knocks it 6 yd back, then Cooling Crust holds it against knockback for 5 s, so the raid assigns who strikes it and when. Nothing kills it. The soft enrage (2026-11-12): once phase 3 has run 180 s on Normal, 240 s on Heroic and Mythic (the fight clock), they fall every 20 s instead (a longer wait already running is cut to 20 s); the cap stands | `heat_cinders.ts`, `heat_cinder_ward.ts` |
| Wheel of the Hearth | Every tier and every fighting phase since the rework of 2026-11-18 (Mythic only, phases 2 and 3, before): the shore is cut in four 45 degree wedges IN FRONT of the guardian (toward the door, north round to south) and the same four mirrored BEHIND it (`WHEEL_ARCS_DEG`, Jose's call of 2026-11-25, in place of the even quarters of the same morning). On each side three turn red, warn, erupt (900 to 1,000 to everyone in them past the lip) and burn 1.5 s more (220 to 260 every half second); one stays dark. The front's safe wedge and the back's are picked apart (hashed, each its own salt: `wheelSafes`), so the melee behind and the ranged in front each read their own side. The rounds run back to back: as one erupts the next shows, each side's safe wedge one or two over on its own side (hashed, never round the far side of the wellspring). Since Jose's playtest of 2026-11-24 (after the lip wall pushed the shore two yards out) the way to it, that slice and the one crossed to reach it (`wheelCrossing`), only flares `wheelDouse` (0.2 s, under one burn tick) and goes out, so the next safe slice reads safe at once and the raid crosses with the round's whole warning (before, the fire burned on it for the whole 1.5 s, leaving Heroic 2 s and Mythic 1.5 s); a run's last round burns every red slice its whole time. Per tier (`HEAT_DIFFICULTY` `wheel`: first run into a phase, then every, a round's warning, rounds): Normal 12 s, 34 s, 5 s, 3 rounds; Heroic 10, 30, 3.5, 3; Mythic 10, 28, 3, 4. It and Wakefire never share the floor: a due one waits out the other, and each start spaces the other past it and a Basalt Fist's whole span (`spaceRuns`), so the fist always lands between them. The Hearthseeds wait out both, and both wait out the Hearthseeds (the raid runs from them first) | `heat_wheel.ts`, `heat.ts` |
| Normal's damage | The team's playtest of 2026-11-25 ("Normal hits too soft, the tanks most of all"): every mechanic's `damageMult` 1.15 to 1.3 (the lava waves 546 to 598, Hearth Flare 338 to 390, a Falling Cinder 182 to 221), the swing 1.15 to 1.5; the lethal punishments (`punishMult`: Basalt Fist, the Wheel's and Wakefire's ignite) where they were | `HEAT_DIFFICULTY.normal` |
| Heroic | A quarter more damage on every mechanic, the overflows' full adds (four Wellspawn in each, at full speed, and the second's Wellkeepers, against Normal's two slower Wellspawn in the first), the Seedflames, the Live Coals, three Falling Cinders, faster cinders, a quicker Wheel, quicker and narrower lava waves | `HEAT_DIFFICULTY` |
| Mythic | Heroic whole with a quicker Wheel of four rounds, one more `HEAT_DIFFICULTY` row, behind its own dev switch (`/dev heart heat mythic`). Ideas not built (2026-11-18): the Wheel keeps turning through the lava waves; one corridor per ring on the second overflow; a Wellspawn that reaches the lip lays a burning patch on the next ring's corridor | `heat.ts` `setHeatDevTier` |
| One wipe | The fight ends when the guardian stops fighting: every bar, footprint, add and mark gone, the wellspring calm | `heat.ts` (`resetHeat`) |
| Its fall | The Heat vein and the seal's quarter light as before (seal.ts reads the guardian's death) | `heat.ts` |

Every filling floor mark (the fist's spot, a Rolling Cinder's fall, a Live Coal's burst
reach, the Hearthseeds' field) is full at the very instant the sim strikes: its fill runs from
the frame its object arrives (the painters scan the moment the roster changes, never up to a
tenth of a second late), a Hearthseed's whole reach sweeps out with its core (it swept only
half way before), and over its last half second (`heatTelegraphFinal`) its rim blazes
white-hot and the mark flares, peaking at the strike, on every tier (Jose's playtest of
2026-11-25: a circle burst before its fill read as done). The melee's shore terrace round the
lip writes no depth, so every mark laid on it draws over it (it hid a seed's crater and
other floor marks before).

Everything the client draws rides existing entity fields (no wire or `IWorld` change): the
guardian's phase and stage on its state aura (`value`, `value2`, the stage's clock in
`remaining`), its sinking as `hostile` off; the wellspring as a claim object whose template
says calm or overflowing; the fist's spot, the lanes, the rolling waves, the lava waves'
rings (moving objects on their first corridor's line, `front` yards out, their corridors in
the template) and the next ring's corridors, the seeds, Wakefire's bands, a cinder's fall and every burning patch as objects whose template
carries their state and time (a radius or half width in `scale`); the adds as mobs; the
marks as auras.

**Health (sketch, unmeasured).** 43,000 base (about 99,000 after the elite factor), the other
guardians' anchor. Two overflows of about 22 to 25 s each (their waves) and their sinking and
rising add about 55 s to a 4 to 5 minute fight. The
second Heroic pass (2026-11-05) raised it to 64,000, the balance pass of 2026-11-12 to
77,000 (see the pools per tier).

Role jobs: the tank holds it from the shore, inside its reach, and swaps on Cinder Grip and on
each Wellspring Brand (the other tank taunts before the next brand);
everyone stays within 22.5 yd in phase 1, leaves the fist's spot and stands in the gaps
between the lanes, and walks to the Wheel's dark slice round after round; through an
overflow everyone stands in a corridor of the next lava wave as it passes (close to the
wellspring, where the next corridors are a few steps round) and heals through the bolts, and the raid slows and burns the Wellspawn before they reach the lip (Normal's two in the
first overflow only) while on Heroic the marked player trails fire away from them; on Heroic a coal's bearer keeps 2 yd from
everyone (and the raid from them, the Wheel's crossing too) while the healers break its
absorb; in phase 2 the raid drops the seeds together
and runs, and steps into the band that has just burned; in phase 3 the assigned strikers knock
each cinder back off its quarry, one after another as the crust wears off.

IP check (2026-10-27, exact phrase plus coined token on the major game wikis): Basalt Fist,
Molten Swell, Hearth Flare, Wellkeeper, Wellspawn, Seedflame, Rolling Cinder, Cinder Grip,
Hearthseed, Wakefire and Kindling Mark returned no game use (CLEAR). Rejected and renamed:
"Hearthling" (Stonehearth's people) and "Cinderfall" (a rare elite in another MMO) gave way
to Wellspawn and Cinder Scorch; "Flame Seed" (a fan game's item) gave way to Hearthseed.
Cinder Trail, Falling Cinder, Wellspring Overflow, Fed Flame, Hunted, Cooling Crust,
Flare-Scorched, The First Wellspring, The First Flame and Wellspring Fire are plain English
(generic, kept). Live Coal and Coal Burst (2026-11-24, exact phrase on the major game wikis:
no game ability found) are plain English too (generic, kept); the owner's working name,
"Living Bomb", is the other game's spell and was never used. The brief's warnings were kept: none of Ragnaros's coined names.

### 7.5 The Masterless Strength (final)

- Look (phase 2J, section 5.17): the mountain's heart, a great crystal with the four veins
  turning inside it, binding the room's rocks into a colossus of floating mountain over
  the Anvil of the World as the raid first arrives; the body until its own model. Its
  seams and halo now burn in the colour of the quarter it drinks (white-gold in the ring).
- **The approved design (the owner, 28 Oct 2026; the team doc's tab "5. The Masterless
  Strength", "Fight design").** The boss fights on the Anvil's four quarters (section
  5.21); the quarter it stands in is the strength it drinks, and four rules make the tanks
  drag it from quarter to quarter. Each quarter has ONE type of mechanic; the Anvil is the
  fight's ONLY group damage share (solo step-on soaks are fine). Removed by the owner:
  hiding behind columns, golems, any second group damage share. The earlier altar-drag
  sketch (form choice at an altar, altar drags, adds at every 25 percent) is superseded.
- **Part 1, built (this section).** The rules and the four kits on Normal, Heroic and
  Mythic, the base form, the dev verbs, the raid HUD, the warnings, the tooltips and the
  kits' look. **Part 2, built (28 Oct 2026, below "Part 2"):** the intermissions at 70 and
  40 percent with their Splinters, the poured elements, the 15 percent final phase's mix and
  its soft enrage. **Not built:** the Mythic hidden phase (its hook only), loot (the base
  form's extra item: the state aura carries the base form as its hook), the final models.
  The voice is built (section 7.6).

**A PROTOTYPE, numbers unmeasured.** Every tunable lives in one table, `FINAL_TUNING` and
`FINAL_DIFFICULTY` in `src/sim/encounters/smith_heart/final_ids.ts`, so a change is one
number. The code is `src/sim/encounters/smith_heart/final*.ts`: the coordinator `final.ts`,
the rules `final_rules.ts`, one module per quarter (`final_heat.ts`, `final_quench.ts`,
`final_breath.ts`, `final_hammer.ts`), the scope and the leaf. Health 72,000 base (about
166,000 after the elite factor; 70,000 until the second Heroic pass of 2026-11-05). Its own swing cleave, Forge Fist (110 degrees, 9 yd, every
third landed swing), is its frontal; the sketch's Forge Wrath and Forge Pour are gone. It
cannot be controlled or slowed: only its own planted bars hold it (no Taking Root since 2026-11-19).
Its body (the team's playtest of 2026-11-25, "make the boss hitbox bigger: melee feel in range when
they aren't"): the template authors a 5 yd `bodyRadius` (`FINAL_BODY_RADIUS`), so melee reaches it from
8 yd off its pivot (was the stock 5, inside its 20 yd colossus's stance), its own swing a yard past
that, it settles 6.5 yd off its tank (was about 10, out of the tank's own reach), and its target circle
is drawn at that edge (`render/selection_ring.ts` `BODY_EDGE_RINGS`); Forge Fist and Mythic's Numbing
Frost off it keep their 9 yd from the pivot.


**The rework of 2026-11-18 (the team's review of 2026-11-17, the owner's design).**
The team read the old fight as "every mechanic a buff on its bar", the Quench's
cold as a mechanic of the ice quarter alone and the Breath's push as blowing the
wrong way, and asked for the guardians' best mechanics on the final boss,
interacting. What changed:

- **Its own, all fight:** Forge Fist (its swing cleave, the frontal) and Weight
  of the Anvil (the fight's ONLY group soak, now on one clock all fight
  wherever it stands: every 60 s on Normal, 45 on Heroic, 32 on Mythic, the first 30 s in; Mythic's turning Anvil kept; Heroic's Crushed removed on 2026-11-20).
- **The woken stars** (`final_stars.ts`): the first time it enters a quarter, that
  quarter's guardian's star mechanic WAKES and stays awake for the rest of the
  fight, in the order the raid drags it round. The star of the quarter it stands
  in runs at full pace, the others at `reducedPace` (0.5: their clocks count down
  at half speed); in the ring all run reduced.

| Star | Quarter | Full pace (Normal) | Heroic | Mythic |
|---|---|---|---|---|
| Wake the Stone (`final_pillars.ts`) | Hammer | every 18 s a volley: a 2 s warning spot under 1 hashed player in the quarters (never the ring), then a pillar bursts out (250 to 290 and a throw to whoever stays). Pillars are round combat walls (bodies and sight) and STAY until a Crossing Blade shatters them. Cap 8 standing; a volley that finds the cap met rings Stone Thrum through every pillar onto the raid (330 to 370) | 2 a volley (3 until the Heroic bot raids of 2026-11-18), cap 7, Thrum 520 to 580 | 3, cap 6, Thrum 640 to 700 |
| Sky Strike (`final_sky.ts`) | Breath | every 13 s: a strike under 1 hashed player (their own alarm); 2.2 s, 3.5 yd, 300 to 340 | 3 marks, plus 1 laid beside the pillar nearest the boss (the lightning seeks the stone; on Normal too, 1 mark plus 1 by the stone, since Jose's playtest of 2026-11-20: "otherwise the pillars make no sense"; none from the Heroic bot raids of 2026-11-18 until then); its leaders reach down from the gathering storm onto the pillar's crown through the warning | 3 marks, plus 2 laid beside the pillars nearest the boss |
| Crossing Blade (`final_blades.ts`) | Quench | every 15 s a round of 1 blade: a sword of ice rises on the rim beside its mark (30 to 70 degrees round from the mark's bearing, within its online reach) and its line runs from it through the mark to the far rim, following the mark for 4 s and locking 0.8 s before it flies (0.5 s). Everyone on it 300 to 350; it SHATTERS every pillar its line crosses | 2 blades a round, 3.5 s aim | 2 blades, 3 s aim |
| Fire Whirl (`final_heat.ts`) | Heat | every 15 s, 2 tall turning columns of fire (4 yd, 2 s rise, 10 s run at 6.3 yd a second since Jose's playtest of 2026-11-19, 4.5 before it, 300 to 340 at most once a second) | 2 (3 until the Heroic bot raids of 2026-11-18) | 3 |

- **The interactions** (the team's ask): a Sky Strike whose spot falls within 6.5 yd
  of a standing pillar runs into it: Arcing Stone, a 9 yd ring of lightning round
  the pillar on the floor from the moment the strike is laid, lands with it (380 to
  420), and the pillar is left **Storm-Charged** (the owner's call of 2026-11-18):
  while it stands it pulses the WHOLE raid every 5 s, summed per charged pillar
  (since Jose's playtest of 2026-11-19, which never noticed it: 64 to 76 a pillar on
  Normal after its x1.15 since the lightning seeks the stone there too (2026-11-20; 90
  to 110 before), 130 to 150 on Heroic, 156 to 180 on Mythic; one is felt,
  three or four are urgent but healable for a while; a ring races out over the room,
  a crack of thunder, and each player struck flashes; 26 to 30 every 4 s before it),
  and its ground is electric: whoever stands within 5.5 yd of it is bitten every
  second for 50 to 60 nature before the tier's factor (Charged Ground: a hard-edged
  storm ring on the floor, arcs crawling over it). A Crossing Blade shatters
  every pillar its line crosses (the marked player leads the line through them, the
  charged first). So the order of the quarters is the strategy: wake the Quench (the
  blades) before the storm, or the pillars charge with nothing to break them.
  Proposed, not built (it would want a clean tell): a Fire Whirl passing through a
  charged pillar's ring could take its charge and become a storm-whirl.
- **Removed** (the owner's call of 2026-11-18, point 5 amended the same day): the
  Quench's cold (Quenching Cold, Encased in Rime) and the Breath's wind (Bellows
  Wind, Pressed to the Rim). Every other quarter mechanic stays, still only while
  the boss stands in its quarter: Basalt Fist and its Molten Swells, Ember Mark
  (Heroic), Forge Fire (Mythic), Groaning Ice (Heroic), Numbing Frost (Mythic),
  Leaping Bolt (now every 14 s, was 11: the strikes share the quarter), Drawn
  Lightning (Heroic), Storm Orbs (Mythic), Tremor Cracks (now every 13 s, was 10:
  the rises share the floor), Stone Shell (Heroic). The Fire Whirls moved out of the
  Heat kit into its star. Leaping Bolt and Sky Strike read apart: the bolt is a bar
  on the boss and a violet reach round its target, a strike a colder white spot on
  the floor with a bolt out of the sky.
- **Poured elements** (part 2): a Splinter alive at its call's end pours its
  quarter's star in: woken if it slept, at full pace wherever the boss stands.
- **The final phase** (15 percent): all four stars wake and run at once at
  `finalPace` (0.75) with their interactions; the mix of one ability in turn is
  gone; the Anvil keeps its own clock; Masterless Fury as before.
- **Overload in the world** (`render/smith_heart_fx/final_overload_fx.ts`): as the
  bar of the quarter it drinks fills, a shell of strain swells and cracks round the
  body in the quarter's colour, the quarter's floor cracks throb harder, and from
  three quarters full (`FINAL_OVERLOAD.eruptAt`) the quarter's wall landmark erupts
  (its light flares, its element is thrown up off it); the burst is the wave of
  light out of the body. The HUD panel stays.
- **Mythic, ideas only** (not built): blades that chain from where the last ended
  (the Quench guardian's own Mythic), a charged pillar's pulse that also arcs to a
  neighbouring pillar, whirls that split when they cross a strike.

Every number lives in `FINAL_TUNING` and `FINAL_DIFFICULTY` (`final_ids.ts`). Names:
Wake the Stone and Stone Thrum are the Hammer Council's, Sky Strike and Breaking
Storm the Breath's, Crossing Blade the Quench's, Fire Whirl the final's own; Arcing
Stone and Storm-Charged were IP-checked on 18 Nov 2026 (exact phrase on the game
wikis and a general search: no game use; plain English). Tests:
`tests/smith_heart_final_stars.test.ts` (each star, the pace, the pillars and their
cap, strike plus pillar, blade plus pillar, the charged pulse, the pours, the final
phase, each tier, determinism, the wipe) and
`tests/smith_heart_final_stars_wire.test.ts` (the online mirror).

The sections below describe the fight as built before the rework where they still
hold; where they disagree (the cold, the wind, the poured elements, the final
phase's mix), the rework above wins.

| Rule | How it works (Normal unless said) | Where |
|---|---|---|
| Overload | One bar per quarter (every number in one table, `FINAL_OVERLOAD`). The bar of the quarter it stands in fills (empty to full in 60 s, slowed from 40 after Jose's playtest of 28 Oct 2026) and pulses the raid every 4 s, harder the fuller it is (35 to 40 at empty; at full 80 to 91 on Normal, 105 to 120 on Heroic and Mythic before their factor, each tier's `pulseRise`, 45 and 70, since 2026-11-12; 60 to 70 and up to 370 until the bot raid of 2026-11-04, whose pulses alone outran two healers and wiped a raid that moved the boss on time); full, it bursts on everyone and empties: 700 to 800 on Normal (survivable with healing), 1,050 to 1,200 on Heroic (heavy), 4,500 to 5,200 on Mythic (lethal: only a big personal defensive lives, effectively a wipe). The tooltip says which; the Overload panel turns a bar three quarters full hostile (no banner since 2026-11-09). Away from its quarter a bar drains at a third of the fill speed; in the ring nothing fills. Bouncing between two quarters bursts within about two and a half minutes; a rotation through four never passes one visit's fill | `final_ids.ts` `FINAL_OVERLOAD`, `final_rules.ts` |
| Vein Shock (Heroic, Mythic) | Every quarter change hits the raid (180 to 220) and leaves Vein-Shaken (20 s) on everyone struck; a change while still shaken hits three times as hard | `final_rules.ts` |
| (Taking Root, removed) | Until Jose's playtest of 2026-11-19 the boss rooted on entering a NEW quarter (10 s, then 6). Removed on every tier the same day ("when you want to move it further it is very annoying"): the boss can be dragged at all times; only a planted bar (the Anvil, Basalt Fist, Leaping Bolt) holds it, for that bar alone, and no planted bar begins while it is dragged. A quarter change shifts the light (`FINAL_CUES.shift`) | `final_rules.ts` |
| Heart Unbound | In the central ring above 15 percent it gains a stack every second and every second deals 45 to the whole raid for each stack: drag it through, never park it | `final_rules.ts` |
| The base form | The first quarter it enters is its base form for the fight (the state aura's `value2`; the extra loot item's hook) | `final_rules.ts` |
| Home | Its home is always its authored spot, the middle of the Anvil facing the terrace (`finalHome`). A reset, a wipe's evade and a fresh claim bring it there with no fight state, no quarter, bar, root or centre stacks; a dev move to a quarter moves the boss, never its home (it used to, which left it walking home to a quarter after a wipe). Pinned offline and over the server's chat path (`tests/smith_heart_final_home.test.ts`) | `final.ts` |

| Quarter | Normal | Heroic adds | Mythic adds |
|---|---|---|---|
| Heat (dodge and place) | Basalt Fist every 16 s: a quick bar on a hashed player's spot (1.9 s Normal, 1.7 Heroic, 1.6 Mythic since Jose's playtest of 2026-11-19; 3 s before it) (6 yd, 2,200 to 2,400), then three Molten Swells roll out of it (the Heat guardian's own objects, lanes and numbers, all the way to the Anvil's rim since the same playtest, 32 yd before it; 11 yd wide and 5 deep since its pass 5, shared on purpose so both read alike). (Fire Whirls moved to the Heat's star on 2026-11-18: see the rework above) | Ember Mark every 22 s: up to three ranged players (12 yd or more from it, never the tank); 6 s later embers drop at their feet and smoulder 30 s (5 yd, 150 to 170 a second): stack the marks in one corner, then move out | Forge Fire: its frontal leaves a pool of fire (4 yd, 20 s) where it struck |
| Quench | (its cold removed on 2026-11-18; its star is Crossing Blade) | Groaning Ice every 18 s: the floor cracks under two hashed players (4 yd); 3 s later it breaks and whoever stands on it falls Under the Ice (600 to 680, stunned 3 s) | Numbing Frost: its frontal slows everyone it strikes by 75 percent for 6 s |
| Breath (spread) | (its wind removed on 2026-11-18; its star is Sky Strike) Dust Devils (Jose's playtest of 2026-11-19: the quarter's whirlwinds were dressing that did nothing): every 20 s (first 9 s in) 2 on Normal, 3 on Heroic and Mythic rise a few yards off hashed players (2 s of warning, a storm footprint), then wander the floor for 9 s at 5 yd a second (a hashed turn every 3 s); whoever one touches is thrown 8 yd out of it and takes 130 to 150 nature (at most once in 2 s); the throw SLIDES the body out over 0.6 s, eased out and lifted on a short hop, an unbreakable root held while it slides (the team's playtest of 2026-11-25: the old one-tick knockback read as a teleport backwards; `final_heat.ts` `throwOutOfDevil` on the Breath's `breath_shove.ts`, every knockback immunity still holding); drawn as the Heat's fire tornado in wind (white, pale sky blue, grey dust, wind streaks). Leaping Bolt every 14 s (11 until the rework): a 2 s bar on a hashed player; it leaps to every player within 6 yd of anyone struck, each leap half again as hard (300 to 340 first) | Drawn Lightning every 22 s: two marked players for 6 s; every second it arcs to everyone within 8 yd of them (200 to 230) | Storm Orbs every 25 s: three orbs round it; each must be stepped on within 8 s (one player: 250 to 280; two or more on it: each twice that), or it bursts on the whole raid (450 to 500) |
| Hammer | Tremor Cracks every 13 s (10 until the rework): under three hashed players (4 yd), erupting 2.5 s later (500 to 560). Weight of the Anvil (the boss's own since 2026-11-18: all fight, wherever it stands, every 50 s on every tier since Jose's playtest of 2026-11-20 ("it comes too much"; 35, 30 and 28 from 2026-11-19, 60, 45 and 32 before it; every 25 s in the Hammer only until 2026-11-18): a 6 s bar on a hashed player, its 6 yd circle FOLLOWING them (their anvil mark and personal arrow) until 1 s before it falls, then planted, so the raid gathers on that player (Mythic's turning mark follows nobody); its tier's `anvilTotal` split between everyone under it (Normal 4,200 and Heroic 5,600 since it came more often on 2026-11-19, Mythic 6,600; Normal 5,600 and Heroic 6,600 before) (half as much again each with fewer than three); nobody under it: 1,000 to 1,100 to everyone on Normal, 1,500 to 1,600 on Heroic and Mythic (each tier's `anvilMissMin`/`anvilMissMax`; 1,500 to 1,600 everywhere until 2026-11-12). The total was 9,000 until the bot raid of 2026-11-11: 900 a body with all ten under it, 70 to 77 percent of a fresh cloth pool, killed the cloth whenever one raider was missing; 660 is the raid's soak band, about 55 percent | Stone Shell every 20 s: three hashed players absorb their next 600 healing. Crushed was removed on Jose's call of 2026-11-20 ("people can soak without problems"): the whole raid soaks every Anvil at an even share. Four Tremor Cracks | The turning Anvil: its mark turns round the boss through its bar (11 yd out, 25 degrees a second) |

Difficulty multiplies every mechanic's damage (Normal 1, Heroic 1.1, 1.2 until the bot raid's Heroic pass of 2026-11-05, Mythic 1.3); Mythic
carries every Heroic rule. A new tier is one `FINAL_DIFFICULTY` row, never a branch on a
tier's name. The raid has no heroic or mythic tier of its own yet: `/dev heart final
heroic|mythic` switches a run (section 11).

**What every client reads** (no wire or `IWorld` change; pinned through the real server
into the online mirror by `tests/smith_heart_final_wire.test.ts`): the zone, the base form
and the switch mark's seconds on the boss's state aura; the four bars as four auras
(`value` 0 to 100, `value2` the trend); Heart Unbound as an aura; the bars as
cast bars (Basalt Fist the Heat guardian's own cast); every footprint as an object (Basalt
Fist's spot, lanes and waves the Heat guardian's); the marks as player auras; the gale as
the wind kernel's aura, told from the Breath guardian's by its tag.

**The Overload ring in the room's centre** (Jose's brief of 2026-11-20, replacing the
HUD's four bars; `src/render/smith_heart_fx/final_overload_ring.ts`, its pure plan
`final_overload_ring_core.ts`, pinned by `tests/smith_heart_overload_ring.test.ts`): a
great engraved ring inlaid in the floor round the central well, where the boss stands at
the start, fills like a clock hand's sweep (from the room's north, clockwise) with the bar
of the quarter the boss drinks, in that quarter's colour (`HEART_QUARTER_PALETTE`: the
Heat's red-orange, the Quench's ice blue, the Breath's storm violet, the Hammer's sand
gold); the well's glow and a light column over it rise with it. No text floats over the
well (Jose's playtest of 2026-11-20: no percent, no quarter name, no stack count; the
ring's sweep and colour alone read). A quarter change recolours it at once and shows that
quarter's own bar. From four fifths full it flickers, throws sparks, the rest of the track
burns danger-red and the warning sounds (the fight's crystal strain, at four fifths and
again at nine tenths). With the boss in the central ring before its final phase the whole
ring turns red and pulses. Held and
dimmed through an intermission, off in the final phase. It draws on every tier (the low
tier sheds the sparks only; reduced motion keeps a steady light, no flicker), read off the
same boss auras (no wire or `IWorld` field). It lights while the fight's state aura stands on the
boss (`finalFightEngaged`): online a mob's in-combat bit is never mirrored, and reading only
a cast, a wound or a blow made the ring, its column and the well's glow blink out between
the boss's blows (Jose's playtest of 2026-11-20). When a bar reaches 100 percent the ring explodes
(Jose's playtest of 2026-11-20), driven by the sim's own Overload Burst cue (`FINAL_CUES.burst`,
the `spellfx` nova `burstBar` emits as the bar empties, the event FinalFx already read for
the body's wall of light; nothing new on the wire): a white-hot flash over the well in a
bloom of the quarter's colour, a shockwave racing over the floor from the ring's outer edge
to the platform's rim (laid on the floor's steps, a thinner faster ring ahead of it), the
column surging up its full height with a bright front climbing it, the ring flaring, held
full a breath and drained back to empty round the dial, a boom from the well (the Anvil's
fall sample, slowed), debris and sparks (`OVERLOAD_BURST`, `overloadBurstLook`). The flash,
the shockwave, the surge and the drain draw on every tier; the low tier sheds the debris and
sparks; reduced motion caps the flash. `/dev heart final burst` (or `final fill <vein> 100`)
sets one off in a pulled fight.

**The raid HUD** (`src/ui/hud/dungeon/heart_final_phase_view.ts`, painted by
`heart_final_phase_painter.ts`): only what has no place on the floor, at the top of the
screen: Vein-Shaken's seconds (Heroic) and part 2's clocks below; it draws on every tier
and whatever the hints setting, and is hidden through part 1 when it has nothing to say. Since Jose's playtest of 2026-11-19 the fight puts NO
personal alert panel on the screen (the old `final_alert_view.ts`, "Crossing Blade: lead it"
in the middle of the screen, is gone): every mark that singles one player out (Weight of the
Anvil, Crossing Blade, Sky Strike, Ember Mark, Drawn Lightning, Bursting Coal,
Wind-Tethered) raises the personal arrow over that player's head, drawn for them alone
(`src/render/smith_heart_fx/final_arrow_core.ts`), beside its floor telegraph and the
marked player's own alarm. The fight calls no raid warning banner (the owner's rule of
2026-11-03, made whole on 2026-11-09: every mechanic reads in the world, on the Overload
panel or on a cast bar; the boss's voice stays in chat). Every tooltip is a
`hudChrome.auraEffect.finalBoss.*` key with the live numbers (`src/ui/final_aura_effect.ts`),
every damage and aura name re-localized (`src/ui/sim_i18n.ts`); the five non-Latin locales
are filled.

**The look** (`src/render/smith_heart_fx/final_kit_fx.ts`, its plan
`final_kit_fx_core.ts`): every footprint at the sim's exact radius through the shared floor
telegraph on every tier (the threat colours; the Anvil and the Storm Orbs in the soak's
gold), the gale's rim band, then the reaction and the impact over them: columns of fire
turning across the floor, pools of embers and forge fire, frost and shattering ice, the gale's
streaks and dust racing the way it blows, lightning leaping between bodies, storm orbs
crackling harder as they near their burst, the great anvil hanging over its mark and dropping
onto it with a shockwave, tremor cracks spitting grit, stone shells and blocks of ice on
bodies, Heart Unbound's blaze, the switch's
shockwave in the four veins' light. The body (`final_fx.ts`) raises its arms over Basalt
Fist's and the Anvil's bars and slams them down as they land, cups its hands over Leaping
Bolt, and an Overload Burst throws a wall of the quarter's light over the whole Anvil.
Particles thin on the low tier, shakes go under reduced motion; footprints, bodies' marks
and the anvil never do. The kit's floor rungs are its own (`FINAL_KIT_FLOOR`), untied with
FinalFx's and HeatFx's on the same floor.

**Tests.** `tests/smith_heart_final.test.ts` (each rule and each ability per tier, the
gating, determinism, a headless full fight per tier dragged round all four quarters and
burned down, the wipe), `tests/smith_heart_final_ui.test.ts`,
`tests/smith_heart_final_wire.test.ts`, `tests/smith_heart_final_kit_fx.test.ts`,
`tests/smith_heart_final_fx.test.ts`, `tests/smith_heart_final_dev.test.ts`.

#### Its own elements (Jose's brief of 2026-11-19 (b))

Jose asked for mechanics of the boss's OWN, not only the four quarter kits borrowed from
the guardians. Three, all elemental, on Normal, Heroic and Mythic. **SKETCH numbers**, all
in one leaf: `ELEMENT_DIFFICULTY` and `ELEMENT_TUNING` in
`src/sim/encounters/smith_heart/final_elements_ids.ts`. The code: `final_strike.ts`,
`final_fusion.ts`, `final_opposites.ts`, tied into the fight by `final_elements.ts`; the
look `src/render/smith_heart_fx/final_elements_fx.ts` (a part of `FinalKitFx`); the
tooltips `src/ui/final_elements_aura_effect.ts`. No wire or IWorld change: the client reads
the auras (stacks in `stacks`, the polarity's element in `value`, the fusion's pair in
`value`/`value2`), the bar, the objects and the cues. No banner and no centre text: the
world, the marked player's own arrow and the sound.

- **Elemental Strike, the fight's tank swap.** Every 8 s (every tier; the first 8 s in) it
  strikes its tank (within 12 yd, never through one of its planted bars) and leaves a 30 s
  stack of the element of the quarter it stands in; each strike refreshes the stacks and
  hits harder per stack, and a strike in another element RE-FORGES the stacks into its own
  (the count carries over, so dragging it on never resets a tank). From 4 stacks the tanks
  swap: about every 30 s, which lines up with the Overload drag (the fresh tank takes it to
  the next quarter). In the ring and the 15 percent final phase the strike carries the last
  quarter it drank (the brief left the choice open; the last quarter keeps the four
  debuffs readable). The debuffs: **Searing Burn** (Heat: a burn every second per stack),
  **Biting Frost** (Quench: slower per stack, capped at 45 percent; from 5 stacks every
  strike plants **Hardening Frost** at the tank's feet, a 3.5 yd ring of frost that
  closes 3 s later and freezes whoever still stands in it solid for 2 s, **Frozen
  Solid**: the tank steps out, and the ring wears the tank's personal arrow and its own
  sound. Never on the strike that re-forges older stacks into frost, so a tank carrying
  stacks into the Quench is never frozen on arrival: Jose's playtest of 2026-11-20 found
  the old freeze, laid by the strike itself, landing the instant the boss entered the
  Quench), **Static Charge** (Breath:
  magic damage taken up 3 percent per stack; from 3 stacks lightning arcs every 2 s from the
  tank to every ally within 6 yd, so the melee spreads off it), **Cracked Armor** (Hammer:
  armour down per stack, never under a quarter of its own). The hit at 1 stack is 330 to
  370 before the tier's factor, growing per stack by 45 / 60 / 70 percent (Normal / Heroic
  / Mythic): resolved, about 400, 950 at the swap's 4 stacks and 1,300 at 6 on Normal,
  which a level-20 tank pool (about 1,700) and its healers carry to the swap and not much
  past it. The burn: 13 / 17 / 25 a second per stack (halved after the first bot raid of 2026-11-19, where 4 stacks ticked a tank down before the swap); the slow: 8 / 10 / 10 percent per
  stack; the arc: 173-195 / 220-248 / 299-338 (30 percent more per stack past the third);
  the armour: 10 / 13 / 15 percent per stack. The look: the element's shell round the
  tank's body (fire licking up, frost crystals crusting it, violet forks crawling it, stone
  plates clinging to it), stronger with each stack and pulsing a warning from the swap's
  count; Searing Burn also wraps the tank in a column of flame tongues under a dark smoke
  plume (its SHAPE reads in the Heat quarter's own orange), and every element shows one
  bright gem per stack orbiting over the head; the debuff with its stack count and its tooltip in the tank's aura bar.
- **Elemental Fusion, on every quarter change.** When the boss settles into a NEW quarter
  in the quarter fight (never the pull's first, an intermission or the final phase), it
  waits until it is free (no planted bar, not being dragged, no Opposing Elements round
  under way), then a 3 s planted bar (`heart_final_fusion`, its arms out, the two elements
  swelling in its fists and lightning leaping between them, drawn together at the end) and
  the pair's combo inside the quarter it entered. The quarter kit holds its clocks through
  the bar (`runKit`), so a combo never lands on the kit's opener. The same pair gives the
  same combo whichever way round:

  | Pair | Combo | What players do | Normal / Heroic / Mythic |
  |---|---|---|---|
  | Heat + Quench | **Scalding Steam**: thick white clouds drift through the quarter for 13 s and scald inside every second | Stay out of the clouds | 3 / 4 / 5 clouds, 109-126 / 165-187 / 208-234 a second |
  | Heat + Hammer | **Magma Rift**: players MARKED (arrow) erupt in 3 s for everyone within 3.5 yd, each leaving a black-crusted lava pool for 20 s | Take the mark away from the raid | 3 / 4 / 5 marks, 299-334 / 462-517 / 585-650, pools 92-109 / 154-176 / 195-221 a second |
  | Heat + Breath | **Firestorm**: a lane rim to rim through a player, then a real wall of flame sweeps it at 28 yd a second | Leave the lane | 1 / 2 / 2 lanes, 437-483 / 572-638 / 988-1,092 |
  | Quench + Breath | **Hailstorm**: 6 s of hailstones into small circles over the quarter (half on players), each landing 1.2 s after its circle | Watch the floor | 2 / 3 / 4 a wave, 230-259 / 330-374 / 416-468 |
  | Quench + Hammer | **Avalanche**: ice and rock spikes run from the wall toward the centre in lanes 9.5 yd apart; the gaps are safe | Stand in the gaps | 5 / 6 / 6 lanes, 391-437 / 506-561 / 832-910; Mythic a second wave in the first's gaps |
  | Breath + Hammer | **Storm Spires**: dark stone spires with violet veins rise and charge for 4 s (the links on the floor from 0.6 s), then lightning leaps spire to spire along every link | Never stand between two spires | 3 / 4 / 4 spires, 368-408 / 473-528 / 728-806; Mythic discharges twice |

  On Mythic every combo leaves an **Elemental Residue** on the floor for 15 s (81-92 /
  91-104 a second; at most 14 at once); on Normal and Heroic everything is gone when it
  ends. The combos' lanes and the spires' links wear their element's paint on the floor (the
  Firestorm's molten basalt, the Avalanche's creeping frost, the links' storm), never the
  plain threat orange. Each combo's look is its own, never a quarter kit's: the steam thick white, the
  lava dark orange under a black crust, the Firestorm a wall of flame, the hail white-blue
  ice balls dropping out of the sky, the Avalanche ice and rock spikes, the spires dark
  stone with violet lightning. Checked against each quarter's own kit: the combo lands
  only after the bar, which holds the kit's clocks (the opener never stacks on it), and
  the woken stars keep their own clocks; the Steam's and the Hail's quarters (the Quench,
  the Breath) carry the lightest kits, the Avalanche's and the Spires' quarter (the
  Hammer) waits for the Anvil (the polarity round never runs near it).
- **Opposing Elements, the polarity pairs.** Every 48 s (the first 42 s in, after the
  first swap; held while a fusion runs, a bar is planted or Weight of the Anvil is due
  within 12 s, so it never overlaps the Fusion or the Anvil), living NON-TANK players (never
  the boss's tank nor a player carrying Elemental Strike) are marked for 10 s: **Fire**,
  **Ice**, **Earth** or **Lightning**. Fire and Ice are opposites; Earth and Lightning are
  opposites. Always an even count in matching opposite pairs: 4 on Normal (2 pairs); on
  Heroic and Mythic EVERY living non-tank (the manager's feedback of 2026-11-20; 8 in a
  ten-player raid); with an odd number of free players exactly one is left unmarked, so
  nobody is ever without a possible partner. A marked player who comes within
  3 yd of one of the OPPOSITE element cancels both marks in a white-gold burst. Meeting any
  other mark explodes, after a 1.5 s grace in which no meeting counts (players marked side by side step apart first; the bot raid of 2026-11-19 clashed on the first tick) (**Clashing Elements**: 299-334 to both on Normal, 528-583 to both on
  Heroic, 910-1,014 to everyone within 8 yd on Mythic). A mark whose every possible partner
  is gone (its partner died, or was spent in a clash) is cleared harmlessly at once, never
  a clash and never a timeout; while another mark of the opposite element still stands
  (Heroic and Mythic have several of each) the survivor keeps its mark and pairs with it. Still worn at 10 s (**Unbalanced
  Elements**): 598-667 on its player alone (Normal); on the whole raid ONCE PER FAILED
  PAIR (the marks left, two to a pair, rounded up) on Heroic (330-374) and Mythic
  (884-923). Sized on the real level-20 pools (cloth about 1,040-1,140, plate tanks about
  1,670-1,740): on Mythic one failed pair leaves a healthy raid alive and hurting, two
  (about 1,770-1,850) wipe it, tanks included. NO
  tether between partners (Jose: no). Each element reads by SHAPE as well as colour, on
  every graphics tier (actionable): Fire a flame sigil over the head and flames rising from
  the feet (orange), Ice a snowflake sigil, frost crystals round the body and cold mist
  (blue), Earth a mountain sigil and small rocks orbiting (ochre), Lightning a lightning
  bolt sigil and sparks and arcs crawling over the body (violet). The sigils draw over the
  world; the marked player also gets the personal arrow (Magma Rift's mark too).
- **The bots** (`scripts/lib/heart_raid_final.mjs`) swap on 4 stacks of any element
  (the shared swap, `IGNORE=swap` turns it off), keep 6 yd off a tank carrying 3 or more
  Static Charge, step out of every combo's footprint (the lanes and the spires' links
  included), walk a Magma Rift mark away from the raid, and walk each polarity mark to the
  nearest free opposite (both to the middle), clear of every other mark.
- **Dev verbs.** `/dev heart final strike [n]` (n strikes on its tank in the quarter's
  element; `strike here|pillar` stays Sky Strike's), `/dev heart final fusion <steam|magma|
  firestorm|hail|avalanche|spires> [now]` (its 3 s bar then the combo in the quarter it
  stands in; `now` skips the bar; or two quarters), `/dev heart final opposites` (a round of
  marks now; with nobody to pair, as solo, the caller is marked and a practice echo of the
  opposite element stands on the floor beside them, so the round can be seen and cancelled
  alone; play is unchanged). A dev verb that plants its own bar takes the bar in flight
  away with its footprint (a Weight of the Anvil cut by `fusion` was left on the floor
  until 2026-11-20). The readout counts the strikes, the fusions and the rounds.
- **Tests.** `tests/smith_heart_final_elements.test.ts` (the strike's cadence, stacks,
  element, each debuff and the arc; the fusion only on a quarter change, all six pairs,
  the combos' hits, the tiers and Mythic's residue; the polarity counts, the even pairing
  with deaths, non-tanks only, the cancel, the clash, the orphans, the timeout, the
  cadence; the end), `tests/smith_heart_final_elements_ui.test.ts` (the tooltips, the
  names, the arrows, the look's plan, the painter over a fake world).

#### Part 2: the intermissions, the poured elements, the final phase

**A PROTOTYPE, numbers unmeasured**, all in one table: `FINAL_PHASES` and
`FINAL_PHASE_DIFFICULTY` in `src/sim/encounters/smith_heart/final_phase_ids.ts`. The code:
`final_intermission.ts` (the thresholds, the stride, the shield, the call, the pour, the
release), `final_adds.ts` (the Splinters), `final_last.ts` (the poured elements, the final
phase, the enrage, the Mythic hook), `final_phase_dev.ts` (the dev verbs). The approved design
is Jose's (28 Oct 2026, tab "5. The Masterless Strength", "Fight design"); every detail in the
table that the design left open is a design call Jose may veto.

| Piece | How it works (Normal unless said) | Where |
|---|---|---|
| The thresholds | At 70 and 40 percent of its health (a damage floor holds each line, so no burst skips one) | `final_intermission.ts` |
| The stride | It strides to the centre at 16 yd a second (at most 3 s; never dragged), shielded from its first step (Gathered Strength: immune, untargetable); its bar, the bar's footprint and its root are dropped | `final_intermission.ts` |
| Held still | Through the stride and the call the Overload bars neither fill, drain nor pulse; the switch mark's clock and every player's Vein-Shaken hold; Heart Unbound never ticks; the quarter kit stops (footprints already down run out) | `final_intermission.ts`, `final_rules.ts` |
| Call of the Quarters | A 40 s channel (a real cast bar). One Splinter rises from each of the fullest bars' quarters: 2 Normal, 3 Heroic, 4 Mythic (ties: the quarter it stood in last, then clockwise). Each climbs out for 2.5 s (immune), then takes the player nearest it. The awake quarters are the living Splinters' (the room lights them) | `final_intermission.ts` |
| Splintered Strength | Every living Splinter strikes the whole raid every 3 s for 30 to 36, 30 percent more each pulse of the call | `final_intermission.ts` |
| The end | All Splinters dead: the shield breaks at once. The channel run out: each Splinter still alive pours its element into the boss for the rest of the fight. Then it takes the fight from the centre, walks to its tank, and Heart Unbound holds 8 s (no root if it returns to the quarter it last drank) | `final_intermission.ts` |
| Shearing Blow (every Splinter) | Every 11 s a 2 s bar at its target, facing locked, the cone (100 degrees, 10 yd) on the floor: its target takes 1,100 to 1,250, anyone else in it 4,200 to 4,600 (lethal) | `final_adds.ts` |
| Splinter of the Heat | Cinder Trail: a burning patch (3 yd, 18 s, 110 to 130 a second) every 3 yd it is dragged: kite it away. Bursting Coal every 15 s: one marked player (two on Mythic); 6 s later it bursts on everyone else within 8 yd (1,600 to 1,800) and a little on them (280 to 320) | `final_adds.ts` |
| Splinter of the Quench | Rime Toll every 12 s: a kickable 2.5 s bar; rung out, 650 to 720 to the whole raid; a kick's lockout blocks the next. Quenching Ring every 9 s: a ring of frost expands from it (7 yd a second to 42 yd) with 3 gaps (2 on Heroic and Mythic, 30 degrees each); whoever it reaches outside a gap takes 380 to 420 and is chilled (50 percent slower, 3 s) | `final_adds.ts` |
| Splinter of the Hammer | Mounting Weight: every landed swing a stack on its target (the swing kernel's stacking poison, 6 a second a stack, 25 s), and its swings land 15 percent harder per stack it sees on its target (18 on Heroic, 20 on Mythic): the tanks swap at about 5 | `final_adds.ts`, content `stackPoison` |
| Splinter of the Breath | Gale Pounce every 14 s: a 1.5 s bar on a hashed player (never its tank), then it leaps onto them (300 to 340) and hunts them 8 s (Wind-Tethered); its Buffeting Gale strikes everyone else within 7 yd of it every second (240 to 280): the quarry drags it out of the group. Its circles every 13 s: Storm Orbs round it (2, or 3 on Mythic), each a solo soak (the kit's orbs) | `final_adds.ts` |
| Poured elements | For the rest of the fight, wherever it stands: Heat, Fire Whirls every 26 s; Breath, Leaping Bolt every 22 s; Hammer, Tremor Cracks every 20 s; Quench, the cold everywhere at half its rise. Poured twice: twice as often (the cold never past whole). Painful together, never an instant wipe: each is a Normal mechanic, slower | `final_last.ts` |
| The final phase | At 15 percent it strides into the centre and stays there; all four quarters wake; the bars are off and the ring is its own. Every 7 s, in turn: Fire Whirls, Groaning Ice, Leaping Bolt, Weight of the Anvil (each with its tier's additions), never two at once | `final_last.ts` |
| Masterless Fury | The soft enrage: 120 s into the final phase (warned 10 s before) it strikes the raid every 2 s for 120 to 140, 35 percent more each pulse | `final_last.ts` |
| The Mythic hidden phase | Not designed: `FINAL_PHASE_DIFFICULTY.hiddenPhase` (false everywhere) and `mythicHiddenPhase` are its clean hook | `final_last.ts` |
| No adds from adds | No Splinter raises anything (pinned by the tests) | `final_adds.ts` |

Splinter health per tier: 5,000 Normal (6,500 until the balance pass of 2026-11-12: Normal's
took longer to clear than Heroic's), 5,500 Heroic (7,000 until the Heroic pass of
2026-11-05: three Splinters' growing pulses outran a decent raid's two healers before its
damage could clear them), 7,500 Mythic (each its whole pool).
Every mechanic's damage takes the tier's `damageMult` on top. Bodies: borrowed, retinted and
drawn about 2.5 times a player (`render/characters/smith_heart_placeholder_looks.ts`: the
Heat's the stone goleling in white-gold, the Quench's the rime elemental, the Breath's the
storm caller, the Hammer's the stone golem); each wants its own model.

**What every client reads** (no wire or `IWorld` change; pinned through the real server by
`tests/smith_heart_final_phase_wire.test.ts`): the stage, the awake mask and the call's or
the enrage's seconds on the boss's phase aura; Gathered Strength, each poured element and
Masterless Fury as auras on the boss (their counts in `value`: a stack count of one never
crosses the wire); the Splinters as real mobs with real cast bars (Rime Toll kickable); the
Quenching Rings as objects (their gaps hashed from the template's seed, the same function in
the sim and the painter); the marks as player auras.

**The HUD** (`heart_final_phase_view.ts`): through a call the room's ring holds its bar
still and dim, and the shield's seconds and the Splinters' count read at the top of the
screen; in the final phase the ring is off and the enrage's seconds (then Masterless
Fury's stacks) read instead; the poured elements read on their own line all fight. Bursting
Coal and Wind-Tethered raise the marked player's own arrow (no panel since 2026-11-19);
Mounting Weight reads on the tank's own aura bar. No raid warnings; tooltips
`hudChrome.auraEffect.finalBoss.*` (`src/ui/final_phase_aura_effect.ts`), the five
non-Latin locales filled.

**The look** (`render/smith_heart_fx/final_phase_fx.ts`, its plan `final_phase_fx_core.ts`):
on every tier, Gathered Strength's dome of the four veins (crackling in the call's last 10 s),
each Splinter's sigil in its vein's colour, Shearing Blow's cone in the Splinter's own element
(lethal), Bursting Coal's reach and its coal, Gale Pounce's landing, the hunt's ring and storm
tether, every Quenching Ring at the sim's front with its gaps cut clean and framed, the poured
elements' rings round the boss's body, Masterless Fury's crown; the room lights the living
Splinters' quarters (`heart_quarters_core.ts` mode `call`). Over them: the stride's trail of
the four veins, a column of light as each Splinter rises, a beam as an element pours in, the
shield shattering, four columns as the final phase wakes the quarters, the slash, the coal's
burst, the toll's nova. Its floor rungs are its own (`FINAL_PHASE_FLOOR`).

**Tests.** `tests/smith_heart_final_phase.test.ts` (the thresholds, the stride, the shield,
the Splinters per tier and their quarters, the held rules, both ends of the call, each
Splinter's signature, no add from an add, the final phase, the mix, the enrage, the poured
elements, determinism, the full fight 100 to 0 per tier),
`tests/smith_heart_final_phase_ui.test.ts`, `tests/smith_heart_final_phase_wire.test.ts`,
`tests/smith_heart_final_phase_fx.test.ts`.

Part 2's names (IP check 28 Oct 2026, exact phrase plus coined tokens against the major game
wikis and a general search): Splinter of the Heat, Quench, Breath and Hammer, Splintered
Strength, Shearing Blow, Bursting Coal, Rime Toll, Quenching Ring, Mounting Weight, Gale
Pounce, Wind-Tethered, Buffeting Gale, Gathered Strength, Call of the Quarters, Poured Heat,
Quench, Breath and Hammer, Masterless Fury: no game use found (CLEAR). "Splinter Cleave" was
dropped for Shearing Blow (it surfaced as a term in a World of Warcraft talent note). Cinder
Trail and Storm Orb are the raid's own, already checked.

IP check (28 Oct 2026, exact phrase plus coined token on the major game wikis and a general
search): Overload Pulse, Overload Burst, Vein Shock, Vein-Shaken, Heart Unbound, Weight of
the Anvil, Tremor Crack, Ember Mark, Numbing Frost and Storm Orb returned no game use
(CLEAR). Overload, Taking Root, Fire Whirl, Smouldering Embers, Forge Fire, Crushed and Stone
Shell are plain English (generic, kept; "Stone Shell" appears only inside a longer coined
WoW name, "Stone Shell Detonation", never alone). Basalt Fist, Molten Swell, Quenching Cold,
Encased in Rime, Groaning Ice, Under the Ice, Bellows Wind, Pressed to the Rim, Leaping Bolt
and Drawn Lightning are the guardians' own, already checked. None of Kurog Grimtotem's names
(Primal Shift, Primal Break, Molten Rupture, Frost Binds, Enveloping Earth, Elemental Surge,
Sundering Strike and the rest) is used; the quartered room and the elemental drags are
inspired by a known raid encounter as a concept only.

### 7.6 The voices

Every boss speaks in a voice of its own (the designer's brief of 2026-11-05), the Ignivar
way: ElevenLabs Voice Design auditions (`scripts/audition_raid_boss_voices.mjs --set heart`,
the briefs in `scripts/voices/raid_boss_voice_prompts.mjs` `SMITH_HEART_VOICE_PROMPTS`,
several candidates a boss), one finalized per speaker (`scripts/finalize_raid_boss_voice.mjs`,
the ids in `scripts/voices/voice_ids.json`), every line synthesized with its performance
direction and treated in its vein's colour (`scripts/render_smith_heart_voice_pack.mjs`, the
directions in `scripts/voices/smith_heart_voice_pack.mjs`, the treatments in
`raid_boss_voice_processing.mjs` `SMITH_HEART_VOICE_PROCESSING_PRESETS`: quarry grind,
crystal shimmer, gust, frost crackle, flame flutter, and the Masterless Strength's choir of
four), published under `public/audio/voice/<voice>/` and listed in the voice manifest by
`scripts/gen_npc_lines.mjs`. Captain Thessaly keeps the Highwatch captain's voice.

| Speaker | Voice (folder) | Lines |
|---|---|---|
| Guardian of the Hammer | `heart_hammer_guardian`, quarry stone | `council_voice.ts` |
| The Seam Singer | `heart_seam_singer`, amber crystal | `council_voice.ts` |
| Guardian of the Breath | `heart_breath_guardian`, storm horn | `breath_voice.ts` |
| Captain Thessaly | `captain_thessaly` | `breath_voice.ts` |
| Guardian of the Quench | `heart_quench_guardian`, glacial | `quench_voice.ts` |
| Guardian of the Heat | `heart_heat_guardian`, hearth fire | `heat_voice.ts` |
| The Masterless Strength | `heart_masterless_strength`, the four veins as one ("we") | `final_voice.ts` |

The story the lines tell: each guardian carries out its last order blindly and, falling,
gives its strength to the raid ("is yours to carry", "the Quench is yours", "carry it
well"); the Masterless Strength, the four strengths with no hand to hold them, wakes to find
them in the raid's blood and wants them back, to finish the Smith's last job and seal the
mountain over everything that breathes; it dies knowing the hand is never coming back, and
leaves its last ember (Duskwick) to the raid.

Every line is a boss yell with a stable key (`hudChrome.<boss>.say.<moment>`, English in the
catalog, the five non-Latin locales filled); the client finds its clip by the English
(`src/ui/hud_voice_cues.ts` `yellVoiceKey`). The Masterless Strength's voice is an observer
(`final_voice.ts` `stepFinalVoice`): it reads the fight after each tick and changes nothing;
its two arrival lines follow the renderer's arrival scene (`ARRIVAL_LINE_AT`). A player's fall
gets a kill line (`voice_slain.ts`: two or three variants in turn, at most one in
`SLAY_EVERY` seconds a boss); signature barks repeat at most once in their boss's
`SAY_EVERY`. In the client (`src/ui/voice_events.ts` `voicedYellMix`) a raid line is mastered
at -15 LUFS and played at 1.2, over the raid's -14 LUFS score at 0.6; it waits for the raid
line before it instead of cutting it (a stale one is dropped); and it fades with its
speaker's distance, full within 45 yd, silent at 160 (`SMITH_HEART_VOICE_FADE`). No mechanic's
timing or number changed. Pinned by `tests/smith_heart_voice.test.ts`.

## 8. Loot hook (not wired in phase 1)

Every template in `SMITH_HEART_MOBS` ships `loot: []` on purpose. Phase 2 wires:

| Boss | Drops |
|---|---|
| Guardian of the Breath | Squallcrest (storm sword) |
| Guardian of the Quench | Rimelight (frost staff) |
| Guardian of the Heat | Hearthbrand (fire sword) |
| Guardian of the Hammer | a new earth hammer (to be designed, modelled and named) |
| The Masterless Strength | Duskwick (dusk flame staff) plus one form-dependent extra |

Squallcrest, Rimelight, Hearthbrand and Duskwick live on
`feature/highwatch-adventurers-guild` (PR #4530), reserved with
`earnedFrom 'future_raid'` and listed in `RESERVED_WEAPON_SKIN_IDS`. Wiring them
here lifts that reservation in the same change. Each guardian has its own table
on both difficulties (dungeon rework README, goal 4).

### 8.1 The encounter deeds, the meta and the essence quest (2026-11-11)

The raid's rewards beyond its drops (`src/sim/content/smith_heart_rewards.ts`; names
IP-checked in `docs/design/naming-audit.md`). Cosmetic only, like every deed reward.

| Deed | Rule (any difficulty) | Pays |
|---|---|---|
| Charge Through the Curse | Every Mountain's Rush that lands shatters the cursed pillar (at least one), no Rush strikes anyone on its way (the marked player too), and the two members fall within 15 s of each other (the fight's clock, `COUNCIL_FEAT_FALL_WINDOW`) | Seamcaller (the maul) |
| Keep Your Feet | No raider falls into the void during the fight, both Stillstones are stilled before Skyrend Nova runs out, and the storm broke | Squallcrest |
| No One Left in the Cold | No raider Encased in Rime (a full bar, a splash chain or an unhealed Living Rime), no ice blade's slash strikes anyone (Mythic's flurry too), and the second half began | the Rimelight Staff |
| Turn Back the Cinders | No Rolling Cinder reaches its quarry, and at least one was called | Hearthbrand |
| Kept From the Brim | No Overload bar bursts, no raider dies at any point in the fight, and both intermissions were fought | the Heartmeld Staff |
| Heir to the Smith (meta) | All five above | the Quarryheart Charger (soulbound reins) |
| The Heart Stills | The Masterless Strength defeated | nothing (the clear record) |

- **Detection** (`encounters/smith_heart/feats.ts`; the watch `feat_attempt.ts` rides each
  fight state, born with the pull and gone with a wipe): judged at each coordinator's
  `finish*`, granted to every player in the claim (the encounter-task roster). Every rule needs
  its proving mechanic to have happened, so a dev kill earns nothing. No rng. The harder
  conditions of 2026-11-12 (the owner's approval) mark the same watch: a Rush's strike
  (`council_rush.ts` `stepRush`), the falls' gap (`council.ts` `noteFallen` records
  `firstFallAt`, `finishCouncil` compares), a Bulwark's own burst (`breath_isles.ts`
  `burstBulwark`), a blade's strike (`quench_slash.ts` `flyLine`), and the final's deaths
  (`feat_attempt.ts` `watchFeatDeaths`: only a raider seen alive in the fight and then dead,
  never a ghost walking back in).
- **Rewards** (`src/sim/smith_heart_feat_rewards.ts`, from `grantDeed`): the appearance is
  account-wide (offline the Sim's mirror; online `AccountCosmeticsService.grantDeedRewardSkins`
  on every `deedUnlocked` and at every join over the earned deeds, into
  `account_weapon_cosmetics`, so a lost write heals); the reins land in the bags, or, with the
  bags full, at the next login (the join heal).
- **Visibility**: the seven deeds are `hidden` while `SMITH_HEART_PLAYABLE` is false and unhide
  with it; the launch guard demands the five appearances' Reliquary rows then.
- **The essence quest**: Warden Ada Collier (Vigil of Highwatch) at the Cleft gives
  "What the Heart Let Go": bring the Remnant of the Masterless Strength (the final boss's
  personal quest drop, chance 1, for every raider on the quest). WEEKLY, on the raid lockout's
  reset (`repeatable` plus `weeklyReset`: one kill a week, one remnant, one coffer). The turn-in
  pays the Coffer of the Highwatch Vigil: opened, ONE item from
  `SMITH_HEART_NORMAL_LOOT_ITEM_IDS` the opener's class can equip (`canEquipItem`), drawn once
  through the sim's Rng. The table is EMPTY until the raid's Normal items exist: the coffer
  then refuses to open with a line and is KEPT (never consumed, nothing drawn), and pays out
  unchanged once the table is filled.
- **Dev**: `/dev heart feat <council|breath|quench|heat|final|all> <grant|reset>`.

## 9. Build rules

1. Every path is at least 12 yd wide (a raid of ten). Pinned: "every walkway is at
   least 12 yd wide" in `tests/smith_heart_route.test.ts`.
2. No fall deaths. Edges are balustrades or rock; field cliffs are walls; every
   push (gusts, knockbacks) ends against a wall, never off an edge.
3. One colour and one light per vein (section 1); the floor light river always leads
   to the guardian.
4. The heart seal and its lit colours are visible from every point of the Ring
   (section 3.4).
5. Every dodgeable cue is equally readable at every graphics tier (section 6).
6. No borrowed models in the final product. Every phase 1 body is a placeholder
   listed in `src/render/characters/smith_heart_placeholder_looks.ts`; that list must
   be empty before the raid ships. New creatures are original, larger than the
   player, with their own animations.
7. Carved stone in the Smith's style (the Sanctum's runes), modelled in Blender with
   one kit per vein. A common Smith style across the veins so the raid never reads
   as four dungeons stitched together.
8. Nothing solid on a walking line, a pack spot, a gate's span or an arena's middle.

## 10. Testing

- `tests/smith_heart_route.test.ts`: the route contract over the real collision seam
  (`isBlocked`): the main-map walk with every gate open (to the portal), the Heart's
  walk from its arrival (to the boss, the altars and the exit), the two areas never
  joined by floor, the Heart Bridge sealed, a fresh claim held in the Gallery, the Pit
  Mouth versus the Slab, free order of the three veins, the dais reached by any one
  stair alone and by nothing else, the North Stair's short walk from the Breath's
  mouth, no step over
  `MAX_STEP_HEIGHT`, 12 yd paths and gates, every floor within interest range of a
  seal marker, the Ring pack spacing, and the guardian rooms' size.
- `tests/smith_heart_checkpoints.test.ts`: the death checkpoints (section 3.3.1): the
  last kill's room in every order, the Heart once all four are down and the portal is
  open, the fallbacks, the claim's reset, each point off its fight and behind exactly
  its gates, offline and through the server alike.
- `tests/smith_heart_gating.test.ts`: the seal value round trip (veins and the portal
  bit), a fresh claim shut and dark, the Hammer first, the other three in any order,
  the portal only with all four lit and the Ring clear (said once, staying open), the
  hop both ways (and never for a corpse), the Heart Bridge's seal.
- `tests/smith_heart_walls.test.ts`: the drawn terrain against the walked floor on both
  areas, the four stairs alone across the chasm, all four under every Ring eye's line to
  the seal.
- `tests/smith_heart_render_core.test.ts`: the mountain (clear of every floor, open air
  kept, tall crowns, the Cornice low, the Heart deepest) and no main-map eye seeing
  into the Heart; the rivers; the seal memory and fill; the portal, hop and area-blend
  timelines; the chains, keels and core; the sightlines from the Ring and the Balcony
  to the seal and the portal's eye; the props and the light budget.
- `tests/smith_heart_areas.test.ts`: the areas, the score per area, the Heart's air.
- `tests/smith_heart_rock_kit.test.ts`: the rock kit's GLB (fingerprint, budget, the
  measures the plan relies on), the bands (every area skinned, fronts behind their
  contours, out of the open air, beds never over-stretched, the coverage of the slope,
  only upper bands shed), the slope's ledge, the lips (never under a floating island,
  nothing over a walked floor) and the camera cutaway.
- `tests/smith_heart_hammer_kit.test.ts`: the Hammer kit and its plan, the Gallery's
  paving, kerb, rail and fallen blocks.
- `tests/smith_heart_ring_kit.test.ts`: the Ring kit's GLB (fingerprint, budget, the
  measures the plan relies on), the plan (the arc paved, the channels on the rivers,
  the curb broken where a river leaps, every stair railed, both stairs stepped on their
  ramp half a riser either way, the omitted tops, the props, the mouths), nothing
  render-only over a walked floor, and the seal's and the portal's moments (the
  arrival's wave, the spire igniting, the quarters parting, the shards over every head,
  the surge, the camera's jolts).
- `tests/smith_heart_breath_kit.test.ts`: the scoured floor, the Breath kit's GLB
  (fingerprint, budget, the touchable feet inside their colliders, the walls past the lip,
  the inlays flat, the arch under its deck) and its plan (every prop fitted, every Breath
  lip over the void walled and never over a walk, no mountain lip under the bridge).
- `tests/smith_heart_breath_air.test.ts` and `tests/smith_heart_breath_fx.test.ts`: the
  gusts' and strikes' schedules, the clouds past the rim, the Breath's light; the guardian's
  numbers read, the lance's bolt inside its lane, the telegraphs while the bars run.
- `tests/smith_heart_quench_kit.test.ts`: the frost-bound and lake-ice floors, the Quench
  kit's GLB (fingerprint, budget, the ice slot, the touchable feet inside their colliders, the
  bowl's fire where the plan lights it, the inlays and drifts flat, the walls past the lip, the
  heaped ice short of the shelf, the falls' heights) and its plan (every prop fitted, the
  heaped ice never over a walk, every Quench lip over the void walled, the falls on rock
  facing a Quench walk and never over a floor, the cracks on the ice, the drifts on flat
  floors).
- `tests/smith_heart_quench_air.test.ts` and `tests/smith_heart_quench_fx.test.ts`: the
  creaks' schedule and cracks on the sheet, the mist under the walks, the steam and the fire,
  the frost's reach, the Quench's light; the guardian's numbers read, the strike's ice inside
  its arc, the cone telegraphed for its bar, the frost and the ice when it lands.
- `tests/smith_heart_gate_kit.test.ts`: the gate kit's GLB (fingerprint, the threshold in
  its sill box, its crystal low and clear of the middle, the standing stone in its post box
  under three yards); `tests/smith_heart_render_core.test.ts` pins the curtain's light never
  in a sightline and each gate's vein.
- `tests/smith_heart_heart_kit.test.ts`: the Heart kit's GLB (fingerprint, budget, no chain,
  the walks flat inside their lips, the bridge's deck on the field's ramp, the altars inside
  their colliders and taller than them, the Quench's ice), its plan (every piece on the
  layout, the roots over the walk and into the crown, the omitted tops) and the crown's paint.
- `tests/smith_heart_arrival.test.ts`: the arrival bit (asleep on a fresh claim, set by the
  first living player in the Heart and kept, never by a corpse, no rng, the boss untouched,
  the dev replay, the readout).
- `tests/smith_heart_final_fx.test.ts`: the boss's numbers read, the arm's reach, the
  heart going dark, the seal memory's arrival (live and late), the room's darkness, FinalFx
  over a fake world.
- `tests/smith_heart_final_arrival.test.ts`: the arrival scene: its beats in order and
  length, the veins' colours, paths and fronts, the beam's phases, the sky and the altars,
  the body's stance and dark stone, the sim's lines on its beats, FinalFx playing it live,
  a late arrival standing, a pull running it to its end, the old rebuild gone.
- `tests/smith_heart_council.test.ts` (on `tests/helpers/council_fight.ts`): the Hammer
  Council over a real claim: two members and no Slabwright, one pull for both (and nothing
  else), the energy bar, the five columns as round walls, Wake the Stone's two pillars at the
  marked spots and its throw, a kicked Wake raising nothing, the rise's spacing, the Wrath
  sparing the hidden, striking the exposed and shattering every pillar (the first Wrath
  takes the columns, the next needs Wake's stone), the fall into rubble and the wipe
  restoring the five, the soak's split and pillars, Resonance's spread, both kill orders
  (the Singer's lighter Wrath; the Guardian's random pillars, less often) to the finish, the
  wipe standing a fallen member up, normal's song after the Wrath, heroic's three marks,
  pulse and own clock, a kicked song, the Slab and the seal waiting on both, and
  determinism. `tests/smith_heart_council_rush.test.ts`: Mountain's Rush (never a tank, the
  first pillar on its line: cursed, sheltering, none), the cursed pillar (its pulse per tier,
  untouched by the rock, no shelter, shattered by the Wrath), mythic's collapse, no proximity
  ward between the two, and the pillar supply over whole pulls per tier (with and
  without a kicked Wake).
- `tests/smith_heart_council_ui.test.ts`: no raid warning banner in the whole fight (the
  yells stay), no on-screen marker at all (no alert view, CSS or strings) while every mark
  keeps its floor telegraph at the sim's reach, the marks' tooltips from the live tuning,
  every cast and damage name re-localized.
- `tests/smith_heart_council_fx.test.ts` and `tests/smith_heart_council_bodies.test.ts`: the
  look's pure plans and both painters over a fake world.
- `tests/smith_heart_dev.test.ts`: the `/dev heart` family (the forced burst and the
  hop included) and the dev-only door.
- `tests/smith_heart_seal_crystal.test.ts`: the heart seal crystal over a real claim:
  its template, layout footprint and combat-wall row pinned, READY deriving from four
  veins and a clear Ring and only then, never lootable, the portal bit shut until a
  living player steps into the middle circle and kept for the claim afterwards, every
  trigger case (dark, the circle's rim inclusive, a corpse, a released spirit, another
  claim's player, a raider already on the dais when the charge lands, a walk back out and
  in, the pickup command and the interact key doing nothing), a walk down the Grand Stair
  bursting it at the rim and on into the portal, the wall (a walking body stopped at the
  rim, a body inside pushed out, sight blocked, gone the tick it bursts, the online
  mirror's rebuild), the clearance of every point a body is set down at, no rng,
  determinism. `tests/smith_heart_seal_crystal_wire.test.ts`: the crystal through the
  real server into the online mirror, the pickup command refused and the server's tick
  bursting it when the raider steps onto the dais.
- `tests/smith_heart_breath.test.ts` (on `tests/helpers/breath_fight.ts`): the Guardian of
  the Breath over a real claim: the blow cycle and its turns, the calm shortening, the push
  and the walk against it, a gap killing (blown and walked), the wall pinning, Thessaly's
  circle (three seats, the anchor's immunity to the wind, the indrawn breath, the exhale,
  none in phase 2), the indrawn breath and Bellows Gust, the storm breaking at half health,
  the Leaping Bolt's reach, the Thunder's Cradle's split and soakers, Drawn Lightning and
  its charged ground, the swelling storm, heroic's spent anchors, loose gales and storm
  gusts, mythic as heroic, the wipe putting the Cornice back, the vein and the seal lit by
  its fall, determinism. `tests/smith_heart_breath_ui.test.ts`: every warning and line
  resolving to the English the sim sent, the tooltips, the names, the debuff bar.
  `tests/smith_heart_breath_wire.test.ts`: the whole fight's state through the real server
  snapshot into the online mirror. `tests/wind_drift.test.ts` and
  `tests/wind_drift_online.test.ts`: the kernel's wind (drift, headway, casts kept, the
  pull's stop, bit-for-bit client parity, the server's step check) and one real client
  predicting through a blow over a 120 ms link with every steady acknowledgement matched.
  `tests/smith_heart_breath_fight_fx.test.ts` and `tests/smith_heart_breath_body.test.ts`:
  the look's pure plans and both painters over a fake world.
- `tests/smith_heart_council_soul_wire.test.ts`: the Mythic soul pillars over the real
  server snapshot path into the online mirror on the browser's timer wire (the soul and
  its pips, the Echo's and the Endless Song's bars, the song's pulse count, the burst) and
  the cursed pillar and its collider.
- `scripts/heart_raid.mjs` (`BOSS=council|breath|quench|heat|final`, run with tsx;
  `scripts/heart_council_raid.mjs` is the council's alias): every boss fought by ten bots
  over a live dev server (two tanks, two healers, six damage dealers; nine and a human
  with `JOIN`), playing the mechanics from the snapshots and writing a fight log
  (`IGNORE=<key mechanic>` plays the raid that ignores it); the shared raid is
  `scripts/lib/heart_raid_bots.mjs`, each boss's AI `scripts/lib/heart_raid_<boss>.mjs`
  (reusing the sim's pure geometry). The council's positioning
  (`scripts/lib/heart_council_tactics.mjs`) is pinned to the server's geometry by
  `tests/smith_heart_council_bot_tactics.test.ts`.
- Every new Smith's Heart test follows the path pattern `tests/smith_heart_*.test.ts`
  (walls in the `gravewyrm_sanctum_walls` pattern when the phase 2 kit adds walls).
- Guard tests that must stay green: `tests/architecture.test.ts` (sim purity and
  determinism), `tests/localization_fixes.test.ts` (S3: every sim line has a client
  matcher), `tests/dungeon_gate_seal_delay.test.ts` (each sealed arena lies on its
  boss's side of the gate line).

## 11. Dev commands

`/dev heart` in `src/sim/dev/smith_heart_dev.ts`, dev-gated like `/dev sanctum`:

| Command | Does |
|---|---|
| `/dev heart` | help line |
| `/dev heart enter [normal\|heroic]` | step in at the Cleft through the real claim path: a named tier (the leader's) gives up a live run of the other tier and claims a fresh one, so `heroic` playtests the Heroic trash, the per-boss Heroic lock and the finale pay; bare, the party's live run, else a fresh Normal one |
| `/dev heart tp <area or boss>` | jump inside the run (enters first): cleft, gallery, pit, balcony, ring, ringse, ringsw, breath, bridge, cornice, quench, ice, lake, heat, forge, anvil, heart or portal (the Seal Dais beside the portal), heartroom or final (the Heart's Arrival Terrace); a guardian's name (hammer, breathboss, quenchboss, heatboss) lands beside it |
| `/dev heart kill <what>` | kill a vein's fight (hammer: the whole Hammer Council; breath, quench, heat), the final boss (final), all four guardians (guardians), one pack (`pack h1` and so on), every pack (trash), or all; kills credit through the normal death path, so gates and seal follow on the next tick |
| `/dev heart gates` | open every gate of the run |
| `/dev heart portal` | burst the heart seal crystal now, whatever the veins say (a forced burst, the same outcome as a raider stepping onto the charged dais: the portal bit, the wall and the crystal gone, the line once; the hop then works) |
| `/dev heart seal` | print the `smithHeartProgress` readout (mask, slabOpen, sealLit, ringClear, ready, portalOpen), whether the crystal has burst, and whether the heart is awake |
| `/dev heart arrival` | replay the arrival scene: the heart sleeps a moment and wakes again with a living player in the Heart |
| `/dev heart breath heart [2]` | a Knotted Gale and the marks now (`2`: the tier's phase-2 round: Mythic's two balls and two pairs of portals, Heroic's one ball and one pair); switches a Normal run to mythic, a Heroic run keeps Heroic's row |
| `/dev heart breath heart portal a`, `portal b`, `portal c`, `portal d` | open that portal at your feet now (a mark in the way ends, its player may carry); `c` and `d` only in a two-pair round |
| `/dev heart breath heart carry` | take a free ball up where you stand (your own mark ends) |
| `/dev heart breath heart burst` | burst the balls now |
| `/dev heart final quarter <zone>` | zone breath, quench, hammer, heat or ring: move the final boss (never its home) into the middle of that quarter of the Anvil of the World, or onto the central ring's centre (ring also sets it to its final phase, 15 percent of its health, and pulls it onto you: the final look); the quarter it stands in wakes (section 5.21) |
| `/dev heart final` | the Masterless Strength's readout (difficulty, health, the zone it stands in, its base form, the root, the switch mark, Heart Unbound, the four bars, switches and bursts); every `final` verb enters the run first |
| `/dev heart final hidden` | Mythic only: its health to 1 percent, the hidden phase starts now |
| `/dev heart final collapse` | the hidden phase with its scene skipped (at 20 percent or more) |
| `/dev heart final fall [quarter]` | that quarter (or the next) falls now; the 30 s clock runs on from it |
| `/dev heart final crack` | every quarter gone, the central ring cracking now |
| `/dev heart final pull` | set you down beside it and pull it (it takes root in the quarter it stands in) |
| `/dev heart final reset` | the boss whole, home and out of its fight; every footprint and mark gone |
| `/dev heart final normal`, `heroic`, `mythic` | this run's tier for the fight; a live fight takes it at once |
| `/dev heart final quarter <zone>` (in a fight) | a quarter change: the boss lets go of its root and its bar and stands in that quarter (it roots again; Heroic shocks the raid) |
| `/dev heart final fill [breath, quench, hammer, heat, all] [pct]` | set an Overload bar (95 by default; 99 bursts within a second in its quarter) |
| `/dev heart final burst`, `shock` | the active bar bursts, a Vein Shock |
| `/dev heart final <ability>` | one ability now, on any tier: `fist` (on you), `whirl` or `tornado`, `embers`, `ice`, `bolt`, `drawn`, `orbs`, `tremor`, `anvil` (on you), `shell` |
| `/dev heart final wake <quarter>` | that quarter's star wakes for the rest of the fight (the rework of 2026-11-18) |
| `/dev heart final star <quarter>` | that quarter's star (waking it) fires now |
| `/dev heart final pillars [n]`, `pillars here` | n volleys of Wake the Stone now (or one pillar where you stand, in 2 s) |
| `/dev heart final sky`, `sky here` | a Sky Strike volley now (or one strike on you); a strike by a pillar lays its Arcing Stone ring |
| `/dev heart final blades`, `blades me` | a round of Crossing Blades now (or one line through you) |
| `/dev heart final charge`, `chargedpulse`, `thrum`, `shatter` | every pillar Storm-Charged; a charged pulse now; Stone Thrum now; every pillar shatters |
| `/dev heart reset` | free the run and claim a fresh one |
| `/dev heart council` | the Hammer Council's readout (difficulty, each member's health, energy, Wraths, the fallen in order) |
| `/dev heart council pull` | pull both onto you |
| `/dev heart council reset` | the council whole again and out of its fight, the five columns with it |
| `/dev heart council heroic [on, off]` | the council's heroic rules for this run (the raid has no heroic tier yet) |
| `/dev heart council energy <n>` | set the Wrath holder's energy (95: a Wrath in about 3 s) |
| `/dev heart council <mechanic>` | force one mechanic now: wrath, weight, rush (the Guardian's charge and its cursed pillar), wake, rock, bolt, song (skips its timing guard), resonance [n] |
| `/dev heart kill guardian`, `singer` | kill one council member (try each kill order); `kill council` or `kill hammer` kills both |
| `/dev heart council mythic [on, off]` | the council's mythic prototype for this run (turning it on turns heroic off, and the other way round); mid-fight it applies whole: off, every soul leaves its pillar; on, every member already fallen takes its soul |
| `/dev heart council soul guardian`, `singer` | that member's soul takes a pillar now (the most intact, as a fall would), even with the member alive |
| `/dev heart council soulpip <n>` | leave every soul pillar at n pips (0 to 3; 0 bursts them as a last pip would) |
| `/dev heart breath` | the Guardian of the Breath's readout (difficulty, health, half, the wind's phase and bearing, blows, the next indrawn breath, the swell) |
| `/dev heart breath pull` | set you down on the Storm Cornice beside the guardian and pull it |
| `/dev heart breath reset` | the guardian whole, home and out of its fight; the wind still |
| `/dev heart breath heroic [on, off]`, `mythic [on, off]` | this run's tier for the fight (mythic is heroic whole for now); a live fight takes it at once |
| `/dev heart breath phase2` | the storm breaks now (the guardian set to half health) |
| `/dev heart breath blow [deg, n, ne, e, se, s, sw, w, nw]` | a 10 s blow toward that bearing now (the whole rim is an open lip but the climb's head; the six channel throats sit at 22, 78, 128, 182, 228 and 332) |
| `/dev heart breath swap [n]` | the tank swap's bar at the guardian's tank now (Bellows Blow in the Wind, Thunder Lash in the Storm), `n` stacks of the half's aura set on it first |
| `/dev heart breath calm` | the wind falls calm now |
| `/dev heart breath circle` | Captain Thessaly plants a circle of calm now (refused once the storm has broken) |
| `/dev heart breath inhale` (`roar`) | the indrawn breath now (then the Summit Roar) |
| `/dev heart breath isles` | the guardian drops to half health and the Islands of the Wind begin now |
| `/dev heart breath ride <0..5>`, `home` | you ride the gale to that isle now (0 to 2 the east chain, 3 to 5 the west), or home from the isle you stand on |
| `/dev heart breath killisle [i]` | every add of isle `i` (or of every woken isle) falls |
| `/dev heart breath still [0, 1]` | that side's Stillstone (both without one) is stilled now |
| `/dev heart breath nova` | Skyrend Nova runs out now |
| `/dev heart breath tornado` (`gale`) | three loose gales now, on any tier |
| `/dev heart breath gust [deg]` | a phase-2 storm gust now, on any tier; in the Wind half it plays (telegraph, gust), then the blow cycle resumes from a calm without spending a turn |
| `/dev heart breath chain` (`fork`), `eye` (`cradle`), `conductor` (`drawn`) | the Leaping Bolt, the Thunder's Cradle or Drawn Lightning now, on a hashed player |
| `/dev heart quench` | the Guardian of the Quench's readout (difficulty, health, half, your cold, holes, cracks, the next breath, the deepening) |
| `/dev heart quench pull` | set you down on the Frozen Lake beside the guardian and pull it |
| `/dev heart quench temper [n]` | Tempering Strike tempers you `n` times now (default 1): the Rime-Tempered stacks, their cold floor, the swap alert (Heroic's fifth freezes you) |
| `/dev heart quench reset` | the guardian whole, home and out of its fight; the lake whole, the blades sunk, the shore ice down |
| `/dev heart quench heroic [on, off]`, `mythic [on, off]` | this run's tier for the fight (mythic is heroic whole for now); a live fight takes it at once |
| `/dev heart quench phase2` | the guardian set to half health: its arms rise and the blades tear free (the 4 s bar) |
| `/dev heart quench blades` | the blades awake at once (no bar) |
| `/dev heart quench cold <n>` | set your cold bar |
| `/dev heart quench burst` | freeze you solid now (the shatter 6 s on) |
| `/dev heart quench splash` | your ice shatters now (frozen and shattered at once): the splash, its shards, each struck ally's Rime Splash |
| `/dev heart quench chain [n]` | every other player on the lake to n cold (default 70), then you freeze: the chain and its bound |
| `/dev heart quench immune` | a Cold Coffin's stasis on you (8 s): your cold still rises, no warmth given or taken, and a freeze cracks it |
| `/dev heart quench huddle` | every other player on the lake gathered round you (2.5 yd): the huddle's warmth and ring |
| `/dev heart quench hole`, `crack` | open a hole under you now, or crack the ice under you (a hole 2.5 s on) |
| `/dev heart quench breath` | Quenching Breath now |
| `/dev heart quench slash` | a round of slashes now (wakes the blades first if needed) |
| `/dev heart quench flurry` | The Blades Hunt now (wakes the blades first if needed) |
| `/dev heart heat` | the Guardian of the Heat's readout (difficulty, health, phase and stage, the overflow's clock, the next fist, seeds, bands, cinders, Wellspawn, keepers, how many fed it, the next Wellspring Brand and how many landed, your Cinder Grip) |
| `/dev heart heat pull` | set you down on the Hearth's shore before the wellspring and pull it |
| `/dev heart heat reset` | the guardian whole, home in its wellspring and out of its fight; the Hearth calm |
| `/dev heart heat heroic [on, off]`, `mythic [on, off]` | this run's tier for the fight (mythic is heroic whole for now); a live fight takes it at once |
| `/dev heart heat phase <1-3>` | jump the fight to that phase (its health set to the phase's top) |
| `/dev heart heat intermission` (or `overflow`) | the guardian sinks and the Hearth overflows now (the first overflow in phase 1, the second from phase 2) |
| `/dev heart heat fist` | Basalt Fist on the spot where you stand (3 s bar, then the swells) |
| `/dev heart heat flare` | Hearth Flare now (everyone out of its reach) |
| `/dev heart heat brand` | Wellspring Brand told to the guardian's tank now, landing its lead later (not while it is under) |
| `/dev heart heat seeds` | Hearthseeds fall under the raid now |
| `/dev heart heat zones` | a Wakefire run begins now |
| `/dev heart heat wheel` | a Wheel of the Hearth begins now |
| `/dev heart heat ember` (or `cinder`) | a Rolling Cinder falls now |

Pinned by `tests/smith_heart_dev.test.ts`, including the refusal without
`devCommands` and the door refusing a non-dev world.

## 12. Plan after phase 2A

The structure is in place; each room now gets its own phase, ONE at a time, with
captures and review before the next:

1. **The Hammer** (the Cleft, the Gallery, the Quarry): DRESSED in phase 2B (section
   5.9: the kit, the floor, the air and light, the guardian's and the Slab's effects) and
   polished in phase 2C (section 5.10).
   Its last weak points closed in phase 2D (section 5.11).
   Still to build: the collapsing gallery's mechanic (its spot is marked), the columns
   that rise and fall (they stand in their sockets), the guardian's target kit and its
   own body.
2. **The Ring and the Seal Dais**: the seal and the tines as real models; the Ring's
   pillars; the Balcony and the Grand Stair carved.
3. **The Breath**: DRESSED in phase 2G (section 5.14: the kit, the scoured floor, its
   light, sky and weather, the guardian's effects). Its guardian's two-half fight is a
   playable prototype (section 7.2, look 5.19: the wind, the gaps, Captain Thessaly, the
   storm). Still to build: the wind bridge's gust mechanic (its look is in), the fight's
   numbers measured, the raid bots' tactics for it, and the guardian's own model.
4. **The Quench**: DRESSED in phase 2H (section 5.15: the kit, the frost-bound and lake-ice
   floors, its light, sky, frost and weather, the Singing Ice's look, the guardian's effects).
   Still to build: the singing ice's mechanic (its look is in), the brazier cold-cleansing
   mechanic (the bowls are in), the guardian's target kit and its own body.
5. **The Heat**: DRESSED as the Hearth in phase 2I (section 5.16: the kit, the columnar
   basalt floors, its light, sky, basalt and weather, the pour's look, the guardian's
   effects). Still to build: the pour's mechanic (its look is in), the guardian's target
   kit and its own body.
6. **The Heart**: DRESSED in phase 2J (section 5.17: the kit, the roots in place of the
   chains, the crown, the light, the arrival scene, the colossus and its effects). Still
   to build: the final boss's form choice, altar drags and adds (the altars light and dim
   per vein already), and its own model.
7. Original creature models for every trash and boss body (the official pipeline:
   concept in three T-pose views, Tripo Smart Mesh, a skeleton built for the mesh,
   hand-solved weights, clips from scratch), emptying
   `smith_heart_placeholder_looks.ts`.
8. The quest with Captain Thessaly, finder entry, lockout, loot (section 8), and the
   IP check of every new proper noun (the raid name, every mob and boss name, the
   rooms' names), each verdict recorded here.

## 13. Shipping checklist

- [ ] Flip `SMITH_HEART_PLAYABLE` to true (`src/sim/content/smith_heart.ts`): this also builds the overworld door; check the door clearance, terrain calm anchor and parity goldens in the same change.
- [ ] Set `guideVisible` true and regenerate the wiki (`npm run wiki:content`), plus
      any `guide.*` prose keys.
- [x] Book of Deeds records for the raid and its bosses (`src/sim/content/deeds.ts`,
      `docs/design/deeds.md`): nine (the clear, five feats, the meta, the Heroic clear and
      the flawless Heroic title, the Unshattered), hidden while gated; they unhide with the flag.
- [x] Reliquary rows for the five raid weapon appearances and the title: authored behind
      the flag (`src/sim/content/reliquary.ts`), so they appear with it.
- [ ] Fill `SMITH_HEART_NORMAL_LOOT_ITEM_IDS` with the Normal items (the essence coffer's pool).
- [ ] Reliquary pages for its unique loot (`docs/design/reliquary.md`).
- [ ] i18n: English `t()` keys for every player string, entity names in
      `src/ui/world_entity_i18n.ts`, sim lines in `src/ui/sim_i18n.ts`, non-Latin
      fills for wordy names (M16).
- [x] Finder entry next to the Ignivar raid family (`src/sim/content/dungeon_finder.ts`):
      ONE whole-raid activity per difficulty, `released: SMITH_HEART_PLAYABLE`; the finder
      reads its per-boss saves, its tactics panel is this raid's journal page, its card art
      the Hearth. The flip still needs each finder encounter's prerendered portrait
      (`scripts/render_finder_portraits.mjs`, once the bodies are the raid's own).
- [x] Raid lockout (per boss, weekly).
- [x] Heroic claimable in play (`SELF_TUNED_HEROIC_DUNGEON_IDS`: no generic heroic
      transform) and paid like the other raids' finals (3 Heroic Marks, the Wyrmfall
      Cores, the 20g raid finale gold), Spirit Bomb raid-pull guard, combat parses as a
      raid, duels refused, the raid return route, the Weekly Vault's per-boss shelves.
- [ ] Loot tables, committed WebP art for every new item id (the loot design).
- [ ] Placeholder list empty; all names IP-checked.
- [ ] `content-obligations-reviewer` run over the content diff.

## 14. Open questions

1. Resolved (owner, 2026-11-28: "do everything the other raids have"): Heroic ships
   with the raid; Mythic stays dev-only ("coming soon" in the journal).
2. Resolved (owner, 2026-11-28): open entry, no attunement quest, as the Crucible.
3. Ring width: keep 16 yd, or narrow to the pages' 14 yd once packs and pulls are
   playtested?
4. Resolved (phase 2C, owner): the dais has a second way in, the North Stair from the
   Ring's north, so a raid finishing in the north no longer walks round the Ring.

#### The hidden phase (Mythic only; Jose's approved design; `final_hidden.ts`)

| Step | What happens | Where |
|---|---|---|
| The fake death | A damage floor stops it at 1 percent; it kneels (4 s, sketch), every ability and Splinter gone, nothing harms it, the room goes dark | `final_hidden.ts`, `heart_collapse_core.ts` |
| The rebirth | The Heart beats (6 s, sketch), the four colours pour into it, its health climbs to exactly 20 percent | `final_hidden.ts`, `final_phase_fx.ts` |
| The collapse | Every 30 s a quarter falls after 5 s of warning cracks (its floor safe until then), fullest Overload bar first: the bars as the final phase switched them off, ties as the Splinters'. The mix and the poured elements run on; Masterless Fury does not | `final_hidden.ts` |
| The floor | A fallen quarter is a kill zone over the standing collision (`hiddenFallenAt`, ring lip 0.4 yd), the same line the kit is cut along; nothing is placed over it. A body stands until its own stretch of floor has gone (`hiddenCellGoes`: the wall's after about half a second, the ring's about a second later, the kit's own timing), so it can outrun the break to the ring. Past that it really falls (Jose's playtest of 1 Nov 2026), keeping the way of its last step, stunned past all control for 2.4 s; at the bottom it dies whatever shields it and the corpse lies on the ring. A game master falls too and is set back alive; a fight ending mid-fall sets the body back on the ring alive. The ring's own break is still instant | `final_plunge.ts`, `final_scope.ts` `standingSpot`, `docs/design/raid/kit/quarter_split.py` |
| Its look | The floor really goes: the kit's platform is cut at that exact line (the walk, the balustrade, the ring's foot, the keel's rock, each ridge down its centre). The warning stays lit over it while it gives; each break cell tips and drops, wall first, with its rim and ridge, its altar on it; the keel's rock from under them; the horn with the first of its two quarters; the wall landmark as before; rubble and dust. Left: the hole, the standing rock's broken section with its crystal seams, the ring on its column, and far down the heart's crater through dark air and the light of the heart (it burns on, whatever the room's dimming). An ember line runs along the ground left standing, every tier; only rubble and dust thin. A kill, a wipe or a reset raises it back whole in about 2 s, the same poses | `heart_collapse_rig.ts`, `heart_collapse.ts`, `heart_collapse_core.ts` |
| The end | 120 s: the last quarter falls and the ring cracks, 5 s later it breaks: a wipe (Anvil's End). A real kill ends the fight as any kill does; a kill, a wipe or a reset brings the floor back | `final_hidden.ts` |

Names IP-checked on 30 Oct 2026 (exact phrase, one search each, no game use found): Unmade Anvil, Anvil's End.

