import { nCr } from './combinatorics';
import { plainGoal } from './goal';
import { Goal, ValueConstraint } from './models';
import {
  fullEchoProbability,
  goalProbability,
  goalProgress,
  goalReachProbability,
  nextSubstatProbability,
  rerollGoalProbability,
  rerollHitDistribution,
  statsStillWanted,
  typeSetProbability,
  valueConstraintProbability,
} from './probability';
import { STAT_TYPES } from '../data/substats.data';

describe('goalReachProbability', () => {
  const goal = [{ typeId: 'crit_rate' }, { typeId: 'crit_dmg' }, { typeId: 'atk_pct' }];

  it('with nothing revealed equals the fresh-echo odds', () => {
    expect(goalReachProbability(plainGoal(goal), []).probability).toBeCloseTo(45 / 1287, 12);
  });

  it('counts revealed goal stats as secured and shrinks the pool', () => {
    const revealed = [
      { typeId: 'skill_pct', value: 9.4 },
      { typeId: 'energy', value: 8.4 },
      { typeId: 'atk_pct', value: 7.9 },
    ];
    // two goal stats left, both must land in the last two slots of a pool of 10
    expect(goalReachProbability(plainGoal(goal), revealed).probability).toBeCloseTo(1 / 45, 12);
  });

  it('is 0 when more goal stats are missing than slots remain', () => {
    const revealed = [
      { typeId: 'hp', value: 320 },
      { typeId: 'def', value: 40 },
      { typeId: 'atk', value: 30 },
    ];
    expect(goalReachProbability(plainGoal(goal), revealed).probability).toBe(0);
  });

  it('is 1 once every goal stat is on the echo', () => {
    const revealed = [
      { typeId: 'crit_rate', value: 6.3 },
      { typeId: 'crit_dmg', value: 12.6 },
      { typeId: 'atk_pct', value: 7.9 },
    ];
    expect(goalReachProbability(plainGoal(goal), revealed).probability).toBe(1);
  });

  it('is 0 when a revealed goal stat rolled below its threshold', () => {
    const strict = [{ typeId: 'crit_rate', min: 8.1 }];
    const low = goalReachProbability(plainGoal(strict), [{ typeId: 'crit_rate', value: 6.3 }]);
    expect(low.probability).toBe(0);
    expect(low.oneIn).toBe(Infinity);
  });

  it('applies thresholds only to the stats still missing', () => {
    const strict = [{ typeId: 'crit_rate', min: 8.1 }, { typeId: 'crit_dmg' }];
    const met = goalReachProbability(plainGoal(strict), [{ typeId: 'crit_rate', value: 8.7 }]);
    expect(met.valueProbability).toBe(1);
    const open = goalReachProbability(plainGoal(strict), [{ typeId: 'crit_dmg', value: 12.6 }]);
    expect(open.valueProbability).toBeCloseTo(0.3, 3); // 8 + 8 + 8 + 3 + 3 of 100
  });
});

describe('goalProgress', () => {
  it('sorts each goal stat into landed, below its minimum, or missing', () => {
    const goal = [{ typeId: 'crit_rate', min: 8.1 }, { typeId: 'crit_dmg' }, { typeId: 'atk_pct' }];
    const revealed = [
      { typeId: 'crit_rate', value: 6.9 },
      { typeId: 'crit_dmg', value: 12.6 },
      { typeId: 'hp', value: 320 },
    ];
    expect(goalProgress(plainGoal(goal), revealed)).toEqual({
      total: 3,
      landed: 1,
      belowMinimum: 1,
      missing: 1,
    });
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

describe('rerollGoalProbability (Data Modify)', () => {
  const rerollRequired = (stats: readonly ValueConstraint[], locked: ReadonlySet<string>) =>
    rerollGoalProbability(plainGoal(stats), locked);

  it('is a fresh draw over the shrunken pool: 1 lock → 4 slots from 12 types', () => {
    const r = rerollRequired(
      [{ typeId: 'crit_rate' }, { typeId: 'crit_dmg' }],
      new Set(['crit_rate']),
    );
    expect(r.probability).toBeCloseTo(4 / 12, 12); // symmetric: r/pool per single stat
  });

  it('4 locks leave a single-slot draw from 9 types', () => {
    const goal = ['crit_rate', 'crit_dmg', 'atk_pct', 'energy', 'skill_pct'].map((typeId) => ({
      typeId,
    }));
    const r = rerollRequired(goal, new Set(['crit_dmg', 'atk_pct', 'energy', 'skill_pct']));
    expect(r.probability).toBeCloseTo(1 / 9, 12);
  });

  it('everything wanted already locked → certainty', () => {
    const r = rerollRequired([{ typeId: 'crit_rate' }], new Set(['crit_rate']));
    expect(r.probability).toBe(1);
  });

  it('locked stats skip their value thresholds', () => {
    const r = rerollRequired(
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

  it('the all-wanted tail equals rerollGoalProbability', () => {
    const wanted = [{ typeId: 'crit_rate' }, { typeId: 'crit_dmg', min: 18.6 }];
    const locked = new Set(['hp_pct']);
    const exact = rerollHitDistribution(wanted, locked);
    expect(exact[2]).toBeCloseTo(rerollGoalProbability(plainGoal(wanted), locked).probability, 12);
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

describe('a goal with an "at least N of" set', () => {
  const CRITS = [{ typeId: 'crit_rate' }, { typeId: 'crit_dmg' }];
  const ATK_OR_ER = [{ typeId: 'atk_pct' }, { typeId: 'energy' }];
  const goal: Goal = { required: CRITS, set: { atLeast: 1, stats: ATK_OR_ER } };

  it('both crits and at least 1 of two stats: 165 draws hold both crits, 84 hold neither', () => {
    expect(goalProbability(goal).probability).toBeCloseTo(
      (nCr(11, 3) - nCr(9, 3)) / nCr(13, 5),
      12,
    );
  });

  it('a plain goal is unchanged', () => {
    expect(goalProbability(plainGoal(CRITS)).probability).toBeCloseTo(
      fullEchoProbability(CRITS).probability,
      12,
    );
  });

  it('a set of one is the same as requiring that stat', () => {
    const asSet: Goal = { required: [CRITS[0]], set: { atLeast: 1, stats: [CRITS[1]] } };
    expect(goalProbability(asSet).probability).toBeCloseTo(
      fullEchoProbability(CRITS).probability,
      12,
    );
  });

  it('at least all of the set is the same as requiring them all', () => {
    const all: Goal = { required: CRITS, set: { atLeast: 2, stats: ATK_OR_ER } };
    expect(goalProbability(all).probability).toBeCloseTo(
      fullEchoProbability([...CRITS, ...ATK_OR_ER]).probability,
      12,
    );
  });

  it('works with no required stats: at least 1 of 2 is the complement of neither', () => {
    const anyOf: Goal = { required: [], set: { atLeast: 1, stats: ATK_OR_ER } };
    expect(goalProbability(anyOf).probability).toBeCloseTo(1 - nCr(11, 5) / nCr(13, 5), 12);
  });

  it('applies thresholds to the set by stat, and splits types from values', () => {
    const strict: Goal = {
      required: [],
      set: { atLeast: 1, stats: [{ typeId: 'crit_rate', min: 10.5 }] },
    };
    const r = goalProbability(strict);
    expect(r.typeProbability).toBeCloseTo(5 / 13, 12);
    expect(r.valueProbability).toBeCloseTo(3 / 99.9999, 8);
    expect(r.probability).toBeCloseTo(r.typeProbability * r.valueProbability, 12);
  });

  describe('part way through an echo', () => {
    const atk = { typeId: 'atk_pct', value: 7.9 };
    const hp = { typeId: 'hp', value: 320 };

    it('a landed set stat means the set no longer matters', () => {
      // both crits must land in the last 4 slots of a pool of 12
      expect(goalReachProbability(goal, [atk]).probability).toBeCloseTo(
        nCr(10, 2) / nCr(12, 4),
        12,
      );
    });

    it('counts draws over the remaining pool while the set is open', () => {
      // both crits in 4 slots of 12, and atk or energy in the other 2 of 10
      const expected = (nCr(10, 2) - nCr(8, 2)) / nCr(12, 4);
      expect(goalReachProbability(goal, [hp]).probability).toBeCloseTo(expected, 12);
    });

    it('a set stat below its minimum can still be replaced by another', () => {
      const strict: Goal = {
        required: [],
        set: { atLeast: 1, stats: [{ typeId: 'atk_pct', min: 11.6 }, { typeId: 'energy' }] },
      };
      expect(goalReachProbability(strict, [atk]).probability).toBeCloseTo(4 / 12, 12);
    });

    it('a required stat below its minimum ends the goal', () => {
      const strict: Goal = {
        required: [{ typeId: 'crit_rate', min: 10.5 }],
        set: { atLeast: 1, stats: ATK_OR_ER },
      };
      const low = { typeId: 'crit_rate', value: 6.3 };
      expect(goalReachProbability(strict, [low]).probability).toBe(0);
    });

    it('is out of reach when the slots run out', () => {
      const filler = ['hp', 'atk', 'def', 'def_pct'].map((typeId) => ({ typeId, value: 1 }));
      expect(goalReachProbability(goal, filler).probability).toBe(0);
    });
  });

  describe('goalProgress', () => {
    it('counts the slots the set needs, not the stats it offers', () => {
      expect(goalProgress(goal, []).total).toBe(3);
    });

    it('a landed set stat fills its slot once', () => {
      const both = [
        { typeId: 'atk_pct', value: 7.9 },
        { typeId: 'energy', value: 6.8 },
      ];
      expect(goalProgress(goal, both)).toEqual({
        total: 3,
        landed: 1,
        belowMinimum: 0,
        missing: 2,
      });
    });

    it('calls a set slot below its minimum only when no other stat can fill it', () => {
      const strict: Goal = {
        required: [],
        set: { atLeast: 1, stats: [{ typeId: 'atk_pct', min: 11.6 }, { typeId: 'energy' }] },
      };
      const low = { typeId: 'atk_pct', value: 7.9 };
      expect(goalProgress(strict, [low])).toEqual({
        total: 1,
        landed: 0,
        belowMinimum: 0,
        missing: 1,
      });
      expect(goalProgress(strict, [low, { typeId: 'energy', value: 6.8 }]).landed).toBe(1);
      const only: Goal = { required: [], set: { atLeast: 1, stats: [strict.set!.stats[0]] } };
      expect(goalProgress(only, [low])).toEqual({
        total: 1,
        landed: 0,
        belowMinimum: 1,
        missing: 0,
      });
    });
  });

  describe('statsStillWanted', () => {
    it('lists the missing required stats and the open set', () => {
      expect(statsStillWanted(goal, [])).toEqual(['crit_rate', 'crit_dmg', 'atk_pct', 'energy']);
    });

    it('drops the rest of the set once it is satisfied', () => {
      expect(statsStillWanted(goal, [{ typeId: 'atk_pct', value: 7.9 }])).toEqual([
        'crit_rate',
        'crit_dmg',
      ]);
    });
  });

  describe('rerollGoalProbability', () => {
    it('with no locks it is the fresh odds', () => {
      expect(rerollGoalProbability(goal, new Set()).probability).toBeCloseTo(
        goalProbability(goal).probability,
        12,
      );
    });

    it('a kept set stat satisfies the set', () => {
      // both crits in 4 slots of 12
      expect(rerollGoalProbability(goal, new Set(['atk_pct'])).probability).toBeCloseTo(
        nCr(10, 2) / nCr(12, 4),
        12,
      );
    });

    it('a kept crit shrinks the draw, and the set stays open', () => {
      // the other crit in 4 slots of 12, then atk or energy in the other 3 of 11
      const expected = (4 / 12) * (1 - nCr(9, 3) / nCr(11, 3));
      expect(rerollGoalProbability(goal, new Set(['crit_rate'])).probability).toBeCloseTo(
        expected,
        12,
      );
    });
  });
});
