import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { goalProbability } from '../../../core/probability';
import { ProbabilityReadout } from '../../../shared/probability-readout/probability-readout';
import { WwButton } from '../../../ui';
import { encodeCalcLink } from '../../calculator/calculator-link';
import { GUIDE_ROUTE_KEY, guideBySlug } from '../guide-list';
import { guideBody } from '../guide-content';
import { GuideLinks } from '../guide-links/guide-links';

/**
 * One guide: the question, the answer with its odds, then short sections of facts and
 * tables. Each guide has its own route (app.routes.ts), and the route data names the guide.
 */
@Component({
  selector: 'app-guide-page',
  host: { class: 'block' },
  imports: [RouterLink, ProbabilityReadout, WwButton, GuideLinks],
  templateUrl: './guide-page.html',
  styleUrl: './guide-page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GuidePage {
  private readonly slug: string = inject(ActivatedRoute).snapshot.data[GUIDE_ROUTE_KEY];

  // The routes come from GUIDES, so a route always names a guide that exists.
  protected readonly entry = guideBySlug(this.slug)!;
  protected readonly body = guideBody(this.slug)!;
  protected readonly odds = goalProbability(this.entry.goal);
  protected readonly calculatorParams = encodeCalcLink(this.entry.goal);
}
