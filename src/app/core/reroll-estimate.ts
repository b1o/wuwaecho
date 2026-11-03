import { Goal } from './models';
import { nCr, popcount } from './combinatorics';
import { goalIds } from './goal';
import { valueConstraintProbability } from './probability';
import { MAX_SUBSTATS, TOTAL_STAT_TYPES } from '../data/substats.data';
import { transducerCost } from '../data/economy.config';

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
 * lock every newly-hit stat the goal still needs, repeat. A Markov chain over "which
 * goal stats are secured" — the secured set only grows, so ≤ 2^W states with memoized
 * recursion. The retry self-loop is folded in analytically:
 *   E(S) = (cost(S) + Σ_{T≠∅} P(T)·E(S∪T)) / P(progress)
 *
 * A set only asks for N of its stats: new hits past N stay unlocked, because a lock costs
 * Transducers and takes a slot. Once N are secured, its other stats stop counting. Stats in
 * `locked` stay locked throughout, even past N: the player chose to keep them.
 *
 * `locked` are the substats already kept on the echo (goal stats among them are
 * secured from the start; the rest merely shrink the draw pool and raise the
 * per-reroll cost). Returns Infinity if the goal can never fit the open slots.
 */
export function estimateAdaptiveReroll(goal: Goal, locked: ReadonlySet<string>): number {
  const stats = [...goal.required, ...(goal.set?.stats ?? [])];
  const W = stats.length;
  const requiredMask = (1 << goal.required.length) - 1;
  const setMask = ((1 << W) - 1) & ~requiredMask;
  const atLeast = goal.set?.atLeast ?? 0;
  const pass = stats.map(valueConstraintProbability);
  const ids = goalIds(goal);
  const extraLocks = [...locked].filter((id) => !ids.has(id)).length;

  let secured0 = 0;
  for (let i = 0; i < W; i++) if (locked.has(stats[i].typeId)) secured0 |= 1 << i;

  /** Drop new set hits past N, highest first: only N of them are worth a lock. */
  const trim = (S: number): number => {
    let next = S;
    for (let i = W - 1; i >= 0 && popcount(next & setMask) > atLeast; i--) {
      if (next & setMask & ~secured0 & (1 << i)) next &= ~(1 << i);
    }
    return next;
  };

  const memo = new Map<number, number>();
  const solve = (S: number): number => {
    const setSecured = popcount(S & setMask) >= atLeast;
    if ((S & requiredMask) === requiredMask && setSecured) return 0;
    const cached = memo.get(S);
    if (cached != null) return cached;

    const locks = extraLocks + popcount(S);
    const draw = MAX_SUBSTATS - locks;
    const pool = TOTAL_STAT_TYPES - locks;
    // Unsecured wanted stats, in a compact index space for the subset walk.
    const idx: number[] = [];
    for (let i = 0; i < W; i++) {
      const counts = (1 << i) & requiredMask || !setSecured;
      if (counts && !(S & (1 << i))) idx.push(i);
    }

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
      acc += p * solve(trim(next));
    }
    const result = progress > 0 ? acc / progress : Infinity;
    memo.set(S, result);
    return result;
  };

  return solve(secured0);
}
