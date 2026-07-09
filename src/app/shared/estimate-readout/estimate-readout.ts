import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Estimate } from '../../core/estimate';
import { formatInt, formatOneIn } from '../../core/format';
import { CostLedgerComponent } from '../cost-ledger/cost-ledger';

/**
 * Pre-run cost forecast: expected echoes ("≈ 1 in N"), the expected cost as a
 * compact {@link CostLedgerComponent}, and a guardrail banner when the run is
 * expected to be very long or effectively endless.
 */
@Component({
  selector: 'app-estimate-readout',
  imports: [CostLedgerComponent],
  template: `
    <div class="pane">
      <div class="flex items-baseline justify-between gap-3">
        <span class="pane-title">Expected cost</span>
        <span class="num text-sm">
          ≈ 1 in <span class="font-bold text-gold">{{ oneIn(estimate().expectedEchoes) }}</span>
          echoes
        </span>
      </div>

      @if (estimate().warning !== 'none') {
        <div class="banner-warn mt-3">
          @if (estimate().warning === 'extreme') {
            <span
              >This goal is effectively unreachable — about
              {{ fmt(estimate().expectedEchoes) }} echoes. Any run will hit the cap.</span
            >
          } @else {
            <span
              >Low odds: ~{{ fmt(estimate().expectedEchoes) }} echoes expected. This may run for a
              very long time.</span
            >
          }
        </div>
      }

      <div class="mt-3 border-t border-line pt-3">
        <app-cost-ledger [ledger]="estimate().expectedNet ?? estimate().expected" />
        @if (estimate().expectedNet) {
          <p class="num mb-0 mt-2 text-[11px] text-ink-faint">
            Net of discard refunds — 75% of EXP and 30% of Tuners come back from scrapped echoes.
          </p>
        }
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EstimateReadout {
  readonly estimate = input.required<Estimate>();

  protected readonly fmt = formatInt;
  protected readonly oneIn = formatOneIn;
}
