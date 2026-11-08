import { GoalRoute } from '../../core/routes';
import { farmValue } from '../../core/farm-value';
import { estimateAdaptiveReroll } from '../../core/reroll-estimate';
import { rerollGoalProbability } from '../../core/probability';
import { premiumTubes } from '../../data/economy.config';
import { decodeCalcLink, encodeCalcLink } from '../calculator/calculator-link';
import { DOUBLE_CRIT, GUIDES, guideBySlug, guidePath } from './guide-list';
import {
  EXTRA_LOCK,
  GuideBody,
  RARE_ROLL,
  SCRAP_GOALS,
  farmRoutes,
  farmVsModify,
  guideBody,
  needOneMore,
  transducerPulls,
} from './guide-content';

/** Every string that a guide page prints. */
function allText(body: GuideBody): string[] {
  return [
    body.answer,
    ...body.sections.flatMap((s) => [
      s.title,
      ...s.lines,
      ...(s.notes ?? []),
      ...(s.table ? [s.table.caption, ...s.table.head, ...s.table.rows.flat()] : []),
    ]),
  ];
}

const tubes = (r: GoalRoute) => premiumTubes(r.ledger.tubes);

describe('guides', () => {
  it('gives each guide its own slug, and a page body', () => {
    expect(new Set(GUIDES.map((g) => g.slug)).size).toBe(GUIDES.length);
    for (const guide of GUIDES) {
      expect(guideBySlug(guide.slug)).toBe(guide);
      expect(guidePath(guide.slug)).toBe(`/guides/${guide.slug}`);
      expect(guideBody(guide.slug)?.sections.length).toBeGreaterThan(0);
    }
    expect(guideBody('no-such-guide')).toBeUndefined();
  });

  it('prints no broken number in any text', () => {
    for (const guide of GUIDES) {
      const text = [guide.title, guide.description, ...allText(guideBody(guide.slug)!)];
      for (const line of text) expect(line).not.toMatch(/NaN|undefined|Infinity|\$\{/);
    }
  });

  it('keeps each goal through the calculator link, so the button and the card show it', () => {
    for (const guide of GUIDES) {
      expect(decodeCalcLink(encodeCalcLink(guide.goal))).toEqual(guide.goal);
    }
  });

  it('answers with the numbers that the community checks against', () => {
    expect(guideBody('double-crit-odds')!.answer).toMatch(/^12\.82%, about 1 in 7\.80 echoes/);
    expect(guideBySlug('perfect-echo-odds')!.description).toContain('1 in 1,287');
    expect(guideBySlug('perfect-echo-odds')!.description).toContain('1 in 57.9B');
    expect(guideBySlug('max-crit-roll-odds')!.description).toContain('1 in 8,667');
  });

  it('keeps the tune & scrap claims true: fewer tubes, more echoes, more Tuners', () => {
    for (const goal of SCRAP_GOALS) {
      const { max, scrap } = farmRoutes(goal);
      expect(tubes(scrap)).toBeLessThan(tubes(max));
      expect(scrap.expectedEchoes).toBeGreaterThan(max.expectedEchoes);
      expect(scrap.ledger.tuners).toBeGreaterThan(max.ledger.tuners);
    }
  });

  it('keeps the tune & scrap answer true: scrapping needs more Tacet runs, for its Tuners', () => {
    for (const goal of SCRAP_GOALS) {
      const { max, scrap } = farmRoutes(goal);
      expect(farmValue(scrap.ledger).runs).toBeGreaterThan(farmValue(max.ledger).runs);
      expect(farmValue(scrap.ledger).tunerBound).toBe(true);
    }
  });

  it('keeps the Data Modify claim true: a lock the goal does not need lowers the chance', () => {
    expect(rerollGoalProbability(DOUBLE_CRIT, EXTRA_LOCK.with).probability).toBeLessThan(
      rerollGoalProbability(DOUBLE_CRIT, EXTRA_LOCK.without).probability,
    );
    expect(estimateAdaptiveReroll(DOUBLE_CRIT, EXTRA_LOCK.with)).toBeGreaterThan(
      estimateAdaptiveReroll(DOUBLE_CRIT, EXTRA_LOCK.without),
    );
  });

  it('keeps the Data Modify claim true: 1 or 2 locks are the cheap ones, and 3 and 4 cost more', () => {
    const [one, two, three, four] = [1, 2, 3, 4].map((locks) => needOneMore(locks).expected);
    expect(Math.max(one, two)).toBeLessThan(three);
    expect(three).toBeLessThan(four);
    // a minimum value on the missing stat multiplies the cost
    expect(needOneMore(1, 16.2).expected).toBeGreaterThan(one);
  });

  it('keeps the Data Modify claim true: a kept rare roll saves far more echoes per Transducer', () => {
    const plainCrit = farmVsModify(DOUBLE_CRIT, new Set());
    const rare = farmVsModify(RARE_ROLL.goal, RARE_ROLL.locked);
    const perTransducer = (r: typeof rare) => r.savedEchoes / r.transducers;
    expect(perTransducer(rare)).toBeGreaterThan(10 * perTransducer(plainCrit));
    for (const r of [plainCrit, rare]) {
      expect(r.savedTuners).toBeGreaterThan(0);
      expect(r.savedTubes).toBeGreaterThan(0);
    }
  });

  it('prices a Transducer in pulls from the shop prices: 3.75 at the low price, 7.5 at the full', () => {
    expect(transducerPulls(1)).toEqual({ low: 3.75, full: 7.5 });
  });
});
