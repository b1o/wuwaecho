import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { GoalStore } from '../../../services/goal-store';
import { SimRunner } from '../../../services/sim-runner';
import { SimConfig } from '../../../services/sim-config';
import { ROUTE_LABELS } from '../../../core/routes';
import { estimateStrategy } from '../../../core/strategy-estimate';
import { goalProbability } from '../../../core/probability';
import { splitRecycledTubes } from '../../../core/cost';
import {
  DEFAULT_CUSTOM_RULES,
  Strategy,
  StrategyChoice,
  buildStrategy,
  ruleProblem,
} from '../../../core/strategy';
import { EstimateReadout } from '../../../shared/estimate-readout/estimate-readout';
import { CostLedgerComponent } from '../../../shared/cost-ledger/cost-ledger';
import { StatFrequency } from '../../../shared/stat-frequency/stat-frequency';
import { MethodComparison } from '../../../shared/method-comparison/method-comparison';
import { StrategyBuilder } from '../strategy-builder/strategy-builder';
import { SubstatSlot } from '../substat-slot/substat-slot';
import { GoalSlots } from '../../../shared/goal-slots/goal-slots';
import { ProbabilityReadout } from '../../../shared/probability-readout/probability-readout';
import {
  WwButton,
  WwCollapsible,
  WwIntPipe,
  WwSegmented,
  WwSegOption,
  WwStage,
} from '../../../ui';

type Method = 'max' | 'scrap';

/** The automation page: goal, method, forecast, and the run with its live totals. */
@Component({
  selector: 'app-run-console',
  host: { class: 'block' },
  imports: [
    EstimateReadout,
    CostLedgerComponent,
    StatFrequency,
    MethodComparison,
    StrategyBuilder,
    SubstatSlot,
    GoalSlots,
    ProbabilityReadout,
    WwButton,
    WwCollapsible,
    WwIntPipe,
    WwSegmented,
    WwStage,
  ],
  templateUrl: './run-console.html',
  styleUrl: './run-console.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RunConsole {
  protected readonly goalStore = inject(GoalStore);
  protected readonly runner = inject(SimRunner);
  private readonly config = inject(SimConfig);

  protected readonly method = signal<Method>('max');
  protected readonly methodOptions: WwSegOption<Method>[] = [
    { label: ROUTE_LABELS.max, value: 'max' },
    { label: ROUTE_LABELS.scrap, value: 'scrap' },
  ];

  /** The builder edits these; they outlive it, so a method switch keeps the rules. */
  protected readonly choice = signal<StrategyChoice>('strict');
  protected readonly customRules = signal<Strategy>(DEFAULT_CUSTOM_RULES);

  protected readonly hasGoal = computed(() => this.goalStore.size() > 0);

  /** Effective strategy for the active method: max every echo is the empty strategy. */
  protected readonly activeStrategy = computed<Strategy>(() =>
    this.method() === 'scrap'
      ? buildStrategy(this.choice(), this.customRules(), this.goalStore.goal())
      : [],
  );

  /** A rule that can never pass scraps every echo, so the run would never end. */
  protected readonly endless = computed(() =>
    this.activeStrategy().some((rule) => ruleProblem(rule, this.goalStore.goal())),
  );

  protected readonly estimate = computed(() =>
    this.hasGoal()
      ? estimateStrategy(this.goalStore.goal(), this.activeStrategy(), {
          policy: this.config.tubePolicy(),
          mcTrials: this.config.mcTrials(),
        })
      : null,
  );

  protected readonly odds = computed(() => goalProbability(this.goalStore.goal()));

  protected readonly tubeSplit = computed(() =>
    splitRecycledTubes(this.runner.totals().tubes, this.runner.returnedExp()),
  );

  protected start(): void {
    if (!this.hasGoal() || this.endless()) return;
    void this.runner.start(this.goalStore.goal(), this.activeStrategy(), {
      chunk: this.config.chunkSize(),
      policy: this.config.tubePolicy(),
      seed: this.config.seedOverride() ?? undefined,
    });
  }
}
