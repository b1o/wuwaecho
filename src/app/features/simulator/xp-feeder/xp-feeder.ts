import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { EchoStore } from '../../../services/echo-store';
import { SEALED_TUBES } from '../../../data/economy.config';
import { formatInt } from '../../../core/format';

/** XP feeding console: pick tube quantities, see EXP/shell totals, feed. */
@Component({
  selector: 'app-xp-feeder',
  imports: [],
  templateUrl: './xp-feeder.html',
  styleUrl: './xp-feeder.css',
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
  protected readonly stagedShell = computed(() =>
    this.tubes.reduce((sum, t) => sum + t.shell * this.count(t.id), 0),
  );
  protected readonly hasStaged = computed(() => this.stagedExp() > 0);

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
    this.store.feed(this.stagedExp());
    this.clearStaged();
  }
}
