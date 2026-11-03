import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { ProbabilityResult } from '../../core/probability';
import { formatPercent, formatSecondsAsSpan } from '../../core/format';
import { WwIntTitlePipe, WwOneInPipe, WwPercentPipe } from '../../ui';

/** A plain statement that replaces the odds, like "Goal reached". */
export interface OddsVerdict {
  title: string;
  detail: string;
  /** The good outcome, drawn in gold. */
  reached: boolean;
}

/**
 * The odds as the page's centerpiece, in the space where the game shows the echo's
 * model: the probability, "1 in N", and an optional type/value breakdown. Shrinks
 * to a pinned bar on phones, so it stays visible while picking. Anything projected
 * is an action on the odds, placed after them.
 */
@Component({
  selector: 'app-probability-readout',
  imports: [WwIntTitlePipe, WwOneInPipe, WwPercentPipe],
  template: `
    @if (!verdict()) {
      <div class="odds-label">{{ label() }}</div>
    }
    @if (emptyHint(); as hint) {
      <div class="odds-sub">{{ hint }}</div>
    } @else if (verdict(); as verdict) {
      <div class="odds-verdict" [class.is-reached]="verdict.reached">{{ verdict.title }}</div>
      <div class="odds-sub">{{ verdict.detail }}</div>
    } @else {
      <div
        class="odds-big num"
        [class.is-long]="figureLength() >= 8"
        [style.--odds-chars]="figureLength()"
      >
        {{ result().probability | wwPercent }}
      </div>
      <div class="odds-sub num" [attr.title]="result().oneIn | wwIntTitle">
        @if (result().probability > 0) {
          ≈ 1 in {{ result().oneIn | wwOneIn }} {{ oneInUnit() }}
        } @else {
          Out of reach
        }
      </div>

      @if (wait(); as wait) {
        <p class="odds-note">
          If you could roll one every single second without stopping, you'd expect a hit after about
          <span class="font-bold text-gold">{{ wait }}</span
          >.
        </p>
      }

      @if (showBreakdown()) {
        <div class="odds-breakdown num">
          <span>Types {{ result().typeProbability | wwPercent }}</span>
          <span class="font-bold text-gold"
            >Values {{ result().valueProbability | wwPercent }}</span
          >
        </div>
      }
    }
    <div class="odds-actions"><ng-content /></div>
  `,
  host: { class: 'odds' },
  styleUrl: './probability-readout.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProbabilityReadout {
  readonly result = input.required<ProbabilityResult>();
  readonly label = input('Probability');
  /** What the "1 in N" counts, such as "echoes". */
  readonly oneInUnit = input('');
  /** Shown instead of a figure while there is nothing to compute. */
  readonly emptyHint = input<string | null>(null);
  /** Shown instead of a figure once odds stop being the useful answer. */
  readonly verdict = input<OddsVerdict | null>(null);
  /** Show the Types × Values breakdown row. */
  readonly showBreakdown = input(false);

  /** Rare odds print long figures, and the type scales down to keep them in the column. */
  protected readonly figureLength = computed(() => formatPercent(this.result().probability).length);

  /** One-roll-per-second wait behind the odds, once it's at least a year. */
  protected readonly wait = computed(() => {
    const oneIn = this.result().oneIn;
    return Number.isFinite(oneIn) ? formatSecondsAsSpan(oneIn) : null;
  });
}
