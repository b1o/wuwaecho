import { ChangeDetectionStrategy, Component } from '@angular/core';
import { DatePipe } from '@angular/common';
import { BUILD_INFO } from '../../../../build-info';
import { RollTable } from '../roll-table/roll-table';

/** Static explainer for the probability + cost math behind the tools. */
@Component({
  selector: 'app-about-page',
  host: { class: 'block' },
  imports: [DatePipe, RollTable],
  templateUrl: './about-page.html',
  styleUrl: './about-page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AboutPage {
  /** CI-stamped build date + commit; empty fields on a local dev build. */
  protected readonly build = BUILD_INFO;
}
