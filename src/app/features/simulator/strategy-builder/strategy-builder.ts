import { ChangeDetectionStrategy, Component, computed, input, model, signal } from '@angular/core';
import {
  DEFAULT_CUSTOM_RULES,
  ruleProblem,
  rulePool,
  ScrapRule,
  Strategy,
  STRATEGY_PRESETS,
  StrategyChoice,
} from '../../../core/strategy';
import { Goal, StatType } from '../../../core/models';
import { SubstatPicker } from '../../../shared/substat-picker/substat-picker';
import { WwButton, WwSegmented, WwSegOption } from '../../../ui';

interface RuleView {
  index: number;
  afterTune: number;
  atLeast: number;
  poolMode: 'goal' | 'custom';
  poolIds: ReadonlySet<string>;
  poolSize: number;
  editingPool: boolean;
  /** Non-empty when the rule is invalid (shown in ember). */
  error: string;
}

/**
 * Edits a tune & scrap strategy: a preset, or a custom list of per-tune rules. The owner
 * holds the choice and the rules, and turns them into a {@link Strategy} with
 * `buildStrategy`.
 */
@Component({
  selector: 'app-strategy-builder',
  host: { class: 'block' },
  imports: [SubstatPicker, WwButton, WwSegmented],
  templateUrl: './strategy-builder.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StrategyBuilder {
  readonly goal = input.required<Goal>();
  readonly choice = model<StrategyChoice>('strict');
  readonly rules = model<Strategy>(DEFAULT_CUSTOM_RULES);

  protected readonly choiceOptions: WwSegOption<StrategyChoice>[] = [
    ...STRATEGY_PRESETS.map((p) => ({ label: p.label, value: p.id })),
    { label: 'Custom', value: 'custom' },
  ];

  /** The rules whose pool picker is open, by index. */
  protected readonly openPools = signal<ReadonlySet<number>>(new Set());

  protected readonly presetDescription = computed(
    () => STRATEGY_PRESETS.find((p) => p.id === this.choice())?.description ?? '',
  );

  protected readonly ruleViews = computed<RuleView[]>(() =>
    this.rules().map((r, index) => {
      const poolMode = r.pool === 'goal' ? 'goal' : 'custom';
      const poolIds = rulePool(r, this.goal());
      return {
        index,
        afterTune: r.afterTune,
        atLeast: r.atLeast,
        poolMode,
        poolIds,
        poolSize: poolIds.size,
        editingPool: this.openPools().has(index),
        error: ruleProblem(r, this.goal()),
      };
    }),
  );

  protected readonly tuneOptions = [1, 2, 3, 4];

  protected setAfterTune(i: number, value: number): void {
    this.mutate(i, (r) => ({ ...r, afterTune: value as ScrapRule['afterTune'] }));
  }

  protected setAtLeast(i: number, value: number): void {
    this.mutate(i, (r) => ({ ...r, atLeast: Math.max(1, value) }));
  }

  protected setPoolMode(i: number, mode: 'goal' | 'custom'): void {
    this.mutate(i, (r) => ({ ...r, pool: mode === 'goal' ? 'goal' : [] }));
    if (mode === 'custom') this.toggleEditPool(i, true);
  }

  protected toggleRulePool(i: number, stat: StatType): void {
    this.mutate(i, (r) => {
      const set = new Set(Array.isArray(r.pool) ? r.pool : []);
      set.has(stat.id) ? set.delete(stat.id) : set.add(stat.id);
      return { ...r, pool: [...set] };
    });
  }

  protected toggleEditPool(i: number, force?: boolean): void {
    const next = new Set(this.openPools());
    const open = force ?? !next.has(i);
    open ? next.add(i) : next.delete(i);
    this.openPools.set(next);
  }

  protected addRule(): void {
    const used = new Set(this.rules().map((r) => r.afterTune));
    const afterTune = (this.tuneOptions.find((t) => !used.has(t as ScrapRule['afterTune'])) ??
      4) as ScrapRule['afterTune'];
    this.rules.update((rules) => [...rules, { afterTune, pool: 'goal', atLeast: 1 }]);
  }

  protected removeRule(i: number): void {
    this.rules.update((rules) => rules.filter((_, idx) => idx !== i));
    // the rules after it move up one place, and their open pickers move with them
    const open = [...this.openPools()].filter((idx) => idx !== i);
    this.openPools.set(new Set(open.map((idx) => (idx > i ? idx - 1 : idx))));
  }

  private mutate(i: number, fn: (r: ScrapRule) => ScrapRule): void {
    this.rules.update((rules) => rules.map((r, idx) => (idx === i ? fn(r) : r)));
  }
}
