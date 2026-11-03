import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { EchoStore } from '../../../services/echo-store';
import { transducerCost } from '../../../data/economy.config';
import { WwButton, WwCurrency } from '../../../ui';

/** The price of a Data Modify and the button that runs it. The locks sit on the echo's rows. */
@Component({
  selector: 'app-reroll-panel',
  host: { class: 'block' },
  imports: [WwButton, WwCurrency],
  templateUrl: './reroll-panel.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RerollPanel {
  protected readonly store = inject(EchoStore);

  readonly kept = input.required<ReadonlySet<string>>();
  readonly maxKept = input.required<number>();

  protected readonly cost = computed(() => transducerCost(this.kept().size));
}
