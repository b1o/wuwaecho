// type-only: this module is also bundled into the share worker, which must not pull in Angular
import type { Params } from '@angular/router';
import { Goal, StatSet, StatType, ValueConstraint } from '../../core/models';
import { EMPTY_GOAL, MAX_SET_STATS, normalizeSet } from '../../core/goal';
import { MAX_SUBSTATS, STAT_TYPES, statById } from '../../data/substats.data';

const STAT_IDS = new Set(STAT_TYPES.map((s) => s.id));

/** Separates a set's N from its stats, because a stat's minimum already uses ":". */
const AT_LEAST_MARK = '~';

function encodeStats(stats: readonly ValueConstraint[]): string {
  return stats.map((c) => (c.min !== undefined ? `${c.typeId}:${c.min}` : c.typeId)).join(',');
}

/**
 * Serialize a goal into shareable query params, e.g.
 * `?want=crit_rate:8.1,crit_dmg&any=1~atk_pct,energy`. Data Modify state stays out of
 * scope: links describe a crafting goal, not an echo in progress. No goal, no params.
 */
export function encodeCalcLink(goal: Goal): Params {
  const params: Params = {};
  if (goal.required.length) params['want'] = encodeStats(goal.required);
  if (goal.set) params['any'] = `${goal.set.atLeast}${AT_LEAST_MARK}${encodeStats(goal.set.stats)}`;
  return params;
}

/**
 * Cache-buster for the card image. The image is served immutable for a week and
 * crawlers key their caches on the exact URL, so bump this whenever the card
 * changes (design, labels, or a fix) to force every crawler to refetch.
 */
const CARD_VERSION = '6';

/** Where the 1200×630 card for these share params lives, on any origin of the site. */
export function cardImagePath(params: Params): string {
  return `/og.png?${new URLSearchParams(params)}&v=${CARD_VERSION}`;
}

/**
 * Rebuild a goal from query params, tolerating hand-edited or stale URLs: unknown stats
 * and duplicates are dropped, each list is capped, min values snap to the stat's real
 * roll ladder, and the set's N is kept in range.
 */
export function decodeCalcLink(params: Params): Goal {
  const seen = new Set<string>();
  const required = decodeStats(params['want'], MAX_SUBSTATS, seen);
  const any = typeof params['any'] === 'string' ? params['any'] : '';
  const mark = any.indexOf(AT_LEAST_MARK);
  if (mark < 0) return required.length ? { required, set: null } : EMPTY_GOAL;
  const stats = decodeStats(any.slice(mark + 1), MAX_SET_STATS, seen);
  const set: StatSet = { atLeast: Number(any.slice(0, mark)) || 1, stats };
  // a set needs at least one free slot, so one that can't fit is dropped with its stats
  const fits = required.length < MAX_SUBSTATS;
  return { required, set: fits ? normalizeSet(required.length, set) : null };
}

function decodeStats(raw: unknown, cap: number, seen: Set<string>): ValueConstraint[] {
  const stats: ValueConstraint[] = [];
  for (const token of splitParam(raw)) {
    if (stats.length >= cap) break;
    const [id, rawMin] = token.split(':');
    if (!STAT_IDS.has(id) || seen.has(id)) continue;
    seen.add(id);
    const min = rawMin === undefined ? undefined : snapMin(statById(id), Number(rawMin));
    stats.push(min === undefined ? { typeId: id } : { typeId: id, min });
  }
  return stats;
}

function splitParam(raw: unknown): string[] {
  return typeof raw === 'string' ? raw.split(',').filter(Boolean) : [];
}

/** Nearest value on the stat's roll ladder (ties go low), or undefined for non-numbers. */
function snapMin(stat: StatType, raw: number): number | undefined {
  if (!Number.isFinite(raw)) return undefined;
  let best: number | undefined;
  let bestDistance = Infinity;
  for (const bucket of stat.rolls) {
    const distance = Math.abs(bucket.value - raw);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = bucket.value;
    }
  }
  return best;
}
