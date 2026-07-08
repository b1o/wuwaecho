import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { CostLedger } from '../../core/cost';
import { formatInt } from '../../core/format';
import { SEALED_TUBES } from '../../data/economy.config';
import { WwStatRow } from '../../ui';

interface LedgerLine {
  key: string;
  label: string;
  value: string;
}

/**
 * Renders a {@link CostLedger} — tubes by tier (short names), tuners,
 * transducers, shell and echoes. `compact` collapses it to a single
 * "·"-joined line; otherwise one {@link WwStatRow} per non-zero quantity.
 */
@Component({
  selector: 'app-cost-ledger',
  imports: [WwStatRow],
  template: `
    @if (compact()) {
      <span class="num text-xs">{{ compactLine() || 'nothing' }}</span>
    } @else if (lines().length) {
      <ul class="m-0 flex list-none flex-col gap-1.5 p-0">
        @for (line of lines(); track line.key) {
          <li>
            <ww-stat-row [label]="line.label" [value]="line.value" [pip]="false" />
          </li>
        }
      </ul>
    } @else {
      <p class="num my-0 py-2 text-center text-xs text-ink-faint">Nothing spent</p>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CostLedgerComponent {
  readonly ledger = input.required<CostLedger>();
  /** One-line summary instead of stacked rows. */
  readonly compact = input(false);

  protected readonly lines = computed<LedgerLine[]>(() => {
    const l = this.ledger();
    const out: LedgerLine[] = [];
    for (const tube of SEALED_TUBES) {
      const n = l.tubes[tube.id];
      if (n) out.push({ key: tube.id, label: `${tube.short} Tubes`, value: formatInt(n) });
    }
    if (l.tuners) out.push({ key: 'tuners', label: 'Premium Tuners', value: formatInt(l.tuners) });
    if (l.transducers)
      out.push({ key: 'transducers', label: 'Transducers', value: formatInt(l.transducers) });
    if (l.shell) out.push({ key: 'shell', label: 'Shell Credits', value: formatInt(l.shell) });
    if (l.echoes) out.push({ key: 'echoes', label: 'Echoes', value: formatInt(l.echoes) });
    return out;
  });

  protected readonly compactLine = computed(() =>
    this.lines()
      .map((line) => `${line.value} ${shortLabel(line.label)}`)
      .join(' · '),
  );
}

/** Trim "Premium Tubes" → "Premium", "Premium Tuners" → "Tuners" for the compact line. */
function shortLabel(label: string): string {
  if (label.endsWith('Tubes')) return label.replace(' Tubes', '');
  if (label === 'Premium Tuners') return 'Tuners';
  if (label === 'Shell Credits') return 'Shell';
  return label;
}
