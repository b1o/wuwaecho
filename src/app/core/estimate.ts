import { ValueConstraint } from './models';
import { CostLedger, scaleLedger } from './cost';
import { feedShellCost, fullCraftPlan } from './echo-engine';
import { fullEchoProbability, nCr, valueConstraintProbability } from './probability';
import { MAX_SUBSTATS, TOTAL_STAT_TYPES } from '../data/substats.data';
import { TUNE_SHELL_COST, TUNE_TUNER_COST, transducerCost } from '../data/economy.config';

/** Expected echoes past which a run is impractical / effectively endless. */
export const WARN_ECHOES = 2_500;
export const EXTREME_ECHOES = 50_000;

export type EstimateWarning = 'none' | 'long' | 'extreme';

export function warningFor(expectedEchoes: number): EstimateWarning {
  if (expectedEchoes > EXTREME_ECHOES) return 'extreme';
  if (expectedEchoes > WARN_ECHOES) return 'long';
  return 'none';
}

export interface Estimate {
  /** Probability a single finished echo satisfies the whole goal. */
  pHit: number;
  /** Expected echoes crafted to the first hit (1 / pHit). */
  expectedEchoes: number;
  /** Deterministic cost of crafting one full echo (tubes + tuners + shell). */
  perEcho: CostLedger;
  /** perEcho × expectedEchoes. */
  expected: CostLedger;
  warning: EstimateWarning;
}

/**
 * Deterministic cost of taking one echo from 0 → fully-tuned +25: the tube plan,
 * one tune per slot (tuners + flat tune shell), and the leveling shell.
 */
export function fullSendPerEcho(): CostLedger {
  const plan = fullCraftPlan();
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
export function estimateFullSend(goal: readonly ValueConstraint[]): Estimate {
  const pHit = fullEchoProbability(goal).probability;
  const expectedEchoes = pHit > 0 ? 1 / pHit : Infinity;
  const perEcho = fullSendPerEcho();
  return {
    pHit,
    expectedEchoes,
    perEcho,
    expected: scaleLedger(perEcho, expectedEchoes),
    warning: warningFor(expectedEchoes),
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
