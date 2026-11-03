import { EchoState, SubstatRoll } from './models';
import { addTubes } from './cost';
import { Rng, rollValue, weightedIndex } from './rng';
import { MAX_SUBSTATS, STAT_TYPES } from '../data/substats.data';
import {
  CUMULATIVE_EXP,
  LEVELS_PER_SUBSTAT,
  MAX_LEVEL,
  SHELL_PER_EXP,
  TUNE_SHELL_COST,
  transducerCost,
  TubePolicy,
  tubeCounts,
  tubesExp,
} from '../data/economy.config';

/** Create a fresh, level-0, un-tuned echo. */
export function createEcho(): EchoState {
  return { xp: 0, substats: [] };
}

/** Current level implied by accumulated XP (highest level whose threshold is met). */
export function levelOf(echo: EchoState): number {
  let level = 0;
  for (let l = 1; l < CUMULATIVE_EXP.length; l++) {
    if (echo.xp >= CUMULATIVE_EXP[l]) level = l;
    else break;
  }
  return level;
}

export function isMaxLevel(echo: EchoState): boolean {
  return levelOf(echo) >= MAX_LEVEL;
}

/** Cumulative XP needed to reach a given level. */
export function xpForLevel(level: number): number {
  return CUMULATIVE_EXP[Math.max(0, Math.min(level, MAX_LEVEL))];
}

/** XP still required to reach the next level (0 if already maxed). */
export function xpToNextLevel(echo: EchoState): number {
  const level = levelOf(echo);
  if (level >= MAX_LEVEL) return 0;
  return xpForLevel(level + 1) - echo.xp;
}

/** The next +5 level that unlocks a substat slot (or null if none remain). */
export function nextMilestoneLevel(echo: EchoState): number | null {
  const next = (Math.floor(levelOf(echo) / LEVELS_PER_SUBSTAT) + 1) * LEVELS_PER_SUBSTAT;
  return next <= MAX_LEVEL ? next : null;
}

/** How many substat slots are unlocked (level ÷ 5). */
export function unlockedSlots(echo: EchoState): number {
  return Math.min(Math.floor(levelOf(echo) / LEVELS_PER_SUBSTAT), MAX_SUBSTATS);
}

/** True if there is an unlocked-but-unfilled substat slot ready to tune. */
export function canTune(echo: EchoState): boolean {
  return echo.substats.length < unlockedSlots(echo);
}

/** Add Echo EXP (clamped to the max level). Returns a new state. */
export function feedXp(echo: EchoState, amount: number): EchoState {
  if (amount <= 0) return echo;
  return { ...echo, xp: Math.min(xpForLevel(MAX_LEVEL), echo.xp + amount) };
}

/** Shell Credit cost of feeding a given amount of Echo EXP. */
export function feedShellCost(amount: number): number {
  return Math.round(amount * SHELL_PER_EXP);
}

/** Draw one type uniformly among those not taken, then roll its value. */
function rollNewSubstat(taken: ReadonlySet<string>, rng: Rng): SubstatRoll {
  const pool = STAT_TYPES.filter((t) => !taken.has(t.id));
  const type =
    pool[
      weightedIndex(
        pool.map(() => 1),
        rng,
      )
    ];
  return { typeId: type.id, value: rollValue(type.rolls, rng) };
}

/** Result of a single tune, exposing what was revealed and what it cost. */
export interface TuneResult {
  echo: EchoState;
  revealed: SubstatRoll;
  shellSpent: number;
}

/**
 * Reveal the next substat, without replacement: the 1/(13-n) ladder. Costs a flat tune fee.
 * Throws if no slot is available, so callers should gate on {@link canTune}.
 */
export function tuneNext(echo: EchoState, rng: Rng = Math.random): TuneResult {
  if (!canTune(echo)) {
    throw new Error('tuneNext: no unlocked substat slot available');
  }
  const revealed = rollNewSubstat(new Set(echo.substats.map((s) => s.typeId)), rng);
  return {
    echo: { ...echo, substats: [...echo.substats, revealed] },
    revealed,
    shellSpent: TUNE_SHELL_COST,
  };
}

/** True when every substat slot is unlocked and tuned: the Data-Modify precondition. */
export function isFullyTuned(echo: EchoState): boolean {
  return isMaxLevel(echo) && echo.substats.length >= MAX_SUBSTATS;
}

/** Result of a Data-Modify ("Transducer") reroll. */
export interface RerollResult {
  echo: EchoState;
  transducersSpent: number;
}

/**
 * Data-Modify reroll: locked substats keep their type *and* value in place;
 * every unlocked slot redraws — new types drawn without replacement against
 * the locked ones (an unlocked slot may re-draw its old type), new values from
 * each type's distribution.
 *
 * Game rules: only a fully-tuned echo is eligible, and at least one slot
 * must stay unlocked. Throws when either precondition fails.
 */
export function rerollEcho(
  echo: EchoState,
  lockedIds: ReadonlySet<string>,
  rng: Rng = Math.random,
): RerollResult {
  if (!isFullyTuned(echo)) {
    throw new Error('rerollEcho: only a fully-tuned echo can be modified');
  }
  if (lockedIds.size >= echo.substats.length) {
    throw new Error('rerollEcho: at least one substat must stay unlocked');
  }
  for (const id of lockedIds) {
    if (!echo.substats.some((s) => s.typeId === id)) {
      throw new Error(`rerollEcho: locked substat is not on the echo: ${id}`);
    }
  }
  const taken = new Set(lockedIds);
  const substats = echo.substats.map((s) => {
    if (lockedIds.has(s.typeId)) return s;
    const roll = rollNewSubstat(taken, rng);
    taken.add(roll.typeId);
    return roll;
  });
  return { echo: { ...echo, substats }, transducersSpent: transducerCost(lockedIds.size) };
}

/** Feed exactly enough XP to reach the next substat milestone (no-op if none). */
export function feedToNextMilestone(echo: EchoState): EchoState {
  const milestone = nextMilestoneLevel(echo);
  if (milestone == null) return echo;
  const target = xpForLevel(milestone);
  return target > echo.xp ? feedXp(echo, target - echo.xp) : echo;
}

/**
 * The ordered tube feeds that take a fresh echo 0 → max level, one feed per
 * substat milestone (the smallest tube combo for each gap, with XP carryover).
 * Pure and deterministic — the single source of truth for what leveling a fresh
 * echo costs, used by the cost estimates and the bulk runner. The manual store
 * feeds from the echo's current XP instead, which lands on the same tubes.
 */
export function milestoneFeeds(policy: TubePolicy = 'smallest-exact'): Record<string, number>[] {
  const feeds: Record<string, number>[] = [];
  let echo = createEcho();
  while (!isMaxLevel(echo)) {
    const counts = tubeCounts(feedToNextMilestone(echo).xp - echo.xp, policy);
    feeds.push(counts);
    echo = feedXp(echo, tubesExp(counts));
  }
  return feeds;
}

/** Tube/XP plan for crafting one echo 0 → max with carryover (pure, no RNG). */
export function fullCraftPlan(policy: TubePolicy = 'smallest-exact'): {
  tubes: Record<string, number>;
  xp: number;
} {
  const tubes = milestoneFeeds(policy).reduce<Record<string, number>>(addTubes, {});
  return { tubes, xp: xpForLevel(MAX_LEVEL) };
}
