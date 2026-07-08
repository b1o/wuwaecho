import { SubstatRoll } from './models';

/**
 * One "tune & scrap" rule, evaluated right after its milestone tune: among the
 * substats revealed through tune {@link afterTune}, at least {@link atLeast} must
 * fall in {@link pool} — otherwise the echo is discarded (its tubes/tuners so far
 * are the sunk cost of the method).
 *
 * Rules count stat *types* only; value thresholds still gate the final goal check.
 */
export interface ScrapRule {
  readonly afterTune: 1 | 2 | 3 | 4; // no rule after the 5th — that's the goal check
  readonly pool: 'goal' | readonly string[]; // 'goal' = the goal stats; else an explicit type set
  readonly atLeast: number;
}

/** A full method-2 strategy. Empty array = full send (never discards). */
export type Strategy = readonly ScrapRule[];

/**
 * Decide continue/discard after a tune, given every substat revealed so far.
 * Only the rule whose `afterTune` matches the current reveal count applies.
 */
export function evaluateRules(
  strategy: Strategy,
  revealed: readonly SubstatRoll[],
  goalIds: ReadonlySet<string>,
): 'continue' | 'discard' {
  const rule = strategy.find((r) => r.afterTune === revealed.length);
  if (!rule) return 'continue';
  const pool = rule.pool === 'goal' ? goalIds : new Set(rule.pool);
  const hits = revealed.reduce((n, r) => n + (pool.has(r.typeId) ? 1 : 0), 0);
  return hits >= rule.atLeast ? 'continue' : 'discard';
}

/** A named, self-describing strategy the UI offers as a starting point. */
export interface StrategyPreset {
  readonly id: 'strict' | 'crit-hardcore' | 'lenient';
  readonly label: string;
  readonly description: string;
  build(goalIds: ReadonlySet<string>): Strategy;
}

export const STRATEGY_PRESETS: readonly StrategyPreset[] = [
  {
    id: 'strict',
    label: 'Strict',
    description: 'Every tune must be a goal stat — scrap the moment one misses.',
    build: (goalIds) =>
      Array.from({ length: Math.min(4, goalIds.size) }, (_, i) => ({
        afterTune: (i + 1) as ScrapRule['afterTune'],
        pool: 'goal',
        atLeast: i + 1,
      })),
  },
  {
    id: 'crit-hardcore',
    label: 'Crit-hardcore',
    description: 'One of the first two tunes must be a crit stat.',
    build: () => [{ afterTune: 2, pool: ['crit_rate', 'crit_dmg'], atLeast: 1 }],
  },
  {
    id: 'lenient',
    label: 'Lenient',
    description: 'By tune 3, at least one goal stat — otherwise scrap.',
    build: () => [{ afterTune: 3, pool: 'goal', atLeast: 1 }],
  },
];
