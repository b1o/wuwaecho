import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { CostLedger } from '../../core/cost';
import { formatInt, formatIntTitle, formatQty } from '../../core/format';
import { premiumTubes } from '../../data/economy.config';
import { CURRENCY, CurrencyKind, WwCurrency } from '../../ui';

/** The tile's short name, where the full name would not fit. */
const TILE_NAME: Partial<Record<CurrencyKind, string>> = {
  tube: 'Tubes',
  tuners: 'Tuners',
  shell: 'Shell',
};

/**
 * A {@link CostLedger}, with only its non-zero lines. Tube tiers fold into one
 * Premium-equivalent figure.
 *
 * - `strip` (the default): a row of currency icons. `compact` shrinks them for use next to a label.
 * - `tiles`: the game's square material slots, with icon, amount, and name.
 */
@Component({
  selector: 'app-cost-ledger',
  imports: [WwCurrency],
  template: `
    @if (layout() === 'tiles') {
      <ul class="cost-tiles" [style.--tile-count]="items().length">
        @for (item of items(); track item.kind) {
          <li class="cost-tile" [attr.title]="item.exact ?? fullName(item.kind)">
            <img [src]="icon(item.kind)" alt="" width="44" height="44" />
            <b class="num">{{ text(item.value) }}</b>
            <small>{{ tileName(item.kind) }}</small>
          </li>
        }
      </ul>
    } @else if (items().length) {
      <ul class="flex flex-wrap items-center gap-x-3.5 gap-y-2">
        @for (item of items(); track item.kind) {
          <li class="flex items-center justify-center">
            <ww-currency
              [kind]="item.kind"
              [value]="item.value"
              [exact]="item.exact"
              [size]="compact() ? 'sm' : 'md'"
            />
          </li>
        }
      </ul>
    } @else {
      <p class="num py-1 text-xs text-ink-faint">Nothing spent</p>
    }
  `,
  styleUrl: './cost-ledger.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CostLedgerComponent {
  readonly ledger = input.required<CostLedger>();
  readonly layout = input<'strip' | 'tiles'>('strip');
  readonly compact = input(false);

  protected readonly items = computed(() => {
    const { tubes, tuners, transducers, shell, echoes } = this.ledger();
    const items: { kind: CurrencyKind; value: string | number; exact: string | null }[] = [];
    const tubeCount = premiumTubes(tubes);
    if (tubeCount > 0) {
      items.push({ kind: 'tube', value: formatQty(tubeCount), exact: formatIntTitle(tubeCount) });
    }
    if (tuners) items.push({ kind: 'tuners', value: tuners, exact: null });
    if (transducers) items.push({ kind: 'transducers', value: transducers, exact: null });
    if (shell) items.push({ kind: 'shell', value: shell, exact: null });
    if (echoes) items.push({ kind: 'echoes', value: echoes, exact: null });
    return items;
  });

  protected readonly icon = (kind: CurrencyKind) => CURRENCY[kind].icon;
  protected readonly fullName = (kind: CurrencyKind) => CURRENCY[kind].label;
  protected readonly tileName = (kind: CurrencyKind) => TILE_NAME[kind] ?? CURRENCY[kind].label;
  protected readonly text = (value: string | number) =>
    typeof value === 'number' ? formatInt(value) : value;
}
