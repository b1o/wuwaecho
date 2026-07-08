import { ValueConstraint } from './models';
import { MAX_SUBSTATS, statById, TOTAL_STAT_TYPES } from '../data/substats.data';

/** Binomial coefficient "n choose k" (exact for the small n used here). */
export function nCr(n: number, k: number): number {
  if (k < 0 || k > n) return 0;
  k = Math.min(k, n - k);
  let result = 1;
  for (let i = 0; i < k; i++) {
    result = (result * (n - i)) / (i + 1);
  }
  return Math.round(result);
}

/**
 * Probability that a fully-tuned echo (5 distinct substats drawn without
 * replacement from the 13 types) contains ALL of the `chosen` stat types.
 *
 * Because the 5 substats form a uniformly random 5-subset of the 13 types:
 *   P = C(TOTAL - k, SLOTS - k) / C(TOTAL, SLOTS)
 *
 * @param chosenCount number of desired distinct stat types (0..5)
 * @param slots substat slots on the echo (default 5)
 * @param totalTypes size of the substat pool (default 13)
 */
export function typeSetProbability(
  chosenCount: number,
  slots = MAX_SUBSTATS,
  totalTypes = TOTAL_STAT_TYPES,
): number {
  if (chosenCount <= 0) return 1;
  if (chosenCount > slots) return 0;
  return nCr(totalTypes - chosenCount, slots - chosenCount) / nCr(totalTypes, slots);
}

/**
 * Probability that a single rolled substat of `typeId` meets its value
 * constraint (min inclusive). No/absent min ⇒ 1.
 */
export function valueConstraintProbability(c: ValueConstraint): number {
  const min = c.min;
  if (min == null) return 1;
  const rolls = statById(c.typeId).rolls;
  return rolls.reduce((p, b) => (b.value >= min ? p + b.weight : p), 0);
}

/** Breakdown returned by {@link fullEchoProbability}. */
export interface ProbabilityResult {
  /** P(all chosen types present), ignoring values. */
  typeProbability: number;
  /** Product of per-stat value-constraint probabilities. */
  valueProbability: number;
  /** typeProbability × valueProbability. */
  probability: number;
  /** 1 / probability, i.e. "1 in N" (Infinity if probability is 0). */
  oneIn: number;
}

/**
 * Full calculator result: probability that a fully-tuned echo contains all the
 * chosen stat types AND (optionally) each meets its value threshold.
 *
 * Value rolls are independent of the type draw, so the value factor multiplies
 * cleanly onto the combinatorial type factor.
 */
export function fullEchoProbability(
  constraints: readonly ValueConstraint[],
  slots = MAX_SUBSTATS,
  totalTypes = TOTAL_STAT_TYPES,
): ProbabilityResult {
  const typeProbability = typeSetProbability(constraints.length, slots, totalTypes);
  const valueProbability = constraints.reduce((p, c) => p * valueConstraintProbability(c), 1);
  const probability = typeProbability * valueProbability;
  return {
    typeProbability,
    valueProbability,
    probability,
    oneIn: probability > 0 ? 1 / probability : Infinity,
  };
}

/**
 * Data-Modify calculator: probability that ONE reroll of a fully-tuned echo
 * with the given locked substats lands every remaining desired stat.
 *
 * Locked substats leave the game entirely — they keep their slot and remove
 * their type from the redraw pool — so a reroll is exactly a fresh-echo draw
 * over (13 − L) types into (5 − L) slots. Desired stats that are locked count
 * as already secured, values included (you locked them because they're right).
 */
export function rerollProbability(
  constraints: readonly ValueConstraint[],
  lockedIds: ReadonlySet<string>,
  slots = MAX_SUBSTATS,
  totalTypes = TOTAL_STAT_TYPES,
): ProbabilityResult {
  const missing = constraints.filter((c) => !lockedIds.has(c.typeId));
  return fullEchoProbability(missing, slots - lockedIds.size, totalTypes - lockedIds.size);
}

/**
 * Data-Modify breakdown: distribution of HOW MANY of the wanted stats one
 * reroll lands. Returns `exact` where `exact[j]` = P(exactly j wanted stats
 * hit), j = 0..W — the caller can cumulate for "at least k" readouts.
 *
 * The reroll draws a uniform (5−L)-subset of the (13−L) pool, so the drawn
 * count is hypergeometric; each drawn wanted stat then independently passes
 * its value threshold (subsets × Poisson-binomial, exact for W ≤ 5).
 */
export function rerollHitDistribution(
  constraints: readonly ValueConstraint[],
  lockedIds: ReadonlySet<string>,
  slots = MAX_SUBSTATS,
  totalTypes = TOTAL_STAT_TYPES,
): number[] {
  const missing = constraints.filter((c) => !lockedIds.has(c.typeId));
  const wanted = missing.length;
  const draw = slots - lockedIds.size;
  const pool = totalTypes - lockedIds.size;
  const exact = new Array<number>(wanted + 1).fill(0);
  if (draw <= 0 || pool < draw) {
    exact[0] = 1;
    return exact;
  }
  const pass = missing.map(valueConstraintProbability);
  const denom = nCr(pool, draw);
  for (let mask = 0; mask < 1 << wanted; mask++) {
    const members: number[] = [];
    for (let i = 0; i < wanted; i++) if (mask & (1 << i)) members.push(i);
    if (members.length > draw) continue;
    // P(the drawn wanted stats are exactly this subset)
    const pDrawn = nCr(pool - wanted, draw - members.length) / denom;
    if (pDrawn === 0) continue;
    // Poisson-binomial: how many of the drawn members pass their threshold.
    let dist = [1];
    for (const i of members) {
      const next = new Array<number>(dist.length + 1).fill(0);
      for (let j = 0; j < dist.length; j++) {
        next[j] += dist[j] * (1 - pass[i]);
        next[j + 1] += dist[j] * pass[i];
      }
      dist = next;
    }
    for (let j = 0; j < dist.length; j++) exact[j] += pDrawn * dist[j];
  }
  return exact;
}

/** Probability that the next tuned substat is one specific not-yet-present type. */
export function nextSubstatProbability(
  alreadyTuned: number,
  totalTypes = TOTAL_STAT_TYPES,
): number {
  const remaining = totalTypes - alreadyTuned;
  return remaining > 0 ? 1 / remaining : 0;
}
