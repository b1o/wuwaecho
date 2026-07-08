import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { ProbabilityResult } from '../../core/probability';
import { formatOneIn, formatPercent } from '../../core/format';

/** The big odds card: probability %, "1 in N", and optional type/value breakdown. */
@Component({
  selector: 'app-probability-readout',
  template: `
    <div class="pane p-4 text-center sm:p-5">
      <div class="pane-title">Probability</div>
      <div class="num mt-1 text-[28px] font-black leading-none sm:text-[34px]">
        {{ pct(result().probability) }}
      </div>
      <div class="num mt-2 text-sm text-ink-dim">≈ 1 in {{ oneIn(result().oneIn) }}</div>

      <ng-content />

      @if (showBreakdown()) {
        <div class="mt-4 grid grid-cols-2 gap-2 border-t border-line pt-3">
          <div class="text-left">
            <div class="text-[11px] text-ink-faint">Types</div>
            <div class="num text-sm font-bold">{{ pct(result().typeProbability) }}</div>
          </div>
          <div class="text-right">
            <div class="text-[11px] text-ink-faint">Values</div>
            <div class="num text-sm font-bold text-gold">{{ pct(result().valueProbability) }}</div>
          </div>
        </div>
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProbabilityReadout {
  readonly result = input.required<ProbabilityResult>();
  /** Show the Types × Values breakdown row. */
  readonly showBreakdown = input(false);

  protected readonly pct = formatPercent;
  protected readonly oneIn = formatOneIn;
}
