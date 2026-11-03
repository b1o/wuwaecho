import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core';
import { StatCategory, StatType } from '../../core/models';
import { STAT_GROUPS, StatGroup } from '../../data/substats.data';
import { StatBadge } from '../stat-badge/stat-badge';

/** Grouped, selectable grid of the 13 substat types. */
@Component({
  selector: 'app-substat-picker',
  imports: [StatBadge],
  templateUrl: './substat-picker.html',
  styleUrl: './substat-picker.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SubstatPicker {
  readonly selectedIds = input<ReadonlySet<string>>(new Set());
  /** Stats not yet selected can't be added. */
  readonly locked = input(false);

  readonly pick = output<StatType>();

  protected readonly groups = STAT_GROUPS;

  /** The groups unfolded on phones; desktop shows every group. */
  protected readonly openGroups = signal<ReadonlySet<StatCategory>>(new Set());

  protected isOpen(category: StatCategory): boolean {
    return this.openGroups().has(category);
  }

  protected toggleGroup(category: StatCategory): void {
    const next = new Set(this.openGroups());
    next.has(category) ? next.delete(category) : next.add(category);
    this.openGroups.set(next);
  }

  protected countIn(group: StatGroup): number {
    const ids = this.selectedIds();
    return group.stats.reduce((n, s) => n + (ids.has(s.id) ? 1 : 0), 0);
  }

  protected isOn(id: string): boolean {
    return this.selectedIds().has(id);
  }
}
