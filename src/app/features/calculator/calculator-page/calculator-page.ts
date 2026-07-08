import { ChangeDetectionStrategy, Component, computed, signal } from '@angular/core';
import { StatType, ValueConstraint } from '../../../core/models';
import { fullEchoProbability, rerollProbability } from '../../../core/probability';
import { MAX_SUBSTATS, statById } from '../../../data/substats.data';
import { transducerCost } from '../../../data/economy.config';
import { formatInt } from '../../../core/format';
import { SubstatPicker } from '../../../shared/substat-picker/substat-picker';
import { ProbabilityReadout } from '../../../shared/probability-readout/probability-readout';
import { RollThresholdSelect } from '../../../shared/roll-threshold-select/roll-threshold-select';
import { WwButton, WwIconButton, WwSegmented, WwSegOption, WwStatRow } from '../../../ui';

type CalcMode = 'fresh' | 'reroll';

/** The game allows at most 4 locks — one slot must always reroll. */
const MAX_LOCKS = MAX_SUBSTATS - 1;

@Component({
  selector: 'app-calculator-page',
  imports: [
    SubstatPicker,
    ProbabilityReadout,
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
  protected readonly maxSubstats = MAX_SUBSTATS;
  protected readonly maxLocks = MAX_LOCKS;
  protected readonly statById = statById;
  protected readonly fmt = formatInt;

  /** Fresh craft odds, or Data-Modify (Transducer reroll) odds. */
  protected readonly mode = signal<CalcMode>('fresh');
  protected readonly modeOptions: WwSegOption<CalcMode>[] = [
    { label: 'Fresh Echo', value: 'fresh' },
    { label: 'Data Modify', value: 'reroll' },
  ];

  /** Chosen stats (ordered), each optionally carrying a min-value threshold. */
  protected readonly chosen = signal<ValueConstraint[]>([]);
  /** Whether the value-threshold controls are shown. */
  protected readonly advanced = signal(false);
  /** Reroll mode: desired stats the echo already has (kept by locking). */
  private readonly lockedIds = signal<ReadonlySet<string>>(new Set());

  protected readonly chosenIds = computed(() => new Set(this.chosen().map((c) => c.typeId)));
  protected readonly isFull = computed(() => this.chosen().length >= MAX_SUBSTATS);

  /** Locks pruned to still-chosen stats. */
  protected readonly locked = computed<ReadonlySet<string>>(() => {
    const chosen = this.chosenIds();
    return new Set([...this.lockedIds()].filter((id) => chosen.has(id)));
  });
  protected readonly canLockMore = computed(() => this.locked().size < MAX_LOCKS);

  protected readonly result = computed(() => {
    // Drop value constraints unless the advanced toggle is on.
    const constraints = this.advanced()
      ? this.chosen()
      : this.chosen().map((c) => ({ typeId: c.typeId }));
    return this.mode() === 'reroll'
      ? rerollProbability(constraints, this.locked())
      : fullEchoProbability(constraints);
  });

  /** Everything wanted is already locked — no Modify needed. */
  protected readonly alreadySecured = computed(
    () =>
      this.mode() === 'reroll' &&
      this.chosen().length > 0 &&
      this.locked().size >= this.chosen().length,
  );

  protected readonly modifyCost = computed(() => transducerCost(this.locked().size));

  /** Expected Transducers until one Modify hits, at this fixed lock setup. */
  protected readonly expectedTransducers = computed(() => {
    const p = this.result().probability;
    return p > 0 ? Math.ceil(this.modifyCost() / p) : Infinity;
  });

  protected toggle(stat: StatType): void {
    const list = this.chosen();
    if (list.some((c) => c.typeId === stat.id)) {
      this.chosen.set(list.filter((c) => c.typeId !== stat.id));
    } else if (list.length < MAX_SUBSTATS) {
      this.chosen.set([...list, { typeId: stat.id }]);
    }
  }

  protected toggleLock(id: string): void {
    const next = new Set(this.locked());
    if (next.has(id)) next.delete(id);
    else if (next.size < MAX_LOCKS) next.add(id);
    this.lockedIds.set(next);
  }

  protected remove(id: string): void {
    this.chosen.set(this.chosen().filter((c) => c.typeId !== id));
  }

  protected clear(): void {
    this.chosen.set([]);
    this.lockedIds.set(new Set());
  }

  protected setMin(id: string, min: number | null): void {
    this.chosen.set(
      this.chosen().map((c) => (c.typeId === id ? { typeId: id, min: min ?? undefined } : c)),
    );
  }
}
