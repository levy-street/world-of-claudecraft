// The painted ground of the Lambert terrain (the Low preset, the iPhone memory
// profile, and any session whose splat layers never loaded): what the vertex
// mask carries, and the GLSL that paints the ground from it. Pure strings and
// arithmetic, no Three and no DOM: terrain.ts splices the GLSL, the chunk
// builder (main thread and worker) packs the mask.
//
// HOW IT STAYS CHEAP. The tiers above blend six colour layers with detail
// normals and a relief walk, some twenty texture reads a fragment. Here it is
// always exactly TWO, both from one compressed array of six 512 px tiles
// (about 300 KB to fetch, 1 MB resident): the cover the fragment stands on,
// and a second read that is the road's earth or the cliff's rock where there
// is one and a large scale copy of the cover where there is not. They replace
// some twenty sines and cosines that drew faint patterns instead.
//
// WHY THE TILES ARE GREY. On this tier the COLOUR of the ground is the vertex
// colour: every zone's palette, its lush and dry patches, its roads, its baked
// tree shade. A tile therefore carries only the painting's light, shade and a
// little of its hue variety round a middle grey (scripts/assets/low_ground),
// and multiplies: an average texel changes nothing, so a tile far enough away
// to be one small mip is exactly the plain ground the far land is drawn in.

/** Tile order inside the array, the order scripts/assets/low_ground packs. */
export const LOW_GROUND_LAYERS = ['meadow', 'earth', 'rock', 'sand', 'snow', 'scorch'] as const;

export type LowGroundLayer = (typeof LOW_GROUND_LAYERS)[number];

export const LOW_GROUND_URL = '/textures/terrain/LowGround_Array.ktx2';

/** Yards one tile covers, per layer. */
export const LOW_GROUND_TILE_YD: Readonly<Record<LowGroundLayer, number>> = {
  meadow: 5.5,
  earth: 4.2,
  rock: 8,
  sand: 6.5,
  snow: 8,
  scorch: 5.5,
};

/** Yards the second read's large copy of the cover spans: the patchiness that
 *  hides the small tile's repeat and still reads once the small one has faded. */
export const LOW_GROUND_BROAD_YD = 39;

/** Yards the large copy of the rock spans on a cliff face. The cover is buried
 *  there, so its read carries this instead: a mountain then shows big masses
 *  from far off, and no repeating mesh of one small tile. */
export const LOW_GROUND_CLIFF_YD = 31;

/** Closer than this the second read is a FINE copy of the cover in place of the
 *  broad one, so the ground under a zoomed-in camera stays crisp (yards). */
const NEAR_YD = 9;
const NEAR_FULL_YD = 4;
const BROAD_FULL_YD = 16;
/** How much smaller the fine copy is drawn. */
const FINE_SCALE = 3.4;
/** The cliff weight from which the cover's read carries the large rock. */
const FACE_FROM = 0.85;
/** The cover's grain is bent by up to half this many yards over some 25, so the
 *  small tile never lines up into a lattice across an open slope (and grass
 *  lies over in changing directions, the way wind leaves it). */
const BEND_YD = 4;
/** What is left of the small tile's contrast far off, and where it gets there:
 *  past this the broad copy carries the ground, which has no repeat to see. */
const FAR_CONTRAST = 0.5;
const FAR_FROM_YD = 14;
const FAR_TO_YD = 48;
/** The same for the small rock on a far cliff, over a longer reach: a mountain
 *  a hundred yards off is its big masses, not its stones. */
const FAR_ROCK_CONTRAST = 0.45;
const FAR_ROCK_FROM_YD = 24;
const FAR_ROCK_TO_YD = 100;
/** How strongly the second copy of the cover shows. */
const SPAN_STRENGTH = 0.55;
/** The meadow's small tile is drawn a little under full: grass is most of the
 *  ground in view and it has to sit BEHIND what stands on it. At full strength
 *  a whole hillside of it shouts; the rarer covers (sand, snow, bare stone)
 *  keep all of theirs, and so do roads and cliffs. */
const MEADOW_STRENGTH = 0.72;

/** Linear mean of the generated detail map this ground replaced
 *  (textures.ts groundDetailTexture). Kept as a constant so the ground keeps
 *  the brightness every zone's palette and the far land were tuned against. */
const DETAIL_MEAN = [0.861, 0.897, 0.793] as const;

/** Where the cover changes kind, in the units of the vertex mask. */
const SAND_FROM = 0.28;
const HARD_FROM = 0.19;
/** Past this the hard ground is snow whatever its colour (it may lie in a
 *  tree's baked shade); short of it, a vertex colour this bright is snow too,
 *  which is what keeps bare stone out of the feathered rim of a snowfield. */
const SNOW_FROM = 0.6;
const SNOW_LUMA = 0.47;
/** Bare stone fills the hard channel up to here, snow the whole of it. */
const STONE_SPAN = 0.52;

/** Road and beach exactly as the Low ground always carried them, with the hard
 *  ground folded into the side of the beach channel nothing used: positive is
 *  beach sand, negative is stone or, further down, snow. Interpolation between
 *  beach and cliff passes through plain cover, which is what lies there. */
export function lowGroundMask(
  roadW: number,
  beachSandW: number,
  stoneW: number,
  snowW: number,
): [number, number] {
  const hard = Math.min(1, Math.max(0, stoneW * STONE_SPAN, snowW));
  return [roadW, beachSandW - hard * (1 - Math.min(1, beachSandW))];
}

const f = (n: number): string => n.toFixed(4);
const layerOf = (name: LowGroundLayer): string => `${LOW_GROUND_LAYERS.indexOf(name)}.0`;
const perYard = (name: LowGroundLayer): string => (1 / LOW_GROUND_TILE_YD[name]).toFixed(5);

/** Declarations for the fragment stage. */
export const LOW_GROUND_PARS_GLSL = `
        varying vec3 vWocWPos;
        varying vec3 vWocWNorm;
        varying vec2 vWocLowMask;
        uniform float uWocFillBoost;
        uniform float uWocTime;
        uniform vec3 uWocDayNight;
        uniform float uWocWaterLevel;
        uniform sampler2DArray uWocGround;`;

/** Everything that shapes the ground's albedo, spliced after three's own
 *  vertex colour multiply. Leaves `wocSubW`, `wocDayLuma` and `wocSubDepth`
 *  in scope for the emissive patch. */
export function lowGroundColorGlsl(): string {
  const [dr, dg, db] = DETAIL_MEAN;
  // the broad read is turned about 35 degrees so its grain never lines up with
  // the small tile's
  const c = (0.8141 / LOW_GROUND_BROAD_YD).toFixed(5);
  const s = (0.5807 / LOW_GROUND_BROAD_YD).toFixed(5);
  return `#include <color_fragment>
        const vec3 WOC_LOW_LUMA = vec3(0.2126, 0.7152, 0.0722);
        float wocPaletteLuma = dot(diffuseColor.rgb, WOC_LOW_LUMA);
        diffuseColor.rgb *= vec3(${f(dr)}, ${f(dg)}, ${f(db)});
        vec3 wocLowN = normalize(vWocWNorm);
        float wocSlopeUp = clamp(wocLowN.y, 0.0, 1.0);
        float wocRelY = vWocWPos.y - uWocWaterLevel;
        float wocDayLuma = clamp(dot(uWocDayNight, vec3(0.299, 0.587, 0.114)), 0.0, 1.0);
        float wocNightLift = 1.0 - smoothstep(0.22, 0.75, wocDayLuma);
        float wocLowBase = mix(0.66, 0.94, wocNightLift);
        float wocLowRigCalib = mix(wocLowBase, 1.0, clamp((uWocFillBoost - 1.0) * 0.5, 0.0, 1.0));
        diffuseColor.rgb *= wocLowRigCalib;
        float wocRoadRaw = clamp(vWocLowMask.x, 0.0, 1.0);
        float wocSandRaw = clamp(vWocLowMask.y, 0.0, 1.0);
        float wocHardRaw = clamp(-vWocLowMask.y, 0.0, 1.0);
        float wocFlatW = smoothstep(0.55, 0.80, wocSlopeUp);
        float wocGrassW = smoothstep(0.005, 0.07, diffuseColor.g - diffuseColor.r * 1.01)
          * smoothstep(0.015, 0.10, diffuseColor.g - diffuseColor.b * 1.20)
          * (1.0 - smoothstep(0.15, 0.45, wocRoadRaw))
          * (1.0 - smoothstep(0.15, 0.45, wocSandRaw))
          * wocFlatW
          * smoothstep(-0.2, 0.9, wocRelY);
        float wocCamDist = length(vViewPosition);
        // First read: the cover. One kind per fragment, and the tile's contrast
        // fades out either side of a change, so two patterns never butt together.
        // On a cliff face, where no cover shows, it is the large copy of the rock.
        float wocIsSand = step(${f(SAND_FROM)}, wocSandRaw);
        float wocIsHard = step(${f(HARD_FROM)}, wocHardRaw);
        float wocSnowD = max(wocHardRaw - ${f(SNOW_FROM)}, wocPaletteLuma - ${f(SNOW_LUMA)});
        float wocIsSnow = step(0.0, wocSnowD);
        float wocCoverLayer = mix(
          mix(${layerOf('meadow')}, ${layerOf('sand')}, wocIsSand),
          mix(${layerOf('scorch')}, ${layerOf('snow')}, wocIsSnow),
          wocIsHard);
        float wocCoverScale = mix(
          mix(${perYard('meadow')}, ${perYard('sand')}, wocIsSand),
          mix(${perYard('scorch')}, ${perYard('snow')}, wocIsSnow),
          wocIsHard);
        float wocCoverFade = smoothstep(0.0, 0.10, abs(wocSandRaw - ${f(SAND_FROM)}))
          * smoothstep(0.0, 0.08, abs(wocHardRaw - ${f(HARD_FROM)}))
          * mix(1.0, smoothstep(0.0, 0.05, abs(wocSnowD)), wocIsHard)
          * mix(${f(MEADOW_STRENGTH)}, 1.0, max(wocIsSand, wocIsHard))
          * mix(1.0, ${f(FAR_CONTRAST)}, smoothstep(${f(FAR_FROM_YD)}, ${f(FAR_TO_YD)}, wocCamDist));
        float wocCliffRaw = 1.0 - smoothstep(0.55, 0.86, wocSlopeUp);
        float wocIsFace = step(${f(FACE_FROM)}, wocCliffRaw);
        vec3 wocAbsN = abs(wocLowN);
        vec2 wocFaceUv = vec2(mix(vWocWPos.z, vWocWPos.x, step(wocAbsN.x, wocAbsN.z)), -vWocWPos.y);
        vec2 wocBend = abs(fract(vWocWPos.zx * vec2(0.0413, 0.0347)) - 0.5) * 2.0;
        wocBend = wocBend * wocBend * (3.0 - 2.0 * wocBend);
        vec2 wocCoverUv = (vWocWPos.xz + (wocBend - 0.5) * ${f(BEND_YD)}) * wocCoverScale;
        vec3 wocCover = texture(uWocGround, vec3(
          mix(wocCoverUv, wocFaceUv * ${(1 / LOW_GROUND_CLIFF_YD).toFixed(5)}, wocIsFace),
          mix(wocCoverLayer, ${layerOf('rock')}, wocIsFace))).rgb * 2.0;
        float wocCoverL = dot(wocCover, WOC_LOW_LUMA);
        // Second read: road earth, cliff rock, or another size of the cover
        // (fine under the camera, broad beyond it). Where the choice changes,
        // both sides have weight zero, so the one pixel of wrong mip there
        // draws nothing.
        float wocRoadUse = wocRoadRaw * smoothstep(0.52, 0.76, wocSlopeUp);
        float wocOverRaw = max(wocRoadUse, wocCliffRaw);
        float wocIsCliff = step(wocRoadUse, wocCliffRaw);
        float wocIsOver = step(0.03, wocOverRaw);
        float wocIsNear = step(wocCamDist, ${f(NEAR_YD)});
        float wocSpanW = (1.0 - smoothstep(0.0, 0.03, wocOverRaw))
          * mix(smoothstep(${f(NEAR_YD)}, ${f(BROAD_FULL_YD)}, wocCamDist),
            1.0 - smoothstep(${f(NEAR_FULL_YD)}, ${f(NEAR_YD)}, wocCamDist), wocIsNear);
        vec2 wocSpanUv = mix(
          vec2(dot(vWocWPos.xz, vec2(${c}, ${s})), dot(vWocWPos.xz, vec2(-${s}, ${c}))),
          wocCoverUv * ${f(FINE_SCALE)}, wocIsNear);
        // The rock lies along whichever of the three planes the ground most
        // faces. The corners where they meet follow the brush strokes of the
        // first read, not a ruled line.
        float wocJag = (wocCoverL - 1.0) * 0.3;
        vec2 wocRockUv = mix(
          vec2(mix(vWocWPos.z, vWocWPos.x, step(wocAbsN.x, wocAbsN.z + wocJag)), -vWocWPos.y),
          vWocWPos.xz,
          step(max(wocAbsN.x, wocAbsN.z) + wocJag * 0.6, wocAbsN.y)) * ${perYard('rock')};
        vec2 wocOverUv = mix(vWocWPos.xz * ${perYard('earth')}, wocRockUv, wocIsCliff);
        float wocOverLayer = mix(${layerOf('earth')}, ${layerOf('rock')}, wocIsCliff);
        vec3 wocOver = texture(uWocGround, vec3(
          mix(wocSpanUv, wocOverUv, wocIsOver),
          mix(wocCoverLayer, wocOverLayer, wocIsOver))).rgb * 2.0;
        float wocOverL = dot(wocOver, WOC_LOW_LUMA);
        float wocSweep = clamp(0.5 + (wocOverL - 1.0) * 1.1 * wocSpanW, 0.0, 1.0);
        vec3 wocGrassMod = mix(vec3(0.866, 0.925, 0.876), vec3(0.994, 1.014, 0.886), wocSweep);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * wocGrassMod, wocGrassW);
        float wocSandW = wocSandRaw * wocFlatW;
        diffuseColor.rgb = mix(diffuseColor.rgb,
          mix(diffuseColor.rgb, vec3(0.50, 0.43, 0.28), 0.42), wocSandW * 0.72);
        vec3 wocPlain = diffuseColor.rgb;
        diffuseColor.rgb *= mix(vec3(1.0), wocCover, wocCoverFade * (1.0 - wocIsFace))
          * mix(vec3(1.0), wocOver, wocSpanW * ${f(SPAN_STRENGTH)});
        float wocWetShoreW = smoothstep(0.55, -0.05, wocRelY) * smoothstep(-0.45, 0.02, wocRelY);
        diffuseColor.rgb *= mix(vec3(1.0), vec3(0.80, 0.75, 0.68), wocWetShoreW * 0.40);
        // Roads and cliffs are height blended: where the stone stands proud of
        // the turf it wins, so the edge is made of painted stones and tufts.
        float wocProud = (wocOverL - wocCoverL) * 0.24;
        float wocDirtW = smoothstep(0.28, 0.52,
            wocRoadRaw + wocProud * smoothstep(0.04, 0.22, wocRoadRaw))
          * (1.0 - wocSandW * 0.85)
          * smoothstep(0.52, 0.76, wocSlopeUp)
          * wocIsOver * (1.0 - wocIsCliff);
        float wocPathCore = smoothstep(0.56, 0.84, wocRoadRaw + (wocOverL - 1.0) * 0.08) * wocDirtW;
        float wocPathEdge = clamp(wocDirtW - wocPathCore, 0.0, 1.0);
        vec3 wocRoadTone = mix(wocPlain * 1.16, vec3(0.35, 0.29, 0.21), 0.38) * 0.98;
        wocRoadTone *= (1.0 + wocPathCore * 0.10 - wocPathEdge * 0.08) * wocOver;
        diffuseColor.rgb = mix(diffuseColor.rgb, wocRoadTone, wocDirtW * 0.92);
        diffuseColor.rgb *= 1.0 - wocPathEdge * 0.09;
        float wocCliffW = smoothstep(0.30, 0.62, wocCliffRaw + wocProud) * wocIsOver * wocIsCliff;
        vec3 wocCliffTone = mix(wocPlain, vec3(0.34, 0.365, 0.375), 0.42)
          * mix(vec3(1.0), wocOver,
            mix(1.0, ${f(FAR_ROCK_CONTRAST)}, smoothstep(${f(FAR_ROCK_FROM_YD)}, ${f(FAR_ROCK_TO_YD)}, wocCamDist)))
          * mix(vec3(1.0), wocCover, smoothstep(${f(FACE_FROM)}, 0.97, wocCliffRaw) * 0.75);
        diffuseColor.rgb = mix(diffuseColor.rgb, wocCliffTone, wocCliffW);
        float wocSunFace = dot(wocLowN, normalize(vec3(0.45, 0.78, 0.42)));
        float wocSlopeRelief = clamp((1.0 - wocSlopeUp) * 2.2, 0.0, 1.0);
        diffuseColor.rgb *= mix(1.0, clamp(0.76 + 0.34 * wocSunFace, 0.68, 1.12), wocSlopeRelief);
        float wocSubDepth = max(0.0, -wocRelY);
        float wocSubW = smoothstep(-0.06, -1.65, wocRelY);
        if (wocSubW > 0.0) {
          float wocCaust = max(0.0, sin(vWocWPos.x * 0.9 + uWocTime * 1.4) * cos(vWocWPos.z * 0.85 - uWocTime * 1.1));
          vec3 wocSeaBedCol = mix(
            diffuseColor.rgb * vec3(0.76, 0.82, 0.84) + vec3(0.025, 0.05, 0.05) * wocCaust * wocDayLuma,
            vec3(0.03, 0.14, 0.24),
            smoothstep(0.25, 4.0, wocSubDepth)
          );
          diffuseColor.rgb = mix(diffuseColor.rgb, wocSeaBedCol, wocSubW * 0.82);
        }`;
}
