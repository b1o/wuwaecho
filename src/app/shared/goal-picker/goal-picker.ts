import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { StatType, ValueConstraint } from '../../core/models';
import { MAX_SUBSTATS, statById } from '../../data/substats.data';
import { SubstatPicker } from '../substat-picker/substat-picker';
import { RollThresholdSelect } from '../roll-threshold-select/roll-threshold-select';
import { WwButton, WwIconButton, WwStatRow } from '../../ui';

/** Emitted when a stat's min-value threshold changes. */
export interface MinChange {
  id: string;
  min: number | null;
}

/**
 * The one goal control: pick up to five substats, optionally each with a
 * min-roll threshold. Presentational — the goal lives in the caller (a store or
 * a local signal); this only renders it and emits edits. Shared by the
 * simulator's Goal pane and (eventually) the calculator's fresh mode.
 */
@Component({
  selector: 'app-goal-picker',
  imports: [SubstatPicker, RollThresholdSelect, WwButton, WwIconButton, WwStatRow],
  template: `
    <app-substat-picker [selectedIds]="ids()" [locked]="isFull()" (pick)="pick.emit($event)" />

    <div class="mt-4 flex items-center justify-between gap-3">
      <span class="pane-title">Goal · {{ goal().length }}/{{ maxSubstats }}</span>
      <div class="flex items-center gap-3">
        <label class="flex cursor-pointer items-center gap-2 text-xs text-ink-dim">
          <span>Thresholds</span>
          <input
            type="checkbox"
            class="ww-switch"
            [checked]="advanced()"
            (change)="advanced.set($any($event.target).checked)"
          />
        </label>
        @if (goal().length) {
          <button ww-button variant="ghost" size="sm" (click)="clear.emit()">Clear</button>
        }
      </div>
    </div>

    @if (goal().length) {
      <ul class="m-0 mt-2.5 flex list-none flex-col gap-1.5 p-0">
        @for (c of goal(); track c.typeId) {
          <li class="flex flex-col gap-1.5">
            <ww-stat-row
              [label]="statById(c.typeId).label"
              [class]="'cat-' + statById(c.typeId).category"
            >
              <button
                ww-icon-button
                size="sm"
                (click)="pick.emit(statById(c.typeId))"
                aria-label="Remove"
              >
                ✕
              </button>
            </ww-stat-row>
            @if (advanced()) {
              <app-roll-threshold-select
                class="block px-1"
                [stat]="statById(c.typeId)"
                [min]="c.min"
                (minChange)="minChange.emit({ id: c.typeId, min: $event })"
              />
            }
          </li>
        }
      </ul>
    } @else {
      <p class="num my-0 py-3 text-center text-xs text-ink-faint">No goal stats yet</p>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GoalPicker {
  readonly goal = input.required<readonly ValueConstraint[]>();

  readonly pick = output<StatType>();
  readonly minChange = output<MinChange>();
  readonly clear = output<void>();

  protected readonly maxSubstats = MAX_SUBSTATS;
  protected readonly statById = statById;
  protected readonly advanced = signal(false);

  protected readonly ids = computed(() => new Set(this.goal().map((c) => c.typeId)));
  protected readonly isFull = computed(() => this.goal().length >= MAX_SUBSTATS);
}
