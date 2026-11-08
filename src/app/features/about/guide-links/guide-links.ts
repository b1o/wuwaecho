import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { GUIDES, guidePath } from '../guide-list';

/** The guide questions as a list of links. A guide page leaves itself out with `exclude`. */
@Component({
  selector: 'app-guide-links',
  imports: [RouterLink],
  template: `
    <ul class="guide-links">
      @for (guide of guides(); track guide.slug) {
        <li>
          <a [routerLink]="guide.path">{{ guide.question }}</a>
        </li>
      }
    </ul>
  `,
  styleUrl: './guide-links.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GuideLinks {
  /** The slug of a guide to leave out. */
  readonly exclude = input<string | null>(null);

  protected readonly guides = computed(() =>
    GUIDES.filter((g) => g.slug !== this.exclude()).map((g) => ({
      slug: g.slug,
      question: g.question,
      path: guidePath(g.slug),
    })),
  );
}
