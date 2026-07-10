import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { echoesQuantile, Estimate } from '../../core/estimate';
import { formatInt, formatOneIn } from '../../core/format';
import { SEALED_TUBES, tubesExp } from '../../data/economy.config';
import { WwCurrency } from '../../ui';
import { CostLedgerComponent, formatQty } from '../cost-ledger/cost-ledger';

const PREMIUM_EXP = SEALED_TUBES.find((t) => t.id === 'premium')!.exp;

/** The luck spread's quantiles: how deep into bad luck each column reaches. */
const SPREAD = [
  { q: 0.5, label: 'half of runs' },
  { q: 0.9, label: '90% of runs' },
  { q: 0.99, label: '99% of runs' },
] as const;

/**
 * Pre-run cost forecast: expected echoes ("≈ 1 in N"), the expected cost as a
 * compact {@link CostLedgerComponent}, the luck spread (echoes and tubes that
 * cover 50/90/99% of runs — crafts are geometric, so the quantiles are exact),
 * and a guardrail banner when the run is expected to be very long or
 * effectively endless.
 */
@Component({
  selector: 'app-estimate-readout',
  imports: [CostLedgerComponent, WwCurrency],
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
            Refunds from scrapped echoes are already subtracted.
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
                <span class="num text-sm font-bold"
                  >≤ {{ row.echoes }}
                  <span class="font-normal text-ink-dim">echoes</span></span
                >
                <ww-currency kind="tube" [value]="row.tubes" size="sm" />
              </div>
            }
          </div>
        </div>
      }

      <!-- host-provided footer, e.g. the calculator's cheaper-route hint -->
      <ng-content />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EstimateReadout {
  readonly estimate = input.required<Estimate>();

  protected readonly fmt = formatInt;
  protected readonly oneIn = formatOneIn;

  /**
   * Echoes and net Premium-tube-equivalents that cover each {@link SPREAD}
   * quantile. Tube figures scale the expected net cost per craft — a hair
   * conservative, since the one echo you keep (whose EXP isn't refunded) is
   * averaged over every attempt.
   */
  protected readonly spread = computed(() => {
    const est = this.estimate();
    if (!(est.pHit > 0) || !Number.isFinite(est.expectedEchoes)) return null;
    const net = est.expectedNet ?? est.expected;
    const tubesPerEcho = tubesExp(net.tubes) / PREMIUM_EXP / est.expectedEchoes;
    return SPREAD.map(({ q, label }) => {
      const echoes = echoesQuantile(est.pHit, q);
      return { label, echoes: formatInt(echoes), tubes: '≈ ' + formatQty(echoes * tubesPerEcho) };
    });
  });
}
