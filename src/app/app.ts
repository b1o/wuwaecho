import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  templateUrl: './app.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App {
  protected readonly tabs = [
    { path: '/simulator', label: 'Simulator' },
    { path: '/calculator', label: 'Calculator' },
    { path: '/about', label: 'About' },
  ];
}
