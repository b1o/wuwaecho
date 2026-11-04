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

/** Which of the readout's three faces is on show. */
export type OddsFace = 'odds' | 'hint' | 'verdict';

/** Whether the page has a type/value row, and whether it shows now. */
export type OddsBreakdown = 'off' | 'blank' | 'on';

/**
 * The odds as the page's centerpiece, in the space where the game shows the echo's
 * model: the probability, "1 in N", and an optional type/value breakdown. Phones
 * get the same centered stack in smaller type. Anything projected is an action on
 * the odds, placed after them.
 *
 * The readout keeps one height whatever it shows, so nothing around it moves when a goal
 * starts, gains a threshold, or turns into a verdict. Its three faces share one grid cell,
 * which takes the height of the tallest, and only the face on show is visible. The odds
 * face holds its rows even while they are empty: the note (on desktop) and the breakdown
 * (on a page that has one) keep their space, and the figure's row keeps one height for any
 * length of figure.
 */
@Component({
  selector: 'app-probability-readout',
  imports: [WwIntTitlePipe, WwOneInPipe, WwPercentPipe],
  template: `
    <div class="odds-faces">
      <div class="odds-face" [class.is-shown]="face() === 'odds'">
        <div class="odds-label">{{ label() }}</div>
        <div class="odds-big num" [style.--odds-chars]="figureLength()">
          {{ result().probability | wwPercent }}
        </div>
        <div class="odds-sub num" [attr.title]="result().oneIn | wwIntTitle">
          @if (result().probability > 0) {
            ≈ 1 in {{ result().oneIn | wwOneIn }} {{ oneInUnit() }}
          } @else {
            Out of reach
          }
        </div>
        <p class="odds-note" [class.is-blank]="!wait()">
          @if (wait(); as wait) {
            If you could roll one every single second without stopping, you'd expect a hit after
            about <span class="font-bold text-gold">{{ wait }}</span
            >.
          }
        </p>
        @if (breakdown() !== 'off') {
          <div class="odds-breakdown num" [class.is-blank]="breakdown() === 'blank'">
            <span>Types {{ result().typeProbability | wwPercent }}</span>
            <span class="font-bold text-gold"
              >Values {{ result().valueProbability | wwPercent }}</span
            >
          </div>
        }
      </div>

      <div class="odds-face" [class.is-shown]="face() === 'hint'">
        <div class="odds-label">{{ label() }}</div>
        <div class="odds-sub">{{ emptyHint() }}</div>
      </div>

      <div class="odds-face" [class.is-shown]="face() === 'verdict'">
        <div class="odds-verdict" [class.is-reached]="verdict()?.reached">
          {{ verdict()?.title }}
        </div>
        <div class="odds-sub">{{ verdict()?.detail }}</div>
      </div>
    </div>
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
  /**
   * The type/value row under the odds: `off` for a page that never has one, `blank` to keep
   * its space while it has nothing to add, and `on` to show it.
   */
  readonly breakdown = input<OddsBreakdown>('off');

  /** A hint wins over a verdict: with nothing to compute, there is nothing to judge. */
  protected readonly face = computed<OddsFace>(() => {
    if (this.emptyHint()) return 'hint';
    return this.verdict() ? 'verdict' : 'odds';
  });

  /** Rare odds print long figures, and the type scales down to keep them in the column. */
  protected readonly figureLength = computed(() => formatPercent(this.result().probability).length);

  /** One-roll-per-second wait behind the odds, once it's at least a year. */
  protected readonly wait = computed(() => {
    const oneIn = this.result().oneIn;
    return Number.isFinite(oneIn) ? formatSecondsAsSpan(oneIn) : null;
  });
}
