import { Goal, SubstatRoll } from './models';
import { goalIds, goalSlots } from './goal';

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

/** A full tune & scrap strategy. Empty array = max every echo (never discards). */
export type Strategy = readonly ScrapRule[];

export type PresetId = 'strict' | 'crit-hardcore' | 'lenient';
/** A preset, or the player's own rules. */
export type StrategyChoice = PresetId | 'custom';

export const DEFAULT_CUSTOM_RULES: Strategy = [{ afterTune: 1, pool: 'goal', atLeast: 1 }];

/** The strategy a choice stands for: a preset built for the goal, or the custom rules. */
export function buildStrategy(choice: StrategyChoice, customRules: Strategy, goal: Goal): Strategy {
  if (choice === 'custom') return customRules;
  return STRATEGY_PRESETS.find((p) => p.id === choice)!.build(goal);
}

/**
 * Decide continue/discard after a tune, given every substat revealed so far.
 * The rules whose `afterTune` matches the current reveal count apply, and one that
 * fails scraps the echo. The builder can give one tune several rules.
 */
export function evaluateRules(
  strategy: Strategy,
  revealed: readonly SubstatRoll[],
  goalIds: ReadonlySet<string>,
): 'continue' | 'discard' {
  const passes = (rule: ScrapRule) => {
    const pool = rule.pool === 'goal' ? goalIds : new Set(rule.pool);
    const hits = revealed.reduce((n, r) => n + (pool.has(r.typeId) ? 1 : 0), 0);
    return hits >= rule.atLeast;
  };
  const due = strategy.filter((r) => r.afterTune === revealed.length);
  return due.every(passes) ? 'continue' : 'discard';
}

/** The stat types a rule counts, for this goal. */
export function rulePool(rule: ScrapRule, goal: Goal): ReadonlySet<string> {
  return rule.pool === 'goal' ? goalIds(goal) : new Set(rule.pool);
}

/**
 * What is wrong with a rule that can never pass, or an empty string for a sound rule. Such a
 * rule scraps every echo, so a run with it would never end.
 */
export function ruleProblem(rule: ScrapRule, goal: Goal): string {
  const poolSize = rulePool(rule, goal).size;
  if (rule.atLeast > rule.afterTune) {
    return `Can't need ${rule.atLeast} hits in only ${rule.afterTune} tunes.`;
  }
  if (rule.atLeast > poolSize) {
    return `Only ${poolSize} stat${poolSize === 1 ? '' : 's'} in the pool.`;
  }
  return '';
}

/** A named, self-describing strategy the UI offers as a starting point. */
export interface StrategyPreset {
  readonly id: PresetId;
  readonly label: string;
  readonly description: string;
  build(goal: Goal): Strategy;
}

export const STRATEGY_PRESETS: readonly StrategyPreset[] = [
  {
    id: 'strict',
    label: 'Strict',
    description: 'Every tune must be a goal stat — scrap the moment one misses.',
    build: (goal) =>
      Array.from({ length: Math.min(4, goalSlots(goal)) }, (_, i) => ({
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
