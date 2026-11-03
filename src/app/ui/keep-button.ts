import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

/**
 * The lock on a stat row: marks a stat to keep through a Data Modify.
 *
 * ```html
 * <ww-keep-button label="Crit. Rate" [kept]="kept" (toggled)="…" />
 * ```
 */
@Component({
  selector: 'ww-keep-button',
  template: `
    <button
      type="button"
      class="icon-button slot-keep"
      [class.is-on]="kept()"
      [attr.aria-pressed]="kept()"
      [attr.aria-label]="'Keep ' + label()"
      title="Keep this stat through the Modify"
      [disabled]="disabled()"
      (click)="toggled.emit()"
    >
      <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true">
        <path fill="currentColor" d="M4 7V5a4 4 0 1 1 8 0v2h1v8H3V7Zm2 0h4V5a2 2 0 1 0-4 0Z" />
      </svg>
    </button>
  `,
  styleUrl: './keep-button.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WwKeepButton {
  /** The stat's name, for the accessible label. */
  readonly label = input.required<string>();
  readonly kept = input(false);
  readonly disabled = input(false);
  readonly toggled = output<void>();
}
