import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { GoalStore } from '../../services/goal-store';
import { SimConfig } from '../../services/sim-config';
import { GoalRoute, ROUTE_LABELS, RouteId, goalRoutes } from '../../core/routes';
import { formatInt, formatIntTitle, formatQty } from '../../core/format';
import { premiumTubes } from '../../data/economy.config';
import { CurrencyKind, WwCurrency } from '../../ui';

function blurbFor(route: GoalRoute): string {
  switch (route.id) {
    case 'max':
      return 'Level every echo to the end and hope. The simplest plan, but misses cost the most.';
    case 'scrap':
      return `Scrap an echo the moment a reveal misses your goal. Goes through more echoes (≈ ${formatInt(
        route.expectedDiscards,
      )} scrapped) but wastes far less on duds.`;
    case 'modify':
      return (
        'Max out a single echo, then use Data Modify to reroll its stats until they land. ' +
        'Transducers only come from a per-patch shop, so supply is limited.'
      );
  }
}

/** Names the one resource a route wins on: a "cheapest" badge hid that its other costs rise. */
function badgeFor(route: GoalRoute): string {
  if (route.premium) return route.viable ? 'PREMIUM' : '';
  if (route.fewestTubes) return '✦ FEWEST TUBES';
  return route.fewestEchoes ? 'FEWEST ECHOES' : '';
}

interface PlanCol {
  id: RouteId;
  label: string;
  /** Plain-language explanation, or why the plan can't run, shown when the name is hovered. */
  info: string;
  /** Spends Transducers: the hard-to-replace currency. */
  premium: boolean;
  badge: string;
}

interface CompCell {
  text: string;
  /** Exact figure when `text` is compacted, shown as the hover title. */
  title: string | null;
}

interface CompRow {
  kind: CurrencyKind;
  label: string;
  /** One cell per plan; null renders as "—". */
  cells: (CompCell | null)[];
}

/** A plan's figure in one row of the table, or null when it has none. */
function costCell(route: GoalRoute, value: number, approx = true): CompCell | null {
  if (!route.viable || !value) return null;
  return { text: (approx ? '≈ ' : '') + formatInt(value), title: formatIntTitle(value) };
}

function tubeCell(route: GoalRoute): CompCell | null {
  const tubes = premiumTubes(route.ledger.tubes);
  if (!route.viable || tubes <= 0) return null;
  return { text: '≈ ' + formatQty(tubes), title: formatIntTitle(tubes) };
}

/**
 * Side-by-side cost of the three ways to reach the current goal: max every echo,
 * tune & scrap, and craft-one-then-Data-Modify. It is a comparison table with
 * currencies as labeled rows and plans as equal-width columns, so figures align
 * and each icon is introduced by name. Reads the goal from {@link GoalStore}.
 */
@Component({
  selector: 'app-method-comparison',
  host: { class: 'block' },
  imports: [WwCurrency],
  templateUrl: './method-comparison.html',
  styleUrl: './method-comparison.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MethodComparison {
  private readonly goalStore = inject(GoalStore);
  private readonly config = inject(SimConfig);

  protected readonly view = computed(() => {
    if (!this.goalStore.size()) return null;
    const routes = goalRoutes(this.goalStore.goal(), {
      policy: this.config.tubePolicy(),
      mcTrials: this.config.mcTrials(),
    });

    const plans: PlanCol[] = routes.map((route) => ({
      id: route.id,
      label: ROUTE_LABELS[route.id],
      info: route.viable
        ? blurbFor(route)
        : route.id === 'modify'
          ? 'Too many goal stats to reroll for.'
          : 'This goal is effectively impossible to hit.',
      premium: route.premium,
      badge: badgeFor(route),
    }));

    const rows: CompRow[] = [
      {
        kind: 'echoes',
        label: 'Echoes crafted',
        cells: routes.map((r) => costCell(r, r.expectedEchoes, r.id !== 'modify')),
      },
      { kind: 'tube', label: 'Premium Tubes', cells: routes.map(tubeCell) },
      {
        kind: 'tuners',
        label: 'Premium Tuners',
        cells: routes.map((r) => costCell(r, r.ledger.tuners)),
      },
      {
        kind: 'shell',
        label: 'Shell Credits',
        cells: routes.map((r) => costCell(r, r.ledger.shell)),
      },
      {
        kind: 'transducers',
        label: 'Transducers',
        cells: routes.map((r) => costCell(r, r.ledger.transducers)),
      },
    ];

    return { plans, rows };
  });
}
