import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Params, Router } from '@angular/router';
import { goalProbability, rerollGoalProbability } from '../../../core/probability';
import { describeGoal, goalStats, toggleKept } from '../../../core/goal';
import { echoesQuantile } from '../../../core/estimate';
import { ROUTE_LABELS, RouteId, goalRoutes } from '../../../core/routes';
import { MAX_KEPT_STATS, MAX_SUBSTATS } from '../../../data/substats.data';
import { formatInt, formatPercent } from '../../../core/format';
import { GoalStore } from '../../../services/goal-store';
import { SimConfig } from '../../../services/sim-config';
import { cardImagePath, decodeCalcLink, encodeCalcLink } from '../calculator-link';
import { CostLedgerComponent } from '../../../shared/cost-ledger/cost-ledger';
import { OddsPanel } from '../../../shared/odds-panel/odds-panel';
import { ModifyDetail } from '../modify-detail/modify-detail';
import { ModifySlots } from '../modify-slots/modify-slots';
import { ShareGoal } from '../share-goal/share-goal';
import { ProbabilityReadout } from '../../../shared/probability-readout/probability-readout';
import { GoalSlots } from '../../../shared/goal-slots/goal-slots';
import { RouteList } from '../../../shared/route-list/route-list';
import { WwButton, WwMeter, WwSegmented, WwSegOption, WwStage } from '../../../ui';

type CalcMode = 'fresh' | 'reroll';

@Component({
  selector: 'app-calculator-page',
  host: { class: 'block' },
  imports: [
    ProbabilityReadout,
    GoalSlots,
    ModifyDetail,
    ModifySlots,
    OddsPanel,
    CostLedgerComponent,
    RouteList,
    ShareGoal,
    WwButton,
    WwMeter,
    WwSegmented,
    WwStage,
  ],
  templateUrl: './calculator-page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CalculatorPage {
  private readonly config = inject(SimConfig);
  protected readonly goalStore = inject(GoalStore);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  protected readonly maxSubstats = MAX_SUBSTATS;
  protected readonly maxLocks = MAX_KEPT_STATS;

  /** Fresh craft odds, or Data-Modify (Transducer reroll) odds. */
  protected readonly mode = signal<CalcMode>('fresh');
  protected readonly modeOptions: WwSegOption<CalcMode>[] = [
    { label: 'Fresh Echo', value: 'fresh' },
    { label: 'Data Modify', value: 'reroll' },
  ];

  /**
   * The query the URL actually carries. The mirroring effect reads it so that
   * a navigation which rewrites the query behind the component's back — the
   * "Calculator" nav link while already on this page, or Back/Forward —
   * re-asserts the goal instead of leaving a bare URL on a filled-in picker.
   */
  private readonly urlParams = toSignal(this.route.queryParams, {
    initialValue: this.route.snapshot.queryParams,
  });

  /** Reroll mode: the stats the echo keeps, in or out of the goal. They shrink the pool and set the cost. */
  protected readonly locked = signal<ReadonlySet<string>>(new Set());

  /**
   * The share query for the current selection — the single source of truth for
   * both the address bar and {@link shareLink}. Data-Modify state stays out of
   * it: links describe a crafting goal, not an echo in progress.
   */
  private readonly shareParams = computed<Params>(() =>
    this.mode() === 'fresh' ? encodeCalcLink(this.goalStore.goal()) : {},
  );

  /**
   * The link to share. It is built from the selection rather than read off the
   * address bar: the effect below writes the URL through an async navigation, so
   * the bar can still be a step behind the picker. The Worker that hosts the site
   * (worker/) serves per-goal preview cards to crawlers for this same URL, so
   * pasting it into Twitter/Discord unfurls into {@link shareImage}.
   */
  protected readonly shareLink = computed(() => {
    const tree = this.router.createUrlTree([], {
      relativeTo: this.route,
      queryParams: this.shareParams(),
    });
    return new URL(this.router.serializeUrl(tree), window.location.origin).href;
  });
  protected readonly shareImage = computed(() => cardImagePath(this.shareParams()));
  protected readonly shareAlt = computed(() => {
    const goal = this.goalStore.goal();
    return `Share card: ${formatPercent(goalProbability(goal).probability)} chance of ${describeGoal(goal)}`;
  });

  constructor() {
    // A shared link states its goal, so it replaces the one the player had.
    const fromLink = decodeCalcLink(this.route.snapshot.queryParams);
    if (goalStats(fromLink).length) this.goalStore.set(fromLink);

    // Mirror the fresh-mode selection into the URL so the address bar is
    // always a share link. Reading urlParams() keeps that true when someone
    // else rewrites the query: the navigation re-runs this and puts the goal
    // back. Re-navigating to an identical URL is ignored by the router, so
    // this settles rather than looping.
    effect(() => {
      this.urlParams();
      void this.router.navigate([], {
        relativeTo: this.route,
        queryParams: this.shareParams(),
        replaceUrl: true,
      });
    });
  }

  protected readonly slotsUsed = this.goalStore.size;
  protected readonly hasThresholds = computed(() =>
    goalStats(this.goalStore.goal()).some((c) => c.min !== undefined),
  );

  protected readonly result = computed(() =>
    this.mode() === 'reroll'
      ? rerollGoalProbability(this.goalStore.goal(), this.locked())
      : goalProbability(this.goalStore.goal()),
  );

  /**
   * Fresh-mode routes to the goal, priced with the simulator's tube policy so
   * both pages quote the same numbers.
   */
  protected readonly routes = computed(() => {
    if (this.mode() !== 'fresh' || !this.goalStore.size()) return [];
    return goalRoutes(this.goalStore.goal(), { policy: this.config.tubePolicy() });
  });
  protected readonly routeId = signal<RouteId>('max');
  /** The selected route, or the first that can reach the goal. */
  protected readonly selectedRoute = computed(() => {
    const viable = this.routes().filter((r) => r.viable);
    return viable.find((r) => r.id === this.routeId()) ?? viable[0] ?? null;
  });
  protected readonly routeLabel = computed(() => {
    const route = this.selectedRoute();
    return route ? ROUTE_LABELS[route.id].toLowerCase() : '';
  });

  /** Echoes that cover half and 99% of runs on a route with repeat attempts. */
  protected readonly luck = computed(() => {
    const pHit = this.selectedRoute()?.pHit;
    if (!pHit) return null;
    return {
      half: formatInt(echoesQuantile(pHit, 0.5)),
      worst: formatInt(echoesQuantile(pHit, 0.99)),
    };
  });

  /** The goal is already shared, so going to the simulator only needs the page. */
  protected openSimulator(mode: 'manual' | 'auto'): void {
    void this.router.navigate(['/simulator'], { queryParams: mode === 'auto' ? { mode } : {} });
  }

  /** The echo keeps this stat through the reroll, or no longer does. */
  protected toggleKept(id: string): void {
    this.locked.set(toggleKept(this.locked(), id, MAX_KEPT_STATS));
  }

  protected clear(): void {
    this.goalStore.clear();
    this.locked.set(new Set());
  }
}
