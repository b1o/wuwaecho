import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { EchoStore } from '../../../services/echo-store';
import { SEALED_TUBES } from '../../../data/economy.config';
import { formatInt } from '../../../core/format';
import { CurrencyKind, WwButton, WwCurrency, WwIconButton, WwStatRow } from '../../../ui';

/** XP feeding console: pick tube quantities, see the staged EXP total, feed. */
@Component({
  selector: 'app-xp-feeder',
  imports: [WwButton, WwCurrency, WwIconButton, WwStatRow],
  templateUrl: './xp-feeder.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class XpFeeder {
  protected readonly store = inject(EchoStore);
  protected readonly tubes = SEALED_TUBES;
  protected readonly fmt = formatInt;

  /** Tube id → staged quantity. */
  private readonly counts = signal<Record<string, number>>({});

  protected readonly stagedExp = computed(() =>
    this.tubes.reduce((sum, t) => sum + t.exp * this.count(t.id), 0),
  );
  protected readonly hasStaged = computed(() => this.stagedExp() > 0);

  protected tubeKind(id: string): CurrencyKind {
    return ('tube-' + id) as CurrencyKind;
  }

  protected count(id: string): number {
    return this.counts()[id] ?? 0;
  }

  protected adjust(id: string, delta: number): void {
    const next = Math.max(0, this.count(id) + delta);
    this.counts.set({ ...this.counts(), [id]: next });
  }

  protected clearStaged(): void {
    this.counts.set({});
  }

  protected feedStaged(): void {
    if (!this.hasStaged()) return;
    this.store.feedTubes(this.counts());
    this.clearStaged();
  }
}
