import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { EchoStore } from '../../../services/echo-store';
import { transducerCost } from '../../../data/economy.config';
import { WwButton, WwCurrency } from '../../../ui';

/**
 * Data Modify (game ref 4): on a fully-tuned echo, reroll every stat that is not
 * locked, for Transducers. Cost scales with the lock count. The locks themselves sit
 * on the echo's rows; this shows their price and runs the reroll.
 */
@Component({
  selector: 'app-reroll-panel',
  host: { class: 'block' },
  imports: [WwButton, WwCurrency],
  templateUrl: './reroll-panel.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RerollPanel {
  protected readonly store = inject(EchoStore);

  /** The stats locked to keep. */
  readonly kept = input.required<ReadonlySet<string>>();
  readonly maxKept = input.required<number>();

  protected readonly cost = computed(() => transducerCost(this.kept().size));
}
