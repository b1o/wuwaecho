import {
  describeConstraint,
  describeGoal,
  goalIds,
  goalSlots,
  hasLanded,
  maxAtLeast,
  normalizeSet,
  plainGoal,
  remainingGoal,
  toggleKept,
} from './goal';
import { Goal } from './models';

describe('goal helpers', () => {
  const goal: Goal = {
    required: [{ typeId: 'crit_rate' }, { typeId: 'crit_dmg' }],
    set: { atLeast: 1, stats: [{ typeId: 'atk_pct' }, { typeId: 'energy' }] },
  };

  it('counts the slots a set needs, not the stats it offers', () => {
    expect(goalSlots(goal)).toBe(3);
    expect(goalIds(goal).size).toBe(4);
  });

  it('describes a stat with its minimum', () => {
    expect(describeConstraint({ typeId: 'crit_rate' })).toBe('Crit. Rate');
    expect(describeConstraint({ typeId: 'crit_rate', min: 8.1 })).toBe('Crit. Rate ≥ 8.1%');
    expect(describeConstraint({ typeId: 'atk', min: 40 })).toBe('ATK ≥ 40');
  });

  it('describes a goal in words', () => {
    expect(describeGoal(goal)).toBe(
      'Crit. Rate, Crit. DMG, and at least 1 of ATK% or Energy Regen',
    );
    expect(describeGoal(plainGoal([{ typeId: 'hp' }]))).toBe('HP');
    expect(describeGoal({ required: [], set: goal.set })).toBe(
      'at least 1 of ATK% or Energy Regen',
    );
  });

  it('names every choice of a larger set', () => {
    const set = {
      atLeast: 2,
      stats: [{ typeId: 'atk_pct' }, { typeId: 'energy' }, { typeId: 'hp_pct' }],
    };
    expect(describeGoal({ required: [{ typeId: 'crit_rate' }], set })).toBe(
      'Crit. Rate and at least 2 of ATK%, Energy Regen, or HP%',
    );
  });

  it('a set with no choice left reads as plain required stats', () => {
    const required = [{ typeId: 'atk_pct' }, { typeId: 'energy' }];
    expect(describeGoal({ required, set: { atLeast: 1, stats: [{ typeId: 'hp_pct' }] } })).toBe(
      'ATK%, Energy Regen, and HP%',
    );
    expect(
      describeGoal({
        required: [],
        set: { atLeast: 2, stats: [{ typeId: 'atk_pct' }, { typeId: 'hp_pct' }] },
      }),
    ).toBe('ATK% and HP%');
  });

  it('keeps N inside the set and the free slots', () => {
    expect(maxAtLeast(3, 6)).toBe(2);
    expect(normalizeSet(0, { atLeast: 9, stats: goal.set!.stats })?.atLeast).toBe(2);
    expect(normalizeSet(0, { atLeast: 1, stats: [] })).toBeNull();
  });

  it('a stat has landed only when it is on the echo at its minimum', () => {
    const rolls = [{ typeId: 'crit_rate', value: 8.1 }];
    expect(hasLanded({ typeId: 'crit_rate', min: 8.1 }, rolls)).toBe(true);
    expect(hasLanded({ typeId: 'crit_rate', min: 9 }, rolls)).toBe(false);
    expect(hasLanded({ typeId: 'crit_dmg' }, rolls)).toBe(false);
  });

  it('toggles a kept stat, up to the limit', () => {
    const kept = new Set(['crit_rate']);
    expect([...toggleKept(kept, 'crit_dmg', 2)]).toEqual(['crit_rate', 'crit_dmg']);
    expect([...toggleKept(kept, 'crit_rate', 2)]).toEqual([]);
    expect([...toggleKept(kept, 'crit_dmg', 1)]).toEqual(['crit_rate']);
  });

  describe('remainingGoal', () => {
    it('is the whole goal when the echo keeps nothing', () => {
      expect(remainingGoal(goal, new Set())).toEqual(goal);
    });

    it('drops a kept required stat', () => {
      expect(remainingGoal(goal, new Set(['crit_rate'])).required).toEqual([
        { typeId: 'crit_dmg' },
      ]);
    });

    it('a kept set stat counts toward N, and a met set drops out', () => {
      expect(remainingGoal(goal, new Set(['atk_pct'])).set).toBeNull();
      const two: Goal = {
        required: [],
        set: {
          atLeast: 2,
          stats: [{ typeId: 'atk_pct' }, { typeId: 'energy' }, { typeId: 'hp_pct' }],
        },
      };
      expect(remainingGoal(two, new Set(['atk_pct'])).set).toEqual({
        atLeast: 1,
        stats: [{ typeId: 'energy' }, { typeId: 'hp_pct' }],
      });
    });

    it('ignores a kept stat that is not in the goal', () => {
      expect(remainingGoal(goal, new Set(['def']))).toEqual(goal);
    });

    it('is empty once the echo keeps enough', () => {
      const left = remainingGoal(goal, new Set(['crit_rate', 'crit_dmg', 'energy']));
      expect(goalSlots(left)).toBe(0);
    });
  });
});
