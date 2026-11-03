import { goalProgress } from '../../../core/probability';
import { Goal, SubstatRoll } from '../../../core/models';
import { MAX_SUBSTATS } from '../../../data/substats.data';
import { OddsVerdict } from '../../../shared/probability-readout/probability-readout';

/** What the simulator knows about the echo on screen, for {@link echoVerdict}. */
interface EchoSituation {
  goal: Goal;
  substats: readonly SubstatRoll[];
  isComplete: boolean;
  /** Chance the echo still reaches the goal. */
  reachProbability: number;
}

/**
 * Where a chance stops being the useful answer: a finished echo has either hit
 * the goal or missed it, and an unfinished one may no longer be able to.
 */
export function echoVerdict(echo: EchoSituation): OddsVerdict | null {
  const { total, landed, belowMinimum, missing } = goalProgress(echo.goal, echo.substats);
  if (!total) return null;
  if (echo.isComplete) {
    return landed === total
      ? { title: 'Goal reached', detail: `All ${total} goal stats landed`, reached: true }
      : {
          title: 'Goal missed',
          detail: `${landed} of ${total} goal stats landed. Data Modify can still reroll this echo.`,
          reached: false,
        };
  }
  if (echo.reachProbability > 0) return null;
  const open = MAX_SUBSTATS - echo.substats.length;
  return {
    title: 'Out of reach',
    detail: belowMinimum
      ? `${belowMinimum} goal stat${belowMinimum === 1 ? '' : 's'} rolled below the minimum`
      : `${missing} goal stats missing, but only ${open} slot${open === 1 ? '' : 's'} left`,
    reached: false,
  };
}
