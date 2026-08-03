import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Params, Router, RouterLink } from '@angular/router';
import { StatType, ValueConstraint } from '../../../core/models';
import {
  fullEchoProbability,
  rerollHitDistribution,
  rerollProbability,
} from '../../../core/probability';
import { estimateAdaptiveReroll, estimateFullSend } from '../../../core/estimate';
import { MAX_SUBSTATS, statById } from '../../../data/substats.data';
import { transducerCost } from '../../../data/economy.config';
import { formatInt, formatPercent } from '../../../core/format';
import { GoalStore } from '../../../services/goal-store';
import { SimConfig } from '../../../services/sim-config';
import { decodeCalcLink, encodeCalcLink } from '../calculator-link';
import { SubstatPicker } from '../../../shared/substat-picker/substat-picker';
import { ProbabilityReadout } from '../../../shared/probability-readout/probability-readout';
import { EstimateReadout } from '../../../shared/estimate-readout/estimate-readout';
import { RollThresholdSelect } from '../../../shared/roll-threshold-select/roll-threshold-select';
import { WwButton, WwIconButton, WwSegmented, WwSegOption, WwStatRow } from '../../../ui';

type CalcMode = 'fresh' | 'reroll';

/** The game allows at most 4 locks — one slot must always reroll. */
const MAX_LOCKS = MAX_SUBSTATS - 1;

@Component({
  selector: 'app-calculator-page',
  imports: [
    RouterLink,
    SubstatPicker,
    ProbabilityReadout,
    EstimateReadout,
    RollThresholdSelect,
    WwButton,
    WwIconButton,
    WwSegmented,
    WwStatRow,
  ],
  templateUrl: './calculator-page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CalculatorPage {
  private readonly config = inject(SimConfig);
  private readonly goalStore = inject(GoalStore);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  protected readonly maxSubstats = MAX_SUBSTATS;
  protected readonly maxLocks = MAX_LOCKS;
  protected readonly statById = statById;
  protected readonly fmt = formatInt;
  protected readonly pct = formatPercent;

  /** Fresh craft odds, or Data-Modify (Transducer reroll) odds. */
  protected readonly mode = signal<CalcMode>('fresh');
  protected readonly modeOptions: WwSegOption<CalcMode>[] = [
    { label: 'Fresh Echo', value: 'fresh' },
    { label: 'Data Modify', value: 'reroll' },
  ];

  /** Fresh-mode selection arriving via a shared link, if any. */
  private readonly fromLink = decodeCalcLink(this.route.snapshot.queryParams);

  /**
   * The query the URL actually carries. The mirroring effect reads it so that
   * a navigation which rewrites the query behind the component's back — the
   * "Calculator" nav link while already on this page, or Back/Forward —
   * re-asserts the goal instead of leaving a bare URL on a filled-in picker.
   */
  private readonly urlParams = toSignal(this.route.queryParams, {
    initialValue: this.route.snapshot.queryParams,
  });

  /**
   * The stats the roll must land, each optionally carrying a min-value
   * threshold. Fresh mode: the whole desired set. Reroll mode: what the
   * open (unlocked) slots must become — disjoint from {@link locked}.
   */
  protected readonly chosen = signal<ValueConstraint[]>(this.fromLink.chosen.slice());
  /** Whether the value-threshold controls are shown. */
  protected readonly advanced = signal(this.fromLink.advanced);
  /** Reroll mode: the substats the echo keeps. They only shrink the pool and set the cost. */
  protected readonly locked = signal<ReadonlySet<string>>(new Set());

  /** Whether {@link copyLink} just succeeded — flips the button label briefly. */
  protected readonly copied = signal(false);
  private copiedResetTimer: ReturnType<typeof setTimeout> | undefined;

  /**
   * The share query for the current selection — the single source of truth for
   * both the address bar and {@link copyLink}. Data-Modify state stays out of
   * it: links describe a crafting goal, not an echo in progress.
   */
  private readonly shareParams = computed<Params>(() =>
    this.mode() === 'fresh'
      ? encodeCalcLink({ chosen: this.chosen(), advanced: this.advanced() })
      : {},
  );

  constructor() {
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

  protected readonly chosenIds = computed(() => new Set(this.chosen().map((c) => c.typeId)));

  /** Slots the roll actually fills: all 5 fresh, 5 − locks on a reroll. */
  protected readonly openSlots = computed(() =>
    this.mode() === 'reroll' ? MAX_SUBSTATS - this.locked().size : MAX_SUBSTATS,
  );
  protected readonly isFull = computed(() => this.chosen().length >= this.openSlots());
  protected readonly locksFull = computed(() => this.locked().size >= MAX_LOCKS);
  /** Locking after picking can leave more wants than open slots — flag it. */
  protected readonly overCommitted = computed(
    () => this.mode() === 'reroll' && this.chosen().length > this.openSlots(),
  );

  /** The effective goal: value thresholds count only while the toggle is on. */
  private readonly constraints = computed<ValueConstraint[]>(() =>
    this.advanced() ? this.chosen() : this.chosen().map((c) => ({ typeId: c.typeId })),
  );

  protected readonly result = computed(() => {
    const constraints = this.constraints();
    return this.mode() === 'reroll'
      ? rerollProbability(constraints, this.locked())
      : fullEchoProbability(constraints);
  });

  /**
   * Fresh-mode cost forecast: full send is the calculator's premise — craft
   * complete echoes until one matches. Uses the simulator's tube policy so both
   * pages quote the same numbers.
   */
  protected readonly freshEstimate = computed(() => {
    if (this.mode() !== 'fresh' || !this.chosen().length) return null;
    return estimateFullSend(this.constraints(), {
      policy: this.config.tubePolicy(),
    });
  });

  protected readonly modifyCost = computed(() => transducerCost(this.locked().size));

  /** "At least k of W wanted land" rows — the realistic incremental view. */
  protected readonly hitBreakdown = computed(() => {
    if (this.mode() !== 'reroll' || this.overCommitted()) return [];
    const wanted = this.chosen().length;
    if (wanted < 2) return []; // headline already answers W ≤ 1
    const exact = rerollHitDistribution(this.constraints(), this.locked());
    const rows: { k: number; label: string; p: number }[] = [];
    let cumulative = 0;
    for (let k = wanted; k >= 1; k--) {
      cumulative += exact[k];
      rows.unshift({
        k,
        label: k === wanted ? `All ${wanted}` : `At least ${k} of ${wanted}`,
        p: cumulative,
      });
    }
    return rows;
  });

  /**
   * Expected Transducers to land the whole goal playing optimally: reroll, lock
   * every new hit, repeat. Strictly ≤ the fixed-locks figure — securing hits as
   * they come shrinks the pool and shortens the hunt.
   */
  protected readonly expectedTransducers = computed(() => {
    if (this.overCommitted()) return Infinity;
    return estimateAdaptiveReroll(this.constraints(), this.locked());
  });

  /**
   * The compare-routes link: hand the current selection to the simulator's
   * shared goal so its comparison table prices THIS goal on arrival.
   */
  protected carryGoalToSimulator(): void {
    this.goalStore.set(this.constraints());
  }

  /**
   * Put the share link on the clipboard. It is built from the selection rather
   * than read off the address bar: the effect above writes the URL through an
   * async navigation, so the bar can still be a step behind the picker. The
   * Worker that hosts the site (worker/) serves per-goal preview cards to
   * crawlers for this same URL, so pasting it into Twitter/Discord unfurls
   * into a stats card.
   */
  protected async copyLink(): Promise<void> {
    const tree = this.router.createUrlTree([], {
      relativeTo: this.route,
      queryParams: this.shareParams(),
    });
    const href = new URL(this.router.serializeUrl(tree), window.location.origin).href;
    try {
      await navigator.clipboard.writeText(href);
    } catch {
      return; // clipboard unavailable (permissions, insecure context) — keep the label honest
    }
    this.copied.set(true);
    clearTimeout(this.copiedResetTimer);
    this.copiedResetTimer = setTimeout(() => this.copied.set(false), 1500);
  }

  /** Wanted picker: toggle a stat the roll must land (stealing it from the locks). */
  protected toggle(stat: StatType): void {
    const list = this.chosen();
    if (list.some((c) => c.typeId === stat.id)) {
      this.chosen.set(list.filter((c) => c.typeId !== stat.id));
      return;
    }
    let open = this.openSlots();
    if (this.mode() === 'reroll' && this.locked().has(stat.id)) {
      this.unlock(stat.id);
      open += 1;
    }
    if (list.length < open) this.chosen.set([...list, { typeId: stat.id }]);
  }

  /** Lock picker: toggle a substat the echo keeps (stealing it from the wants). */
  protected toggleLock(stat: StatType): void {
    if (this.locked().has(stat.id)) {
      this.unlock(stat.id);
      return;
    }
    if (this.locked().size >= MAX_LOCKS) return;
    this.chosen.set(this.chosen().filter((c) => c.typeId !== stat.id));
    this.locked.set(new Set([...this.locked(), stat.id]));
  }

  protected remove(id: string): void {
    this.chosen.set(this.chosen().filter((c) => c.typeId !== id));
  }

  protected clear(): void {
    this.chosen.set([]);
    this.locked.set(new Set());
  }

  protected setMin(id: string, min: number | null): void {
    this.chosen.set(
      this.chosen().map((c) => (c.typeId === id ? { typeId: id, min: min ?? undefined } : c)),
    );
  }

  private unlock(id: string): void {
    const next = new Set(this.locked());
    next.delete(id);
    this.locked.set(next);
  }
}
