import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  input,
  output,
  signal,
} from '@angular/core';
import {
  ruleProblem,
  rulePool,
  ScrapRule,
  Strategy,
  STRATEGY_PRESETS,
} from '../../../core/strategy';
import { Goal, StatType } from '../../../core/models';
import { SubstatPicker } from '../../../shared/substat-picker/substat-picker';
import { WwButton, WwSegmented, WwSegOption } from '../../../ui';

type PresetId = 'strict' | 'crit-hardcore' | 'lenient' | 'custom';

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
 * Builds a tune & scrap {@link Strategy}: a preset, or a custom list of per-tune
 * rules. Emits the current strategy on every edit so the console can re-forecast.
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
  readonly strategyChange = output<Strategy>();

  protected readonly preset = signal<PresetId>('strict');
  protected readonly presetOptions: WwSegOption<PresetId>[] = [
    ...STRATEGY_PRESETS.map((p) => ({ label: p.label, value: p.id })),
    { label: 'Custom', value: 'custom' },
  ];

  /** Rules for the custom editor; mutated only in Custom mode. */
  private readonly customRules = signal<ScrapRule[]>([{ afterTune: 1, pool: 'goal', atLeast: 1 }]);
  /** Which rules currently have their custom-pool picker open (by index). */
  protected readonly openPools = signal<ReadonlySet<number>>(new Set());

  protected readonly presetDescription = computed(
    () => STRATEGY_PRESETS.find((p) => p.id === this.preset())?.description ?? '',
  );

  /** The resolved strategy for the current mode. */
  protected readonly strategy = computed<Strategy>(() => {
    if (this.preset() === 'custom') return this.customRules();
    return STRATEGY_PRESETS.find((p) => p.id === this.preset())!.build(this.goal());
  });

  protected readonly ruleViews = computed<RuleView[]>(() =>
    this.customRules().map((r, index) => {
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

  constructor() {
    // Re-emit whenever the preset, custom rules, or goal changes.
    effect(() => this.strategyChange.emit(this.strategy()));
  }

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
    const used = new Set(this.customRules().map((r) => r.afterTune));
    const afterTune = (this.tuneOptions.find((t) => !used.has(t as ScrapRule['afterTune'])) ??
      4) as ScrapRule['afterTune'];
    this.customRules.set([...this.customRules(), { afterTune, pool: 'goal', atLeast: 1 }]);
  }

  protected removeRule(i: number): void {
    this.customRules.set(this.customRules().filter((_, idx) => idx !== i));
    // the rules after it move up one place, and their open pickers move with them
    const open = [...this.openPools()].filter((idx) => idx !== i);
    this.openPools.set(new Set(open.map((idx) => (idx > i ? idx - 1 : idx))));
  }

  private mutate(i: number, fn: (r: ScrapRule) => ScrapRule): void {
    this.customRules.set(this.customRules().map((r, idx) => (idx === i ? fn(r) : r)));
  }
}
