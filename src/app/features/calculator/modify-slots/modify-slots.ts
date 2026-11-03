import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { StatType } from '../../../core/models';
import { describeGoal, goalStats, remainingGoal } from '../../../core/goal';
import { formatStatValue, statById } from '../../../data/substats.data';
import { statIconSrc } from '../../../data/stat-icons';
import { GoalStore } from '../../../services/goal-store';
import { GoalStatRow } from '../../../shared/goal-stat-row/goal-stat-row';
import { ListOpener } from '../../../shared/stat-list/list-opener';
import { StatList } from '../../../shared/stat-list/stat-list';
import { WwKeepButton, WwSlotRow } from '../../../ui';

/** Which list a press in the stat list adds to. */
type ListTarget = 'keep' | 'want';

/**
 * Data Modify's two questions, kept apart: what the echo already has, and what the
 * reroll should land. A kept stat is a fact about the echo, so it needs no place in the
 * goal. The wanted list is the shared goal, flat: "must" and "or" don't change what one
 * reroll can land, only which outcome finishes the goal, and a line below says that.
 */
@Component({
  selector: 'app-modify-slots',
  hostDirectives: [ListOpener],
  imports: [GoalStatRow, StatList, WwKeepButton, WwSlotRow],
  template: `
    <h3 class="modify-head">My echo keeps</h3>
    <div class="flex flex-col gap-0.5">
      @for (id of keptList(); track id) {
        <div ww-slot-row variant="filled" [icon]="icon(id)" [label]="label(id)">
          <ww-keep-button [label]="label(id)" [kept]="true" (toggled)="keepToggled.emit(id)" />
        </div>
      }
      @if (kept().size < maxKept()) {
        <button
          ww-slot-row
          variant="next"
          type="button"
          class="modify-add-keep"
          label="Add a stat it keeps"
          [attr.aria-expanded]="list.isOpen() && list.target() === 'keep'"
          (click)="list.toggle('keep')"
        ></button>
      }
    </div>

    <h3 class="modify-head">Hoping to land</h3>
    <div class="flex flex-col gap-0.5">
      @for (stat of wanted(); track stat.typeId) {
        <app-goal-stat-row [constraint]="stat">
          <ww-keep-button
            [label]="label(stat.typeId)"
            [disabled]="kept().size >= maxKept()"
            (toggled)="keepToggled.emit(stat.typeId)"
          />
        </app-goal-stat-row>
      }
      <button
        type="button"
        class="quiet-action modify-add-want"
        [attr.aria-expanded]="list.isOpen() && list.target() === 'want'"
        (click)="list.toggle('want')"
      >
        + Add a stat you want
      </button>
    </div>
    <p class="modify-goal" role="status">{{ goalLine() }}</p>
    @if (extraLockNote(); as note) {
      <p class="modify-note" role="status">{{ note }}</p>
    }

    <app-stat-list
      [open]="list.isOpen()"
      [title]="addsToKept() ? 'What does your echo keep?' : 'What do you want to land?'"
      [selectedIds]="addsToKept() ? kept() : store.ids()"
      [full]="addsToKept() && kept().size >= maxKept()"
      (pick)="choose($event)"
      (closed)="list.close()"
    />
  `,
  styleUrl: './modify-slots.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ModifySlots {
  protected readonly store = inject(GoalStore);
  protected readonly list = inject<ListOpener<ListTarget>>(ListOpener);

  /** The stats the echo keeps; the page owns them, because the odds need them too. */
  readonly kept = input.required<ReadonlySet<string>>();
  readonly maxKept = input.required<number>();
  readonly keepToggled = output<string>();

  protected readonly icon = statIconSrc;
  protected readonly label = (id: string) => statById(id).label;
  protected readonly addsToKept = computed(() => this.list.target() !== 'want');

  protected readonly keptList = computed(() => [...this.kept()]);
  /** Goal stats the echo doesn't keep, in one flat list. */
  protected readonly wanted = computed(() =>
    goalStats(this.store.goal()).filter((c) => !this.kept().has(c.typeId)),
  );

  /** What "finishes your goal" means in the odds beside this list. */
  protected readonly goalLine = computed(() => {
    const goal = this.store.goal();
    if (!goalStats(goal).length) return 'Add what you want, to see the odds.';
    const left = remainingGoal(goal, this.kept());
    if (!goalStats(left).length) return 'What your echo keeps already finishes your goal.';
    const text = describeGoal(left, (c) => {
      const stat = statById(c.typeId);
      return c.min !== undefined ? `${stat.label} ≥ ${formatStatValue(stat, c.min)}` : stat.label;
    });
    return `One Modify finishes your goal if it lands ${text}.`;
  });

  /** A kept stat past the set's N takes a slot from the stats the goal still needs. */
  protected readonly extraLockNote = computed(() => {
    const { required, set } = this.store.goal();
    if (!set) return null;
    const keptInSet = set.stats.filter((c) => this.kept().has(c.typeId)).length;
    const stillNeeded = required.some((c) => !this.kept().has(c.typeId));
    if (keptInSet <= set.atLeast || !stillNeeded) return null;
    const stats = set.atLeast === 1 ? 'stat' : 'stats';
    return `Your goal only needs ${set.atLeast} ${stats} from its set. Keeping another lowers the odds.`;
  });

  protected choose(stat: StatType): void {
    if (this.addsToKept()) {
      this.keepToggled.emit(stat.id);
      return;
    }
    // a stat the echo keeps can't also be rolled for: the reroll has no slot that could land it
    if (this.kept().has(stat.id)) this.keepToggled.emit(stat.id);
    this.store.toggle(stat.id);
  }
}
