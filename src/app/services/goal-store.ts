import { computed, Service, signal } from '@angular/core';
import { ValueConstraint } from '../core/models';

const STORAGE_KEY = 'wuwa-echo-sim.goal.v1';

/**
 * The one crafting goal — the substats (with optional min-value thresholds) a
 * finished echo must land. Shared by the manual simulator's highlight/odds, the
 * cost estimates, and (later) the bulk runners. Persisted to localStorage.
 */
@Service()
export class GoalStore {
  private readonly constraints = signal<ValueConstraint[]>(this.load());

  /** The goal as an ordered constraint list. */
  readonly goal = computed(() => this.constraints());
  /** Goal stat ids, for quick membership tests (highlighting, etc.). */
  readonly ids = computed(() => new Set(this.constraints().map((c) => c.typeId)));
  readonly size = computed(() => this.constraints().length);

  /** Replace the whole goal — e.g. carrying a calculator selection over. */
  set(constraints: readonly ValueConstraint[]): void {
    this.commit([...constraints]);
  }

  /** Add or remove a stat from the goal (no threshold when added). */
  toggle(id: string): void {
    const list = this.constraints();
    this.commit(
      list.some((c) => c.typeId === id)
        ? list.filter((c) => c.typeId !== id)
        : [...list, { typeId: id }],
    );
  }

  /** Set (or clear, with null) the min-value threshold for a goal stat. */
  setMin(id: string, min: number | null): void {
    this.commit(
      this.constraints().map((c) => (c.typeId === id ? { typeId: id, min: min ?? undefined } : c)),
    );
  }

  clear(): void {
    this.commit([]);
  }

  private commit(next: ValueConstraint[]): void {
    this.constraints.set(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      /* storage unavailable — ignore */
    }
  }

  private load(): ValueConstraint[] {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const parsed = raw ? (JSON.parse(raw) as ValueConstraint[]) : null;
      if (Array.isArray(parsed)) {
        return parsed.filter((c) => c && typeof c.typeId === 'string');
      }
    } catch {
      /* ignore malformed */
    }
    return [];
  }
}
