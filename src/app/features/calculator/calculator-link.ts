// type-only: this module is also bundled into the share worker, which must not pull in Angular
import type { Params } from '@angular/router';
import { StatType, ValueConstraint } from '../../core/models';
import { MAX_SUBSTATS, STAT_TYPES, statById } from '../../data/substats.data';

/**
 * The fresh-craft selection a share link must reproduce. Data-Modify
 * (reroll/lock) state is deliberately out of scope — links describe a
 * crafting goal, not an echo in progress.
 */
export interface CalcLinkState {
  readonly chosen: readonly ValueConstraint[];
  readonly advanced: boolean;
}

const STAT_IDS = new Set(STAT_TYPES.map((s) => s.id));

/**
 * Serialize a calculator selection into shareable query params, e.g.
 * `?want=crit_rate:8.1,crit_dmg`. An untouched calculator keeps a bare URL.
 * Min thresholds ride along only while the advanced toggle is on — the URL
 * carries the effective goal, not hidden picker state. There is no separate
 * "advanced" param: a threshold in the URL IS the advanced mode.
 */
export function encodeCalcLink(state: CalcLinkState): Params {
  const want = state.chosen
    .map((c) => (state.advanced && c.min !== undefined ? `${c.typeId}:${c.min}` : c.typeId))
    .join(',');
  return want ? { want } : {};
}

/**
 * Rebuild a selection from query params, tolerating hand-edited or stale
 * URLs: unknown stats and duplicates are dropped, the list is capped at
 * {@link MAX_SUBSTATS}, and min values snap to the stat's real roll ladder.
 * Any surviving min switches the advanced toggle on.
 */
export function decodeCalcLink(params: Params): CalcLinkState {
  const chosen: ValueConstraint[] = [];
  let sawMin = false;
  for (const token of splitParam(params['want'])) {
    if (chosen.length >= MAX_SUBSTATS) break;
    const [id, rawMin] = token.split(':');
    if (!STAT_IDS.has(id) || chosen.some((c) => c.typeId === id)) continue;
    const min = rawMin === undefined ? undefined : snapMin(statById(id), Number(rawMin));
    if (min === undefined) {
      chosen.push({ typeId: id });
    } else {
      sawMin = true;
      chosen.push({ typeId: id, min });
    }
  }

  return { chosen, advanced: sawMin };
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
