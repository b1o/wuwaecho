import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { ProbabilityResult } from '../../core/probability';
import { formatOneIn, formatPercent } from '../../core/format';

/** The big odds card: probability %, "1 in N", and optional type/value breakdown. */
@Component({
  selector: 'app-probability-readout',
  template: `
    <div class="panel panel-glow clip-panel p-5 text-center">
      <div class="num text-[0.65rem] uppercase tracking-[0.3em] text-cyan/70">Probability</div>
      <div class="num mt-2 text-4xl font-bold text-cyan-bright">{{ pct(result().probability) }}</div>
      <div class="num mt-1 text-sm text-ink-dim">≈ 1 in {{ oneIn(result().oneIn) }}</div>

      @if (showBreakdown()) {
        <div class="mt-4 grid grid-cols-2 gap-2 border-t border-edge/60 pt-3 text-left">
          <div>
            <div class="num text-[0.6rem] uppercase tracking-widest text-ink-faint">Types</div>
            <div class="num text-sm text-ink">{{ pct(result().typeProbability) }}</div>
          </div>
          <div>
            <div class="num text-[0.6rem] uppercase tracking-widest text-ink-faint">Values</div>
            <div class="num text-sm text-gold">{{ pct(result().valueProbability) }}</div>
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
