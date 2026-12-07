# Playable races

A player character is a human, an orc, a gnome or a goblin. The gnome is a small
human folk and the goblin a small greenskin. A race is a LOOK: it is stored in
the appearance document beside the body type and the body size, and nothing else
about the character depends on it.

## What a race is made of

Every race rides the fit's one rig, plays the same clips and wears the same armor
files. What differs is what is DRAWN on that rig:

- **Its own body.** One file per race and body type beside the fit's shared base
  (`wocRaceBodyUrl`, `public/models/chars/players/woc/base_<race>_<fit>.glb`):
  the shared base's own body mesh, its rig, weights and texture layout, with every
  vertex moved to the race's build (a thicker arm, a broader chest, bigger hands
  and feet), and the race's outfit painted onto that layout. The human has one
  too. A body ships as two surfaces over one texture, its skin (which takes the
  skin tone) and its clothes (which never tint), and is drawn as ONE mesh on one
  material: a small mask of the texels the skin faces draw, built once per file
  (`woc_skin_mask_core.ts`), keeps the tone off the clothes.
- **Its own face.** Every race but the human wears a sculpted face of its own,
  one per race and body type (`WOC_HEAD_TYPES`, types `oa`/`ob` orc, `ga`/`gb`
  goblin, `na`/`nb` gnome): the race head type's own core file
  (`wocHeadCoreUrl`, `public/models/chars/players/woc/head_type_<type>_core.glb`),
  one bald piece painted in the human head's style, its skin tinted by the skin
  tone, its eyeballs by the eye colour (`eye_head`: what of them is clearly more
  saturated than their measured reference, the iris) and the rest of its paint
  (teeth, tusks, inner ears) never. An orc's broad
  jaw, heavy brow and tusks; a goblin's long nose, narrow chin, grin and great
  ears; a gnome's round face, big round nose and full cheeks are the sculpt
  itself, not a map of the human face. Over it the race wears its body type's
  HUMAN hairstyles and facial hair (Type A's on the male body, Type B's on the
  female), each piece moved onto the race's head by the race's measured face fit
  (`woc_race_face_core.ts`, the fit itself generated into
  `woc_race_face_fit.generated.ts`): from a point inside each skull, how far each head
  reaches in every direction, read as a smooth ratio map (a latitude and
  longitude grid read with a cubic spline), so a hairstyle that sat on the human
  scalp sits on the race's and a beard that followed the human jaw follows the
  race's, with no crease. So a race's character is built in the creator as a
  human's is (`WOC_FACE_RACE_CATEGORIES`, `builderCategoriesFor`): its body type,
  skin tone, face, eyes and brows, eye colour, hairstyle, facial hair, hair
  colour and piercings, everything but the brow colour (its brows are painted on
  its sculpt). Its nose, mouth, ears, eyes and brows offer the same variants as
  the human head of its body type (a broad or aquiline nose, full lips, large or
  pointed ears, almond or hooded eyes, arched brows), each one a shape of the
  race's own part leaning that variant's way, built onto the sculpt
  (`wocRaceFeatureMorph`; the race's sculpt as it is is every slot's `default`),
  and the human head's five face sliders move it under the same names (its eyes
  apart, bigger, tilted, its brows up, its chin narrower). Its piercings are the
  human head's (`wocHeadPiercingUrl`), moved onto it like the hair, and drawn in
  iron rather than the human head's gold (`WOC_RACE_PIERCING_METAL`: gold reads
  loud against a green or ruddy skin; a brighter silver read no better). A fresh
  character of a race opens on its sculpt as it is, its own hairstyle and beard
  (`WOC_HEAD_TYPES[type].defaults`) and its own colours
  (`WOC_HEAD_TYPES[type].opens`: an orc's black hair, a goblin's dark brown or
  red, a gnome's copper; the chin slider at 0, its sculpt's own jaw), every one
  a swatch or a value the player can change. A pick, colour or slider still on
  one race's opening look follows a race or body type switch to the next one's
  (`faceOpeningOf`, `setRace`, `setBodyType`, `resetFace` in
  `src/ui/woc_head_builder_model.ts`); a chosen one stays.
- **Its size.** One number, `bodyScale`: a uniform scale of the whole drawn body
  on top of the player's own body size (`WOC_BODY_SCALE_RANGE`). Proportions are
  the art itself; nothing is resized bone by bone at draw time.
- **The skin tones the creator opens on.** A race opens on a tone from its own
  palette (`defaultSkin`): the tone its art was painted in, but the orc's, which
  opens on pine, a deep cool green (the deep olive it was painted in reads yellow
  under a warm light), and the goblin's, which opens on fern, a fresher green
  (the yellow green it was painted in, swamp, reads muddy).
- **Every tone reaches the whole face.** The skin tone takes a texel within a band
  of hue round the face's measured skin (`WOC_SKIN_TONE_BAND`, the human head's),
  leaving a brow, a lip and war paint as painted. Two faces' paint shades the skin
  in a warmer hue the human band leaves: the orc woman's tan mask across her nose
  and cheeks and the goblin woman's tan nose and cheeks, which read as orange
  makeup on a grey, clay or rust skin. Those two state a wider band
  (`WocHeadOpening.skinBand`), so the shading follows the tone as the human face's
  does; their war paint and the goblin man's painted collar stay as painted (the
  tone's saturation gate keeps them). The orc man and the goblin man keep the
  human band: the tan round the goblin man's eyes lights his face on a grey skin.

The table is `src/render/characters/woc_race_core.ts`. The renderer's half is
`woc_race_body.ts` (the body file on the rig, and its two surfaces folded into
one draw), `woc_race_armor_fit.ts` (armor moved to the race's build, below),
`woc_race_conform.ts` (the body's sink under armor, below) and
`woc_race_head_warp.ts` (the human hair and beard pieces moved onto a race's
face).

## How a race body meets the rest of the character

- **The rig.** A race body is written in a bind space of its own and rebaked
  into the fit's once per file (`bindWocRaceBodyToRig`), so every armor file,
  prepared once per fit, binds to it unchanged. The shipped files are held to
  that contract by `tests/woc_race_files.test.ts`.
- **Armor.** Every armor set was fitted round the fit's shared body, and a race
  body is that body reshaped. Each race body ships where every vertex sits on the
  shared body (its `base` morph target), and every armor piece a race wears is
  moved by the same reshape (`woc_race_armor_fit_core.ts`): an armor vertex takes
  the moves of the body vertices that ride its own joints, near it (a robe's
  front between the legs follows each leg in its own share, so it never folds
  down the middle), eased to nothing for a vertex far off the body (a cape's
  tail). A breastplate broadens with an orc's chest, a bracer thickens with his
  forearm, a glove grows with his hand. The copy is made once per armor
  geometry and race, shared by every wearer of that race, and freed with the
  armor file. A wearer in the world has the file fitted to its race as one unit
  of the renderer's work queue of its own (`WOC_ARMOR_FIT_LABEL`), after the
  file's prepare and before its attach, so the attach only binds; a body built
  where it stands (a preview, the local player) fits on attach. (Before, the
  body was squeezed back to the shared build under every piece: thin arms under
  pauldrons, holes at the armholes.)
- **The body under armor.** The body then sinks a few millimetres where a worn
  piece covers it, by the shared body's OWN tuck (the same move per vertex for
  every race, its `conform` morph target), read off the drawn armor's geometry
  (`woc_race_conform_core.ts`), so a breastplate tucks the chest while bare arms
  beside it are drawn as they are. Only the neck stays as it is: the head joins
  there. The far bake applies the same fit. `tests/woc_race_files.test.ts` holds
  every shipped body to it, read at each vertex's place on the shared body.
- **The neck under a collar.** Most sets leave the neck bare: a breastplate's
  neckline stands well off it, and the tucked shape above keeps the neck so a
  thick-necked head never stands on a neck too thin for it. A robe is the other
  case: its back collar hugs the shared body's neck, as a hood and a helm's
  neck guard do, and a neck left as drawn comes straight through it. So a body
  ships one more shape, `conform_neck` (what more its neck moves when it is
  tucked too), and a set with a collar takes both. The choice is made once for
  the whole set, by one test of its geometry (armor standing close behind the
  neck, all the way across its back), because a neck that is part kept and part
  tucked breaks into a ragged edge where the two meet. The test reads each
  piece's own file shape, never a race's moved copy of it (a hood pushed back
  round an orc's broad skull is still a hood: `wocArmorFitDesignOf`). The body
  a crowded scene falls back to (`WOC_CONFORM_POOL`) follows the same choice.
- **The body under a robe.** A robe is the one kind of piece cut ON the shared
  body: a breastplate stands a finger off it, a jerkin a little, a robe not at
  all, and in its creases it dips inside. It is also skinned apart from the
  body under it, so the idle pose alone moves one through the other by most of
  a centimetre, and a body tucked the plain margin showed through the cloth in
  patches (the lower back, a shoulder blade, the chest). So a body ships a third
  shape, `conform_robe` (what more it moves under a robe: a flat centimetre
  everywhere the cloth lies, more where the cloth dips into the shared body at
  rest, eased to nothing toward the robe's own armholes, hem and neckline), and
  only a set with a robe takes it. A robe is read off the set's geometry like a
  collar: the collar is made by pieces that also hang down the back
  (`conformBack`, `conformKitFit`). A hood over a jerkin is a collar and no
  robe, so the skin beside an open jerkin is never pinched by a depth the
  leather does not need. `tests/woc_race_conform_shipped.test.ts` reads every
  shipped set and holds it to its kind: the three cloth sets are robes, a hood
  or a helm's neck guard is a collar alone, and no other set has either.
- **Helms.** Every helm and hood was fitted round the human head: whatever rides
  the head bone (a helm, a hood's crown) is moved by the race's face fit too
  (`woc_race_armor_fit_core.ts` `armorHeadShare`), so it sits on an orc's
  broader skull or a gnome's round one as on a human's, standing a little
  roomier than the fit alone puts it (`WOC_ARMOR_ROOM`: the fit is smooth, and a
  big skull turns sharper than it). What rides the neck and the chest round the
  head (a hood's face opening and back) takes the move as well: whole down to a
  level that runs from a little under the neck's rim behind the head to the chin
  at the face's front, easing out below it (the fit says nothing true below the
  head, so a robe's collar on the chest and a hood's cowl over the breastbone
  follow the body alone). A face seated lower than its sculpt (the fit's
  `drop`, below) brings down whole whatever rides the head joint (a helm, a
  hood's crown, a plate collar), while what rides the neck and the chest round
  the head takes it only round the head, easing to none `WOC_ARMOR_DROP_BELOW`
  under that level (`armorHeadShare` `dropReach`): a hood's flap over the chest
  rides the neck and chest, and the drop sank it into the collarbones. A race's own ears stand out where the human head's
  sit inside the fitted headgear, so a worn helm or hood folds them
  (`WOC_RACE_EARS_FOLDED_MORPH`, driven with the bald crown by
  `wocHeadHelmMorphs`): each ear drawn toward its root and in against the head,
  the tip most, its picked ear shape resting while it is folded, and every ear
  piercing taken off meanwhile, lobes and rims
  (`WOC_RACE_PIERCINGS_HIDDEN_UNDER_HELM`: a lobe ring on a long ear would hang
  in the air by the folded ear). The ears fold only once the helm or hood is
  DRAWN (`wocWornHidesHairDrawn`: its parts resolved and shown up the tree);
  while its file is still on the wire the head stands as it is, hair shown and
  ears up, and the armour's reveal dresses the head again when it lands. A face
  whose own sculpt stands proud of headgear fitted round the human head states a
  floor for its sliders under it (`WocHeadOpening.underHelm`): the goblin man's
  jaw corners are wider than a hood's cowl, so under a drawn helm or hood his chin
  softens at the least to the human head's own default (0.65), a player's
  narrower chin kept, and a portrait gives him his own jaw back. And its
  bust's neck rides the head rigidly while a collar hugs the
  body's neck, so under a collar it tucks (`WOC_RACE_NECK_TUCKED_MORPH`, by the
  very test the body's own neck tucks by: `WocRaceConform.collarFor`, handed to
  the head dressing's `setCollar`): the neck's back and sides drawn in toward its
  middle, the most at its cut, none by the jaw and none at the throat. Under a
  collar worn with the hair out (a robe with no hood) a face whose neck clears the
  collar as sculpted keeps it so (`WocHeadOpening.untuckedUnderBareCollar`: the orc
  and gnome women, whose tucked necks pulled away from their hair and bared the
  body's painted shirt collar, where untucked they clear the collar and look better), while the
  goblin woman's neck stands through a robe's collar untucked and so tucks. The human
  heads do the same by the same rule (`WOC_HEAD_NECK_TUCKED_MORPH`, made onto their
  base pieces as their files load, since their shipped files carry no such shape),
  but only under a collar with the hair hidden (a hood, or a helm with a neck
  guard): the human woman's nape stood through the back of every hood, while a
  human neck tucked under a robe's collar with the hair out pulled away from the
  hair and bared the body's painted shirt collar. A hood is
  both a helm and a collar; a robe's back collar tucks the neck of a bare head;
  a helm with no neck guard leaves the neck as sculpted (its own back shows
  there). A portrait stands both back up (`uncoverWocPortraitHead`), its
  piercings with them. A long nose sits in a closed helm's face slot, as it
  would. A helm worn by a race
  whose own body has not loaded yet sits as fitted to the human head until it
  has (the fit runs with the race body).
- **Class suits.** The class under-armor atlases were painted for the shared
  body's layout. A race body keeps its own paint under every set.
- **Loading.** The local player's own race body is asked for at world entry and
  given a bounded wait. The default race's two bodies (every NPC and most
  players stand on one) set out the moment Play is pressed, on every device,
  as background work the entry never waits on (a phone's first characters ask
  for the same files in the same window, so nothing is fetched that would not
  be); the entry holds for the far larger boot set, so on
  an ordinary link they are in hand before the renderer exists, and their
  prepares are then given a bounded moment under the curtain
  (`settleWocEntryRaceBodies`). Any other race body loads when a character of
  that race is first seen: the shared base stands in until the file is ready.
  Ready means landed AND prepared: the
  once-per-file prepare is one unit of the renderer's work queue
  (`queueRaceBodyPrepare`), so no body build pays it on a live frame. The bodies
  that were waiting are then rebuilt one at a time, never all in one frame
  (`RACE_BODY_REBUILD_GAP_MS`). A file that fails to load, or does not fit its
  rig, never holds a character or the entry back. Portraits and previews wait
  for the race's own body before they draw.
- **Store stages.** The Armory try-on, the mount stage and a guild hall offer
  draw the player's own character: their race's body, their head and size, in
  the armor they wear with their helm choice (`own_look_body.ts`, one builder
  for all three). The Armory frames a race that stands taller than a human by
  its drawn height (`armory_preview_framing_core.ts`).
- **Draw cost.** A race body is one draw, exactly as the shared body is, near
  and in the far bake. Its file's skin and clothes share one material, and the
  skin tone is weighed by the body's skin mask in the shader (the `body` surface
  of the tint layer, `woc_head_tint.ts`). The mask is uploaded with the body's
  other textures before the body is first shown, never inside a drawn frame,
  and a released spirit's veil draws the same layer from a program linked at
  boot with the rest of the veil's (`spirit_veil_family_core.ts`).
- **Moving hair onto a face.** A human hair or beard piece is moved onto a race's
  face the first time a body of that race hangs it (a few milliseconds a piece),
  and kept for the session; the race's own face file is never moved. A body in
  the world has it moved as a unit of the work queue of its own
  (`WOC_HEAD_WARP_LABEL`) before the unit that hangs it, so a crowd of a race
  never pays the move inside a hang. A piece the fit cannot move draws as the
  human piece, and the miss is named once.
- **Loading a face.** A race's face file loads when a character of that race is
  first seen, like any other head file; the crowd prefetch asks for the hair and
  beard files every race wears and leaves the six race faces to first sight
  (`wocCrowdHeadFileUrls`), which keeps the prefetch inside its budget.
- **Memory.** A mixed crowd can keep every race body resident, one map each,
  and every race face it has seen (one file of about 0.7 MB each, its paint one
  1024 a side map). The iPhone profile caps every one of those maps at 512 a
  side, as it does every character map under `models/chars/`
  (`ktx2MipCapFor`); `tests/woc_race_files.test.ts` pins that for the bodies
  and states their worst case. The races' copies of shared files are budgeted
  on the shipped files by `tests/woc_race_copy_budget.test.ts` (its ceilings
  are the budget): armor copies (a position buffer an armor geometry and race,
  every set of a fit and tier for every race of the fit), and the copies of
  human hair and beard pieces moved onto a race's face (positions, normals and
  slider moves a piece and race head), both for a race head's opening look and
  for every piece of every hair and beard file. Each resident body also keeps its skin mask
  (`WOC_SKIN_MASK_SIZE` a side at one byte a texel, uncompressed, no mips, on
  the GPU and again in memory); no profile caps it, and the same test states
  what all of them cost together.

## What a race never changes

- **The sim.** No stat, reach, speed, collision radius or ability reads a race.
  The sim carries the appearance document opaque, as it always has
  (`tests/woc_race.test.ts`, "a race is a look only", scans the sim, the server
  and the headless env for any read of it).
- **Targeting.** The pick capsule keeps the authored size for every race, the
  rule the body size already follows, so a gnome is exactly as easy to click as
  a human.
- **The camera.** The chase camera frames every race from the same pivot.
- **Overhead information.** The nameplate, cast bar anchors and floating combat
  text ride the drawn height (`wocRaceDrawnHeight`: the size times what the
  race's head adds), so they sit on the drawn head of every race.

## The owner decision this records

A small race IS drawn smaller, about seven tenths of a human's height, so an
enemy gnome or goblin is a smaller figure on screen even though it is targeted,
hit and named exactly like a human. That is a presentation choice a player makes
about their own character, the same family as the body size slider, and not a
graphics-setting difference between two viewers of the same scene
(`docs/design/graphics-settings-fairness.md` covers those). If a competitive
mode ever needs equal silhouettes, the place to enforce it is one read:
`wocRaceOf` in the live look diff.

## Stored looks

`race` is appended to `APPEARANCE_WIRE_KEYS` and to the design code's field
list, never inserted. A look or a code written before races reads as a human,
and a client that does not know the key drops it and draws a human.

## Adding or rebuilding a race

A race is art first: a body per body type, the fit's shared body mesh reshaped
to the race with its `base` shape (where each vertex sat on the shared body) and
the shared body's tucks as its other shapes, and, for anything but a human, a
face per body type: a bald sculpt seated on its body type's human head (its neck
on the human neck, its skin parts named `skin_head` and everything else
`plain_head`). A body's clothes must be painted on texels of their own, never on
texels a skin face draws (the skin mask is read off the skin faces' layout). The
body pack step (`scripts/assets/woc_character/build_woc_races.mjs`) writes the
shipped bodies and prints each body's measured skin (`bodySkin`); the face step
(`scripts/assets/woc_character/build_woc_race_faces.mjs`, its jobs listing each
face's type, body type and source) packs each face (one piece, its triangle
budget, its joint levels of detail with its eyeballs whole at every level, one
UASTC map), measures its fit into `woc_race_face_fit.generated.ts` (`--no-pack` measures
the fits alone) and builds its creator features
(`scripts/assets/woc_character/race_face_features.mjs`): its eyes, brows, nose,
mouth, chin and ears found by carrying the human head's own feature pieces
across the fit and settling them on the sculpt, its eyeballs split to
`eye_head` with their measured reference, every slider and part variant
shape as a morph target (`--blender-out` writes each face again with its paint
as PNG and its shapes, for Blender), and where each human piercing settles
on the race's own part (the fit's `piercings`). The fit carries the human
mouth by the skull's shape alone, and a race's own mouth can sit well off it
(the orc and goblin women's two centimetres higher; the orc man's jaw juts
further forward than his flat nose, so the fit put his mouth on his jaw and the
nose search read the jaw as his nose), so every face states its mouth line by
hand, the orc man his nose tip, the three women and the orc man their brow lines (their
big eyes reach up where the human woman's brows are, so the carried brows sat
on their eyelids; his sat on his upper eyelid under his heavy brow ridge), and every face its lower lip's edge by its lip piercing (a
race's lower lip can be twice the human's, so a lip piece carried from the mouth
line sat high on the lip with its top in the mouth's crease) (`RACE_FACE_HINTS`
in `race_face_features.mjs`, `mouthY`, `tipY`, `browY` and `lipY` in the head
bone's space, read off close renders of the face with markers drawn at known
heights; the two human heads' own lower lip edges are `HUMAN_LIP_EDGE_Y`;
`tests/woc_race_files.test.ts` holds each face's mouth shapes on its line, its
brow shapes above its eyes and its lip piercing on the human's side of its
lip's edge). A face can sit lower on its neck than its sculpt was seated
(`RACE_FACE_DROP`, down the head bone's own up; the orc man's 3 cm, a heavier,
more bull-necked orc that reads better than his sculpt's own seat): the build reads every feature where the sculpt
was seated, then moves the whole face piece down (its neck's cut going deeper
inside the body's) with the fit's race middle, crown and piercings (the fit's
`drop`); the hints stay in the sculpt's own seat. The brow
shapes never move what is at or under the top of an eyeball, so a brow raised
over a big eye leaves the lashes be, and a brow piercing keeps clear of the eye
too. A new face states its own, and its nose, mouth, brow and chin shapes and
its piercings are checked in close-up before it ships. Then add or update
the row in `WOC_RACE_DEFS` (and the id in `WOC_RACES`), the race's head types in
`WOC_HEAD_TYPES` (its human source, its hairstyle and beard, its opening
colours), the name under `auth.wocRace` in the i18n catalog, the budget rows in
the character size, triangle and texture suites, and the pins in
`tests/woc_race.test.ts`, `tests/woc_race_files.test.ts` and
`tests/woc_race_head_warp.test.ts`. Regenerate the media manifest (`node
scripts/build_media_manifest.mjs generate`) after any repack.

## Known limits

- No race body is in the entry-critical download set. The default race's two
  set out at Play and are nearly always in hand before the first body is built;
  on a link slow enough that they are not, the first seconds after entry show
  those characters on the shared body until their own lands. Making the two
  entry-critical would end that at the cost of holding the entry for their
  bytes: an owner decision, not taken here.
- A race's face parts are shapes of its own sculpt, not pieces: a variant leans
  the race's own nose, lips, ears, eyes or brows the human variant's way rather
  than swapping in another, and its shapes carry no normals of their own, so a
  part moved far keeps the shading it was sculpted with. Its brows are painted
  on, so they keep the paint's colour (the brow colour is not offered). Its
  hairstyles, facial hair and piercings are the human ones moved onto it, so a
  race has no hairstyle of its own. A piercing settles whole on the race's own
  part (the fit's `piercings`: each through a place that part's shapes move, a
  rim's on the ear proper, what its fold moves, at its outermost up its length,
  and a lobe's at the ear's lowest place in its lower half, the ear's thin flap
  counted, since an earlobe can hang below what the ear's shapes reach (the
  gnome man's hangs to his jaw's height); the
  nose's, lip's and brow's on the race's own nose, lips and brow, a nostril
  stud on the race's nostril wing (`nostrilOnWing`: as far out across the
  race's nose at its height, and as far up it from its lowest place to its tip,
  as the human's is across and up the human's, so a wide orc or gnome nose
  carries it out to the wing rather than leaving it on the nose's front; a
  goblin man's long nose hangs to its tip, so his sits low on the front of that
  tip), a lip piercing off the race's lower lip edge (`lipOnEdge`: the human
  man's ring sits just over his lip's edge and the human woman's bar hangs from
  under hers, so a race's does the same by its own edge, that distance grown
  with the face; both rules pinned in `tests/race_face_features.test.ts`); each
  standing off its part as the human's does, a few millimetres) and rides that part's
  shapes in the dressing, the far bake and the portrait alike
  (`woc_race_piercings.ts`), its own copy of the human head's slider shapes
  dropped so a slider moves it once. The ring is the human's carried by the face
  fit, so it is sized as a hairstyle is (and its stand-off with it), and where
  the race's ear has no hanging lobe (a goblin's) the lobe ring hangs from the
  ear's lower edge by its root. Its stand-off keeps the human's direction as the
  fit carries it, so the build also holds each piece's middle to no more than
  1.5 mm behind the race skin's own surface (a ring through an ear's rim or a
  septum hugs it from just inside, as the human head's own rim rings do by
  1.2 mm; `tests/woc_race_files.test.ts` holds the shipped sites to it). Every
  ear piercing is taken off while the
  ears are folded. A race face standing in bare while its files stream draws no
  piercing until the file they ship in (its human head's core) lands, as it
  draws no hairstyle or beard until theirs do (`wocHeadBareLook`). A hairstyle or a
  beard follows the face fit and its own sliders, not the part shapes (a
  moustache sits over every mouth shape). Its ears fold in under a helm or hood
  rather than standing out through it: the fold is one more shape of the
  sculpt, so a goblin woman's long ears are drawn in by over ten centimetres and
  sink partly into the head, where the headgear hides them.
- A race face's shapes ride three's morph texture, about 1.5 to 2 MB of floats a
  face type, built and uploaded on the face's first draw rather than in the
  preparation scheduler's upload lane. No program links live for them (the
  in-world check finds only the old swim wake). Timed cold on a desktop GPU, the
  shapes add about 1 to 3 ms to a race face's first draw (the face with its
  shapes against the face without), less than the human head's own shapes add
  to its first draw (about 5 ms over its twelve to fourteen pieces).
- A race body's outfit is painted from its source art onto the shared body's
  layout, so where the source stacked layers (a ragged vest over bare skin) a
  little skin can show through the clothes (the goblin man's back).
