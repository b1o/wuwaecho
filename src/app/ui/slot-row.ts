import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * One slot of an echo, the game's substat row: a filled pill, the gold frame for
 * what comes next, or a faint row for the rest. Projected content (a value,
 * controls) lands after the label. Used on a `button` when the row does something.
 *
 * ```html
 * <div ww-slot-row variant="filled" icon="icons/stat/redcrit.png" label="Crit. DMG">13.8%</div>
 * <button ww-slot-row variant="next" label="Choose a stat"></button>
 * <div ww-slot-row variant="empty" label="Upgrade to +20 to Tune"></div>
 * ```
 */
@Component({
  selector: 'div[ww-slot-row], button[ww-slot-row]',
  template: `
    @if (icon(); as src) {
      <img class="slot-ic" [src]="src" alt="" width="24" height="24" />
    } @else {
      <span class="slot-plus" aria-hidden="true">{{ mark() }}</span>
    }
    <span class="slot-label">{{ label() }}</span>
    <ng-content />
  `,
  host: { '[class]': "'slot-' + variant()" },
  styleUrl: './slot-row.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WwSlotRow {
  readonly variant = input.required<'filled' | 'next' | 'empty'>();
  readonly label = input.required<string>();
  /** Stat icon path; rows without one show `mark`. */
  readonly icon = input<string>();
  /** What a row with no icon shows in the icon's place: the game's plus, or '' for a blank. */
  readonly mark = input('+');
}
