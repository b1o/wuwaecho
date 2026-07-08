import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { GoalStore } from '../../services/goal-store';
import { SimConfig } from '../../services/sim-config';
import { addLedgers, CostLedger, EMPTY_LEDGER } from '../../core/cost';
import {
  EstimateOptions,
  EstimateWarning,
  estimateAdaptiveReroll,
  estimateFullSend,
  estimateStrategy,
  fullSendPerEcho,
} from '../../core/estimate';
import { STRATEGY_PRESETS } from '../../core/strategy';
import { formatInt, formatOneIn } from '../../core/format';
import { CostLedgerComponent } from '../cost-ledger/cost-ledger';

type RouteId = 'full' | 'scrap' | 'modify';

interface RouteView {
  id: RouteId;
  label: string;
  blurb: string;
  headline: string;
  ledger: CostLedger;
  warning: EstimateWarning;
  viable: boolean;
  /** Expected echoes crafted — the common yardstick for the "leanest" tag. */
  echoes: number;
  leanest: boolean;
  /** The Modify route can't be run by the bulk runner; point at the Calculator. */
  toCalculator: boolean;
}

/**
 * Side-by-side cost of the three ways to reach the current goal — full send,
 * tune & scrap, and craft-one-then-Data-Modify — so the trade-off between
 * spending tubes/tuners vs. Transducers is obvious before committing to a run.
 * Reads the goal from {@link GoalStore}; honours {@link SimConfig}.
 */
@Component({
  selector: 'app-method-comparison',
  imports: [CostLedgerComponent, RouterLink],
  templateUrl: './method-comparison.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MethodComparison {
  private readonly goalStore = inject(GoalStore);
  private readonly config = inject(SimConfig);

  protected readonly fmt = formatInt;

  protected readonly routes = computed<RouteView[]>(() => {
    const goal = this.goalStore.goal();
    if (!goal.length) return [];

    const policy = this.config.tubePolicy();
    const opts: EstimateOptions = {
      policy,
      warn: this.config.warnThreshold(),
      extreme: this.config.runCap(),
      mcTrials: this.config.mcTrials(),
    };

    const full = estimateFullSend(goal, opts);
    const strict = STRATEGY_PRESETS.find((p) => p.id === 'strict')!.build(this.goalStore.ids());
    const scrap = estimateStrategy(goal, strict, opts);
    const transducers = estimateAdaptiveReroll(goal, new Set());
    const modifyViable = Number.isFinite(transducers);
    const modifyLedger = addLedgers(fullSendPerEcho(policy), {
      ...EMPTY_LEDGER,
      transducers,
    });

    const list: RouteView[] = [
      {
        id: 'full',
        label: 'Full send',
        blurb:
          'Craft complete echoes from scratch until one matches. Best if you have tubes and tuners to burn.',
        headline: `≈ 1 in ${formatOneIn(full.expectedEchoes)} echoes`,
        ledger: full.expected,
        warning: full.warning,
        viable: Number.isFinite(full.expectedEchoes),
        echoes: full.expectedEchoes,
        leanest: false,
        toCalculator: false,
      },
      {
        id: 'scrap',
        label: 'Tune & scrap',
        blurb:
          'Scrap the moment a tune misses a goal stat (Strict preset). Saves Tuners, but burns through more echoes.',
        headline: `≈ 1 in ${formatOneIn(scrap.expectedEchoes)} echoes · ${formatInt(
          scrap.expectedDiscards ?? 0,
        )} scrapped`,
        ledger: scrap.expected,
        warning: scrap.warning,
        viable: Number.isFinite(scrap.expectedEchoes),
        echoes: scrap.expectedEchoes,
        leanest: false,
        toCalculator: false,
      },
      {
        id: 'modify',
        label: 'Craft one + Data Modify',
        blurb:
          'Build a single maxed echo, then reroll & relock until the goal lands — spends only Transducers after.',
        headline: modifyViable
          ? `1 echo + ≈ ${formatInt(transducers)} Transducers`
          : 'Goal too large to reroll',
        ledger: modifyLedger,
        warning: 'none',
        viable: modifyViable,
        echoes: modifyViable ? 1 : Infinity,
        leanest: false,
        toCalculator: true,
      },
    ];

    const fewest = Math.min(...list.filter((r) => r.viable).map((r) => r.echoes));
    for (const r of list) r.leanest = r.viable && r.echoes === fewest;
    return list;
  });
}
