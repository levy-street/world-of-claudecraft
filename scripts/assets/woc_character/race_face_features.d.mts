// Types for race_face_features.mjs (the race faces' creator features; tests read it directly).

export type Vec3 = readonly [number, number, number] | number[];

export type RacePiercingSite =
  | 'lobe_l'
  | 'lobe_r'
  | 'rim_l'
  | 'rim_r'
  | 'nostril'
  | 'septum'
  | 'brow'
  | 'lip';

export declare const RACE_SLIDER_MORPHS: readonly string[];
export declare const RACE_FEATURE_VARIANTS: Readonly<
  Record<'a' | 'b', Readonly<Record<'nose' | 'mouth' | 'brows' | 'ears' | 'eyes', string[]>>>
>;
export declare const RACE_EARS_FOLDED_MORPH: string;
export declare const RACE_NECK_TUCKED_MORPH: string;
/** The neck drawn in under a collar (metres, and fractions of the neck's half depth). */
export declare const RACE_NECK_TUCK: Readonly<{
  ringLow: number;
  ringHigh: number;
  full: number;
  none: number;
  back: number;
  front: number;
  tuck: number;
}>;
/** A bust's neck: how low it is cut, its middle and half depth front to back. */
export interface RaceNeck {
  readonly lowest: number;
  readonly z: number;
  readonly depth: number;
}
/** A bust's neck off its vertices (head bone space); throws on a neck with no ring. */
export declare function raceNeckOf(verts: readonly (readonly number[])[]): RaceNeck;
/** One vertex's move under the neck tuck, or null where it stays. */
export declare function raceNeckTuckMove(
  p: readonly number[],
  neck: RaceNeck,
  mid: number,
): [number, number, number] | null;
/** What the fit misreads on each race face, stated by hand (metres, head bone space). */
export interface RaceFaceHints {
  readonly mouthY?: number;
  readonly tipY?: number;
  readonly browY?: number;
  /** the lower lip's edge by the lip piercing */
  readonly lipY?: number;
}
export declare const RACE_FACE_HINTS: Readonly<Record<string, RaceFaceHints>>;
/** The human heads' own lower lip edges by their lip piercings (metres, head bone space). */
export declare const HUMAN_LIP_EDGE_Y: Readonly<Record<'a' | 'b', number>>;
/** How far a race face sits lower than its sculpt's seat (metres, down the head bone's up). */
export declare const RACE_FACE_DROP: Readonly<Record<string, number>>;
export declare const RACE_PIERCING_SITES: readonly RacePiercingSite[];
export declare const RACE_PIERCING_PARTS: Readonly<
  Record<RacePiercingSite, 'Ears' | 'Nose' | 'Brows' | 'Mouth'>
>;

export declare function raceFeatureMorph(slot: string, variant: string): string;
export declare function raceFaceMorphNames(letter: 'a' | 'b'): string[];

/** A human head's feature places (humanLandmarks). */
export interface HumanLandmarks {
  mid: number;
  spacing: number;
  eyeA: number[];
  eyeB: number[];
  browA: number[];
  browB: number[];
  tip: number[];
  root: number[];
  mouth: number[];
  cornerA: number[];
  cornerB: number[];
  chin: number[];
  earA: number[];
  earB: number[];
  /** the nose's own places */
  noseVerts?: number[][];
  /** the lower lip's edge by the lip piercing (HUMAN_LIP_EDGE_Y) */
  lipEdge?: number;
}

export interface RaceEar {
  root: number[];
  tip: number[];
  side: number;
}

/** A race face's feature places (raceLandmarks). */
export interface RaceLandmarks {
  mid: number;
  spacing: number;
  eyeA: number[];
  eyeB: number[];
  browA: number[];
  browB: number[];
  tip: number[];
  root: number[];
  mouth: number[];
  cornerA: number[];
  cornerB: number[];
  chin: number[];
  earA: RaceEar;
  earB: RaceEar;
  neck: { lowest: number; z: number; depth: number };
  /** the top of the eyeball, the +x side's then the other's (the build sets it once it has
   *  picked the eyeballs; the brow shapes stay off the eyes by it) */
  eyeTops?: [number, number];
  /** the lower lip's edge by the lip piercing, when the face states it (`lipY`) */
  lipEdge?: number;
}

export declare function humanLandmarks(
  pieceVertices: (name: string) => number[][] | null,
  letter: 'a' | 'b',
): HumanLandmarks;

export declare function humanPiercingAnchors(
  pieceVertices: (name: string) => number[][] | null,
  letter: 'a' | 'b',
  sites: Readonly<Record<RacePiercingSite, Vec3>>,
): Record<RacePiercingSite, number[]>;

export declare function nostrilOnWing(input: {
  site: Vec3;
  humanNose: readonly Vec3[] | null | undefined;
  humanTip: Vec3;
  humanMid: number;
  raceNose: readonly Vec3[];
  raceTip: Vec3;
  raceMid: number;
  carried: Vec3;
}): number[];

export declare function lipOnEdge(input: {
  site: Vec3;
  humanEdge: number | undefined;
  raceEdge: number | undefined;
  scale: number;
  carried: Vec3;
}): number[];

export declare function raceLandmarks(input: {
  verts: readonly Vec3[];
  plain: readonly boolean[];
  human: Pick<
    HumanLandmarks,
    | 'eyeA'
    | 'eyeB'
    | 'browA'
    | 'browB'
    | 'tip'
    | 'root'
    | 'mouth'
    | 'cornerA'
    | 'cornerB'
    | 'chin'
    | 'earA'
    | 'earB'
  >;
  toRace: (p: Vec3) => number[];
  hit: (origin: Vec3, dir: Vec3) => number | null;
  raceMiddle: Vec3;
  hints?: RaceFaceHints;
}): RaceLandmarks;

export declare function racePiercingSites(input: {
  letter: 'a' | 'b';
  human: HumanLandmarks;
  sites: Readonly<Record<RacePiercingSite, Vec3>>;
  anchors: Readonly<Record<RacePiercingSite, Vec3>>;
  toRace: (p: Vec3) => number[];
  lm: RaceLandmarks;
  verts: readonly Vec3[];
  normals?: readonly Vec3[] | null;
  hit?: ((origin: Vec3, dir: Vec3) => number | null) | null;
  /** the top of the race's own eyeball on the side of `x` (the brow piercing keeps clear) */
  eyeTop?: ((x: number) => number) | null;
  warn?: (message: string) => void;
}): Record<RacePiercingSite, number[]>;

export declare function raceFaceMorphs(
  letter: 'a' | 'b',
  verts: readonly Vec3[],
  lm: RaceLandmarks,
): { name: string; moves: Float32Array }[];

export declare function eyeTriangles(input: {
  count: number;
  tri: (t: number) => { p: number[][]; uv: number[][] };
  sample: (u: number, v: number) => number[];
  skin: readonly number[];
  lm: RaceLandmarks;
}): { triangles: number[]; samples: { rgb: number[]; s: number }[] };

export declare function eyeReference(samples: readonly { rgb: number[]; s: number }[]): number[];
