import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { ValueConstraint } from '../../core/models';
import { statIconSrc } from '../../data/stat-icons';
import { statById } from '../../data/substats.data';
import { GoalStore } from '../../services/goal-store';
import { WwSlotRow } from '../../ui';
import { RollThresholdSelect } from '../roll-threshold-select/roll-threshold-select';

/**
 * One stat of the shared goal, as a filled slot: its minimum roll and a remove button,
 * with room for one more control between them. Edits go straight to {@link GoalStore}.
 */
@Component({
  selector: 'app-goal-stat-row',
  imports: [RollThresholdSelect, WwSlotRow],
  template: `
    <div ww-slot-row variant="filled" [icon]="icon()" [label]="stat().label">
      <app-roll-threshold-select
        [stat]="stat()"
        [min]="constraint().min"
        (minChange)="store.setMin(constraint().typeId, $event)"
      />
      <ng-content />
      <button
        type="button"
        class="icon-button slot-remove"
        [attr.aria-label]="'Remove ' + stat().label"
        (click)="store.remove(constraint().typeId)"
      >
        ✕
      </button>
    </div>
  `,
  styleUrl: './goal-stat-row.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GoalStatRow {
  protected readonly store = inject(GoalStore);

  readonly constraint = input.required<ValueConstraint>();

  protected readonly stat = computed(() => statById(this.constraint().typeId));
  protected readonly icon = computed(() => statIconSrc(this.constraint().typeId));
}
