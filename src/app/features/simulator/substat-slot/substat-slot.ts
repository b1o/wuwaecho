import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { SubstatRoll } from '../../../core/models';
import { formatStatValue, statById } from '../../../data/substats.data';
import { WwStatRow } from '../../../ui';

export type SlotStatus = 'locked' | 'ready' | 'filled';

/** One substat slot on the echo card: locked, unlocked-and-ready, or filled. */
@Component({
  selector: 'app-substat-slot',
  imports: [WwStatRow],
  templateUrl: './substat-slot.html',
  styleUrl: './substat-slot.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SubstatSlot {
  readonly status = input.required<SlotStatus>();
  readonly roll = input<SubstatRoll | null>(null);
  /** Unlock level shown on locked slots (e.g. "+10"). */
  readonly unlockLevel = input<number>();
  /** Highlight because it matches the desired target build. */
  readonly highlight = input(false);
  /** Play the reveal animation (just tuned). */
  readonly justRevealed = input(false);

  protected readonly stat = computed(() => {
    const r = this.roll();
    return r ? statById(r.typeId) : null;
  });

  protected readonly valueText = computed(() => {
    const r = this.roll();
    const s = this.stat();
    return r && s ? formatStatValue(s, r.value) : undefined;
  });
}
