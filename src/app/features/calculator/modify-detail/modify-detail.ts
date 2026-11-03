import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { goalSlots, goalStats, remainingGoal } from '../../../core/goal';
import { rerollHitDistribution } from '../../../core/probability';
import { estimateAdaptiveReroll } from '../../../core/reroll-estimate';
import { transducerCost } from '../../../data/economy.config';
import { MAX_SUBSTATS } from '../../../data/substats.data';
import { GoalStore } from '../../../services/goal-store';
import { WwIntPipe, WwPercentPipe } from '../../../ui';

/** The price of one Modify, what the whole goal should cost, and how many stats one roll lands. */
@Component({
  selector: 'app-modify-detail',
  host: { class: 'block' },
  imports: [WwIntPipe, WwPercentPipe],
  template: `
    <div class="pane">
      <div class="num text-center text-xs text-ink-dim">
        @if (wantedSlots() > openSlots()) {
          <span class="text-ember">
            {{ wantedSlots() }} wanted stats, but only {{ openSlots() }} slot{{
              openSlots() === 1 ? '' : 's'
            }}
            reroll — unlock or remove some.
          </span>
        } @else if (!store.size()) {
          Choose what the reroll should land.
        } @else if (!wantedSlots()) {
          What your echo keeps already finishes your goal.
        } @else {
          {{ cost() }} Transducer{{ cost() === 1 ? '' : 's' }} per Modify · expected ≈
          <span class="font-bold text-gold">{{ expectedTransducers() | wwInt }}</span> total,
          relocking hits
        }
      </div>
      @if (ladder().length) {
        <div class="mt-2.5 flex flex-col gap-1 border-t border-line pt-2.5">
          @for (row of ladder(); track row.k) {
            <div class="flex items-baseline justify-between gap-3 text-xs">
              <span class="text-ink-dim">{{ row.label }}</span>
              <span class="num font-bold" [class.text-gold]="row.k === ladder().length">
                {{ row.p | wwPercent }}
              </span>
            </div>
          }
        </div>
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ModifyDetail {
  protected readonly store = inject(GoalStore);

  /** The stats the echo keeps through the reroll. */
  readonly kept = input.required<ReadonlySet<string>>();

  protected readonly openSlots = computed(() => MAX_SUBSTATS - this.kept().size);
  /** Slots a reroll must fill to finish the goal. Locking can leave more than the open slots. */
  protected readonly wantedSlots = computed(() =>
    goalSlots(remainingGoal(this.store.goal(), this.kept())),
  );
  protected readonly cost = computed(() => transducerCost(this.kept().size));

  /**
   * Expected Transducers to land the whole goal playing optimally: reroll, lock
   * every new hit, repeat. Strictly ≤ the fixed-locks figure, because securing hits
   * as they come shrinks the pool and shortens the hunt.
   */
  protected readonly expectedTransducers = computed(() =>
    estimateAdaptiveReroll(this.store.goal(), this.kept()),
  );

  /**
   * "At least k of W" rows over every stat the echo doesn't keep: how many of them one
   * reroll lands. This is the realistic view, because a Modify is rarely all or nothing.
   */
  protected readonly ladder = computed(() => {
    const stats = goalStats(this.store.goal()).filter((c) => !this.kept().has(c.typeId));
    const wanted = stats.length;
    if (wanted < 2) return []; // the headline already answers one stat
    const exact = rerollHitDistribution(stats, this.kept());
    const rows: { k: number; label: string; p: number }[] = [];
    let cumulative = 0;
    for (let k = wanted; k >= 1; k--) {
      cumulative += exact[k];
      if (cumulative > 0) {
        rows.unshift({
          k,
          label: k === wanted ? `All ${wanted}` : `At least ${k} of ${wanted}`,
          p: cumulative,
        });
      }
    }
    return rows;
  });
}
