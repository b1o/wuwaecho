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
import { tubesExp } from '../../data/economy.config';
import { CostLedgerComponent } from '../cost-ledger/cost-ledger';

type RouteId = 'full' | 'scrap' | 'modify';

interface RouteView {
  id: RouteId;
  label: string;
  blurb: string;
  headline: string;
  /** Net cost after discard refunds (Modify keeps its echo, so net = gross). */
  ledger: CostLedger;
  warning: EstimateWarning;
  viable: boolean;
  /** Spends Transducers — the scarce, pull-gated currency. */
  premium: boolean;
  /** Short highlight badge. */
  badge: string;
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
    const modifyLedger = addLedgers(fullSendPerEcho(policy), { ...EMPTY_LEDGER, transducers });

    const list: RouteView[] = [
      {
        id: 'full',
        label: 'Full send',
        blurb:
          'Craft complete echoes until one matches. Farmable tubes & tuners; discards refund most of it back.',
        headline: `≈ 1 in ${formatOneIn(full.expectedEchoes)} echoes`,
        ledger: full.expectedNet ?? full.expected,
        warning: full.warning,
        viable: Number.isFinite(full.expectedEchoes),
        premium: false,
        badge: '',
        toCalculator: false,
      },
      {
        id: 'scrap',
        label: 'Tune & scrap',
        blurb:
          'Scrap the moment a tune misses a goal stat (Strict preset). More echoes, but each scrap refunds 75% of its EXP.',
        headline: `≈ 1 in ${formatOneIn(scrap.expectedEchoes)} echoes · ${formatInt(
          scrap.expectedDiscards ?? 0,
        )} scrapped`,
        ledger: scrap.expectedNet ?? scrap.expected,
        warning: scrap.warning,
        viable: Number.isFinite(scrap.expectedEchoes),
        premium: false,
        badge: '',
        toCalculator: false,
      },
      {
        id: 'modify',
        label: 'Craft one + Data Modify',
        blurb:
          'Build one maxed echo, then reroll & relock until the goal lands. Spends Transducers — the scarcest, pull-gated currency.',
        headline: modifyViable
          ? `1 echo + ≈ ${formatInt(transducers)} Transducers`
          : 'Goal too large to reroll',
        ledger: modifyLedger,
        warning: 'none',
        viable: modifyViable,
        premium: true,
        badge: modifyViable ? 'PREMIUM CURRENCY' : '',
        toCalculator: true,
      },
    ];

    // Among the farmable routes, flag the one that sinks the fewest tubes (net of refunds).
    const farmable = list.filter((r) => r.viable && !r.premium);
    if (farmable.length) {
      const fewest = Math.min(...farmable.map((r) => tubesExp(r.ledger.tubes)));
      for (const r of farmable) {
        if (tubesExp(r.ledger.tubes) === fewest) r.badge = '✦ FEWEST TUBES';
      }
    }
    return list;
  });
}
