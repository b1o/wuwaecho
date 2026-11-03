import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { GoalStore } from '../../../services/goal-store';
import { SimRunner } from '../../../services/sim-runner';
import { SimConfig } from '../../../services/sim-config';
import { ROUTE_LABELS } from '../../../core/routes';
import { estimateStrategy } from '../../../core/strategy-estimate';
import { goalProbability } from '../../../core/probability';
import { splitRecycledTubes } from '../../../core/cost';
import { ruleProblem, Strategy } from '../../../core/strategy';
import { EstimateReadout } from '../../../shared/estimate-readout/estimate-readout';
import { CostLedgerComponent } from '../../../shared/cost-ledger/cost-ledger';
import { StatFrequency } from '../../../shared/stat-frequency/stat-frequency';
import { MethodComparison } from '../../../shared/method-comparison/method-comparison';
import { StrategyBuilder } from '../strategy-builder/strategy-builder';
import { SubstatSlot } from '../substat-slot/substat-slot';
import { GoalSlots } from '../../../shared/goal-slots/goal-slots';
import { ProbabilityReadout } from '../../../shared/probability-readout/probability-readout';
import { WwButton, WwIntPipe, WwSegmented, WwSegOption, WwStage } from '../../../ui';

type Method = 'max' | 'scrap';

/**
 * The automation page: set the goal, pick a method, forecast the cost, then run
 * until the goal is hit (or you stop it) — with a live cost ledger, stat-frequency
 * block, and the winning echo. Projects the page's tabs into its heading.
 */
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
    WwIntPipe,
    WwSegmented,
    WwStage,
  ],
  templateUrl: './run-console.html',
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

  /** The builder is on the page only for tune & scrap. */
  private readonly builder = viewChild(StrategyBuilder);

  protected readonly hasGoal = computed(() => this.goalStore.size() > 0);

  /** Effective strategy for the active method: max every echo is the empty strategy. */
  protected readonly activeStrategy = computed<Strategy>(() =>
    this.method() === 'scrap' ? (this.builder()?.strategy() ?? []) : [],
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
