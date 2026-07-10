import {
  ChangeDetectionStrategy,
  Component,
  ViewEncapsulation,
  booleanAttribute,
  input,
} from '@angular/core';

/**
 * The system's workhorse: a translucent near-square row with an optional
 * category pip, label and right-aligned value. Anything projected inside
 * lands after the value (checkboxes, steppers, remove buttons) — or, with
 * no `label`, becomes the row's whole content.
 *
 * ```html
 * <ww-stat-row variant="main" label="Crit. DMG" value="44.0%" />
 * <ww-stat-row label="ATK" value="10.1%" class="cat-flat" />
 * <ww-stat-row variant="gold" label="Energy Regen" value="9.2%">
 *   <input type="checkbox" />
 * </ww-stat-row>
 * <ww-stat-row variant="muted"><span class="label">Unlocks at +10</span></ww-stat-row>
 * ```
 *
 * Variants — `sub` (default, alternates its tint with siblings), `main`
 * (brighter, bolder), `gold` (khaki highlight, ref 4), `muted` (empty slot).
 * `highlight` adds the gold target ring. Put a `cat-*` class on the host to
 * colour the pip by stat category.
 *
 * Skin: ./stat-row.css — ViewEncapsulation.None, since the selectors reach
 * the host, its siblings and projected content.
 */
@Component({
  selector: 'ww-stat-row',
  styleUrl: './stat-row.css',
  encapsulation: ViewEncapsulation.None,
  template: `
    @if (pip() && label()) {
      <span class="pip num" aria-hidden="true">{{ variant() === 'main' ? '❖' : '✦' }}</span>
    }
    @if (label()) {
      <span class="label">{{ label() }}</span>
    }
    @if (value() != null) {
      <span class="value num">{{ value() }}</span>
    }
    <ng-content />
  `,
  host: {
    '[attr.data-variant]': "variant() === 'sub' ? null : variant()",
    '[class.is-highlight]': 'highlight()',
  },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WwStatRow {
  readonly variant = input<'sub' | 'main' | 'gold' | 'muted'>('sub');
  readonly label = input<string>();
  readonly value = input<string | number>();
  /** Set false to drop the leading ✦ even when a label is given. */
  readonly pip = input(true, { transform: booleanAttribute });
  /** Gold target ring (e.g. the substat matches the hunted build). */
  readonly highlight = input(false, { transform: booleanAttribute });
}
