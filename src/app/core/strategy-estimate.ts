import { Goal } from './models';
import { runCrafts } from './bulk-runner';
import { atLeastCount, popcount, successCountDistribution } from './combinatorics';
import { addLedgers, CostLedger, EMPTY_LEDGER, scaleLedger } from './cost';
import { createEcho, feedShellCost, feedXp, milestoneFeeds } from './echo-engine';
import {
  applyDiscardRefund,
  DEFAULT_MC_TRIALS,
  Estimate,
  estimateMaxOut,
  EstimateOptions,
} from './estimate';
import { goalIds } from './goal';
import { valueConstraintProbability } from './probability';
import { mulberry32 } from './rng';
import { Strategy } from './strategy';
import { MAX_SUBSTATS, STAT_TYPES, TOTAL_STAT_TYPES } from '../data/substats.data';
import { TUNE_SHELL_COST, TUNE_TUNER_COST, TubePolicy, tubesExp } from '../data/economy.config';

/** Cumulative cost of crafting through each milestone (index m = m feeds + m tunes). */
function milestoneLedgers(policy: TubePolicy): CostLedger[] {
  const feeds = milestoneFeeds(policy);
  const cum: CostLedger[] = [EMPTY_LEDGER];
  let echo = createEcho();
  let running = EMPTY_LEDGER;
  for (const counts of feeds) {
    const before = echo.xp;
    echo = feedXp(echo, tubesExp(counts));
    running = addLedgers(running, {
      echoes: 0,
      tubes: counts,
      tuners: TUNE_TUNER_COST,
      transducers: 0,
      shell: feedShellCost(echo.xp - before) + TUNE_SHELL_COST,
    });
    cum.push(running);
  }
  return cum;
}

/** The shared pool of every rule as one id-set, or null if the rules disagree. */
function sharedPool(strategy: Strategy, goal: Goal): Set<string> | null {
  if (!strategy.length) return null;
  const sets = strategy.map((r) => (r.pool === 'goal' ? goalIds(goal) : new Set(r.pool)));
  const [first, ...rest] = sets;
  const equal = (a: Set<string>, b: Set<string>) =>
    a.size === b.size && [...a].every((x) => b.has(x));
  return rest.every((s) => equal(s, first)) ? first : null;
}

/** Required pool-hits at each milestone (index 1..4), from the rules. */
function requirementsByMilestone(strategy: Strategy): (number | undefined)[] {
  const req: (number | undefined)[] = [];
  for (const rule of strategy) {
    req[rule.afterTune] = Math.max(req[rule.afterTune] ?? 0, rule.atLeast);
  }
  return req;
}

/**
 * Exact analysis of a single-shared-pool strategy, per attempt: the chance to hit the goal,
 * the chance to be scrapped, and the expected cost. It walks the 5-draw hypergeometric
 * process and folds in the partial cost paid when a milestone rule scraps the echo.
 * A state counts the required and other types by pool membership, and tracks each set
 * stat by identity, because their thresholds differ. So a state is cheap for a plain
 * goal, and there are at most 2^{@link MAX_SET_STATS} set combinations.
 */
function analyzeSinglePool(
  goal: Goal,
  pool: ReadonlySet<string>,
  strategy: Strategy,
  policy: TubePolicy,
): { pHit: number; pDiscard: number; eCost: CostLedger } {
  const requiredIds = new Set(goal.required.map((c) => c.typeId));
  const setStats = goal.set?.stats ?? [];
  const setIds = new Set(setStats.map((c) => c.typeId));
  const req = requirementsByMilestone(strategy);
  const cum = milestoneLedgers(policy);
  const perAttempt = (m: number): CostLedger => ({ ...cum[m], echoes: 1 });

  let setInPool = 0;
  setStats.forEach((c, i) => {
    if (pool.has(c.typeId)) setInPool |= 1 << i;
  });

  // The types outside the set, in four disjoint categories.
  let sizeRequiredPool = 0;
  let sizeOtherPool = 0;
  let sizeRequiredOff = 0;
  let sizeOtherOff = 0;
  for (const t of STAT_TYPES) {
    if (setIds.has(t.id)) continue;
    const inPool = pool.has(t.id);
    const inRequired = requiredIds.has(t.id);
    if (inPool && inRequired) sizeRequiredPool++;
    else if (inPool) sizeOtherPool++;
    else if (inRequired) sizeRequiredOff++;
    else sizeOtherOff++;
  }
  const sizes = [sizeRequiredPool, sizeOtherPool, sizeRequiredOff, sizeOtherOff];

  // Forward DP over draws. State key: "setMask,dRequiredPool,dOtherPool,dRequiredOff,dOtherOff".
  let states = new Map<string, number>([['0,0,0,0,0', 1]]);
  let eCost = EMPTY_LEDGER;
  let pDiscard = 0;

  for (let k = 1; k <= MAX_SUBSTATS; k++) {
    const next = new Map<string, number>();
    const add = (key: string, p: number) => next.set(key, (next.get(key) ?? 0) + p);
    for (const [key, prob] of states) {
      const [mask, ...d] = key.split(',').map(Number);
      const remaining = TOTAL_STAT_TYPES - (popcount(mask) + d[0] + d[1] + d[2] + d[3]);
      for (let cat = 0; cat < 4; cat++) {
        const left = sizes[cat] - d[cat];
        if (left <= 0) continue;
        const nd = [...d];
        nd[cat]++;
        add([mask, ...nd].join(','), (prob * left) / remaining);
      }
      setStats.forEach((_, i) => {
        if (!(mask & (1 << i))) add([mask | (1 << i), ...d].join(','), prob / remaining);
      });
    }

    const requirement = req[k];
    if (requirement) {
      const survivors = new Map<string, number>();
      for (const [key, prob] of next) {
        const [mask, ...d] = key.split(',').map(Number);
        const poolHits = popcount(mask & setInPool) + d[0] + d[1];
        if (poolHits >= requirement) survivors.set(key, prob);
        else {
          pDiscard += prob;
          eCost = addLedgers(eCost, scaleLedger(perAttempt(k), prob));
        }
      }
      states = survivors;
    } else {
      states = next;
    }
  }

  // Whatever survives all rules is a completed echo paying the full cost.
  const requiredValues = goal.required.reduce((p, c) => p * valueConstraintProbability(c), 1);
  const atLeast = goal.set?.atLeast ?? 0;
  let pHit = 0;
  for (const [key, prob] of states) {
    const [mask, ...d] = key.split(',').map(Number);
    eCost = addLedgers(eCost, scaleLedger(perAttempt(MAX_SUBSTATS), prob));
    if (d[0] + d[2] !== goal.required.length) continue;
    const drawnSet = setStats.filter((_, i) => mask & (1 << i));
    const setPasses = successCountDistribution(drawnSet.map(valueConstraintProbability));
    pHit += prob * requiredValues * atLeastCount(setPasses, atLeast);
  }

  return { pHit, pDiscard, eCost };
}

function assembleEstimate(
  pHit: number,
  eCost: CostLedger,
  pDiscard: number,
  method: 'analytic' | 'mc',
  opts: EstimateOptions,
): Estimate {
  const expectedEchoes = pHit > 0 ? 1 / pHit : Infinity;
  const expected = scaleLedger(eCost, expectedEchoes);
  return {
    pHit,
    expectedEchoes,
    perEcho: eCost,
    expected,
    expectedNet: applyDiscardRefund(expected, opts.policy),
    expectedDiscards: pDiscard * expectedEchoes,
    method,
  };
}

/** Seeded Monte-Carlo strategy estimate — the fallback for mixed-pool rules. */
function monteCarloStrategy(
  goal: Goal,
  strategy: Strategy,
  opts: EstimateOptions,
  seed = 0x5c2a,
): Estimate {
  const trials = opts.mcTrials ?? DEFAULT_MC_TRIALS;
  const gen = runCrafts(goal, strategy, mulberry32(seed), opts.policy);
  let hits = 0;
  let discards = 0;
  let total = EMPTY_LEDGER;
  for (let i = 0; i < trials; i++) {
    const r = gen.next().value!;
    total = addLedgers(total, r.ledger);
    if (r.hit) hits++;
    else if (r.echo.substats.length < MAX_SUBSTATS) discards++; // scrapped before completion
  }
  const pHit = hits / trials;
  const eCost = scaleLedger(total, 1 / trials);
  return assembleEstimate(pHit, eCost, discards / trials, 'mc', opts);
}

/**
 * Cost estimate for a tune & scrap {@link Strategy}. Exact when every rule shares
 * one pool (a hypergeometric DP over the 5-draw process); otherwise a seeded
 * Monte-Carlo through {@link runCrafts}. Empty strategy → max every echo.
 */
export function estimateStrategy(
  goal: Goal,
  strategy: Strategy,
  opts: EstimateOptions = {},
): Estimate {
  if (!strategy.length) return { ...estimateMaxOut(goal, opts), method: 'analytic' };
  const pool = sharedPool(strategy, goal);
  if (!pool) return monteCarloStrategy(goal, strategy, opts);

  const analysis = analyzeSinglePool(goal, pool, strategy, opts.policy ?? 'smallest-exact');
  return assembleEstimate(analysis.pHit, analysis.eCost, analysis.pDiscard, 'analytic', opts);
}
