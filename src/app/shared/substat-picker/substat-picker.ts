import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core';
import { StatCategory, StatType } from '../../core/models';
import { STAT_TYPES } from '../../data/substats.data';
import { StatBadge } from '../stat-badge/stat-badge';

interface StatGroup {
  category: StatCategory;
  label: string;
  stats: StatType[];
}

const GROUP_ORDER: StatCategory[] = ['crit', 'amplify', 'percent', 'flat', 'utility'];
const GROUP_LABELS: Record<StatCategory, string> = {
  crit: 'Crit',
  amplify: 'DMG Bonus',
  percent: 'Percentage',
  flat: 'Flat',
  utility: 'Utility',
};

/** Grouped, selectable grid of the 13 substat types. */
@Component({
  selector: 'app-substat-picker',
  imports: [StatBadge],
  templateUrl: './substat-picker.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SubstatPicker {
  /** Ids currently selected (drives the "on" highlight). */
  readonly selectedIds = input<ReadonlySet<string>>(new Set());
  /** When true, unselected chips are disabled (selection is full). */
  readonly locked = input(false);

  readonly pick = output<StatType>();

  protected readonly groups: StatGroup[] = GROUP_ORDER.map((category) => ({
    category,
    label: GROUP_LABELS[category],
    stats: STAT_TYPES.filter((s) => s.category === category),
  }));

  /**
   * Categories expanded on mobile, where each group collapses to a header to
   * keep the picker short. Desktop ignores this — the grid shows every group
   * regardless (the collapse is a `max-lg:` concern in the template).
   */
  protected readonly openGroups = signal<ReadonlySet<StatCategory>>(new Set());

  protected isOpen(category: StatCategory): boolean {
    return this.openGroups().has(category);
  }

  protected toggleGroup(category: StatCategory): void {
    const next = new Set(this.openGroups());
    next.has(category) ? next.delete(category) : next.add(category);
    this.openGroups.set(next);
  }

  /** How many of a group's stats are currently picked — shown on the collapsed header. */
  protected countIn(group: StatGroup): number {
    const ids = this.selectedIds();
    return group.stats.reduce((n, s) => n + (ids.has(s.id) ? 1 : 0), 0);
  }

  protected isOn(id: string): boolean {
    return this.selectedIds().has(id);
  }
}
