import { ChangeDetectionStrategy, Component, computed, inject, model, signal } from '@angular/core';
import { EchoStore } from '../../../services/echo-store';
import { GoalStore } from '../../../services/goal-store';
import { SimConfig } from '../../../services/sim-config';
import { StatType } from '../../../core/models';
import { formatInt, formatPercent } from '../../../core/format';
import { nextSubstatProbability } from '../../../core/probability';
import { estimateFullSend } from '../../../core/estimate';
import { xpForLevel } from '../../../core/echo-engine';
import { TUNE_TUNER_COST, tubeCounts, tubesForXp } from '../../../data/economy.config';
import { CostLedger } from '../../../core/cost';
import { CostLedgerComponent } from '../../../shared/cost-ledger/cost-ledger';
import { EchoCard } from '../echo-card/echo-card';
import { XpFeeder } from '../xp-feeder/xp-feeder';
import { RerollPanel } from '../reroll-panel/reroll-panel';
import { ActivatedRoute } from '@angular/router';
import { GoalPicker, MinChange } from '../../../shared/goal-picker/goal-picker';
import { EstimateReadout } from '../../../shared/estimate-readout/estimate-readout';
import { RunConsole } from '../run-console/run-console';
import { SimConfigPanel } from '../sim-config-panel/sim-config-panel';
import { CurrencyKind, WwButton, WwCurrency, WwSegmented, WwSegOption } from '../../../ui';

type SimMode = 'manual' | 'auto';

@Component({
  selector: 'app-simulator-page',
  imports: [
    EchoCard,
    XpFeeder,
    RerollPanel,
    GoalPicker,
    EstimateReadout,
    RunConsole,
    SimConfigPanel,
    CostLedgerComponent,
    WwButton,
    WwCurrency,
    WwSegmented,
  ],
  templateUrl: './simulator-page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SimulatorPage {
  protected readonly store = inject(EchoStore);
  protected readonly goalStore = inject(GoalStore);
  protected readonly config = inject(SimConfig);
  protected readonly fmt = formatInt;
  protected readonly pct = formatPercent;
  protected readonly tunerCost = TUNE_TUNER_COST;

  private readonly queryParams = inject(ActivatedRoute).snapshot.queryParamMap;

  /** Dev-only SimConfig panel, gated once on the `?dev` query flag. */
  protected readonly showDevPanel = this.queryParams.has('dev');

  /** Manual single-echo crafting vs. bulk automation. `?mode=auto` deep-links
   *  straight to the automation view (the calculator's compare-routes hint). */
  protected readonly mode = signal<SimMode>(
    this.queryParams.get('mode') === 'auto' ? 'auto' : 'manual',
  );
  protected readonly modeOptions: WwSegOption<SimMode>[] = [
    { label: 'Manual', value: 'manual' },
    { label: 'Automation', value: 'auto' },
  ];

  /** Whether the goal picker is expanded. */
  protected readonly showTargets = signal(false);
  protected readonly levelToTargetValue = signal<number>(15);

  /** Live full-send cost forecast for the current goal (null until a stat is set). */
  protected readonly estimate = computed(() =>
    this.goalStore.size()
      ? estimateFullSend(this.goalStore.goal(), {
          policy: this.config.tubePolicy(),
          warn: this.config.warnThreshold(),
          extreme: this.config.runCap(),
        })
      : null,
  );
  /** Whether the manual tube-feeding console is expanded. */
  protected readonly showFeeder = signal(false);

  /** Level the primary action advances to: the next milestone, else max level. */
  protected readonly levelTarget = computed(
    () => this.store.nextMilestone() ?? this.store.maxLevel(),
  );
  /** XP still needed to reach {@link levelTarget}. */
  protected readonly xpToTarget = computed(() => {
    const echo = this.store.echo();
    return Math.max(0, xpForLevel(echo.rarity, this.levelTarget()) - echo.xp);
  });
  /** The XP cost expressed as sealed tubes, per tier for the icon strip. */
  protected readonly tubesToTarget = computed(() =>
    tubesForXp(this.xpToTarget(), this.config.tubePolicy()),
  );

  protected tubeKind(id: string): CurrencyKind {
    return ('tube-' + id) as CurrencyKind;
  }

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

  /** Probability a specific not-yet-present type is the next reveal (1/(13-n)). */
  protected readonly perStatChance = computed(() =>
    nextSubstatProbability(this.store.echo().substats.length),
  );

  /** Goal stats not yet on the echo. */
  protected readonly targetsRemaining = computed(() => {
    const present = new Set(this.store.echo().substats.map((s) => s.typeId));
    return [...this.goalStore.ids()].filter((id) => !present.has(id));
  });

  /** Chance the next tune reveals ANY still-wanted goal stat. */
  protected readonly chanceHitTarget = computed(
    () => this.targetsRemaining().length * this.perStatChance(),
  );

  protected levelUp(): void {
    if (this.store.nextMilestone() !== null) this.store.feedToMilestone();
    else this.store.feedTubes(tubeCounts(this.xpToTarget(), this.config.tubePolicy()));
  }

  protected onGoalPick(stat: StatType): void {
    this.goalStore.toggle(stat.id);
  }

  protected onGoalMin(change: MinChange): void {
    this.goalStore.setMin(change.id, change.min);
  }

  protected levelUpToTarget(): void {
    if(this.levelToTargetValue() <= this.store.level()) return;
    if(this.levelToTargetValue() > this.store.maxLevel()) {
      this.store.levelAndTuneToMax();
      return;
    }
    this.store.levelAndTuneToTargetLevel(this.levelToTargetValue());
  }
}
