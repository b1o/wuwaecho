import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { EchoStore } from '../../../services/echo-store';
import { StatType } from '../../../core/models';
import { formatInt, formatPercent } from '../../../core/format';
import { nextSubstatProbability } from '../../../core/probability';
import { xpForLevel } from '../../../core/echo-engine';
import {
  SEALED_TUBES,
  TUNE_TUNER_COST,
  tubeCounts,
  tubesForXp,
} from '../../../data/economy.config';
import { EchoCard } from '../echo-card/echo-card';
import { XpFeeder } from '../xp-feeder/xp-feeder';
import { RerollPanel } from '../reroll-panel/reroll-panel';
import { SubstatPicker } from '../../../shared/substat-picker/substat-picker';
import { WwButton } from '../../../ui';

/** "2 Premium · 1 Basic" for an XP amount ("" when zero). */
function tubeLabel(xp: number): string {
  return tubesForXp(xp)
    .map((t) => `${t.count} ${t.tube.short}`)
    .join(' · ');
}

@Component({
  selector: 'app-simulator-page',
  imports: [EchoCard, XpFeeder, RerollPanel, SubstatPicker, WwButton],
  templateUrl: './simulator-page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SimulatorPage {
  protected readonly store = inject(EchoStore);
  protected readonly fmt = formatInt;
  protected readonly pct = formatPercent;
  protected readonly tunerCost = TUNE_TUNER_COST;

  /** Whether the "target build" picker overlay is expanded. */
  protected readonly showTargets = signal(false);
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
  protected readonly tubesToTarget = computed(() => tubeLabel(this.xpToTarget()));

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

  /** Desired targets not yet on the echo. */
  protected readonly targetsRemaining = computed(() => {
    const present = new Set(this.store.echo().substats.map((s) => s.typeId));
    return [...this.store.targetIds()].filter((id) => !present.has(id));
  });

  /** Chance the next tune reveals ANY still-wanted target. */
  protected readonly chanceHitTarget = computed(
    () => this.targetsRemaining().length * this.perStatChance(),
  );

  protected levelUp(): void {
    if (this.store.nextMilestone() !== null) this.store.feedToMilestone();
    else this.store.feedTubes(tubeCounts(this.xpToTarget()));
  }

  protected onTargetPick(stat: StatType): void {
    this.store.toggleTarget(stat.id);
  }
}
