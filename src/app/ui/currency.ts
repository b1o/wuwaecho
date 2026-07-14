import {
  ChangeDetectionStrategy,
  Component,
  ViewEncapsulation,
  computed,
  input,
} from '@angular/core';
import { formatInt, formatIntTitle } from '../core/format';

/**
 * The currencies a crafting run can spend. `tube` is the Premium-equivalent
 * headline; `tube-<id>` are the concrete Sealed Tube tiers (breakdown rows).
 */
export type CurrencyKind =
  | 'tube'
  | 'tube-basic'
  | 'tube-medium'
  | 'tube-advanced'
  | 'tube-premium'
  | 'tuners'
  | 'transducers'
  | 'shell'
  | 'echoes';

interface CurrencyMeta {
  /** Full in-game name, surfaced as the hover title / alt text. */
  readonly label: string;
  /** Icon path under public/currencies, or null to fall back to an SVG glyph. */
  readonly icon: string | null;
  /** Recolour an icon borrowed from another tier (no dedicated art yet). */
  readonly tint?: 'medium';
}

/**
 * Icon + display name for every {@link CurrencyKind}.
 * No dedicated art yet: Medium tube (borrows Premium art, hue-shifted to the
 * in-game blue) and Echoes (inline SVG four-point star).
 */
export const CURRENCY: Readonly<Record<CurrencyKind, CurrencyMeta>> = {
  tube: { label: 'Premium Sealed Tubes (equivalent)', icon: 'currencies/premium-sealed-tube.png' },
  'tube-basic': { label: 'Basic Sealed Tube', icon: 'currencies/basic-sealed-tube.png' },
  'tube-medium': {
    label: 'Medium Sealed Tube',
    icon: 'currencies/premium-sealed-tube.png',
    tint: 'medium',
  },
  'tube-advanced': { label: 'Advanced Sealed Tube', icon: 'currencies/advanced-sealed-tube.png' },
  'tube-premium': { label: 'Premium Sealed Tube', icon: 'currencies/premium-sealed-tube.png' },
  tuners: { label: 'Premium Tuners', icon: 'currencies/premium-tuner.png' },
  transducers: { label: 'Transducers', icon: 'currencies/transducer.png' },
  shell: { label: 'Shell Credits', icon: 'currencies/shell-credit.png' },
  echoes: { label: 'Echoes', icon: null },
};

/**
 * An in-game currency shown as its icon followed by a value — the compact
 * replacement for text like "12 Premium Tubes". The full name rides along as
 * the hover title so nothing is lost. Numeric values are thousands-formatted;
 * pass a string to control formatting (e.g. a Premium-equivalent like "3.9").
 *
 * ```html
 * <ww-currency kind="tuners" [value]="50" />
 * <ww-currency kind="tube" value="3.9" size="sm" />
 * ```
 * Skin: ./currency.css — ViewEncapsulation.None, since the `.cur` class sits
 * on the host element.
 */
@Component({
  selector: 'ww-currency',
  template: `
    @if (meta().icon; as src) {
      <img
        class="cur-ic"
        [class.cur-tint-medium]="meta().tint === 'medium'"
        [src]="src"
        [alt]="meta().label"
        width="22"
        height="22"
      />
    } @else {
      <!-- four-point star — SVG so it centers exactly (font glyphs sit on a baseline) -->
      <svg class="cur-ic cur-fallback" viewBox="0 0 24 24" aria-hidden="true">
        <path
          d="M12 1.5 15 9l7.5 3-7.5 3-3 7.5L9 15 1.5 12 9 9Z"
          fill="currentColor"
        />
      </svg>
    }
    @if (display() !== null) {
      <span class="cur-val num" [attr.title]="valueTitle()">{{ display() }}</span>
    }
    <ng-content />
  `,
  host: {
    class: 'cur',
    '[attr.data-size]': "size() === 'md' ? null : size()",
    '[attr.title]': 'meta().label',
  },
  styleUrl: './currency.css',
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WwCurrency {
  readonly kind = input.required<CurrencyKind>();
  readonly value = input<string | number>();
  /** Exact figure behind a compacted `value` string, shown as its hover title. */
  readonly exact = input<string | null>(null);
  readonly size = input<'sm' | 'md'>('md');

  protected readonly meta = computed(() => CURRENCY[this.kind()]);
  protected readonly display = computed(() => {
    const v = this.value();
    if (v == null) return null;
    return typeof v === 'number' ? formatInt(v) : v;
  });
  protected readonly valueTitle = computed(() => {
    const v = this.value();
    return this.exact() ?? (typeof v === 'number' ? formatIntTitle(v) : null);
  });
}
