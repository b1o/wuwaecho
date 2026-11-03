import { Goal } from './models';
import { addLedgers, CostLedger, EMPTY_LEDGER } from './cost';
import { Estimate, estimateMaxOut, EstimateOptions, maxOutPerEcho } from './estimate';
import { estimateAdaptiveReroll } from './reroll-estimate';
import { STRATEGY_PRESETS } from './strategy';
import { estimateStrategy } from './strategy-estimate';
import { tubesExp } from '../data/economy.config';

export type RouteId = 'max' | 'scrap' | 'modify';

export const ROUTE_LABELS: Readonly<Record<RouteId, string>> = {
  max: 'Max every echo',
  scrap: 'Tune & scrap',
  modify: 'Transducers',
};

/** One way to reach a goal, priced net of refunds. */
export interface GoalRoute {
  id: RouteId;
  ledger: CostLedger;
  viable: boolean;
  expectedEchoes: number;
  /** Chance one attempt lands the goal; 0 for the Modify route, which has no repeat attempts. */
  pHit: number;
  /** Expected echoes scrapped mid-craft (the scrap route only). */
  expectedDiscards: number;
  /** Spends Transducers — the hard-to-replace currency. */
  premium: boolean;
  /** Lowest tube cost among the farmable routes, with no tie. */
  fewestTubes: boolean;
  /** Lowest echo count among the farmable routes, with no tie. */
  fewestEchoes: boolean;
}

/**
 * Max every echo, strict tune & scrap, and craft-one-then-Data-Modify, for one goal.
 * The flags compare only the farmable routes: Transducers come from a per-patch
 * shop, so the Modify route can't win a cost comparison against them.
 */
export function goalRoutes(goal: Goal, opts: EstimateOptions = {}): GoalRoute[] {
  const full = estimateMaxOut(goal, opts);
  const strict = STRATEGY_PRESETS.find((p) => p.id === 'strict')!.build(goal);
  const scrap = estimateStrategy(goal, strict, opts);
  const transducers = estimateAdaptiveReroll(goal, new Set());
  const modifyViable = Number.isFinite(transducers);

  const farmable = (id: RouteId, est: Estimate): GoalRoute => ({
    id,
    ledger: est.expectedNet,
    viable: Number.isFinite(est.expectedEchoes),
    expectedEchoes: est.expectedEchoes,
    pHit: est.pHit,
    expectedDiscards: est.expectedDiscards ?? 0,
    premium: false,
    fewestTubes: false,
    fewestEchoes: false,
  });
  const routes: GoalRoute[] = [
    farmable('max', full),
    farmable('scrap', scrap),
    {
      id: 'modify',
      ledger: modifyViable
        ? addLedgers(maxOutPerEcho(opts.policy), { ...EMPTY_LEDGER, transducers })
        : EMPTY_LEDGER,
      viable: modifyViable,
      expectedEchoes: 1,
      pHit: 0,
      expectedDiscards: 0,
      premium: true,
      fewestTubes: false,
      fewestEchoes: false,
    },
  ];

  const compared = routes.filter((r) => r.viable && !r.premium);
  const tubes = compared.map((r) => tubesExp(r.ledger.tubes));
  const echoes = compared.map((r) => r.expectedEchoes);
  compared.forEach((r, i) => {
    r.fewestTubes = isOnlyLeast(tubes, i);
    r.fewestEchoes = isOnlyLeast(echoes, i);
  });
  return routes;
}

/**
 * True when `values[i]` is below every other value. A tie wins nothing: a goal that fills
 * every slot gives max and strict scrap the same echo count, and a shared badge would read
 * as two different results. The counts come from different formulas, so equal is within
 * floating-point noise.
 */
function isOnlyLeast(values: readonly number[], i: number): boolean {
  const tied = (a: number, b: number) => Math.abs(a - b) <= 1e-9 * Math.max(a, b);
  return values.every((v, j) => j === i || (values[i] < v && !tied(values[i], v)));
}
