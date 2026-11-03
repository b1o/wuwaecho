import { cardImagePath, decodeCalcLink, encodeCalcLink } from './calculator-link';
import { EMPTY_GOAL, plainGoal } from '../../core/goal';
import { Goal } from '../../core/models';

describe('cardImagePath', () => {
  it('carries the goal and a cache version', () => {
    expect(cardImagePath({ want: 'crit_rate:8.1,atk_pct' })).toMatch(
      /^\/og\.png\?want=crit_rate%3A8\.1%2Catk_pct&v=\d+$/,
    );
  });
});

describe('encodeCalcLink', () => {
  it('emits no params for an empty goal', () => {
    expect(encodeCalcLink(EMPTY_GOAL)).toEqual({});
  });

  it('joins required stat ids into one param, with their minimums', () => {
    expect(
      encodeCalcLink(plainGoal([{ typeId: 'crit_rate', min: 8.1 }, { typeId: 'atk_pct' }])),
    ).toEqual({
      want: 'crit_rate:8.1,atk_pct',
    });
  });

  it('writes the set as its N and its stats', () => {
    const goal: Goal = {
      required: [{ typeId: 'crit_rate' }],
      set: { atLeast: 1, stats: [{ typeId: 'atk_pct', min: 9.4 }, { typeId: 'energy' }] },
    };
    expect(encodeCalcLink(goal)).toEqual({ want: 'crit_rate', any: '1~atk_pct:9.4,energy' });
  });
});

describe('decodeCalcLink', () => {
  it('roundtrips a goal with a set', () => {
    const goal: Goal = {
      required: [{ typeId: 'crit_rate', min: 8.1 }, { typeId: 'crit_dmg' }],
      set: {
        atLeast: 2,
        stats: [{ typeId: 'atk_pct' }, { typeId: 'energy', min: 9.2 }, { typeId: 'hp_pct' }],
      },
    };
    expect(decodeCalcLink(encodeCalcLink(goal))).toEqual(goal);
  });

  it('roundtrips a set with no required stats', () => {
    const goal: Goal = { required: [], set: { atLeast: 1, stats: [{ typeId: 'energy' }] } };
    expect(decodeCalcLink(encodeCalcLink(goal))).toEqual(goal);
  });

  it('still reads a link from before sets existed', () => {
    expect(decodeCalcLink({ want: 'crit_rate:8.1,crit_dmg' })).toEqual(
      plainGoal([{ typeId: 'crit_rate', min: 8.1 }, { typeId: 'crit_dmg' }]),
    );
  });

  it('returns an empty goal for missing or non-string params', () => {
    expect(decodeCalcLink({})).toEqual(EMPTY_GOAL);
    expect(decodeCalcLink({ want: ['crit_rate'] })).toEqual(EMPTY_GOAL);
    expect(decodeCalcLink({ any: ['1~hp'] })).toEqual(EMPTY_GOAL);
  });

  it('drops unknown ids and duplicates, across both lists', () => {
    expect(
      decodeCalcLink({ want: 'crit_rate,bogus,crit_rate,,atk_pct', any: '1~atk_pct,bogus,energy' }),
    ).toEqual({
      required: [{ typeId: 'crit_rate' }, { typeId: 'atk_pct' }],
      set: { atLeast: 1, stats: [{ typeId: 'energy' }] },
    });
  });

  it('caps both lists', () => {
    const goal = decodeCalcLink({ want: 'hp,atk,def,hp_pct,atk_pct,def_pct,crit_rate' });
    expect(goal.required.map((c) => c.typeId)).toEqual(['hp', 'atk', 'def', 'hp_pct', 'atk_pct']);
    const set = decodeCalcLink({ any: '1~hp,atk,def,hp_pct,atk_pct,def_pct,crit_rate' }).set;
    expect(set?.stats).toHaveLength(6);
  });

  it('keeps the N in range, and reads a bad one as 1', () => {
    expect(decodeCalcLink({ any: '9~hp,atk' }).set?.atLeast).toBe(2);
    expect(
      decodeCalcLink({ want: 'hp,atk,def,def_pct', any: '3~atk_pct,energy' }).set?.atLeast,
    ).toBe(1);
    expect(decodeCalcLink({ any: 'x~hp' }).set?.atLeast).toBe(1);
  });

  it('drops a set with no valid stats, and one with no slot left', () => {
    expect(decodeCalcLink({ any: '1~bogus' })).toEqual(EMPTY_GOAL);
    expect(decodeCalcLink({ want: 'hp,atk,def,hp_pct,def_pct', any: '1~energy' }).set).toBeNull();
  });

  it('snaps mins to the roll ladder', () => {
    expect(decodeCalcLink({ want: 'crit_rate:8' }).required).toEqual([
      { typeId: 'crit_rate', min: 8.1 },
    ]);
  });

  it('ignores non-numeric mins', () => {
    expect(decodeCalcLink({ want: 'crit_rate:high' }).required).toEqual([{ typeId: 'crit_rate' }]);
  });
});
