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
import { WwButton } from '../../ui';

/**
 * Details on demand: a button that opens its projected content over the odds, so the
 * odds keep the page until the player asks. Project this into
 * `<app-probability-readout>`, which is the box the panel covers.
 */
@Component({
  selector: 'app-odds-panel',
  imports: [WwButton],
  template: `
    <button
      ww-button
      variant="ghost"
      size="sm"
      class="odds-panel-open"
      [attr.aria-expanded]="open()"
      (click)="show()"
    >
      {{ label() }}
    </button>
    @if (open()) {
      <section class="odds-panel" [attr.aria-label]="title()">
        <div class="odds-panel-head">
          <span>{{ title() }}</span>
          <button
            type="button"
            class="icon-button odds-panel-close"
            [attr.aria-label]="'Close ' + label().toLowerCase()"
            (click)="hide()"
          >
            ✕
          </button>
        </div>
        <ng-content />
      </section>
    }
  `,
  styleUrl: './odds-panel.css',
  host: {
    '(document:pointerdown)': 'closeOnOutsidePress($event)',
    '(keydown.escape)': 'hide()',
  },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OddsPanel {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  /** The button text. */
  readonly label = input.required<string>();
  /** The heading inside the panel. */
  readonly title = input.required<string>();

  protected readonly open = signal(false);

  protected show(): void {
    this.open.set(true);
    afterNextRender(() => this.element('.odds-panel-close')?.focus(), { injector: this.injector });
  }

  protected hide(): void {
    if (!this.open()) return;
    this.open.set(false);
    afterNextRender(() => this.element('.odds-panel-open')?.focus(), { injector: this.injector });
  }

  protected closeOnOutsidePress(event: Event): void {
    if (this.host.nativeElement.contains(event.target as Node)) return;
    this.open.set(false); // the press already put focus where the player wants it
  }

  private element(selector: string): HTMLElement | null {
    return this.host.nativeElement.querySelector<HTMLElement>(selector);
  }
}
