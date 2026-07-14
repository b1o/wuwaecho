import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { CostLedger } from '../../core/cost';
import { formatIntTitle, formatQty } from '../../core/format';
import { SEALED_TUBES, tubesExp } from '../../data/economy.config';
import { CurrencyKind, WwCurrency } from '../../ui';

const PREMIUM_EXP = SEALED_TUBES.find((t) => t.id === 'premium')!.exp;

interface CurrencyItem {
  key: string;
  kind: CurrencyKind;
  value: string | number;
  /** Exact figure when `value` is a pre-compacted string. */
  exact?: string | null;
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
      <ul class="m-0 flex list-none flex-wrap items-center gap-x-3.5 gap-y-2 p-0">
        @for (item of items(); track item.key) {
          <li class="flex items-center justify-center">
            <ww-currency
              [kind]="item.kind"
              [value]="item.value"
              [exact]="item.exact ?? null"
              [size]="compact() ? 'sm' : 'md'"
            />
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
    if (tubeExp > 0) {
      const prem = tubeExp / PREMIUM_EXP;
      out.push({ key: 'tube', kind: 'tube', value: formatQty(prem), exact: formatIntTitle(prem) });
    }
    if (l.tuners) out.push({ key: 'tuners', kind: 'tuners', value: l.tuners });
    if (l.transducers)
      out.push({ key: 'transducers', kind: 'transducers', value: l.transducers });
    if (l.shell) out.push({ key: 'shell', kind: 'shell', value: l.shell });
    if (l.echoes) out.push({ key: 'echoes', kind: 'echoes', value: l.echoes });
    return out;
  });
}
