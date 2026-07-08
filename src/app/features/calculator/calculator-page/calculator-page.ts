import { ChangeDetectionStrategy, Component, computed, signal } from '@angular/core';
import { StatType, ValueConstraint } from '../../../core/models';
import { fullEchoProbability } from '../../../core/probability';
import { MAX_SUBSTATS, statById } from '../../../data/substats.data';
import { SubstatPicker } from '../../../shared/substat-picker/substat-picker';
import { ProbabilityReadout } from '../../../shared/probability-readout/probability-readout';
import { RollThresholdSelect } from '../../../shared/roll-threshold-select/roll-threshold-select';
import { WwButton, WwIconButton, WwStatRow } from '../../../ui';

@Component({
  selector: 'app-calculator-page',
  imports: [
    SubstatPicker,
    ProbabilityReadout,
    RollThresholdSelect,
    WwButton,
    WwIconButton,
    WwStatRow,
  ],
  templateUrl: './calculator-page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CalculatorPage {
  protected readonly maxSubstats = MAX_SUBSTATS;
  protected readonly statById = statById;

  /** Chosen stats (ordered), each optionally carrying a min-value threshold. */
  protected readonly chosen = signal<ValueConstraint[]>([]);
  /** Whether the value-threshold controls are shown. */
  protected readonly advanced = signal(false);

  protected readonly chosenIds = computed(() => new Set(this.chosen().map((c) => c.typeId)));
  protected readonly isFull = computed(() => this.chosen().length >= MAX_SUBSTATS);

  protected readonly result = computed(() => {
    // Drop value constraints unless the advanced toggle is on.
    const constraints = this.advanced()
      ? this.chosen()
      : this.chosen().map((c) => ({ typeId: c.typeId }));
    return fullEchoProbability(constraints);
  });

  protected toggle(stat: StatType): void {
    const list = this.chosen();
    if (list.some((c) => c.typeId === stat.id)) {
      this.chosen.set(list.filter((c) => c.typeId !== stat.id));
    } else if (list.length < MAX_SUBSTATS) {
      this.chosen.set([...list, { typeId: stat.id }]);
    }
  }

  protected remove(id: string): void {
    this.chosen.set(this.chosen().filter((c) => c.typeId !== id));
  }

  protected clear(): void {
    this.chosen.set([]);
  }

  protected setMin(id: string, min: number | null): void {
    this.chosen.set(
      this.chosen().map((c) => (c.typeId === id ? { typeId: id, min: min ?? undefined } : c)),
    );
  }
}
