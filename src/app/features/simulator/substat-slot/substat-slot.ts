import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { SubstatRoll } from '../../../core/models';
import { StatBadge } from '../../../shared/stat-badge/stat-badge';

export type SlotStatus = 'locked' | 'ready' | 'filled';

/** One substat row on the echo card: locked, unlocked-and-ready, or filled. */
@Component({
  selector: 'app-substat-slot',
  imports: [StatBadge],
  templateUrl: './substat-slot.html',
  styleUrl: './substat-slot.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SubstatSlot {
  readonly index = input.required<number>();
  readonly status = input.required<SlotStatus>();
  readonly roll = input<SubstatRoll | null>(null);
  /** Unlock level shown on locked slots (e.g. "+10"). */
  readonly unlockLevel = input<number>();
  /** Highlight because it matches the desired target build. */
  readonly highlight = input(false);
  /** Play the reveal animation (just tuned). */
  readonly justRevealed = input(false);
}
