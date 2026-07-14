import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { ProbabilityResult } from '../../core/probability';
import { formatSecondsAsSpan } from '../../core/format';
import { WwIntTitlePipe, WwOneInPipe, WwPercentPipe } from '../../ui';

/** The big odds card: probability %, "1 in N", and optional type/value breakdown. */
@Component({
  selector: 'app-probability-readout',
  imports: [WwIntTitlePipe, WwOneInPipe, WwPercentPipe],
  template: `
    <div class="pane p-4 text-center sm:p-5">
      <div class="pane-title">Probability</div>
      <div class="num mt-1 text-[28px] font-black leading-none sm:text-[34px]">
        {{ result().probability | wwPercent }}
      </div>
      <div class="num mt-2 text-sm text-ink-dim" [attr.title]="result().oneIn | wwIntTitle">
        ≈ 1 in {{ result().oneIn | wwOneIn }}
      </div>

      @if (wait(); as wait) {
        <p class="mx-auto mb-0 mt-2.5 max-w-70 text-xs italic leading-relaxed text-ink-faint">
          If you could roll one every single second without stopping, you'd expect a hit after
          about <span class="font-bold text-gold">{{ wait }}</span
          >.
        </p>
      }

      <ng-content />

      @if (showBreakdown()) {
        <div class="mt-4 grid grid-cols-2 gap-2 border-t border-line pt-3">
          <div class="text-left">
            <div class="text-[11px] text-ink-faint">Types</div>
            <div class="num text-sm font-bold">{{ result().typeProbability | wwPercent }}</div>
          </div>
          <div class="text-right">
            <div class="text-[11px] text-ink-faint">Values</div>
            <div class="num text-sm font-bold text-gold">
              {{ result().valueProbability | wwPercent }}
            </div>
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

  /** One-roll-per-second wait behind the odds, once it's at least a year. */
  protected readonly wait = computed(() => formatSecondsAsSpan(this.result().oneIn));
}
