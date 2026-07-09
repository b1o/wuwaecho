import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { GoalStore } from '../../../services/goal-store';
import { SimRunner } from '../../../services/sim-runner';
import { SimConfig } from '../../../services/sim-config';
import { formatInt } from '../../../core/format';
import { estimateStrategy } from '../../../core/estimate';
import { CostLedger, EMPTY_LEDGER, scaleLedger } from '../../../core/cost';
import { SubstatRoll } from '../../../core/models';
import { Strategy } from '../../../core/strategy';
import { formatStatValue, statById } from '../../../data/substats.data';
import { tubesExp } from '../../../data/economy.config';
import { EstimateReadout } from '../../../shared/estimate-readout/estimate-readout';
import { CostLedgerComponent } from '../../../shared/cost-ledger/cost-ledger';
import { StatFrequency } from '../../../shared/stat-frequency/stat-frequency';
import { MethodComparison } from '../../../shared/method-comparison/method-comparison';
import { StrategyBuilder } from '../strategy-builder/strategy-builder';
import { SubstatSlot } from '../substat-slot/substat-slot';
import { WwButton, WwSegmented, WwSegOption } from '../../../ui';

type Method = 'full' | 'scrap';

interface GoalChip {
  id: string;
  label: string;
  category: string;
  min?: number;
  minText: string;
}

interface WinnerSlot {
  index: number;
  roll: SubstatRoll;
}

/**
 * The automation stage: pick a method, forecast the cost, then run until the goal
 * is hit (or the cap/stop ends it) — with a live cost ledger, stat-frequency
 * block, and the winning echo. Reads the goal straight from {@link GoalStore}.
 */
@Component({
  selector: 'app-run-console',
  imports: [
    EstimateReadout,
    CostLedgerComponent,
    StatFrequency,
    MethodComparison,
    StrategyBuilder,
    SubstatSlot,
    WwButton,
    WwSegmented,
  ],
  templateUrl: './run-console.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RunConsole {
  protected readonly goalStore = inject(GoalStore);
  protected readonly runner = inject(SimRunner);
  private readonly config = inject(SimConfig);
  protected readonly fmt = formatInt;

  protected readonly method = signal<Method>('full');
  protected readonly methodOptions: WwSegOption<Method>[] = [
    { label: 'Full send', value: 'full' },
    { label: 'Tune & scrap', value: 'scrap' },
  ];

  /** Strategy emitted by the builder (used only when method = scrap). */
  protected readonly strategy = signal<Strategy>([]);

  protected readonly hasGoal = computed(() => this.goalStore.size() > 0);

  /** Effective strategy for the active method: full send is the empty strategy. */
  protected readonly activeStrategy = computed<Strategy>(() =>
    this.method() === 'scrap' ? this.strategy() : [],
  );

  protected readonly estimate = computed(() =>
    this.hasGoal()
      ? estimateStrategy(this.goalStore.goal(), this.activeStrategy(), {
          policy: this.config.tubePolicy(),
          warn: this.config.warnThreshold(),
          extreme: this.config.runCap(),
          mcTrials: this.config.mcTrials(),
        })
      : null,
  );

  protected readonly goalChips = computed<GoalChip[]>(() =>
    this.goalStore.goal().map((c) => {
      const stat = statById(c.typeId);
      return {
        id: c.typeId,
        label: stat.label,
        category: stat.category,
        min: c.min,
        minText: c.min != null ? `≥ ${formatStatValue(stat, c.min)}` : '',
      };
    }),
  );

  protected readonly winnerSlots = computed<WinnerSlot[]>(() => {
    const w = this.runner.winner();
    return w ? w.substats.map((roll, index) => ({ index, roll })) : [];
  });

  /**
   * Split the tubes fed into what came back from discarded echoes vs what you
   * actually supply from your own stock. Both are the gross tube ledger scaled
   * by the recycled EXP fraction, so they sum back to the tubes fed.
   */
  protected readonly tubeSplit = computed(() => {
    const gross = this.runner.totals().tubes;
    const grossExp = tubesExp(gross);
    const recovered = this.runner.returnedExp();
    const recycledFraction = grossExp > 0 ? Math.min(1, recovered / grossExp) : 0;
    const tubesOnly: CostLedger = { ...EMPTY_LEDGER, tubes: gross };
    return {
      hasRecycled: recovered > 0 && grossExp > 0,
      recycledPct: Math.round(recycledFraction * 100),
      fromStock: scaleLedger(tubesOnly, 1 - recycledFraction),
      recycled: scaleLedger(tubesOnly, recycledFraction),
    };
  });

  protected start(): void {
    if (!this.hasGoal() || this.runner.running) return;
    void this.runner.start(this.goalStore.goal(), this.activeStrategy(), {
      cap: this.config.runCap(),
      chunk: this.config.chunkSize(),
      policy: this.config.tubePolicy(),
      seed: this.config.seedOverride() ?? undefined,
    });
  }

  protected stop(): void {
    this.runner.stop();
  }
}
