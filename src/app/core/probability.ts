import { Goal, SubstatRoll, ValueConstraint } from './models';
import { atLeastCount, nCr, successCountDistribution } from './combinatorics';
import { hasLanded, meetsMin } from './goal';
import { MAX_SUBSTATS, statById, TOTAL_STAT_TYPES } from '../data/substats.data';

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

function oddsResult(
  typeProbability: number,
  valueProbability: number,
  probability: number,
): ProbabilityResult {
  return {
    typeProbability,
    valueProbability,
    probability,
    oneIn: probability > 0 ? 1 / probability : Infinity,
  };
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
  return oddsResult(typeProbability, valueProbability, typeProbability * valueProbability);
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
    // how many of the drawn members pass their threshold
    const dist = successCountDistribution(members.map((i) => pass[i]));
    for (let j = 0; j < dist.length; j++) exact[j] += pDrawn * dist[j];
  }
  return exact;
}

/**
 * Chance that a draw of `slots` types from `pool` lands every required stat and at
 * least `need` of the optional ones. Given the required stats are drawn, the rest of the
 * draw is a smaller draw that {@link rerollHitDistribution} already solves.
 */
function drawChance(
  required: readonly ValueConstraint[],
  optional: readonly ValueConstraint[],
  need: number,
  slots: number,
  pool: number,
): ProbabilityResult {
  const base = fullEchoProbability(required, slots, pool);
  if (need <= 0) return base;
  const drawn = new Set(required.map((c) => c.typeId));
  const atLeastNeed = (stats: readonly ValueConstraint[]) =>
    atLeastCount(rerollHitDistribution(stats, drawn, slots, pool), need);
  const typeProbability =
    base.typeProbability * atLeastNeed(optional.map((c) => ({ typeId: c.typeId })));
  const probability = base.probability * atLeastNeed(optional);
  return oddsResult(
    typeProbability,
    typeProbability > 0 ? probability / typeProbability : 0,
    probability,
  );
}

/** The chance a whole echo, rolled from +0 to +25, meets the goal. */
export function goalProbability(goal: Goal): ProbabilityResult {
  return goalReachProbability(goal, []);
}

/**
 * Probability that an echo with these substats already revealed still ends up
 * meeting the whole goal. The unrevealed slots are a uniform draw from the types
 * not yet on the echo, so this is a fresh-echo draw over the smaller pool. A required
 * stat already revealed below its threshold can never be fixed: that gives 0.
 */
export function goalReachProbability(
  goal: Goal,
  revealed: readonly SubstatRoll[],
): ProbabilityResult {
  const rollOf = (c: ValueConstraint) => revealed.find((r) => r.typeId === c.typeId);
  const failed = goal.required.some((c) => {
    const roll = rollOf(c);
    return !!roll && !meetsMin(roll, c.min);
  });
  if (failed) return oddsResult(0, 0, 0);
  const missing = goal.required.filter((c) => !rollOf(c));
  const optional = goal.set?.stats ?? [];
  const landed = optional.filter((c) => hasLanded(c, revealed)).length;
  return drawChance(
    missing,
    optional.filter((c) => !rollOf(c)),
    (goal.set?.atLeast ?? 0) - landed,
    MAX_SUBSTATS - revealed.length,
    TOTAL_STAT_TYPES - revealed.length,
  );
}

/**
 * Data Modify: the chance one reroll finishes the goal, given the stats the echo keeps.
 * A kept stat counts as landed, whatever its threshold (you kept it because it's right).
 */
export function rerollGoalProbability(
  goal: Goal,
  lockedIds: ReadonlySet<string>,
): ProbabilityResult {
  const optional = goal.set?.stats ?? [];
  const kept = optional.filter((c) => lockedIds.has(c.typeId)).length;
  return drawChance(
    goal.required.filter((c) => !lockedIds.has(c.typeId)),
    optional.filter((c) => !lockedIds.has(c.typeId)),
    (goal.set?.atLeast ?? 0) - kept,
    MAX_SUBSTATS - lockedIds.size,
    TOTAL_STAT_TYPES - lockedIds.size,
  );
}

/** Where a goal stands on one echo, counted in the slots the goal needs. */
export interface GoalProgress {
  total: number;
  /** Needed slots filled by a stat that also meets its minimum roll. */
  landed: number;
  /** Needed slots that only a reroll can still fill. */
  belowMinimum: number;
  /** Needed slots not filled yet. */
  missing: number;
}

export function goalProgress(goal: Goal, revealed: readonly SubstatRoll[]): GoalProgress {
  const rollOf = (c: ValueConstraint) => revealed.find((r) => r.typeId === c.typeId);
  const progress = { total: goal.required.length, landed: 0, belowMinimum: 0, missing: 0 };
  for (const c of goal.required) {
    const roll = rollOf(c);
    if (!roll) progress.missing++;
    else if (!meetsMin(roll, c.min)) progress.belowMinimum++;
    else progress.landed++;
  }
  if (goal.set) {
    const { atLeast, stats } = goal.set;
    const hits = stats.filter((c) => hasLanded(c, revealed)).length;
    const open = stats.filter((c) => !rollOf(c)).length;
    const landed = Math.min(hits, atLeast);
    const stillPossible = Math.min(atLeast - landed, open);
    progress.total += atLeast;
    progress.landed += landed;
    progress.missing += stillPossible;
    progress.belowMinimum += atLeast - landed - stillPossible;
  }
  return progress;
}

/** Goal stats that could still help this echo: the next tune is worth watching for them. */
export function statsStillWanted(goal: Goal, revealed: readonly SubstatRoll[]): string[] {
  const present = new Set(revealed.map((r) => r.typeId));
  const wanted = goal.required.filter((c) => !present.has(c.typeId)).map((c) => c.typeId);
  if (!goal.set) return wanted;
  const hits = goal.set.stats.filter((c) => hasLanded(c, revealed)).length;
  if (hits >= goal.set.atLeast) return wanted;
  return [...wanted, ...goal.set.stats.filter((c) => !present.has(c.typeId)).map((c) => c.typeId)];
}

/** Probability that the next tuned substat is one specific not-yet-present type. */
export function nextSubstatProbability(alreadyTuned: number): number {
  const remaining = TOTAL_STAT_TYPES - alreadyTuned;
  return remaining > 0 ? 1 / remaining : 0;
}
