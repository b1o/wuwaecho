import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { StatType } from '../../core/models';
import { statIconSrc } from '../../data/stat-icons';
import { STAT_GROUPS } from '../../data/substats.data';

/**
 * The 13 substats as a banded list that fills an echo's slots: a panel beside the
 * slots on desktop, a bottom sheet on phones. It turns blue while it adds to an
 * "at least N of" set, so the context is clear. Owned by the slot list that hosts it,
 * which decides when it is open and what it adds to. The host is the box the panel
 * sits beside, so it must be positioned.
 */
@Component({
  selector: 'app-stat-list',
  host: { class: 'contents' },
  template: `
    @if (open()) {
      <div class="stat-scrim" (click)="closed.emit()"></div>
    }
    <section
      class="stat-sheet"
      [class.is-open]="open()"
      [class.is-inline]="inline()"
      [class.for-set]="forSet()"
      aria-label="Substats"
    >
      <div class="stat-sheet-head">
        <span>{{ title() }}</span>
        @if (!inline()) {
          <button type="button" class="icon-button" (click)="closed.emit()" aria-label="Close">
            ✕
          </button>
        }
      </div>
      @for (group of groups; track group.category) {
        <h3 class="stat-group">{{ group.label }}</h3>
        <div>
          @for (stat of group.stats; track stat.id) {
            <button
              type="button"
              class="stat-option"
              [class.is-on]="selectedIds().has(stat.id)"
              [class.is-in-set]="setIds().has(stat.id)"
              [attr.aria-pressed]="selectedIds().has(stat.id)"
              [disabled]="!selectedIds().has(stat.id) && full()"
              (click)="pick.emit(stat)"
            >
              <img [src]="icon(stat.id)" alt="" width="21" height="21" />
              {{ stat.label }}
            </button>
          }
        </div>
      }
    </section>
  `,
  styleUrl: './stat-list.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StatList {
  readonly open = input(false);
  /** Sit in the flow, always shown, for a caller that has room for it. */
  readonly inline = input(false);
  /** The heading: what a press in the list will do. */
  readonly title = input('Choose a stat');
  /** Draw the list in the set's color. */
  readonly forSet = input(false);
  readonly selectedIds = input<ReadonlySet<string>>(new Set());
  /** The selected stats that sit in the set. */
  readonly setIds = input<ReadonlySet<string>>(new Set());
  /** When true, stats not yet selected can't be added. */
  readonly full = input(false);
  readonly pick = output<StatType>();
  readonly closed = output<void>();

  protected readonly groups = STAT_GROUPS;
  protected readonly icon = statIconSrc;
}
