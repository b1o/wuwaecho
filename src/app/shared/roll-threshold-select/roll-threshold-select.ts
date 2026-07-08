import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { StatType } from '../../core/models';
import { formatStatValue } from '../../data/substats.data';
import { valueConstraintProbability } from '../../core/probability';
import { formatPercent } from '../../core/format';

/** A "≥ value" min-roll dropdown for one stat, with the resulting odds shown. */
@Component({
  selector: 'app-roll-threshold-select',
  template: `
    <div class="flex items-center justify-between gap-2">
      <select
        class="num min-w-0 flex-1 text-xs"
        [value]="min() ?? ''"
        (change)="onChange($any($event.target).value)"
      >
        <option value="">Any roll</option>
        @for (b of stat().rolls; track b.value) {
          <option [value]="b.value">≥ {{ formatStatValue(stat(), b.value) }}</option>
        }
      </select>
      <span class="num w-14 text-right text-xs font-bold text-gold">{{ prob() }}</span>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RollThresholdSelect {
  readonly stat = input.required<StatType>();
  readonly min = input<number>();
  readonly minChange = output<number | null>();

  protected readonly formatStatValue = formatStatValue;

  protected readonly prob = computed(() =>
    formatPercent(valueConstraintProbability({ typeId: this.stat().id, min: this.min() })),
  );

  protected onChange(raw: string): void {
    this.minChange.emit(raw ? +raw : null);
  }
}
