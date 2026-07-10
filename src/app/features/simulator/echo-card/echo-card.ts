import {
  ChangeDetectionStrategy,
  Component,
  ViewEncapsulation,
  computed,
  inject,
} from '@angular/core';
import { EchoStore } from '../../../services/echo-store';
import { GoalStore } from '../../../services/goal-store';
import { LEVELS_PER_SUBSTAT } from '../../../data/economy.config';
import { SubstatRoll } from '../../../core/models';
import { formatInt } from '../../../core/format';
import { SubstatSlot, SlotStatus } from '../substat-slot/substat-slot';
import { WwMeter } from '../../../ui';

interface SlotView {
  index: number;
  status: SlotStatus;
  roll: SubstatRoll | null;
  unlockLevel: number;
  highlight: boolean;
  justRevealed: boolean;
}

/** The echo panel: name, level + XP meter, and the substat slot list. */
@Component({
  selector: 'app-echo-card',
  imports: [SubstatSlot, WwMeter],
  templateUrl: './echo-card.html',
  // ViewEncapsulation.None keeps the chip skin under @layer components.
  styleUrl: './echo-card.css',
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EchoCard {
  protected readonly store = inject(EchoStore);
  private readonly goalStore = inject(GoalStore);
  protected readonly fmt = formatInt;
  protected readonly levelsPerSubstat = LEVELS_PER_SUBSTAT;

  protected readonly stars = computed(() => '★'.repeat(this.store.rarity()));

  protected readonly slots = computed<SlotView[]>(() => {
    const substats = this.store.echo().substats;
    const total = this.store.substatSlots();
    const unlocked = this.store.unlockedSlots();
    const targets = this.goalStore.ids();
    const last = this.store.lastReveal();
    return Array.from({ length: total }, (_, i): SlotView => {
      const roll = i < substats.length ? substats[i] : null;
      const status: SlotStatus = roll ? 'filled' : i < unlocked ? 'ready' : 'locked';
      return {
        index: i,
        status,
        roll,
        unlockLevel: (i + 1) * LEVELS_PER_SUBSTAT,
        highlight: !!roll && targets.has(roll.typeId),
        justRevealed: !!roll && !!last && roll === last,
      };
    });
  });
}
