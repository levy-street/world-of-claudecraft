// What Captain Thessaly SAYS by the Masterless Strength's husk, after its
// death cinematic (final_aftermath.ts, docs/design/raid/smith_heart.md
// section 7.7): six lines, a captain who has just learned her order watched
// the wrong side of the wall for forty generations. Each yell carries its
// catalog key (`hudChrome.heartAftermath.say.<moment>`) so the client renders
// it through t(), with the English as the fallback and as the key its voice
// clip is found by (scripts/voices/smith_heart_voice_pack.mjs: the pack ids
// `thessaly.aftermath_<moment>`). Thessaly keeps the Highwatch captain's voice.
//
// Leaf: data and pure lookups only (the voice pack, the client's voice mix
// and the sim's scene all read it).

/** Her moments, in the order she says them. */
export const AFTERMATH_MOMENTS = [
  'aftermath_standDown',
  'aftermath_generations',
  'aftermath_promise',
  'aftermath_seal',
  'aftermath_north',
  'aftermath_rest',
] as const;

export type AftermathMoment = (typeof AFTERMATH_MOMENTS)[number];

/** Every line (English source; the catalog's `hudChrome.heartAftermath.say.*`
 *  rows are the same text). */
export const AFTERMATH_LINES: Readonly<Record<AftermathMoment, string>> = {
  aftermath_standDown: 'Stand down. It is over... and it should never have begun.',
  aftermath_generations:
    'Forty generations my order watched that wall. We thought we kept the world safe from what lay outside. We were guarding the mountain.',
  aftermath_promise:
    "That was no monster. It was the Smith's own strength, still keeping his last promise: hold the seal, whatever the cost.",
  aftermath_seal: 'The seal is broken. What sleeps beneath Thornpeak will feel it.',
  aftermath_north:
    "And the heart... you saw where it went. North. Something called it, and whoever reaches it first holds the Smith's power.",
  aftermath_rest: 'Rest tonight. Tomorrow, we follow the heart.',
};

/** The catalog key of a line. */
export function aftermathLineKey(moment: AftermathMoment): string {
  return `hudChrome.heartAftermath.say.${moment.slice('aftermath_'.length)}`;
}
