import {
  fullEchoProbability,
  nCr,
  nextSubstatProbability,
  rerollHitDistribution,
  rerollProbability,
  typeSetProbability,
  valueConstraintProbability,
} from './probability';
import { STAT_TYPES } from '../data/substats.data';

describe('nCr', () => {
  it('computes binomial coefficients', () => {
    expect(nCr(13, 5)).toBe(1287);
    expect(nCr(10, 2)).toBe(45);
    expect(nCr(8, 0)).toBe(1);
    expect(nCr(5, 6)).toBe(0);
  });
});

describe('typeSetProbability (matches the official sheet)', () => {
  it('5 chosen stats → 1 / 1287', () => {
    expect(typeSetProbability(5)).toBeCloseTo(1 / 1287, 12);
  });
  it('1 chosen stat → 5 / 13', () => {
    expect(typeSetProbability(1)).toBeCloseTo(5 / 13, 12);
  });
  it('2 chosen stats → C(11,3)/C(13,5)', () => {
    expect(typeSetProbability(2)).toBeCloseTo(nCr(11, 3) / 1287, 12);
  });
  it('0 chosen → 1, and >slots → 0', () => {
    expect(typeSetProbability(0)).toBe(1);
    expect(typeSetProbability(6)).toBe(0);
  });
});

describe('nextSubstatProbability (the 1/(13-n) ladder)', () => {
  it('reproduces the sheet percentages', () => {
    const pct = (n: number) => nextSubstatProbability(n) * 100;
    expect(pct(0)).toBeCloseTo(7.6923, 3);
    expect(pct(1)).toBeCloseTo(8.3333, 3);
    expect(pct(2)).toBeCloseTo(9.0909, 3);
    expect(pct(3)).toBeCloseTo(10.0, 3);
    expect(pct(4)).toBeCloseTo(11.1111, 3);
  });
});

describe('value distributions', () => {
  it('every stat’s roll weights sum to 1', () => {
    for (const stat of STAT_TYPES) {
      const sum = stat.rolls.reduce((a, b) => a + b.weight, 0);
      expect(sum).toBeCloseTo(1, 10);
    }
  });
});

describe('valueConstraintProbability', () => {
  it('crit dmg ≥ 18.6% → top 3 buckets (8+3+3)%', () => {
    expect(valueConstraintProbability({ typeId: 'crit_dmg', min: 18.6 })).toBeCloseTo(
      (8 + 3 + 3) / 99.9999,
      6,
    );
  });
  it('no min → 1', () => {
    expect(valueConstraintProbability({ typeId: 'crit_dmg' })).toBe(1);
  });
});

describe('rerollProbability (Data Modify)', () => {
  it('is a fresh draw over the shrunken pool: 1 lock → 4 slots from 12 types', () => {
    const r = rerollProbability(
      [{ typeId: 'crit_rate' }, { typeId: 'crit_dmg' }],
      new Set(['crit_rate']),
    );
    expect(r.probability).toBeCloseTo(4 / 12, 12); // symmetric: r/pool per single stat
  });

  it('4 locks leave a single-slot draw from 9 types', () => {
    const goal = ['crit_rate', 'crit_dmg', 'atk_pct', 'energy', 'skill_pct'].map((typeId) => ({
      typeId,
    }));
    const r = rerollProbability(goal, new Set(['crit_dmg', 'atk_pct', 'energy', 'skill_pct']));
    expect(r.probability).toBeCloseTo(1 / 9, 12);
  });

  it('everything wanted already locked → certainty', () => {
    const r = rerollProbability([{ typeId: 'crit_rate' }], new Set(['crit_rate']));
    expect(r.probability).toBe(1);
  });

  it('locked stats skip their value thresholds', () => {
    const r = rerollProbability(
      [
        { typeId: 'crit_dmg', min: 21.0 },
        { typeId: 'crit_rate', min: 10.5 },
      ],
      new Set(['crit_dmg']),
    );
    // only crit_rate still rolls: type 4/12 × its top-bucket value chance
    expect(r.probability).toBeCloseTo((4 / 12) * (3 / 99.9999), 10);
  });
});

describe('rerollHitDistribution', () => {
  it('is hypergeometric without thresholds (0 locks, 2 wanted)', () => {
    const exact = rerollHitDistribution(
      [{ typeId: 'crit_rate' }, { typeId: 'crit_dmg' }],
      new Set(),
    );
    // exactly j = C(2,j)·C(11,5−j)/C(13,5)
    expect(exact[0]).toBeCloseTo(nCr(11, 5) / 1287, 12);
    expect(exact[1]).toBeCloseTo((2 * nCr(11, 4)) / 1287, 12);
    expect(exact[2]).toBeCloseTo(nCr(11, 3) / 1287, 12);
    expect(exact.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 12);
  });

  it('matches the 2-locks / 3-wanted worked example', () => {
    const wanted = ['atk_pct', 'energy', 'skill_pct'].map((typeId) => ({ typeId }));
    const exact = rerollHitDistribution(wanted, new Set(['crit_rate', 'crit_dmg']));
    // pool 11, draw 3: exactly j = C(3,j)·C(8,3−j)/C(11,3)
    expect(exact[3]).toBeCloseTo(1 / 165, 12);
    expect(exact[2]).toBeCloseTo(24 / 165, 12);
    expect(1 - exact[0]).toBeCloseTo(109 / 165, 12); // at least 1
  });

  it('thresholds scale each drawn stat independently', () => {
    const exact = rerollHitDistribution([{ typeId: 'crit_dmg', min: 21.0 }], new Set());
    // one wanted with a top-roll requirement: P(hit) = draw/pool × q
    expect(exact[1]).toBeCloseTo((5 / 13) * (3 / 99.9999), 10);
  });

  it('the all-wanted tail equals rerollProbability', () => {
    const wanted = [{ typeId: 'crit_rate' }, { typeId: 'crit_dmg', min: 18.6 }];
    const locked = new Set(['hp_pct']);
    const exact = rerollHitDistribution(wanted, locked);
    expect(exact[2]).toBeCloseTo(rerollProbability(wanted, locked).probability, 12);
  });
});

describe('fullEchoProbability', () => {
  it('types-only equals the combinatorial factor', () => {
    const r = fullEchoProbability([
      { typeId: 'crit_rate' },
      { typeId: 'crit_dmg' },
      { typeId: 'atk_pct' },
    ]);
    expect(r.valueProbability).toBe(1);
    expect(r.probability).toBeCloseTo(nCr(10, 2) / 1287, 12);
    expect(r.oneIn).toBeCloseTo(1287 / nCr(10, 2), 6);
  });

  it('value constraints multiply onto the type factor', () => {
    const r = fullEchoProbability([
      { typeId: 'crit_rate', min: 10.5 },
      { typeId: 'crit_dmg', min: 21.0 },
    ]);
    const expectedType = nCr(11, 3) / 1287;
    const expectedValue = (3 / 99.9999) * (3 / 99.9999);
    expect(r.typeProbability).toBeCloseTo(expectedType, 12);
    expect(r.valueProbability).toBeCloseTo(expectedValue, 10);
    expect(r.probability).toBeCloseTo(expectedType * expectedValue, 12);
  });
});
