import { EchoState, Rarity, SubstatRoll } from './models';
import { Rng, rollValue, weightedIndex } from './rng';
import { STAT_TYPES } from '../data/substats.data';
import {
  DEFAULT_RARITY,
  LEVELS_PER_SUBSTAT,
  RARITIES,
  SHELL_PER_EXP,
  TUNE_SHELL_COST,
  transducerCost,
  TubePolicy,
  tubeCounts,
  tubesExp,
} from '../data/economy.config';

/** Create a fresh, level-0, un-tuned echo of the given rarity. */
export function createEcho(rarity: Rarity = DEFAULT_RARITY): EchoState {
  return { rarity, xp: 0, substats: [] };
}

/** Current level implied by accumulated XP (highest level whose threshold is met). */
export function levelOf(echo: EchoState): number {
  const ladder = RARITIES[echo.rarity].cumulativeExp;
  let level = 0;
  for (let l = 1; l < ladder.length; l++) {
    if (echo.xp >= ladder[l]) level = l;
    else break;
  }
  return level;
}

export function maxLevel(echo: EchoState): number {
  return RARITIES[echo.rarity].maxLevel;
}

export function isMaxLevel(echo: EchoState): boolean {
  return levelOf(echo) >= maxLevel(echo);
}

/** Cumulative XP needed to reach a given level for this echo's rarity. */
export function xpForLevel(rarity: Rarity, level: number): number {
  const ladder = RARITIES[rarity].cumulativeExp;
  return ladder[Math.max(0, Math.min(level, ladder.length - 1))];
}

/** XP still required to reach the next level (0 if already maxed). */
export function xpToNextLevel(echo: EchoState): number {
  const level = levelOf(echo);
  if (level >= maxLevel(echo)) return 0;
  return xpForLevel(echo.rarity, level + 1) - echo.xp;
}

/** The next +5 level that unlocks a substat slot (or null if none remain). */
export function nextMilestoneLevel(echo: EchoState): number | null {
  const level = levelOf(echo);
  const slots = RARITIES[echo.rarity].substatSlots;
  const next = (Math.floor(level / LEVELS_PER_SUBSTAT) + 1) * LEVELS_PER_SUBSTAT;
  return next <= slots * LEVELS_PER_SUBSTAT && next <= maxLevel(echo) ? next : null;
}

/** How many substat slots are unlocked (level ÷ 5, capped at rarity slots). */
export function unlockedSlots(echo: EchoState): number {
  const byLevel = Math.floor(levelOf(echo) / LEVELS_PER_SUBSTAT);
  return Math.min(byLevel, RARITIES[echo.rarity].substatSlots);
}

/** True if there is an unlocked-but-unfilled substat slot ready to tune. */
export function canTune(echo: EchoState): boolean {
  return echo.substats.length < unlockedSlots(echo);
}

/** Add Echo EXP (clamped to the rarity's max). Returns a new state. */
export function feedXp(echo: EchoState, amount: number): EchoState {
  if (amount <= 0) return echo;
  const cap = xpForLevel(echo.rarity, maxLevel(echo));
  return { ...echo, xp: Math.min(cap, echo.xp + amount) };
}

/** Shell Credit cost of feeding a given amount of Echo EXP. */
export function feedShellCost(amount: number): number {
  return Math.round(amount * SHELL_PER_EXP);
}

/** Result of a single tune, exposing what was revealed and what it cost. */
export interface TuneResult {
  echo: EchoState;
  revealed: SubstatRoll;
  shellSpent: number;
}

/**
 * Reveal the next substat: draw a type uniformly among the not-yet-present
 * types (without replacement), then roll its value. Costs a flat tune fee.
 *
 * Throws if no slot is available — callers should gate on {@link canTune}.
 */
export function tuneNext(echo: EchoState, rng: Rng = Math.random): TuneResult {
  if (!canTune(echo)) {
    throw new Error('tuneNext: no unlocked substat slot available');
  }
  const present = new Set(echo.substats.map((s) => s.typeId));
  const pool = STAT_TYPES.filter((s) => !present.has(s.id));
  // Equal weight per remaining type ⇒ the 1/(13-n) ladder.
  const idx = weightedIndex(
    pool.map(() => 1),
    rng,
  );
  const type = pool[idx];
  const revealed: SubstatRoll = { typeId: type.id, value: rollValue(type.rolls, rng) };
  return {
    echo: { ...echo, substats: [...echo.substats, revealed] },
    revealed,
    shellSpent: TUNE_SHELL_COST,
  };
}

/** True when every substat slot is unlocked and tuned — the Data-Modify precondition. */
export function isFullyTuned(echo: EchoState): boolean {
  return isMaxLevel(echo) && echo.substats.length >= RARITIES[echo.rarity].substatSlots;
}

/** Result of a Data-Modify ("Transducer") reroll. */
export interface RerollResult {
  echo: EchoState;
  /** The freshly drawn substats, in slot order. */
  rerolled: SubstatRoll[];
  transducersSpent: number;
}

/**
 * Data-Modify reroll: locked substats keep their type *and* value in place;
 * every unlocked slot redraws — new types drawn without replacement against
 * the locked ones (an unlocked slot may re-draw its old type), new values from
 * each type's distribution.
 *
 * Game rules: only a fully-tuned 5★ echo is eligible, and at least one slot
 * must stay unlocked. Throws when either precondition fails.
 */
export function rerollEcho(
  echo: EchoState,
  lockedIds: ReadonlySet<string>,
  rng: Rng = Math.random,
): RerollResult {
  if (echo.rarity !== 5 || !isFullyTuned(echo)) {
    throw new Error('rerollEcho: only a fully-tuned 5★ echo can be modified');
  }
  if (lockedIds.size >= echo.substats.length) {
    throw new Error('rerollEcho: at least one substat must stay unlocked');
  }
  for (const id of lockedIds) {
    if (!echo.substats.some((s) => s.typeId === id)) {
      throw new Error(`rerollEcho: locked substat is not on the echo: ${id}`);
    }
  }
  const taken = new Set([...lockedIds]);
  const rerolled: SubstatRoll[] = [];
  const substats = echo.substats.map((s) => {
    if (lockedIds.has(s.typeId)) return s;
    const pool = STAT_TYPES.filter((t) => !taken.has(t.id));
    const type =
      pool[
        weightedIndex(
          pool.map(() => 1),
          rng,
        )
      ];
    taken.add(type.id);
    const roll: SubstatRoll = { typeId: type.id, value: rollValue(type.rolls, rng) };
    rerolled.push(roll);
    return roll;
  });
  return {
    echo: { ...echo, substats },
    rerolled,
    transducersSpent: transducerCost(lockedIds.size),
  };
}

/** Feed exactly enough XP to reach the next substat milestone (no-op if none). */
export function feedToNextMilestone(echo: EchoState): EchoState {
  const milestone = nextMilestoneLevel(echo);
  if (milestone == null) return echo;
  const target = xpForLevel(echo.rarity, milestone);
  return target > echo.xp ? feedXp(echo, target - echo.xp) : echo;
}

/**
 * The ordered tube feeds that take a fresh echo 0 → max level, one feed per
 * substat milestone (the smallest tube combo for each gap, with XP carryover).
 * Pure and deterministic — the single source of truth for what leveling costs,
 * shared by the store's {@link levelAndTuneToMax} and the cost estimates.
 */
export function milestoneFeeds(
  rarity: Rarity = DEFAULT_RARITY,
  policy: TubePolicy = 'smallest-exact',
): Record<string, number>[] {
  const feeds: Record<string, number>[] = [];
  let echo = createEcho(rarity);
  const cap = xpForLevel(rarity, maxLevel(echo));
  let guard = 0;
  while (!isMaxLevel(echo) && guard++ < 50) {
    const milestone = feedToNextMilestone(echo);
    let needed = milestone.xp - echo.xp;
    if (needed <= 0) needed = cap - echo.xp; // no milestone left but not maxed → top off
    if (needed <= 0) break;
    const counts = tubeCounts(needed, policy);
    feeds.push(counts);
    echo = feedXp(echo, tubesExp(counts));
  }
  return feeds;
}

/** Tube/XP plan for crafting one echo 0 → max with carryover (pure, no RNG). */
export function fullCraftPlan(
  rarity: Rarity = DEFAULT_RARITY,
  policy: TubePolicy = 'smallest-exact',
): {
  tubes: Record<string, number>;
  xp: number;
} {
  const tubes: Record<string, number> = {};
  for (const feed of milestoneFeeds(rarity, policy)) {
    for (const [id, n] of Object.entries(feed)) tubes[id] = (tubes[id] ?? 0) + n;
  }
  return { tubes, xp: xpForLevel(rarity, RARITIES[rarity].maxLevel) };
}
