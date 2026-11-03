import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { MAX_SUBSTATS } from '../../data/substats.data';
import { GoalStore } from '../../services/goal-store';
import { GoalSlots } from '../goal-slots/goal-slots';
import { WwButton } from '../../ui';

/**
 * The shared goal, set in a popup: a button that opens the slots and the stat list
 * together. It is a modal dialog in the top layer, so editing the goal never moves the
 * page behind it. The button shows how much of the goal is set.
 */
@Component({
  selector: 'app-goal-dialog',
  imports: [GoalSlots, WwButton],
  template: `
    <button ww-button variant="ghost" size="sm" class="goal-open" (click)="show()">
      {{ label() }}
    </button>
    <dialog
      #dialog
      class="goal-dialog"
      aria-label="Your goal"
      (close)="open.set(false)"
      (click)="closeOnBackdrop($event)"
    >
      <div class="goal-dialog-body">
        <div class="goal-dialog-head">
          <h2>Your goal</h2>
          <button
            type="button"
            class="icon-button goal-close"
            aria-label="Close goal"
            (click)="hide()"
          >
            ✕
          </button>
        </div>
        @if (open()) {
          <app-goal-slots class="goal-dialog-slots" inlineList />
        }
        <button ww-button class="goal-done" (click)="hide()">Done</button>
      </div>
    </dialog>
  `,
  styleUrl: './goal-dialog.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GoalDialog {
  protected readonly goalStore = inject(GoalStore);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  /** Only an open dialog renders the slots and the list. */
  protected readonly open = signal(false);

  protected readonly label = computed(() => {
    const size = this.goalStore.size();
    return size ? `Goal ${size}/${MAX_SUBSTATS}` : 'Set a goal';
  });

  protected show(): void {
    this.open.set(true);
    this.dialog().nativeElement.showModal();
  }

  protected hide(): void {
    this.dialog().nativeElement.close();
  }

  /** A press on the backdrop reaches the dialog itself; its content sits in the body. */
  protected closeOnBackdrop(event: Event): void {
    if (event.target === this.dialog().nativeElement) this.hide();
  }
}
