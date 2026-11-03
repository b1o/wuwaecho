import {
  ChangeDetectionStrategy,
  Component,
  booleanAttribute,
  computed,
  inject,
  input,
  output,
} from '@angular/core';
import { EchoStore } from '../../../services/echo-store';
import { GoalStore } from '../../../services/goal-store';
import { LEVELS_PER_SUBSTAT } from '../../../data/economy.config';
import { SubstatRoll } from '../../../core/models';
import { MAX_SUBSTATS, statLabel } from '../../../data/substats.data';
import { SubstatSlot, SlotStatus } from '../substat-slot/substat-slot';
import { WwIntPipe, WwKeepButton, WwMeter } from '../../../ui';

interface SlotView {
  index: number;
  status: SlotStatus;
  roll: SubstatRoll | null;
  unlockLevel: number;
  highlight: boolean;
  /** Position among the rolls the last action revealed, or -1 for a row that was there. */
  revealOrder: number;
}

/** The echo panel: name, level + XP meter, and the substat slot list. Projects the page's tabs. */
@Component({
  selector: 'app-echo-card',
  host: { class: 'block' },
  imports: [SubstatSlot, WwIntPipe, WwKeepButton, WwMeter],
  templateUrl: './echo-card.html',
  styleUrl: './echo-card.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EchoCard {
  protected readonly store = inject(EchoStore);
  private readonly goalStore = inject(GoalStore);

  /** Show a lock on each filled slot (a finished echo, ready for Data Modify). */
  readonly keepable = input(false, { transform: booleanAttribute });
  readonly kept = input<ReadonlySet<string>>(new Set());
  readonly canKeepMore = input(true);
  readonly keepToggled = output<string>();

  protected readonly label = statLabel;

  protected readonly slots = computed<SlotView[]>(() => {
    const substats = this.store.echo().substats;
    const unlocked = this.store.unlockedSlots();
    const targets = this.goalStore.ids();
    const revealed = this.store.revealed();
    return Array.from({ length: MAX_SUBSTATS }, (_, i): SlotView => {
      const roll = i < substats.length ? substats[i] : null;
      const status: SlotStatus = roll ? 'filled' : i < unlocked ? 'ready' : 'locked';
      return {
        index: i,
        status,
        roll,
        unlockLevel: (i + 1) * LEVELS_PER_SUBSTAT,
        highlight: !!roll && targets.has(roll.typeId),
        revealOrder: roll ? revealed.indexOf(roll) : -1,
      };
    });
  });
}
