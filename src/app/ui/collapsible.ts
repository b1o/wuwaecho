import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  inject,
  input,
  signal,
} from '@angular/core';
import { prefersReducedMotion } from './motion';

/** `panel`: a framed pane. `section`: a page heading between hairlines, with no frame. */
export type WwCollapsibleLook = 'panel' | 'section';

/**
 * Content that folds, closed at first. The whole header is the button, edge to
 * edge, so the click target is everything that looks clickable. Both looks share
 * this one toggle; only the skin differs. Opening scrolls the page to the header,
 * so the content that opened is in view, wherever the layout around it moved.
 *
 * ```html
 * <ww-collapsible title="Costs">content</ww-collapsible>
 * <ww-collapsible look="section" title="Total cost by route">content</ww-collapsible>
 * ```
 */
@Component({
  selector: 'ww-collapsible',
  host: { '[class.is-section]': "look() === 'section'" },
  template: `
    <button type="button" class="collapsible-head" [attr.aria-expanded]="open()" (click)="toggle()">
      <span class="collapsible-title">{{ title() }}</span>
      <span class="collapsible-mark" aria-hidden="true">{{ open() ? '▴' : '▾' }}</span>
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
  readonly look = input<WwCollapsibleLook>('panel');
  protected readonly open = signal(false);

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  protected toggle(): void {
    const opening = !this.open();
    this.open.set(opening);
    if (!opening) return;
    // after the content renders, so the scroll lands on the layout it makes
    afterNextRender(
      () =>
        this.host.nativeElement.scrollIntoView({
          block: 'start',
          behavior: prefersReducedMotion() ? 'auto' : 'smooth',
        }),
      { injector: this.injector },
    );
  }
}
