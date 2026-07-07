import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'simulator' },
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
  { path: '**', redirectTo: 'simulator' },
];
