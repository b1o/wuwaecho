import { Goal } from './models';
import { CostLedger, scaleLedger } from './cost';
import { feedShellCost, fullCraftPlan } from './echo-engine';
import { goalProbability } from './probability';
import { MAX_SUBSTATS } from '../data/substats.data';
import {
  DISCARD_EXP_REFUND,
  DISCARD_TUNER_REFUND,
  TUNE_SHELL_COST,
  TUNE_TUNER_COST,
  TubePolicy,
  tubesExp,
} from '../data/economy.config';

/** Default Monte-Carlo trials for mixed-pool strategy estimates. */
export const DEFAULT_MC_TRIALS = 10_000;

/** Tunable knobs for the estimates, defaulting to the shipped constants. */
export interface EstimateOptions {
  policy?: TubePolicy;
  mcTrials?: number;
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
  /** Cost of one echo — deterministic for max every echo, expected per attempt for a strategy. */
  perEcho: CostLedger;
  /** perEcho × expectedEchoes (gross spend). */
  expected: CostLedger;
  /**
   * True net cost: {@link expected} minus what discarding every echo but the
   * winner refunds (75% of their EXP as tubes, 30% of their tuners). Shell isn't
   * refunded. Equal to {@link expected} when the run never terminates.
   */
  expectedNet: CostLedger;
  /** Expected echoes scrapped mid-craft (tune & scrap only). */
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
  const keptExp = tubesExp(fullCraftPlan(policy).tubes); // one echo you keep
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
export function maxOutPerEcho(policy: TubePolicy = 'smallest-exact'): CostLedger {
  const plan = fullCraftPlan(policy);
  const slots = MAX_SUBSTATS;
  return {
    echoes: 1,
    tubes: plan.tubes,
    tuners: slots * TUNE_TUNER_COST,
    transducers: 0,
    shell: feedShellCost(plan.xp) + slots * TUNE_SHELL_COST,
  };
}

/** Max-every-echo estimate: craft complete echoes until one matches the goal. */
export function estimateMaxOut(goal: Goal, opts: EstimateOptions = {}): Estimate {
  const pHit = goalProbability(goal).probability;
  const expectedEchoes = pHit > 0 ? 1 / pHit : Infinity;
  const perEcho = maxOutPerEcho(opts.policy);
  const expected = scaleLedger(perEcho, expectedEchoes);
  return {
    pHit,
    expectedEchoes,
    perEcho,
    expected,
    expectedNet: applyDiscardRefund(expected, opts.policy),
  };
}
