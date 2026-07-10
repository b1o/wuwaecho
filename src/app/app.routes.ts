import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'calculator' },
  {
    path: 'calculator',
    title: 'Calculator · Echo Terminal',
    loadComponent: () =>
      import('./features/calculator/calculator-page/calculator-page').then((m) => m.CalculatorPage),
  },
  {
    path: 'simulator',
    title: 'Simulator · Echo Terminal',
    loadComponent: () =>
      import('./features/simulator/simulator-page/simulator-page').then((m) => m.SimulatorPage),
  },
  {
    path: 'about',
    title: 'About · Echo Terminal',
    loadComponent: () => import('./features/about/about-page/about-page').then((m) => m.AboutPage),
  },
  { path: '**', redirectTo: 'calculator' },
];
