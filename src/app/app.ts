import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { WwRail } from './ui';

@Component({
  selector: 'app-root',
  host: { class: 'block' },
  imports: [RouterOutlet, RouterLink, RouterLinkActive, WwRail],
  templateUrl: './app.html',
  styleUrl: './app.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App {
  private readonly router = inject(Router);

  protected readonly tabs = [
    { path: '/calculator', label: 'Calculator', title: 'Echo Calculator', icon: 'echo' },
    { path: '/simulator', label: 'Simulator', title: 'Echo Simulator', icon: 'simulator' },
    { path: '/about', label: 'About', title: 'How the Math Works', icon: 'about' },
  ];

  private readonly url = toSignal(
    this.router.events.pipe(
      filter((e) => e instanceof NavigationEnd),
      map((e) => e.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );

  /** The current page's tab, which titles the top bar like the game's screen name. */
  protected readonly section = computed(
    () => this.tabs.find((t) => this.url().startsWith(t.path)) ?? this.tabs[0],
  );
  protected readonly activeIndex = computed(() => this.tabs.indexOf(this.section()));
}
