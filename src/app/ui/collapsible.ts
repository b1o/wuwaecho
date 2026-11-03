import { ChangeDetectionStrategy, Component, input, signal } from '@angular/core';

/**
 * A pane that folds. The whole header is the button, edge to edge, so the click
 * target is everything that looks clickable.
 *
 * ```html
 * <ww-collapsible title="Feed XP manually">content</ww-collapsible>
 * ```
 */
@Component({
  selector: 'ww-collapsible',
  template: `
    <button
      type="button"
      class="collapsible-head"
      [attr.aria-expanded]="open()"
      (click)="open.set(!open())"
    >
      <span class="pane-title">{{ title() }}</span>
      <span class="text-ink-dim" aria-hidden="true">{{ open() ? '▴' : '▾' }}</span>
    </button>
    @if (open()) {
      <div class="collapsible-body"><ng-content /></div>
    }
  `,
  styleUrl: './collapsible.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WwCollapsible {
  readonly title = input.required<string>();
  protected readonly open = signal(false);
}
