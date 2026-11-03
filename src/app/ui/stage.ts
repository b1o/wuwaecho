import { ChangeDetectionStrategy, Component } from '@angular/core';

/**
 * The one page layout, shared so that pages can't drift apart: the working column,
 * and the odds with their details in the space that it leaves. It declares no columns,
 * so the parts follow what a page actually renders. Leave out `stageDetail` when there
 * is nothing to show, and the odds take its space. Where the two don't fit side by
 * side, the detail drops under the odds. On phones it stacks, with the odds pinned on
 * top.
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
