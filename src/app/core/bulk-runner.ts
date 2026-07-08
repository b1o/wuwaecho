import { EchoState, SubstatRoll, ValueConstraint } from './models';
import { CostLedger } from './cost';
import { Rng } from './rng';
import {
  canTune,
  createEcho,
  feedShellCost,
  feedXp,
  milestoneFeeds,
  tuneNext,
} from './echo-engine';
import { statById } from '../data/substats.data';
import {
  DEFAULT_RARITY,
  TUNE_SHELL_COST,
  TUNE_TUNER_COST,
  TubePolicy,
  tubesExp,
} from '../data/economy.config';
import { Strategy, evaluateRules } from './strategy';

/** The lowest roll value of a stat that satisfies a min threshold (for goal checks). */
function meetsMin(roll: SubstatRoll, min: number | undefined): boolean {
  return min == null || roll.value >= min;
}

/** True when the echo carries every goal stat, each meeting its value threshold. */
export function matchesGoal(echo: EchoState, goal: readonly ValueConstraint[]): boolean {
  return goal.every((c) => {
    const roll = echo.substats.find((s) => s.typeId === c.typeId);
    return !!roll && meetsMin(roll, c.min);
  });
}

/** Outcome of crafting one echo in a bulk run. */
export interface CraftResult {
  /** Final echo state — partial when discarded mid-craft (strategy scrap). */
  readonly echo: EchoState;
  /** What THIS echo consumed (always 1 echo; partial tubes/tuners on a scrap). */
  readonly ledger: CostLedger;
  /** The substats revealed, in tune order — for stat-frequency tracking. */
  readonly reveals: readonly SubstatRoll[];
  /** Whether the finished echo satisfies the goal. */
  readonly hit: boolean;
}

/**
 * Craft echoes forever, one per iteration: feed each substat milestone, tune the
 * unlocked slot, and (with a non-empty {@link Strategy}) scrap early when a rule
 * fails. Pure and seedable — the service paces and cancels it.
 */
export function* runCrafts(
  goal: readonly ValueConstraint[],
  strategy: Strategy,
  rng: Rng,
  policy: TubePolicy = 'smallest-exact',
): Generator<CraftResult> {
  const feeds = milestoneFeeds(DEFAULT_RARITY, policy);
  const goalIds = new Set(goal.map((c) => c.typeId));
  goal.forEach((c) => statById(c.typeId)); // fail fast on an unknown goal stat id

  while (true) {
    let echo = createEcho(DEFAULT_RARITY);
    let tubes: Record<string, number> = {};
    let tuners = 0;
    let shell = 0;
    const reveals: SubstatRoll[] = [];
    let discarded = false;

    for (const counts of feeds) {
      const before = echo.xp;
      echo = feedXp(echo, tubesExp(counts));
      shell += feedShellCost(echo.xp - before);
      for (const [id, n] of Object.entries(counts)) tubes[id] = (tubes[id] ?? 0) + n;

      if (canTune(echo)) {
        const res = tuneNext(echo, rng);
        echo = res.echo;
        reveals.push(res.revealed);
        tuners += TUNE_TUNER_COST;
        shell += TUNE_SHELL_COST;
      }

      if (evaluateRules(strategy, reveals, goalIds) === 'discard') {
        discarded = true;
        break;
      }
    }

    const ledger: CostLedger = { echoes: 1, tubes, tuners, transducers: 0, shell };
    yield { echo, ledger, reveals, hit: !discarded && matchesGoal(echo, goal) };
  }
}
