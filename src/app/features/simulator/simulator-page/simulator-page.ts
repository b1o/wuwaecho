import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { EchoStore } from '../../../services/echo-store';
import { GoalStore } from '../../../services/goal-store';
import { SimConfig } from '../../../services/sim-config';
import { StatType } from '../../../core/models';
import { formatInt, formatPercent } from '../../../core/format';
import { nextSubstatProbability } from '../../../core/probability';
import { estimateFullSend } from '../../../core/estimate';
import { xpForLevel } from '../../../core/echo-engine';
import {
  SEALED_TUBES,
  TUNE_TUNER_COST,
  TubePolicy,
  tubeCounts,
  tubesForXp,
} from '../../../data/economy.config';
import { EchoCard } from '../echo-card/echo-card';
import { XpFeeder } from '../xp-feeder/xp-feeder';
import { RerollPanel } from '../reroll-panel/reroll-panel';
import { ActivatedRoute } from '@angular/router';
import { GoalPicker, MinChange } from '../../../shared/goal-picker/goal-picker';
import { EstimateReadout } from '../../../shared/estimate-readout/estimate-readout';
import { RunConsole } from '../run-console/run-console';
import { SimConfigPanel } from '../sim-config-panel/sim-config-panel';
import { WwButton, WwSegmented, WwSegOption } from '../../../ui';

type SimMode = 'manual' | 'auto';

/** "2 Premium · 1 Basic" for an XP amount ("" when zero). */
function tubeLabel(xp: number, policy: TubePolicy): string {
  return tubesForXp(xp, policy)
    .map((t) => `${t.count} ${t.tube.short}`)
    .join(' · ');
}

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
    WwButton,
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

  /** Dev-only SimConfig panel, gated once on the `?dev` query flag. */
  protected readonly showDevPanel = inject(ActivatedRoute).snapshot.queryParamMap.has('dev');

  /** Manual single-echo crafting vs. bulk automation. */
  protected readonly mode = signal<SimMode>('manual');
  protected readonly modeOptions: WwSegOption<SimMode>[] = [
    { label: 'Manual', value: 'manual' },
    { label: 'Automation', value: 'auto' },
  ];

  /** Whether the goal picker is expanded. */
  protected readonly showTargets = signal(false);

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
  /** The XP cost expressed as sealed tubes, e.g. "2 Premium · 1 Basic". */
  protected readonly tubesToTarget = computed(() =>
    tubeLabel(this.xpToTarget(), this.config.tubePolicy()),
  );

  /** Everything consumed this session — tubes, tuners, transducers ("" when nothing). */
  protected readonly sessionCost = computed(() => {
    const spent = this.store.tubesSpent();
    const parts = [...SEALED_TUBES]
      .reverse()
      .filter((t) => spent[t.id])
      .map((t) => `${spent[t.id]} ${t.short}`);
    const tuners = this.store.tunersSpent();
    if (tuners) parts.push(`${tuners} Tuners`);
    const transducers = this.store.transducersSpent();
    if (transducers) parts.push(`${transducers} Transducer${transducers === 1 ? '' : 's'}`);
    return parts.join(' · ');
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
}
