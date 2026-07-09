/** Broad grouping used for colour-coding and filtering in the UI. */
export type StatCategory = 'flat' | 'percent' | 'amplify' | 'crit' | 'utility';

/** One possible roll value of a substat together with its probability weight. */
export interface RollBucket {
  /** The displayed magnitude (e.g. 40 for flat ATK, 7.9 for 7.9%). */
  readonly value: number;
  /** Probability of this bucket given the stat was rolled (0..1). */
  readonly weight: number;
}

/** A substat type and its full value distribution, from Kuro Games' probability disclosure. */
export interface StatType {
  readonly id: string;
  readonly label: string;
  readonly category: StatCategory;
  /** true if the value is a percentage (affects display formatting). */
  readonly percent: boolean;
  /** Value distribution; weights sum to 1. */
  readonly rolls: readonly RollBucket[];
}

/** A concrete substat present on an echo: a type plus its rolled value. */
export interface SubstatRoll {
  readonly typeId: string;
  readonly value: number;
}

/** A per-stat constraint used by the calculator's "value threshold" mode. */
export interface ValueConstraint {
  readonly typeId: string;
  /** Minimum accepted roll value (inclusive). Undefined ⇒ any value. */
  readonly min?: number;
}

/** Echo rarity (star count). Determines max level, EXP curve, and substat slots. */
export type Rarity = 2 | 3 | 4 | 5;

/** Persisted state of a single echo being crafted in the simulator. */
export interface EchoState {
  readonly rarity: Rarity;
  /** Total accumulated Echo EXP fed into this echo. */
  readonly xp: number;
  /** Substats revealed so far, in reveal order. */
  readonly substats: readonly SubstatRoll[];
}
