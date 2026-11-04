import { ChangeDetectionStrategy, Component } from '@angular/core';

/**
 * The one page layout, shared so that pages can't drift apart: the working column,
 * and the odds with their details in the space that it leaves. On desktop the odds and
 * the detail stack in a box pinned to the window's center, so they stay put while the
 * working column scrolls. A working column shorter than the window centers level with
 * the odds. Leave out `stageDetail` when there is nothing to show. On
 * phones it all stacks, with the odds on top, and the odds scroll with the page.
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
  template: `
    <div class="stage-main"><ng-content select="[stageMain]" /></div>
    <div class="stage-results">
      <div class="stage-odds"><ng-content select="[stageOdds]" /></div>
      <div class="stage-detail"><ng-content select="[stageDetail]" /></div>
    </div>
  `,
  styleUrl: './stage.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WwStage {}
