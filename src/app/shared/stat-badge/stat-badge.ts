import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { StatType } from '../../core/models';
import { formatStatValue, statById } from '../../data/substats.data';

/**
 * Atomic display of a substat: a category-coloured diamond, the stat label, and
 * (optionally) a rolled/threshold value. Reused in the picker, selected list,
 * echo card and tune panel.
 */
@Component({
  selector: 'app-stat-badge',
  imports: [],
  templateUrl: './stat-badge.html',
  styleUrl: './stat-badge.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StatBadge {
  /** Either pass a StatType directly or its id. */
  readonly stat = input<StatType>();
  readonly statId = input<string>();
  /** Optional value to show alongside the label. */
  readonly value = input<number>();
  /** Prefix shown before the value, e.g. "≥". */
  readonly valuePrefix = input<string>('');

  protected readonly resolved = computed<StatType | null>(() => {
    const s = this.stat();
    if (s) return s;
    const id = this.statId();
    return id ? statById(id) : null;
  });

  protected readonly valueText = computed(() => {
    const s = this.resolved();
    const v = this.value();
    return s && v != null ? `${this.valuePrefix()}${formatStatValue(s, v)}` : '';
  });
}
