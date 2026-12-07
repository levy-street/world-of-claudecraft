export const GFX_OVERRIDE_VALUE_KINDS = {
  composer: 'boolean',
  gradePass: 'boolean',
  ao: 'boolean',
  aoFullRes: 'boolean',
  msaaSamples: 'number',
  bloom: 'boolean',
  smaa: 'boolean',
  fxaa: 'boolean',
  dynamicShadows: 'boolean',
  terrainCastShadows: 'boolean',
  shadowMap: 'number',
  surfaceDetail: 'boolean',
  surfaceDetailTaps: 'number',
  surfaceDetailClampK: 'number',
  anisotropy: 'number',
  normalAnisotropy: 'number',
  terrainRelief: 'number',
  bladeCarpetRadius: 'number',
  // Beside the carpet it scales, so a capture can hold the carpet radius and
  // switch the tufts and the band alone. A level, 1 or 2, not a free number
  // (GFX_OVERRIDE_LEVELS below).
  meadowDetail: 'number',
  cliffScree: 'boolean',
  cityClutter: 'boolean',
  // Paired with its flag for the same reason canopyDetailTaps is: city_clutter
  // consults both, so overriding the flag alone on a tier whose radius is the
  // low default would draw a ring far tighter than the tier being emulated.
  cityClutterRadius: 'number',
  canopyDetail: 'boolean',
  // The tap count rides beside its on/off flag for the same reason
  // surfaceDetailTaps rides beside surfaceDetail: overriding one alone leaves
  // the pair disagreeing, and canopy_detail.ts consults BOTH, so
  // `?gfxo=canopyDetail:1` on a tier with zero taps would silently do nothing.
  canopyDetailTaps: 'number',
  pixelRatioCap: 'number',
  grassRadius: 'number',
  grassStep: 'number',
  grassCardsPerTuft: 'number',
  leanFoliage: 'boolean',
  standardMaterials: 'boolean',
  sceneryGeometryLodDistance: 'number',
  sceneryDetail: 'boolean',
  coconutCellSize: 'number',
  lowReadabilityLighting: 'boolean',
  terrainSplat: 'boolean',
  maxPointLights: 'number',
  farCharacterAnimScale: 'number',
} as const;

export type GfxOverrideKey = keyof typeof GFX_OVERRIDE_VALUE_KINDS;

export type GfxOverrideSettings = {
  readonly [K in GfxOverrideKey]: (typeof GFX_OVERRIDE_VALUE_KINDS)[K] extends 'boolean'
    ? boolean
    : number;
};

export type GfxOverridePatch = Partial<{
  [K in GfxOverrideKey]: GfxOverrideSettings[K];
}>;

// Numeric keys whose setting is one of a short list of levels rather than a
// free number. Their readers look a table up by the value (blade_grass.ts
// picks a tuft shape by meadowDetail), so a value off the list would not
// render differently, it would throw. It is ignored instead, the way a boolean
// ignores anything but 0 or 1.
const GFX_OVERRIDE_LEVELS: Partial<Record<GfxOverrideKey, readonly number[]>> = {
  meadowDetail: [1, 2],
};

export function parseGfxOverride(raw: string | null | undefined): GfxOverridePatch {
  const patch: GfxOverridePatch = {};
  if (!raw) return patch;

  for (const token of raw.split(',')) {
    const separator = token.indexOf(':');
    if (separator < 1) continue;
    const key = token.slice(0, separator).trim();
    const rawValue = token.slice(separator + 1).trim();
    if (!Object.hasOwn(GFX_OVERRIDE_VALUE_KINDS, key)) continue;

    const overrideKey = key as GfxOverrideKey;
    const kind = GFX_OVERRIDE_VALUE_KINDS[overrideKey];
    if (kind === 'boolean') {
      if (rawValue === '0') {
        (patch as Record<GfxOverrideKey, boolean | number>)[overrideKey] = false;
      } else if (rawValue === '1') {
        (patch as Record<GfxOverrideKey, boolean | number>)[overrideKey] = true;
      }
      continue;
    }

    if (rawValue === '') continue;
    const value = Number(rawValue);
    const levels = GFX_OVERRIDE_LEVELS[overrideKey];
    if (Number.isFinite(value) && (!levels || levels.includes(value))) {
      (patch as Record<GfxOverrideKey, boolean | number>)[overrideKey] = value;
    }
  }

  return patch;
}

export function gfxOverrideFromSearch(search: string): string | null {
  if (!search) return null;
  return new URLSearchParams(search).get('gfxo');
}

export function applyGfxOverridesFromSearch<T extends GfxOverrideSettings>(
  settings: T,
  search: string,
): T {
  const raw = gfxOverrideFromSearch(search);
  if (raw === null || raw === '') return settings;
  const patch = parseGfxOverride(raw);
  if (Object.keys(patch).length === 0) return settings;
  return { ...settings, ...patch };
}
