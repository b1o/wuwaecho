import { Goal, StatSet, SubstatRoll, ValueConstraint } from './models';
import { MAX_SUBSTATS, formatStatValue, statById } from '../data/substats.data';

/** The most stats one "at least N of" set can offer. Keeps the exact math cheap. */
export const MAX_SET_STATS = 6;

export const EMPTY_GOAL: Goal = { required: [], set: null };

/** A goal with no "at least N of" set. */
export function plainGoal(required: readonly ValueConstraint[]): Goal {
  return { required, set: null };
}

/** Every stat the goal mentions, required or optional. */
export function goalStats(goal: Goal): readonly ValueConstraint[] {
  return goal.set ? [...goal.required, ...goal.set.stats] : goal.required;
}

export function goalIds(goal: Goal): Set<string> {
  return new Set(goalStats(goal).map((c) => c.typeId));
}

/** How many of an echo's slots the goal needs: each required stat, plus the set's N. */
export function goalSlots(goal: Goal): number {
  return goal.required.length + (goal.set?.atLeast ?? 0);
}

/**
 * The most a set of this size can ask for beside these required stats. It is at least
 * 1 for a set that has stats, so an overfull goal still reads as a goal.
 */
export function maxAtLeast(requiredCount: number, statCount: number): number {
  return Math.max(1, Math.min(statCount, MAX_SUBSTATS - requiredCount));
}

/** A set with its N kept in range, or null when it has no stats left. */
export function normalizeSet(required: number, set: StatSet | null): StatSet | null {
  if (!set?.stats.length) return null;
  const atLeast = Math.min(Math.max(1, set.atLeast), maxAtLeast(required, set.stats.length));
  return { atLeast, stats: set.stats };
}

/** What the goal still asks for, once the echo keeps these stats. */
export function remainingGoal(goal: Goal, kept: ReadonlySet<string>): Goal {
  const open = (c: ValueConstraint) => !kept.has(c.typeId);
  const required = goal.required.filter(open);
  if (!goal.set) return { required, set: null };
  const stats = goal.set.stats.filter(open);
  const atLeast = goal.set.atLeast - (goal.set.stats.length - stats.length);
  return { required, set: atLeast > 0 ? { atLeast, stats } : null };
}

/** The kept stats with this one flipped; a new stat stays out once `max` are kept. */
export function toggleKept(
  kept: ReadonlySet<string>,
  id: string,
  max: number,
): ReadonlySet<string> {
  const next = new Set(kept);
  if (!next.delete(id) && next.size < max) next.add(id);
  return next;
}

/** True when a roll of this stat counts toward the goal. */
export function meetsMin(roll: SubstatRoll, min: number | undefined): boolean {
  return min == null || roll.value >= min;
}

/** True when these rolls hold the stat, at or above its minimum. */
export function hasLanded(c: ValueConstraint, rolls: readonly SubstatRoll[]): boolean {
  const roll = rolls.find((r) => r.typeId === c.typeId);
  return !!roll && meetsMin(roll, c.min);
}

/** The stat with its minimum, when it has one: "Crit. Rate ≥ 8.1%". */
export function describeConstraint(c: ValueConstraint): string {
  const stat = statById(c.typeId);
  return c.min === undefined ? stat.label : `${stat.label} ≥ ${formatStatValue(stat, c.min)}`;
}

/** "A", "A and B", or "A, B, and C". */
function listInWords(items: readonly string[], word: 'and' | 'or'): string {
  if (items.length < 3) return items.join(` ${word} `);
  return `${items.slice(0, -1).join(', ')}, ${word} ${items[items.length - 1]}`;
}

/**
 * The goal in words: "Crit. Rate and at least 1 of ATK% or Energy Regen". A set that
 * leaves no choice, such as "at least 1 of" one stat, reads as plain required stats.
 */
export function describeGoal(
  goal: Goal,
  statText: (c: ValueConstraint) => string = (c) => statById(c.typeId).label,
): string {
  const required = goal.required.map(statText);
  const { set } = goal;
  if (!set) return listInWords(required, 'and');
  const choices = set.stats.map(statText);
  if (set.atLeast >= choices.length) return listInWords([...required, ...choices], 'and');
  const setText = `at least ${set.atLeast} of ${listInWords(choices, 'or')}`;
  return listInWords([...required, setText], 'and');
}
