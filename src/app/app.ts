import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { WwRail } from './ui';

@Component({
  selector: 'app-root',
  host: { class: 'block' },
  imports: [RouterOutlet, RouterLink, WwRail],
  templateUrl: './app.html',
  styleUrl: './app.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App {
  private readonly router = inject(Router);

  /** The menu. A tab also owns the pages under each path in `owns`, such as the guides. */
  protected readonly tabs = [
    { path: '/calculator', label: 'Calculator', title: 'Echo Calculator', icon: 'echo', owns: [] },
    {
      path: '/simulator',
      label: 'Simulator',
      title: 'Echo Simulator',
      icon: 'simulator',
      owns: [],
    },
    {
      path: '/about',
      label: 'About',
      title: 'How the Math Works',
      icon: 'about',
      owns: ['/guides/'],
    },
  ];

  private readonly url = toSignal(
    this.router.events.pipe(
      filter((e) => e instanceof NavigationEnd),
      map((e) => e.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );

  /**
   * The current page's tab, which titles the top bar like the game's screen name. It is
   * the one source of the active tab: the rail marker and the gold label both follow it.
   */
  protected readonly section = computed(() => {
    const url = this.url();
    const owns = (t: { path: string; owns: readonly string[] }) =>
      url.startsWith(t.path) || t.owns.some((path) => url.startsWith(path));
    return this.tabs.find(owns) ?? this.tabs[0];
  });
  protected readonly activeIndex = computed(() => this.tabs.indexOf(this.section()));
}
