import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { GoalStore } from '../../../services/goal-store';
import { SimRunner } from '../../../services/sim-runner';
import { formatInt } from '../../../core/format';
import { estimateFullSend } from '../../../core/estimate';
import { SubstatRoll } from '../../../core/models';
import { formatStatValue, statById } from '../../../data/substats.data';
import { EstimateReadout } from '../../../shared/estimate-readout/estimate-readout';
import { CostLedgerComponent } from '../../../shared/cost-ledger/cost-ledger';
import { StatFrequency } from '../../../shared/stat-frequency/stat-frequency';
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
  protected readonly fmt = formatInt;

  protected readonly method = signal<Method>('full');
  protected readonly methodOptions: WwSegOption<Method>[] = [
    { label: 'Full send', value: 'full' },
    { label: 'Tune & scrap', value: 'scrap' },
  ];

  protected readonly hasGoal = computed(() => this.goalStore.size() > 0);
  /** Tune & scrap lands in the next phase; block it (and its run) for now. */
  protected readonly methodReady = computed(() => this.method() === 'full');

  protected readonly estimate = computed(() =>
    this.hasGoal() ? estimateFullSend(this.goalStore.goal()) : null,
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

  protected start(): void {
    if (!this.hasGoal() || !this.methodReady() || this.runner.running) return;
    void this.runner.start(this.goalStore.goal(), []);
  }

  protected stop(): void {
    this.runner.stop();
  }
}
