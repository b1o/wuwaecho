import {
  ChangeDetectionStrategy,
  Component,
  booleanAttribute,
  computed,
  inject,
  input,
} from '@angular/core';
import { StatType } from '../../core/models';
import { maxAtLeast } from '../../core/goal';
import { MAX_SUBSTATS, statById } from '../../data/substats.data';
import { GoalStore } from '../../services/goal-store';
import { GoalStatRow } from '../goal-stat-row/goal-stat-row';
import { ListOpener } from '../stat-list/list-opener';
import { StatList } from '../stat-list/stat-list';
import { WwSlotRow, WwWheelSelect } from '../../ui';

/** Which part of the goal the stat list adds to. */
type ListTarget = 'required' | 'set';

/**
 * The goal control, used by every page: the shared goal drawn as an echo's slots. Each
 * row holds its own minimum roll, and the next open slot opens the stat list right beside
 * it (a bottom sheet on phones). A row can also move into an "at least N of" set, which
 * takes N slots however many stats it offers. Edits go straight to {@link GoalStore}.
 */
@Component({
  selector: 'app-goal-slots',
  hostDirectives: [ListOpener],
  imports: [GoalStatRow, StatList, WwSlotRow, WwWheelSelect],
  templateUrl: './goal-slots.html',
  styleUrl: './goal-slots.css',
  host: { '[class.list-inline]': 'inlineList()' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GoalSlots {
  protected readonly store = inject(GoalStore);
  protected readonly list = inject<ListOpener<ListTarget>>(ListOpener);

  protected readonly goal = this.store.goal;

  /** Keep the stat list open beside the slots (a popup's whole job). */
  readonly inlineList = input(false, { transform: booleanAttribute });

  protected readonly label = (id: string) => statById(id).label;
  /** With no choice made yet, the list adds to the required stats. */
  protected readonly addsToSet = computed(() => this.list.target() === 'set');

  protected readonly listFull = computed(() =>
    this.addsToSet() ? !this.store.canAddToSet() : this.store.isFull(),
  );

  protected readonly setIds = computed(
    () => new Set(this.goal().set?.stats.map((c) => c.typeId) ?? []),
  );

  /** Says what a press in the list will do. */
  protected readonly listTitle = computed(() => {
    if (!this.addsToSet()) return 'Choose a stat';
    const set = this.goal().set;
    return set ? `Add to "at least ${set.atLeast} of"` : 'Start an "at least 1 of" set';
  });

  protected readonly atLeastOptions = computed(() => {
    const { required, set } = this.goal();
    const most = set ? maxAtLeast(required.length, set.stats.length) : 1;
    return Array.from({ length: most }, (_, i) => i + 1);
  });

  /** Slots left after the goal and the "Choose a stat" row, so the rows read as a whole echo. */
  protected readonly emptySlots = computed(() =>
    Array.from({ length: Math.max(0, MAX_SUBSTATS - this.store.size() - 1) }),
  );

  protected openList(target: ListTarget): void {
    if (this.inlineList()) {
      this.list.target.set(target);
    } else {
      this.list.toggle(target);
    }
  }

  /** The list stays open for picking several stats, and closes on the last free slot. */
  protected choose(stat: StatType): void {
    if (this.addsToSet()) {
      this.store.toggleInSet(stat.id);
      return;
    }
    this.store.toggle(stat.id);
    if (this.store.isFull() && !this.inlineList()) {
      this.list.closeWithoutFocus(); // the "Choose a stat" row goes away with the last slot
    }
  }
}
