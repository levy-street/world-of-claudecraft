// The packed-design codec shared by every heraldry a player composes from
// closed option tables (the Dawn Battle Standard, standard_heraldry.ts; the
// Rift Feather Glider canopy, glider_heraldry.ts). A design is one record of
// indices into content tables, packed low bits first into one safe integer:
// that integer is what the wire carries and the character save stores.
//
// A layout is FROZEN once shipped: a saved design is this integer, so a table
// grows by APPENDING an option (its bit width already has room, which the
// capacity readout lets a test pin), and a new field is a new TRAILING entry.
//
// Pure: no rng, no clock, no DOM. Decoding never throws (the input is
// untrusted wire and save data).

export interface HeraldryField<D> {
  readonly key: keyof D & string;
  readonly bits: number;
  /** The live size of the field's table (read lazily, so the codec follows
   *  an appended option without a rebuild). */
  readonly count: () => number;
}

export interface HeraldryCodec<D> {
  readonly defaultDesign: Readonly<D>;
  readonly defaultPacked: number;
  encode(design: Readonly<D>): number;
  /** The decoded design, or null when `packed` is not a valid one (not a safe
   *  non-negative integer, wider than the layout, or any index out of its
   *  table). */
  decode(packed: unknown): D | null;
  /** Each field's bit width beside its table size. */
  capacity(): readonly { key: string; bits: number; count: number }[];
  /** `packed` when it decodes, else the default (an absent or stale value). */
  orDefault(packed: unknown): number;
}

export function createHeraldryCodec<D extends { [K in keyof D]: number }>(
  layout: readonly HeraldryField<D>[],
  defaultDesign: Readonly<D>,
): HeraldryCodec<D> {
  const totalBits = layout.reduce((sum, f) => sum + f.bits, 0);
  const encode = (design: Readonly<D>): number => {
    let packed = 0;
    let shift = 0;
    for (const f of layout) {
      packed += design[f.key] * 2 ** shift;
      shift += f.bits;
    }
    return packed;
  };
  const decode = (packed: unknown): D | null => {
    if (typeof packed !== 'number' || !Number.isSafeInteger(packed) || packed < 0) return null;
    if (packed >= 2 ** totalBits) return null;
    const out: Record<string, number> = { ...(defaultDesign as Record<string, number>) };
    let rest = packed;
    for (const f of layout) {
      const span = 2 ** f.bits;
      const value = rest % span;
      rest = Math.floor(rest / span);
      if (value >= f.count()) return null;
      out[f.key] = value;
    }
    return out as unknown as D;
  };
  const defaultPacked = encode(defaultDesign);
  return {
    defaultDesign,
    defaultPacked,
    encode,
    decode,
    capacity: () => layout.map((f) => ({ key: f.key, bits: f.bits, count: f.count() })),
    orDefault: (packed) => (decode(packed) ? (packed as number) : defaultPacked),
  };
}
