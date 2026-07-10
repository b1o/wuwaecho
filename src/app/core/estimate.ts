import { ValueConstraint } from './models';
import { addLedgers, CostLedger, EMPTY_LEDGER, scaleLedger } from './cost';
import { createEcho, feedShellCost, feedXp, fullCraftPlan, milestoneFeeds } from './echo-engine';
import { fullEchoProbability, nCr, valueConstraintProbability } from './probability';
import { runCrafts } from './bulk-runner';
import { mulberry32 } from './rng';
import { Strategy } from './strategy';
import { MAX_SUBSTATS, STAT_TYPES, TOTAL_STAT_TYPES } from '../data/substats.data';
import {
  DISCARD_EXP_REFUND,
  DISCARD_TUNER_REFUND,
  TUNE_SHELL_COST,
  TUNE_TUNER_COST,
  transducerCost,
  TubePolicy,
  tubesExp,
} from '../data/economy.config';

/** Expected echoes past which a run is impractical / effectively endless. */
export const WARN_ECHOES = 2_500;
export const EXTREME_ECHOES = 50_000;
/** Default Monte-Carlo trials for mixed-pool strategy estimates. */
export const DEFAULT_MC_TRIALS = 10_000;

export type EstimateWarning = 'none' | 'long' | 'extreme';

/** Tunable knobs for the estimates, defaulting to the shipped constants. */
export interface EstimateOptions {
  policy?: TubePolicy;
  warn?: number;
  extreme?: number;
  mcTrials?: number;
}

export function warningFor(
  expectedEchoes: number,
  warn = WARN_ECHOES,
  extreme = EXTREME_ECHOES,
): EstimateWarning {
  if (expectedEchoes > extreme) return 'extreme';
  if (expectedEchoes > warn) return 'long';
  return 'none';
}

/**
 * Echoes needed for a fraction `q` of runs to have hit the goal. Every craft is
 * an independent attempt with probability {@link Estimate.pHit}, so echoes to
 * the first hit is geometric and the q-quantile is exact: the smallest n with
 * 1 − (1 − pHit)^n ≥ q. This is what turns the expected value into a spread —
 * e.g. half of runs finish well under the mean, 1 in 100 takes ~4.6× it.
 */
export function echoesQuantile(pHit: number, q: number): number {
  if (pHit <= 0) return Infinity;
  if (pHit >= 1) return 1;
  return Math.max(1, Math.ceil(Math.log1p(-q) / Math.log1p(-pHit)));
}

export interface Estimate {
  /** Probability a single finished echo satisfies the whole goal. */
  pHit: number;
  /** Expected echoes crafted to the first hit (1 / pHit). */
  expectedEchoes: number;
  /** Cost of one echo — deterministic for full send, expected per attempt for a strategy. */
  perEcho: CostLedger;
  /** perEcho × expectedEchoes (gross spend). */
  expected: CostLedger;
  /**
   * True net cost: {@link expected} minus what discarding every echo but the
   * winner refunds (75% of their EXP as tubes, 30% of their tuners). Shell isn't
   * refunded. Undefined when the run never terminates.
   */
  expectedNet?: CostLedger;
  warning: EstimateWarning;
  /** Expected echoes scrapped mid-craft (Method 2 only). */
  expectedDiscards?: number;
  /** How the estimate was derived. */
  method?: 'analytic' | 'mc';
}

/**
 * Subtract discard refunds from a gross run cost. Every echo but the one you keep
 * is discarded, returning {@link DISCARD_EXP_REFUND} of its EXP (as tubes) and
 * {@link DISCARD_TUNER_REFUND} of its tuners; Shell is never refunded. The kept
 * echo is one completed 5★ (142,600 EXP, 50 tuners).
 */
export function applyDiscardRefund(
  gross: CostLedger,
  policy: TubePolicy = 'smallest-exact',
): CostLedger {
  if (!Number.isFinite(gross.echoes) || gross.echoes <= 0) return gross;
  const grossExp = tubesExp(gross.tubes);
  const keptExp = tubesExp(fullCraftPlan(undefined, policy).tubes); // one echo you keep
  const keptTuners = MAX_SUBSTATS * TUNE_TUNER_COST;
  const discardedExp = Math.max(0, grossExp - keptExp);
  const discardedTuners = Math.max(0, gross.tuners - keptTuners);
  const netExp = grossExp - DISCARD_EXP_REFUND * discardedExp;
  const scale = grossExp > 0 ? netExp / grossExp : 1;
  const tubes: Record<string, number> = {};
  for (const [id, n] of Object.entries(gross.tubes)) tubes[id] = n * scale;
  return {
    ...gross,
    tubes,
    tuners: gross.tuners - DISCARD_TUNER_REFUND * discardedTuners,
  };
}

/**
 * Deterministic cost of taking one echo from 0 → fully-tuned +25: the tube plan,
 * one tune per slot (tuners + flat tune shell), and the leveling shell.
 */
export function fullSendPerEcho(policy: TubePolicy = 'smallest-exact'): CostLedger {
  const plan = fullCraftPlan(undefined, policy);
  const slots = MAX_SUBSTATS;
  return {
    echoes: 1,
    tubes: plan.tubes,
    tuners: slots * TUNE_TUNER_COST,
    transducers: 0,
    shell: feedShellCost(plan.xp) + slots * TUNE_SHELL_COST,
  };
}

/** Full-send estimate: craft complete echoes until one matches the goal. */
export function estimateFullSend(
  goal: readonly ValueConstraint[],
  opts: EstimateOptions = {},
): Estimate {
  const pHit = fullEchoProbability(goal).probability;
  const expectedEchoes = pHit > 0 ? 1 / pHit : Infinity;
  const perEcho = fullSendPerEcho(opts.policy);
  const expected = scaleLedger(perEcho, expectedEchoes);
  return {
    pHit,
    expectedEchoes,
    perEcho,
    expected,
    expectedNet: applyDiscardRefund(expected, opts.policy),
    warning: warningFor(expectedEchoes, opts.warn, opts.extreme),
  };
}

function popcount(n: number): number {
  let c = 0;
  while (n) {
    n &= n - 1;
    c++;
  }
  return c;
}

/**
 * Joint distribution of WHICH wanted stats a single reroll secures.
 *
 * The reroll draws a uniform `draw`-subset of the `pool` unlocked types; each
 * drawn wanted stat then independently passes its value threshold. Returns a map
 * from bitmask-over-wanted → probability that exactly that set is drawn-and-passed
 * (bit i ↔ `pass[i]`). Exact for the ≤5 wanted stats in play.
 */
function rerollSecuredDistribution(
  pass: readonly number[],
  draw: number,
  pool: number,
): Map<number, number> {
  const n = pass.length;
  const res = new Map<number, number>();
  if (draw <= 0 || pool < draw) {
    res.set(0, 1);
    return res;
  }
  const denom = nCr(pool, draw);
  // D = which wanted types are drawn; A ⊆ D = which of those pass their threshold.
  for (let D = 0; D < 1 << n; D++) {
    const d = popcount(D);
    if (d > draw || pool - n < draw - d) continue;
    const pDrawn = nCr(pool - n, draw - d) / denom;
    if (pDrawn === 0) continue;
    for (let A = D; ; A = (A - 1) & D) {
      let pr = pDrawn;
      for (let i = 0; i < n; i++) {
        if (D & (1 << i)) pr *= A & (1 << i) ? pass[i] : 1 - pass[i];
      }
      res.set(A, (res.get(A) ?? 0) + pr);
      if (A === 0) break;
    }
  }
  return res;
}

/**
 * Expected Transducers to secure the whole goal by rerolling optimally: reroll,
 * lock every newly-hit goal stat, repeat. A Markov chain over "which goal stats
 * are secured" — the secured set only grows, so ≤ 2^W states with memoized
 * recursion. The retry self-loop is folded in analytically:
 *   E(S) = (cost(S) + Σ_{T≠∅} P(T)·E(S∪T)) / P(progress)
 *
 * `locked` are the substats already kept on the echo (goal stats among them are
 * secured from the start; the rest merely shrink the draw pool and raise the
 * per-reroll cost). Returns Infinity if the goal can never fit the open slots.
 */
export function estimateAdaptiveReroll(
  goal: readonly ValueConstraint[],
  locked: ReadonlySet<string>,
): number {
  const W = goal.length;
  const full = (1 << W) - 1;
  const pass = goal.map(valueConstraintProbability);
  const goalIds = new Set(goal.map((c) => c.typeId));
  const extraLocks = [...locked].filter((id) => !goalIds.has(id)).length;

  let secured0 = 0;
  for (let i = 0; i < W; i++) if (locked.has(goal[i].typeId)) secured0 |= 1 << i;

  const memo = new Map<number, number>();
  const solve = (S: number): number => {
    if (S === full) return 0;
    const cached = memo.get(S);
    if (cached != null) return cached;

    const locks = extraLocks + popcount(S);
    const draw = MAX_SUBSTATS - locks;
    const pool = TOTAL_STAT_TYPES - locks;
    // Unsecured wanted stats, in a compact index space for the subset walk.
    const idx: number[] = [];
    for (let i = 0; i < W; i++) if (!(S & (1 << i))) idx.push(i);

    const dist = rerollSecuredDistribution(
      idx.map((i) => pass[i]),
      draw,
      pool,
    );
    let progress = 0;
    let acc = transducerCost(locks);
    for (const [maskU, p] of dist) {
      if (maskU === 0) continue;
      progress += p;
      let next = S;
      idx.forEach((gi, k) => {
        if (maskU & (1 << k)) next |= 1 << gi;
      });
      acc += p * solve(next);
    }
    const result = progress > 0 ? acc / progress : Infinity;
    memo.set(S, result);
    return result;
  };

  return solve(secured0);
}

// ---------------------------------------------------------------------------
// Method 2 — tune & scrap estimates
// ---------------------------------------------------------------------------

/** Cumulative cost of crafting through each milestone (index m = m feeds + m tunes). */
function milestoneLedgers(policy: TubePolicy): CostLedger[] {
  const feeds = milestoneFeeds(undefined, policy);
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
function sharedPool(strategy: Strategy, goalIds: ReadonlySet<string>): Set<string> | null {
  if (!strategy.length) return null;
  const sets = strategy.map((r) => (r.pool === 'goal' ? new Set(goalIds) : new Set(r.pool)));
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

interface StrategyTypeAnalysis {
  /** P(the echo survives every scrap rule to the final goal check). */
  survival: number;
  /** P(survives AND every goal type is present) — value thresholds not yet applied. */
  pHitTypes: number;
  /** P(scrapped at some milestone) = 1 − survival. */
  pDiscard: number;
  /** Expected per-attempt cost ledger (echoes = 1). */
  eCost: CostLedger;
}

/**
 * Exact type-level analysis of a single-shared-pool strategy: walks the 5-draw
 * hypergeometric process, classifying the 13 types by pool/goal membership, and
 * folds in the partial cost paid when a milestone rule scraps the echo.
 */
function analyzeSinglePool(
  goal: readonly ValueConstraint[],
  pool: ReadonlySet<string>,
  strategy: Strategy,
  policy: TubePolicy,
): StrategyTypeAnalysis {
  const goalIds = new Set(goal.map((c) => c.typeId));
  const goalSize = goalIds.size;
  const req = requirementsByMilestone(strategy);
  const cum = milestoneLedgers(policy);
  const perAttempt = (m: number): CostLedger => ({ ...cum[m], echoes: 1 });

  // Split the 13 types into four disjoint categories.
  let sizeBoth = 0;
  let sizePool = 0;
  let sizeGoal = 0;
  let sizeNeither = 0;
  for (const t of STAT_TYPES) {
    const inP = pool.has(t.id);
    const inG = goalIds.has(t.id);
    if (inP && inG) sizeBoth++;
    else if (inP) sizePool++;
    else if (inG) sizeGoal++;
    else sizeNeither++;
  }
  const sizes = [sizeBoth, sizePool, sizeGoal, sizeNeither];

  // Forward DP over draws. State key: "dBoth,dPool,dGoal,dNeither" → probability.
  let states = new Map<string, number>([['0,0,0,0', 1]]);
  let eCost = EMPTY_LEDGER;
  let pDiscard = 0;

  for (let k = 1; k <= MAX_SUBSTATS; k++) {
    const next = new Map<string, number>();
    for (const [key, prob] of states) {
      const d = key.split(',').map(Number);
      const drawn = d[0] + d[1] + d[2] + d[3];
      const remaining = TOTAL_STAT_TYPES - drawn;
      for (let cat = 0; cat < 4; cat++) {
        const left = sizes[cat] - d[cat];
        if (left <= 0) continue;
        const nd = [...d];
        nd[cat]++;
        const nk = nd.join(',');
        next.set(nk, (next.get(nk) ?? 0) + (prob * left) / remaining);
      }
    }

    const requirement = req[k];
    if (requirement) {
      const survivors = new Map<string, number>();
      for (const [key, prob] of next) {
        const d = key.split(',').map(Number);
        const poolHits = d[0] + d[1];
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
  let pHitTypes = 0;
  for (const [key, prob] of states) {
    const d = key.split(',').map(Number);
    eCost = addLedgers(eCost, scaleLedger(perAttempt(MAX_SUBSTATS), prob));
    if (d[0] + d[2] === goalSize) pHitTypes += prob; // all goal types present
  }

  return { survival: 1 - pDiscard, pHitTypes, pDiscard, eCost };
}

/** P(an echo survives every scrap rule) for a single-pool strategy — exact. */
export function strategySurvival(goal: readonly ValueConstraint[], strategy: Strategy): number {
  const goalIds = new Set(goal.map((c) => c.typeId));
  const pool = sharedPool(strategy, goalIds);
  if (!pool) throw new Error('strategySurvival: rules do not share one pool');
  return analyzeSinglePool(goal, pool, strategy, 'smallest-exact').survival;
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
    warning: warningFor(expectedEchoes, opts.warn, opts.extreme),
    expectedDiscards: pDiscard * expectedEchoes,
    method,
  };
}

/** Seeded Monte-Carlo strategy estimate — the fallback for mixed-pool rules. */
function monteCarloStrategy(
  goal: readonly ValueConstraint[],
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
 * Monte-Carlo through {@link runCrafts}. Empty strategy → full send.
 */
export function estimateStrategy(
  goal: readonly ValueConstraint[],
  strategy: Strategy,
  opts: EstimateOptions = {},
): Estimate {
  if (!strategy.length) return { ...estimateFullSend(goal, opts), method: 'analytic' };
  const goalIds = new Set(goal.map((c) => c.typeId));
  const pool = sharedPool(strategy, goalIds);
  if (!pool) return monteCarloStrategy(goal, strategy, opts);

  const analysis = analyzeSinglePool(goal, pool, strategy, opts.policy ?? 'smallest-exact');
  const valueProb = goal.reduce((p, c) => p * valueConstraintProbability(c), 1);
  return assembleEstimate(
    analysis.pHitTypes * valueProb,
    analysis.eCost,
    analysis.pDiscard,
    'analytic',
    opts,
  );
}
