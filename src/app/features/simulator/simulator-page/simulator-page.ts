import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { CostLedger } from '../../../core/cost';
import { estimateMaxOut } from '../../../core/estimate';
import { formatInt, formatQty } from '../../../core/format';
import { toggleKept } from '../../../core/goal';
import { goalReachProbability } from '../../../core/probability';
import {
  DISCARD_TUNER_REFUND,
  discardExpRefund,
  expInPremiumTubes,
} from '../../../data/economy.config';
import { MAX_KEPT_STATS } from '../../../data/substats.data';
import { EchoStore } from '../../../services/echo-store';
import { GoalStore } from '../../../services/goal-store';
import { SimConfig } from '../../../services/sim-config';
import { CostLedgerComponent } from '../../../shared/cost-ledger/cost-ledger';
import { EstimateReadout } from '../../../shared/estimate-readout/estimate-readout';
import { GoalDialog } from '../../../shared/goal-dialog/goal-dialog';
import { OddsPanel } from '../../../shared/odds-panel/odds-panel';
import { ProbabilityReadout } from '../../../shared/probability-readout/probability-readout';
import { WwButton, WwCollapsible, WwSegmented, WwSegOption, WwStage } from '../../../ui';
import { EchoCard } from '../echo-card/echo-card';
import { RerollPanel } from '../reroll-panel/reroll-panel';
import { RunConsole } from '../run-console/run-console';
import { SimConfigPanel } from '../sim-config-panel/sim-config-panel';
import { TuneControls } from '../tune-controls/tune-controls';
import { XpFeeder } from '../xp-feeder/xp-feeder';
import { echoVerdict } from './echo-verdict';

type SimMode = 'manual' | 'auto';

@Component({
  selector: 'app-simulator-page',
  host: { class: 'block' },
  imports: [
    EchoCard,
    XpFeeder,
    RerollPanel,
    EstimateReadout,
    ProbabilityReadout,
    GoalDialog,
    OddsPanel,
    CostLedgerComponent,
    RunConsole,
    SimConfigPanel,
    TuneControls,
    WwButton,
    WwSegmented,
    WwStage,
    WwCollapsible,
  ],
  templateUrl: './simulator-page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SimulatorPage {
  protected readonly store = inject(EchoStore);
  protected readonly goalStore = inject(GoalStore);
  private readonly config = inject(SimConfig);

  private readonly queryParams = inject(ActivatedRoute).snapshot.queryParamMap;

  /** Dev-only SimConfig panel, gated once on the `?dev` query flag. */
  protected readonly showDevPanel = this.queryParams.has('dev');

  /** Manual single-echo crafting vs. bulk automation. `?mode=auto` opens the automation
   *  view: the calculator's "Run this goal in bulk". */
  protected readonly mode = signal<SimMode>(
    this.queryParams.get('mode') === 'auto' ? 'auto' : 'manual',
  );
  protected readonly modeOptions: WwSegOption<SimMode>[] = [
    { label: 'Manual', value: 'manual' },
    { label: 'Automation', value: 'auto' },
  ];

  /** Data Modify's lock choice; may reference stats no longer on the echo. */
  private readonly keptIds = signal<ReadonlySet<string>>(new Set());
  /** The locks that still apply: a reroll or an undo can take a stat off the echo. */
  protected readonly kept = computed<ReadonlySet<string>>(() => {
    const present = new Set(this.store.echo().substats.map((s) => s.typeId));
    return new Set([...this.keptIds()].filter((id) => present.has(id)));
  });
  protected readonly maxKept = MAX_KEPT_STATS;

  protected toggleKept(id: string): void {
    this.keptIds.set(toggleKept(this.kept(), id, MAX_KEPT_STATS));
  }

  /**
   * Live max-every-echo cost forecast for the current goal: null until a stat is set, and
   * on a finished echo, because it prices crafting a new echo from scratch.
   */
  protected readonly estimate = computed(() =>
    this.goalStore.size() && !this.store.isComplete()
      ? estimateMaxOut(this.goalStore.goal(), {
          policy: this.config.tubePolicy(),
        })
      : null,
  );

  /** Everything consumed this session, as a ledger for the icon strip. */
  protected readonly sessionCost = computed<CostLedger>(() => ({
    echoes: 0,
    tubes: this.store.tubesSpent(),
    tuners: this.store.tunersSpent(),
    transducers: this.store.transducersSpent(),
    shell: this.store.shellSpent(),
  }));
  /** Whether anything at all has been spent this session. */
  protected readonly hasSpent = computed(() => {
    const l = this.sessionCost();
    return !!(l.tuners || l.transducers || l.shell || Object.values(l.tubes).some(Boolean));
  });

  /** Chance this echo still reaches the goal, given what it has revealed so far. */
  protected readonly reach = computed(() =>
    goalReachProbability(this.goalStore.goal(), this.store.echo().substats),
  );

  protected readonly verdict = computed(() =>
    echoVerdict({
      goal: this.goalStore.goal(),
      substats: this.store.echo().substats,
      isComplete: this.store.isComplete(),
      reachProbability: this.reach().probability,
    }),
  );

  /** What scrapping the current echo returns; null until it has absorbed something. */
  protected readonly scrapRefund = computed(() => {
    const xp = this.store.echo().xp;
    if (!xp) return null;
    return {
      tubes: formatQty(expInPremiumTubes(discardExpRefund(xp))),
      tuners: formatInt(this.store.tunersSpent() * DISCARD_TUNER_REFUND),
    };
  });
}
