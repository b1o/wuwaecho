import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { StatType } from '../../core/models';
import { formatStatValue, statById } from '../../data/substats.data';
import { statIconSrc } from '../../data/stat-icons';

/**
 * Atomic display of a substat: the game's stat icon, the stat label,
 * and (optionally) a rolled/threshold value. Reused wherever a stat is
 * named outside a slot row (picker chips, the roll table).
 */
@Component({
  selector: 'app-stat-badge',
  host: { class: 'block' },
  template: `
    @if (resolved(); as s) {
      <span class="flex min-w-0 items-center gap-2">
        <img
          class="size-4 shrink-0 object-contain"
          [src]="icon(s.id)"
          alt=""
          width="16"
          height="16"
        />
        <span class="truncate">{{ s.label }}</span>
        @if (valueText()) {
          <span class="num ml-auto whitespace-nowrap font-bold text-gold">{{ valueText() }}</span>
        }
      </span>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StatBadge {
  protected readonly icon = statIconSrc;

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
