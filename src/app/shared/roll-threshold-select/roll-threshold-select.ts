import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { StatType } from '../../core/models';
import { formatStatValue } from '../../data/substats.data';
import { valueConstraintProbability } from '../../core/probability';
import { formatPercent } from '../../core/format';
import { WwWheelSelect } from '../../ui';

/** A "≥ value" min-roll dropdown for one stat, sized for a slot row. The odds are its title. */
@Component({
  selector: 'app-roll-threshold-select',
  host: { '[attr.title]': "prob() + ' chance. Scroll to change.'" },
  imports: [WwWheelSelect],
  template: `
    <!-- selection lives on the options: [value] on the select itself is applied
         before the options render, so a min set at construction (e.g. from a
         share link) would silently display as "Any roll" -->
    <select
      wwWheelSelect
      class="num text-xs"
      [attr.aria-label]="'Minimum roll for ' + stat().label"
      (change)="onChange($any($event.target).value)"
    >
      <option value="" [selected]="min() === undefined">Any roll</option>
      @for (b of stat().rolls; track b.value) {
        <option [value]="b.value" [selected]="b.value === min()">
          ≥ {{ formatStatValue(stat(), b.value) }}
        </option>
      }
    </select>
  `,
  styleUrl: './roll-threshold-select.css',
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
