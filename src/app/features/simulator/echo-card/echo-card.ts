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
import { MAX_SUBSTATS, statById } from '../../../data/substats.data';
import { SubstatSlot, SlotStatus } from '../substat-slot/substat-slot';
import { WwIntPipe, WwKeepButton, WwMeter } from '../../../ui';

interface SlotView {
  index: number;
  status: SlotStatus;
  roll: SubstatRoll | null;
  unlockLevel: number;
  highlight: boolean;
  justRevealed: boolean;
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
  /** The stats locked to keep; the page owns this choice. */
  readonly kept = input<ReadonlySet<string>>(new Set());
  /** False at the lock limit, so stats not yet kept can't be. */
  readonly canKeepMore = input(true);
  readonly keepToggled = output<string>();

  protected label(id: string): string {
    return statById(id).label;
  }

  protected readonly slots = computed<SlotView[]>(() => {
    const substats = this.store.echo().substats;
    const unlocked = this.store.unlockedSlots();
    const targets = this.goalStore.ids();
    const last = this.store.lastReveal();
    return Array.from({ length: MAX_SUBSTATS }, (_, i): SlotView => {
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
