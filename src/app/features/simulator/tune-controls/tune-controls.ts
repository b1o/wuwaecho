import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { xpForLevel } from '../../../core/echo-engine';
import {
  goalReachProbability,
  nextSubstatProbability,
  statsStillWanted,
} from '../../../core/probability';
import { MAX_LEVEL, TUNE_TUNER_COST, tubesForXp } from '../../../data/economy.config';
import { EchoStore } from '../../../services/echo-store';
import { GoalStore } from '../../../services/goal-store';
import { SimConfig } from '../../../services/sim-config';
import { WwButton, WwCurrency, WwPercentPipe, tubeCurrency } from '../../../ui';

/** The actions on an unfinished echo: the next tune and its cost, and the bigger jumps. */
@Component({
  selector: 'app-tune-controls',
  imports: [WwButton, WwCurrency, WwPercentPipe],
  templateUrl: './tune-controls.html',
  styleUrl: './tune-controls.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TuneControls {
  protected readonly store = inject(EchoStore);
  private readonly goalStore = inject(GoalStore);
  private readonly config = inject(SimConfig);

  protected readonly tunerCost = TUNE_TUNER_COST;
  protected readonly tubeCurrency = tubeCurrency;

  /** The level typed into "Level and tune to". */
  protected readonly targetLevel = signal(15);
  protected readonly targetLevelValid = computed(
    () => this.targetLevel() > this.store.level() && this.targetLevel() <= MAX_LEVEL,
  );

  /** Level the primary action advances to: the next milestone, else max level. */
  protected readonly levelTarget = computed(() => this.store.nextMilestone() ?? MAX_LEVEL);
  /** The XP that level still needs, as sealed tubes per tier. */
  protected readonly tubesToTarget = computed(() => {
    const echo = this.store.echo();
    const xp = Math.max(0, xpForLevel(this.levelTarget()) - echo.xp);
    return tubesForXp(xp, this.config.tubePolicy());
  });

  /** Goal stats that could still help this echo: none once the goal is out of reach. */
  protected readonly targetsRemaining = computed(() => {
    const goal = this.goalStore.goal();
    const substats = this.store.echo().substats;
    if (goalReachProbability(goal, substats).probability === 0) return [];
    return statsStillWanted(goal, substats);
  });
  /** Probability a specific not-yet-present type is the next reveal (1/(13-n)). */
  protected readonly perStatChance = computed(() =>
    nextSubstatProbability(this.store.echo().substats.length),
  );
  /** Chance the next tune reveals ANY still-wanted goal stat. */
  protected readonly chanceHitTarget = computed(
    () => this.targetsRemaining().length * this.perStatChance(),
  );

  protected levelToTarget(): void {
    if (this.targetLevel() <= this.store.level()) return;
    if (this.targetLevel() > MAX_LEVEL) {
      this.store.levelAndTuneToMax();
      return;
    }
    this.store.levelAndTuneToTargetLevel(this.targetLevel());
  }
}
