import { tubesExp } from '../data/economy.config';

/**
 * The single cost shape shared by the manual store, estimates, and bulk runners.
 * Tracks everything a crafting run consumes; irrelevant fields stay zero.
 */
export interface CostLedger {
  /** Echoes crafted (whole, or fractional for an expected value). */
  readonly echoes: number;
  /** Sealed tubes consumed, by tube id. */
  readonly tubes: Readonly<Record<string, number>>;
  /** Premium Tuners consumed. */
  readonly tuners: number;
  /** Transducers consumed on Data-Modify rerolls. */
  readonly transducers: number;
  /** Shell Credits spent. */
  readonly shell: number;
}

/** The zero ledger — additive identity. */
export const EMPTY_LEDGER: CostLedger = {
  echoes: 0,
  tubes: {},
  tuners: 0,
  transducers: 0,
  shell: 0,
};

/** Merge two tube-count records (skips zero entries). */
export function addTubes(
  a: Readonly<Record<string, number>>,
  b: Readonly<Record<string, number>>,
): Record<string, number> {
  const out: Record<string, number> = { ...a };
  for (const [id, n] of Object.entries(b)) {
    if (n) out[id] = (out[id] ?? 0) + n;
  }
  return out;
}

/** Sum two ledgers field-by-field. */
export function addLedgers(a: CostLedger, b: CostLedger): CostLedger {
  return {
    echoes: a.echoes + b.echoes,
    tubes: addTubes(a.tubes, b.tubes),
    tuners: a.tuners + b.tuners,
    transducers: a.transducers + b.transducers,
    shell: a.shell + b.shell,
  };
}

/** Scale every quantity by a factor (e.g. per-echo cost × expected echoes). */
export function scaleLedger(l: CostLedger, factor: number): CostLedger {
  const tubes: Record<string, number> = {};
  for (const [id, n] of Object.entries(l.tubes)) tubes[id] = n * factor;
  return {
    echoes: l.echoes * factor,
    tubes,
    tuners: l.tuners * factor,
    transducers: l.transducers * factor,
    shell: l.shell * factor,
  };
}

/** A run's tubes, split into what scrapped echoes gave back and what your own stock paid. */
export interface TubeSplit {
  hasRecycled: boolean;
  recycledPct: number;
  fromStock: CostLedger;
  recycled: CostLedger;
}

/**
 * Both parts are the gross tubes scaled by the recycled EXP fraction, so they sum back to
 * the tubes fed.
 */
export function splitRecycledTubes(
  tubes: Readonly<Record<string, number>>,
  recoveredExp: number,
): TubeSplit {
  const grossExp = tubesExp(tubes);
  const recycledFraction = grossExp > 0 ? Math.min(1, recoveredExp / grossExp) : 0;
  const tubesOnly: CostLedger = { ...EMPTY_LEDGER, tubes };
  return {
    hasRecycled: recoveredExp > 0 && grossExp > 0,
    recycledPct: Math.round(recycledFraction * 100),
    fromStock: scaleLedger(tubesOnly, 1 - recycledFraction),
    recycled: scaleLedger(tubesOnly, recycledFraction),
  };
}
