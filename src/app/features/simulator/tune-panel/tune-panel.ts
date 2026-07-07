import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { EchoStore } from '../../../services/echo-store';
import { nextSubstatProbability } from '../../../core/probability';
import { TUNE_SHELL_COST } from '../../../data/economy.config';
import { formatInt, formatPercent } from '../../../core/format';

/** Tuning console: odds of the next reveal + the tune action. */
@Component({
  selector: 'app-tune-panel',
  imports: [],
  templateUrl: './tune-panel.html',
  styleUrl: './tune-panel.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TunePanel {
  protected readonly store = inject(EchoStore);
  protected readonly tuneCost = TUNE_SHELL_COST;
  protected readonly fmt = formatInt;
  protected readonly pct = formatPercent;

  /** Probability a specific not-yet-present type is the next reveal (1/(13-n)). */
  protected readonly perStatChance = computed(() =>
    nextSubstatProbability(this.store.echo().substats.length),
  );

  /** Desired targets not yet on the echo. */
  protected readonly targetsRemaining = computed(() => {
    const present = new Set(this.store.echo().substats.map((s) => s.typeId));
    return [...this.store.targetIds()].filter((id) => !present.has(id));
  });

  /** Chance the next tune reveals ANY still-wanted target. */
  protected readonly chanceHitTarget = computed(() => this.targetsRemaining().length * this.perStatChance());
}
