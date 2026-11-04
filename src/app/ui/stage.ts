import { ChangeDetectionStrategy, Component, ElementRef, signal, viewChild } from '@angular/core';

/**
 * The one page layout, shared so that pages can't drift apart: the working column,
 * and the odds with their details in the space that it leaves. On desktop the odds and
 * the detail stack in a box pinned to the window's center, so they stay put while the
 * working column scrolls. A working column shorter than the window centers level with
 * the odds. Leave out `stageDetail` when there is nothing to show. On
 * phones it all stacks, with the odds on top, and the odds scroll with the page.
 *
 * Centering moves the whole column when its height changes, so the first press or key
 * in the stage holds the column's top where it is: content that the player opens grows
 * downward, and the control they used stays under the pointer. A window resize releases
 * the hold, and the column centers again for the new size.
 *
 * ```html
 * <ww-stage>
 *   <div stageMain>the echo and its controls</div>
 *   <app-probability-readout stageOdds />
 *   <div stageDetail>routes, costs, results</div>
 * </ww-stage>
 * ```
 */
@Component({
  selector: 'ww-stage',
  host: {
    '(pointerdown)': 'hold()',
    '(keydown)': 'hold()',
    '(window:resize)': 'release()',
  },
  template: `
    <div
      #main
      class="stage-main"
      [class.is-held]="heldTop() !== null"
      [style.padding-top.px]="heldTop()"
    >
      <ng-content select="[stageMain]" />
    </div>
    <div class="stage-results">
      <div class="stage-odds"><ng-content select="[stageOdds]" /></div>
      <div class="stage-detail"><ng-content select="[stageDetail]" /></div>
    </div>
  `,
  styleUrl: './stage.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WwStage {
  private readonly main = viewChild.required<ElementRef<HTMLElement>>('main');

  /** The column's top gap while held, in the page's pixels; null while CSS centers it. */
  protected readonly heldTop = signal<number | null>(null);

  /** One read per hold: a held column ignores further input until a resize. */
  protected hold(): void {
    if (this.heldTop() !== null) return;
    const box = this.main().nativeElement;
    const content = box.firstElementChild as HTMLElement | null;
    if (!content) return;
    // the centered gap, from sizes in the column's own pixels: zoom does not touch them
    this.heldTop.set(Math.max(0, (box.clientHeight - content.offsetHeight) / 2));
  }

  protected release(): void {
    this.heldTop.set(null);
  }
}
