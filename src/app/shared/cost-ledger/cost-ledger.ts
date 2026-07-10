import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { CostLedger } from '../../core/cost';
import { formatInt } from '../../core/format';
import { SEALED_TUBES, tubesExp } from '../../data/economy.config';
import { CurrencyKind, WwCurrency } from '../../ui';

const PREMIUM_EXP = SEALED_TUBES.find((t) => t.id === 'premium')!.exp;

interface CurrencyItem {
  key: string;
  kind: CurrencyKind;
  value: string;
}

/**
 * Renders a {@link CostLedger} as a strip of in-game currency icons. Tube
 * tiers are folded into one Premium-equivalent figure (total EXP ÷ 5000).
 * `compact` shrinks the icons for inline use next to a label.
 */
@Component({
  selector: 'app-cost-ledger',
  imports: [WwCurrency],
  template: `
    @if (items().length) {
      <ul
        class="cur-strip m-0 flex list-none flex-wrap items-center gap-x-3.5 gap-y-2 p-0"
        [attr.data-size]="compact() ? 'sm' : null"
      >
        @for (item of items(); track item.key) {
          <li>
            <ww-currency [kind]="item.kind" [value]="item.value" [size]="compact() ? 'sm' : 'md'" />
          </li>
        }
      </ul>
    } @else {
      <p class="num my-0 py-1 text-xs text-ink-faint">Nothing spent</p>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CostLedgerComponent {
  readonly ledger = input.required<CostLedger>();
  /** Smaller icons for inline use next to a label. */
  readonly compact = input(false);

  protected readonly items = computed<CurrencyItem[]>(() => {
    const l = this.ledger();
    const out: CurrencyItem[] = [];
    const tubeExp = tubesExp(l.tubes);
    if (tubeExp > 0)
      out.push({ key: 'tube', kind: 'tube', value: formatQty(tubeExp / PREMIUM_EXP) });
    if (l.tuners) out.push({ key: 'tuners', kind: 'tuners', value: formatInt(l.tuners) });
    if (l.transducers)
      out.push({ key: 'transducers', kind: 'transducers', value: formatInt(l.transducers) });
    if (l.shell) out.push({ key: 'shell', kind: 'shell', value: formatInt(l.shell) });
    if (l.echoes) out.push({ key: 'echoes', kind: 'echoes', value: formatInt(l.echoes) });
    return out;
  });
}

/**
 * Currency quantity: whole numbers stay whole, small fractional amounts
 * (expected values) keep one decimal, large ones round.
 */
export function formatQty(n: number): string {
  if (n >= 100) return Math.round(n).toLocaleString('en-US');
  const rounded = Math.round(n * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}
