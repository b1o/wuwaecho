import { computed, Service, signal } from '@angular/core';
import { Goal, StatSet, ValueConstraint } from '../core/models';
import {
  EMPTY_GOAL,
  MAX_SET_STATS,
  goalIds,
  goalSlots,
  normalizeSet,
  plainGoal,
} from '../core/goal';
import { MAX_SUBSTATS } from '../data/substats.data';

const STORAGE_KEY = 'wuwa-echo-sim.goal.v2';
/** The goal before sets existed: a plain list of required stats. */
const LEGACY_STORAGE_KEY = 'wuwa-echo-sim.goal.v1';

/**
 * The one crafting goal, shared by every page: the required substats, each with an
 * optional minimum roll, and an optional "at least N of" set. Persisted to localStorage.
 */
@Service()
export class GoalStore {
  private readonly state = signal<Goal>(this.load());

  readonly goal = this.state.asReadonly();
  /** Every goal stat id, for quick membership tests (highlighting, etc.). */
  readonly ids = computed(() => goalIds(this.state()));
  /** How many of an echo's slots the goal needs. */
  readonly size = computed(() => goalSlots(this.state()));
  /** The goal already needs every slot, so a new required stat can't fit. */
  readonly isFull = computed(() => this.size() >= MAX_SUBSTATS);
  readonly setIsFull = computed(() => (this.state().set?.stats.length ?? 0) >= MAX_SET_STATS);

  /** Replace the whole goal — e.g. arriving through a shared link. */
  set(goal: Goal): void {
    this.commit(goal);
  }

  /** Add a stat as required, or take it off the goal wherever it sits. */
  toggle(id: string): void {
    if (this.ids().has(id)) this.remove(id);
    else if (!this.isFull())
      this.commit({ ...this.state(), required: [...this.state().required, { typeId: id }] });
  }

  /** Add a stat to the set, starting one if needed, or take it off the goal. */
  toggleInSet(id: string): void {
    if (this.ids().has(id)) this.remove(id);
    else if (this.canAddToSet()) this.commitSet(this.state().required, { typeId: id });
  }

  remove(id: string): void {
    const { required, set } = this.state();
    this.commit({
      required: required.filter((c) => c.typeId !== id),
      set: set && { ...set, stats: set.stats.filter((c) => c.typeId !== id) },
    });
  }

  /** Make a required stat optional: it joins the set, starting one if needed. */
  moveToSet(id: string): void {
    const { required } = this.state();
    const stat = required.find((c) => c.typeId === id);
    if (!stat || this.setIsFull()) return;
    this.commitSet(
      required.filter((c) => c !== stat),
      stat,
    );
  }

  /** Make an optional stat required, when the goal still fits. */
  moveToRequired(id: string): void {
    const { required, set } = this.state();
    const stat = set?.stats.find((c) => c.typeId === id);
    if (!stat || !this.canMoveToRequired(id)) return;
    this.commit({
      required: [...required, stat],
      set: { atLeast: set!.atLeast, stats: set!.stats.filter((c) => c !== stat) },
    });
  }

  /** A required slot is free once this stat leaves the set, or the set can ask for fewer. */
  canMoveToRequired(id: string): boolean {
    const { required, set } = this.state();
    if (!set?.stats.some((c) => c.typeId === id)) return false;
    const smallest = set.stats.length > 1 ? 1 : 0;
    return required.length + 1 + smallest <= MAX_SUBSTATS;
  }

  /** A set can hold more stats than it asks for, but its first stat needs a free slot. */
  canAddToSet(): boolean {
    return this.state().set ? !this.setIsFull() : !this.isFull();
  }

  setAtLeast(atLeast: number): void {
    const { required, set } = this.state();
    if (set) this.commit({ required, set: { ...set, atLeast } });
  }

  /** Set (or clear, with null) the minimum roll for a goal stat, wherever it sits. */
  setMin(id: string, min: number | null): void {
    const apply = (list: readonly ValueConstraint[]) =>
      list.map((c) => (c.typeId === id ? { typeId: id, min: min ?? undefined } : c));
    const { required, set } = this.state();
    this.commit({ required: apply(required), set: set && { ...set, stats: apply(set.stats) } });
  }

  clear(): void {
    this.commit(EMPTY_GOAL);
  }

  private commitSet(required: readonly ValueConstraint[], stat: ValueConstraint): void {
    const set: StatSet = this.state().set ?? { atLeast: 1, stats: [] };
    this.commit({ required, set: { atLeast: set.atLeast, stats: [...set.stats, stat] } });
  }

  private commit(goal: Goal): void {
    const next = { required: goal.required, set: normalizeSet(goal.required.length, goal.set) };
    this.state.set(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      /* storage unavailable — ignore */
    }
  }

  private load(): Goal {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return parseGoal(JSON.parse(raw));
      const legacy = localStorage.getItem(LEGACY_STORAGE_KEY);
      if (legacy) return plainGoal(constraints(JSON.parse(legacy)));
    } catch {
      /* ignore malformed */
    }
    return EMPTY_GOAL;
  }
}

function constraints(value: unknown): ValueConstraint[] {
  return Array.isArray(value) ? value.filter((c) => c && typeof c.typeId === 'string') : [];
}

function parseGoal(value: { required?: unknown; set?: Partial<StatSet> | null }): Goal {
  const required = constraints(value?.required);
  const stats = constraints(value?.set?.stats);
  return {
    required,
    set: normalizeSet(required.length, { atLeast: Number(value?.set?.atLeast) || 1, stats }),
  };
}
