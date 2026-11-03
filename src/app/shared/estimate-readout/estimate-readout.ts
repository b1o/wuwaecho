import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { echoesQuantile, Estimate } from '../../core/estimate';
import { premiumTubes } from '../../data/economy.config';
import { WwCurrency, WwIntPipe, WwIntTitlePipe, WwOneInPipe, WwQtyPipe } from '../../ui';
import { CostLedgerComponent } from '../cost-ledger/cost-ledger';

/** The luck spread's quantiles: how deep into bad luck each column reaches. */
const SPREAD = [
  { q: 0.5, label: 'half of runs' },
  { q: 0.9, label: '90% of runs' },
  { q: 0.99, label: '99% of runs' },
] as const;

/**
 * Pre-run cost forecast: expected echoes ("≈ 1 in N"), the expected cost as a
 * compact {@link CostLedgerComponent}, and the luck spread (echoes and tubes
 * that cover 50/90/99% of runs — crafts are geometric, so the quantiles are
 * exact).
 */
@Component({
  selector: 'app-estimate-readout',
  host: { class: 'block' },
  imports: [CostLedgerComponent, WwCurrency, WwIntPipe, WwIntTitlePipe, WwOneInPipe, WwQtyPipe],
  template: `
    <div class="pane">
      <div class="flex items-baseline justify-between gap-3">
        <span class="pane-title">Expected cost</span>
        <span class="num text-sm">
          ≈ 1 in
          <span class="font-bold text-gold" [attr.title]="estimate().expectedEchoes | wwIntTitle">{{
            estimate().expectedEchoes | wwOneIn
          }}</span>
          echoes
        </span>
      </div>

      <div class="mt-3 border-t border-line pt-3">
        @if (reachable()) {
          <app-cost-ledger [ledger]="estimate().expectedNet" />
          <p class="num mt-2 text-[11px] text-ink-faint">
            Refunds from scrapped echoes are already subtracted.
          </p>
        } @else {
          <p class="text-[13px] text-ember">
            No echo reaches your goal this way, so there is no cost to show.
          </p>
        }
      </div>

      @if (spread(); as rows) {
        <div class="mt-3 border-t border-line pt-3">
          <div class="mb-2 flex items-baseline justify-between gap-3">
            <span class="text-[11px] font-bold tracking-wide text-ink-dim">If luck runs cold</span>
            <span class="num text-[11px] text-ink-faint">finish within</span>
          </div>
          <div class="grid grid-cols-3 gap-2">
            @for (row of rows; track row.label) {
              <div class="flex flex-col gap-0.5">
                <span class="num text-[11px] text-ink-faint">{{ row.label }}</span>
                <span class="num text-sm font-bold" [attr.title]="row.echoes | wwIntTitle"
                  >≤ {{ row.echoes | wwInt }}
                  <span class="font-normal text-ink-dim">echoes</span></span
                >
                <ww-currency
                  kind="tube"
                  [value]="'≈ ' + (row.tubes | wwQty)"
                  [exact]="row.tubes | wwIntTitle"
                  size="sm"
                />
              </div>
            }
          </div>
        </div>
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EstimateReadout {
  readonly estimate = input.required<Estimate>();

  /** False when no echo can hit the goal this way, such as with a rule that scraps every echo. */
  protected readonly reachable = computed(() => Number.isFinite(this.estimate().expectedEchoes));

  /**
   * Echoes and net Premium-tube-equivalents that cover each {@link SPREAD}
   * quantile. Tube figures scale the expected net cost per craft — a hair
   * conservative, since the one echo you keep (whose EXP isn't refunded) is
   * averaged over every attempt.
   */
  protected readonly spread = computed(() => {
    const est = this.estimate();
    if (!(est.pHit > 0) || !Number.isFinite(est.expectedEchoes)) return null;
    const tubesPerEcho = premiumTubes(est.expectedNet.tubes) / est.expectedEchoes;
    return SPREAD.map(({ q, label }) => {
      const echoes = echoesQuantile(est.pHit, q);
      return { label, echoes, tubes: echoes * tubesPerEcho };
    });
  });
}
