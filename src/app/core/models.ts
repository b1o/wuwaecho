/** Broad grouping: the bands of the stat list, and the pip colors of the share card. */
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

/** "At least N of these stats": any N of them satisfy this part of a goal. */
export interface StatSet {
  readonly atLeast: number;
  readonly stats: readonly ValueConstraint[];
}

/** What a finished echo must land: every required stat, and enough of the optional set. */
export interface Goal {
  readonly required: readonly ValueConstraint[];
  readonly set: StatSet | null;
}

/** Persisted state of a single 5★ echo being crafted in the simulator. */
export interface EchoState {
  /** Total accumulated Echo EXP fed into this echo. */
  readonly xp: number;
  /** Substats revealed so far, in reveal order. */
  readonly substats: readonly SubstatRoll[];
}
