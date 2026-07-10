import {
  ChangeDetectionStrategy,
  Component,
  ViewEncapsulation,
  computed,
  inject,
  signal,
} from '@angular/core';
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
import { formatInt } from '../../core/format';
import { SEALED_TUBES, tubesExp } from '../../data/economy.config';
import { CurrencyKind, WwCurrency } from '../../ui';
import { formatQty } from '../cost-ledger/cost-ledger';

type RouteId = 'full' | 'scrap' | 'modify';

const PREMIUM_EXP = SEALED_TUBES.find((t) => t.id === 'premium')!.exp;

interface PlanCol {
  id: RouteId;
  label: string;
  /** Plain-language explanation, shown in the ⓘ popover. */
  blurb: string;
  ledger: CostLedger;
  warning: EstimateWarning;
  viable: boolean;
  /** Why the plan can't run, shown in the ⓘ popover instead of the blurb. */
  invalidReason: string;
  /** Spends Transducers — the hard-to-replace currency. */
  premium: boolean;
  badge: string;
  /** The Modify route can't be run by the bulk runner; point at the Calculator. */
  toCalculator: boolean;
}

interface CompRow {
  kind: CurrencyKind;
  label: string;
  /** One cell per plan; null renders as "—". */
  cells: (string | null)[];
}

/**
 * Side-by-side cost of the three ways to reach the current goal — full send,
 * tune & scrap, and craft-one-then-Data-Modify — as a comparison table:
 * currencies as labeled rows, plans as equal-width columns, so figures align
 * and each icon is introduced by name. Reads the goal from {@link GoalStore}.
 */
@Component({
  selector: 'app-method-comparison',
  imports: [RouterLink, WwCurrency],
  templateUrl: './method-comparison.html',
  // ViewEncapsulation.None: the .pane:has() popover lift targets this
  // component's own root, and the skin must stay under @layer components.
  styleUrl: './method-comparison.css',
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MethodComparison {
  private readonly goalStore = inject(GoalStore);
  private readonly config = inject(SimConfig);

  /** Which plan's ⓘ popover is click-pinned open (hover works without it). */
  protected readonly openInfo = signal<RouteId | null>(null);

  protected toggleInfo(id: RouteId): void {
    this.openInfo.set(this.openInfo() === id ? null : id);
  }

  protected readonly view = computed(() => {
    const goal = this.goalStore.goal();
    if (!goal.length) return null;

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
    const modifyLedger = modifyViable
      ? addLedgers(fullSendPerEcho(policy), { ...EMPTY_LEDGER, transducers })
      : EMPTY_LEDGER;

    const plans: PlanCol[] = [
      {
        id: 'full',
        label: 'Full send',
        blurb: 'Level every echo to the end and hope. The simplest plan, but misses cost the most.',
        ledger: full.expectedNet ?? full.expected,
        warning: full.warning,
        viable: Number.isFinite(full.expectedEchoes),
        invalidReason: 'This goal is effectively impossible to hit.',
        premium: false,
        badge: '',
        toCalculator: false,
      },
      {
        id: 'scrap',
        label: 'Tune & scrap',
        blurb: `Scrap an echo the moment a reveal misses your goal. Goes through more echoes (≈ ${formatInt(
          scrap.expectedDiscards ?? 0,
        )} scrapped) but wastes far less on duds.`,
        ledger: scrap.expectedNet ?? scrap.expected,
        warning: scrap.warning,
        viable: Number.isFinite(scrap.expectedEchoes),
        invalidReason: 'This goal is effectively impossible to hit.',
        premium: false,
        badge: '',
        toCalculator: false,
      },
      {
        id: 'modify',
        label: 'Transducers',
        blurb:
          'Max out a single echo, then use Data Modify to reroll its stats until they land. ' +
          'Transducers only come from a per-patch shop, so supply is limited.',
        ledger: modifyLedger,
        warning: 'none',
        viable: modifyViable,
        invalidReason: 'Too many goal stats to reroll for.',
        premium: true,
        badge: modifyViable ? 'PREMIUM' : '',
        toCalculator: true,
      },
    ];

    // Among the farmable plans, flag the one that sinks the fewest tubes (net of refunds).
    const farmable = plans.filter((p) => p.viable && !p.premium);
    if (farmable.length) {
      const fewest = Math.min(...farmable.map((p) => tubesExp(p.ledger.tubes)));
      for (const p of farmable) {
        if (tubesExp(p.ledger.tubes) === fewest) p.badge = '✦ CHEAPEST';
      }
    }

    const cell = (plan: PlanCol, value: number, approx = true): string | null => {
      if (!plan.viable || !value) return null;
      return (approx ? '≈ ' : '') + formatInt(value);
    };
    const tubeCell = (plan: PlanCol): string | null => {
      const exp = tubesExp(plan.ledger.tubes);
      if (!plan.viable || exp <= 0) return null;
      return '≈ ' + formatQty(exp / PREMIUM_EXP);
    };

    const rows: CompRow[] = [
      {
        kind: 'echoes',
        label: 'Echoes crafted',
        cells: [
          cell(plans[0], full.expectedEchoes),
          cell(plans[1], scrap.expectedEchoes),
          cell(plans[2], 1, false),
        ],
      },
      {
        kind: 'tube',
        label: 'Premium Tubes',
        cells: plans.map(tubeCell),
      },
      {
        kind: 'tuners',
        label: 'Premium Tuners',
        cells: plans.map((p) => cell(p, p.ledger.tuners)),
      },
      {
        kind: 'shell',
        label: 'Shell Credits',
        cells: plans.map((p) => cell(p, p.ledger.shell)),
      },
      {
        kind: 'transducers',
        label: 'Transducers',
        cells: plans.map((p) => cell(p, p.ledger.transducers)),
      },
    ];

    return { plans, rows };
  });
}
