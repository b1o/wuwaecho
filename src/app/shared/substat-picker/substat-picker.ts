import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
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
  styleUrl: './substat-picker.css',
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

  protected isOn(id: string): boolean {
    return this.selectedIds().has(id);
  }
}
