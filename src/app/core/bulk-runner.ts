import { EchoState, Goal, SubstatRoll, ValueConstraint } from './models';
import { goalIds as idsOfGoal, goalStats, hasLanded } from './goal';
import { addTubes, CostLedger } from './cost';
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
import { TUNE_SHELL_COST, TUNE_TUNER_COST, TubePolicy, tubesExp } from '../data/economy.config';
import { Strategy, evaluateRules } from './strategy';

/** True when the echo carries every required stat and enough of the set, each meeting its minimum. */
export function matchesGoal(echo: EchoState, goal: Goal): boolean {
  const lands = (c: ValueConstraint) => hasLanded(c, echo.substats);
  if (!goal.required.every(lands)) return false;
  return !goal.set || goal.set.stats.filter(lands).length >= goal.set.atLeast;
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
  goal: Goal,
  strategy: Strategy,
  rng: Rng,
  policy: TubePolicy = 'smallest-exact',
): Generator<CraftResult> {
  const feeds = milestoneFeeds(policy);
  const goalIds = idsOfGoal(goal);
  goalStats(goal).forEach((c) => statById(c.typeId)); // fail fast on an unknown goal stat id

  while (true) {
    let echo = createEcho();
    let tubes: Record<string, number> = {};
    let tuners = 0;
    let shell = 0;
    const reveals: SubstatRoll[] = [];
    let discarded = false;

    for (const counts of feeds) {
      const before = echo.xp;
      echo = feedXp(echo, tubesExp(counts));
      shell += feedShellCost(echo.xp - before);
      tubes = addTubes(tubes, counts);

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
