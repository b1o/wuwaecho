import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { ProbabilityResult } from '../../core/probability';
import { formatOneIn, formatPercent } from '../../core/format';

/** The big odds card: probability %, "1 in N", and optional type/value breakdown. */
@Component({
  selector: 'app-probability-readout',
  imports: [],
  templateUrl: './probability-readout.html',
  styleUrl: './probability-readout.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProbabilityReadout {
  readonly result = input.required<ProbabilityResult>();
  /** Show the Types × Values breakdown row. */
  readonly showBreakdown = input(false);

  protected readonly pct = formatPercent;
  protected readonly oneIn = formatOneIn;
}
