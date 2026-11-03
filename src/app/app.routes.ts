import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'calculator' },
  {
    path: 'calculator',
    title: 'Wuthering Waves Echo Substat Calculator · Wuwa Echo',
    data: {
      description:
        'Odds a Wuthering Waves 5★ echo rolls your chosen substats — with min-roll thresholds, expected crafting cost, and Data Modify reroll odds. Official probabilities.',
    },
    loadComponent: () =>
      import('./features/calculator/calculator-page/calculator-page').then((m) => m.CalculatorPage),
  },
  {
    path: 'simulator',
    title: 'Wuthering Waves Echo Simulator & Crafting Costs · Wuwa Echo',
    data: {
      description:
        'Craft Wuthering Waves echoes by hand or run bulk strategies — max every echo vs tune & scrap — and compare the real cost in tubes, tuners, and transducers.',
    },
    loadComponent: () =>
      import('./features/simulator/simulator-page/simulator-page').then((m) => m.SimulatorPage),
  },
  {
    path: 'about',
    title: 'How Echo Substat Probability Works · Wuwa Echo',
    data: {
      description:
        "The combinatorics behind Wuthering Waves echo substats: the 13-type draw, tuning odds, Data Modify rerolls, and the crafting cost model — from Kuro Games' official disclosure.",
    },
    loadComponent: () => import('./features/about/about-page/about-page').then((m) => m.AboutPage),
  },
  { path: '**', redirectTo: 'calculator' },
];
