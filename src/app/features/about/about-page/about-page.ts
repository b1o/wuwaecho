import { ChangeDetectionStrategy, Component } from '@angular/core';

/** Static explainer for the probability + cost math behind the tools. */
@Component({
  selector: 'app-about-page',
  templateUrl: './about-page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AboutPage {}
