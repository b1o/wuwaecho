import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { statById } from '../../data/substats.data';
import { WwIntPipe, WwMeter } from '../../ui';

interface FreqRow {
  id: string;
  label: string;
  count: number;
}

/**
 * Reveal counts per substat type across a run, sorted most-frequent first, with
 * a thin {@link WwMeter} bar scaled to the busiest stat. The run's live "fluff".
 */
@Component({
  selector: 'app-stat-frequency',
  host: { class: 'block' },
  imports: [WwIntPipe, WwMeter],
  template: `
    @if (rows().length) {
      <ul class="flex flex-col gap-1">
        @for (row of rows(); track row.id) {
          <li class="grid grid-cols-[8.5rem_1fr_2.5rem] items-center gap-2">
            <span class="truncate text-xs text-ink-dim">{{ row.label }}</span>
            <ww-meter [value]="row.count" [max]="max()" />
            <span class="num text-right text-xs font-bold">{{ row.count | wwInt }}</span>
          </li>
        }
      </ul>
    } @else {
      <p class="num py-2 text-center text-xs text-ink-faint">No reveals yet</p>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StatFrequency {
  readonly counts = input.required<Readonly<Record<string, number>>>();

  protected readonly rows = computed<FreqRow[]>(() =>
    Object.entries(this.counts())
      .filter(([, n]) => n > 0)
      .map(([id, count]) => ({ id, label: statById(id).label, count }))
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label)),
  );

  protected readonly max = computed(() => Math.max(1, ...this.rows().map((r) => r.count)));
}
