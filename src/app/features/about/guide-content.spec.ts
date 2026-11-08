import { GoalRoute } from '../../core/routes';
import { estimateAdaptiveReroll } from '../../core/reroll-estimate';
import { rerollGoalProbability } from '../../core/probability';
import { premiumTubes } from '../../data/economy.config';
import { decodeCalcLink, encodeCalcLink } from '../calculator/calculator-link';
import { DOUBLE_CRIT, GUIDES, guideBySlug, guidePath } from './guide-list';
import { GuideBody, REROLL_CASES, SCRAP_GOALS, farmRoutes, guideBody } from './guide-content';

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

  it('keeps the Data Modify claim true: extra locks lower the chance and raise the cost', () => {
    const [, one, three] = REROLL_CASES.map((c) => new Set(c.locked));
    expect(rerollGoalProbability(DOUBLE_CRIT, three).probability).toBeLessThan(
      rerollGoalProbability(DOUBLE_CRIT, one).probability,
    );
    expect(estimateAdaptiveReroll(DOUBLE_CRIT, three)).toBeGreaterThan(
      estimateAdaptiveReroll(DOUBLE_CRIT, one),
    );
  });
});
