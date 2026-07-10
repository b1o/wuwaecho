import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { EchoStore } from '../../../services/echo-store';
import { StatType, SubstatRoll } from '../../../core/models';
import { formatStatValue, statById } from '../../../data/substats.data';
import { transducerCost } from '../../../data/economy.config';
import { WwButton, WwCurrency, WwStatRow } from '../../../ui';

interface RerollRow {
  roll: SubstatRoll;
  stat: StatType;
  valueText: string;
  locked: boolean;
}

/**
 * Data Modify (game ref 4): on a fully-tuned echo, lock the substats to keep
 * and reroll the rest for Transducers. Cost scales with the lock count.
 */
@Component({
  selector: 'app-reroll-panel',
  imports: [WwButton, WwCurrency, WwStatRow],
  templateUrl: './reroll-panel.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RerollPanel {
  protected readonly store = inject(EchoStore);

  /** Raw lock selection; may reference substats no longer on the echo. */
  private readonly lockedIds = signal<ReadonlySet<string>>(new Set());

  /** Locks intersected with what's actually on the echo (reroll/undo prune it). */
  protected readonly locked = computed<ReadonlySet<string>>(() => {
    const present = new Set(this.store.echo().substats.map((s) => s.typeId));
    return new Set([...this.lockedIds()].filter((id) => present.has(id)));
  });

  protected readonly rows = computed<RerollRow[]>(() =>
    this.store.echo().substats.map((roll) => {
      const stat = statById(roll.typeId);
      return {
        roll,
        stat,
        valueText: formatStatValue(stat, roll.value),
        locked: this.locked().has(roll.typeId),
      };
    }),
  );

  /** The game requires at least one slot to stay unlocked. */
  protected readonly maxLocks = computed(() => this.store.substatSlots() - 1);
  protected readonly canLockMore = computed(() => this.locked().size < this.maxLocks());
  protected readonly cost = computed(() => transducerCost(this.locked().size));

  protected toggle(id: string): void {
    const next = new Set(this.locked());
    if (next.has(id)) next.delete(id);
    else if (next.size < this.maxLocks()) next.add(id);
    this.lockedIds.set(next);
  }

  protected modify(): void {
    this.store.reroll(this.locked());
  }
}
