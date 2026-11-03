import { TestBed } from '@angular/core/testing';
import { GoalStore } from './goal-store';
import { EMPTY_GOAL, plainGoal } from '../core/goal';

describe('GoalStore', () => {
  let store: GoalStore;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({});
    store = TestBed.inject(GoalStore);
  });

  /** A new store, as after a reload. */
  function revive(): GoalStore {
    TestBed.resetTestingModule();
    return TestBed.inject(GoalStore);
  }

  it('starts empty', () => {
    expect(store.goal()).toEqual(EMPTY_GOAL);
    expect(store.size()).toBe(0);
  });

  it('toggles stats on and off', () => {
    store.toggle('crit_rate');
    store.toggle('crit_dmg');
    expect(store.size()).toBe(2);
    expect(store.ids().has('crit_rate')).toBe(true);
    store.toggle('crit_rate');
    expect(store.ids().has('crit_rate')).toBe(false);
    expect(store.size()).toBe(1);
  });

  it('adds no required stat past the last slot', () => {
    for (const id of ['hp', 'atk', 'def', 'hp_pct', 'atk_pct', 'def_pct']) store.toggle(id);
    expect(store.size()).toBe(5);
    expect(store.ids().has('def_pct')).toBe(false);
  });

  it('sets and clears a per-stat threshold', () => {
    store.toggle('crit_dmg');
    store.setMin('crit_dmg', 21.0);
    expect(store.goal().required).toEqual([{ typeId: 'crit_dmg', min: 21.0 }]);
    store.setMin('crit_dmg', null);
    expect(store.goal().required).toEqual([{ typeId: 'crit_dmg' }]);
  });

  it('persists across instances, set included', () => {
    store.toggle('atk_pct');
    store.setMin('atk_pct', 9.4);
    store.toggleInSet('energy');
    const revived = revive();
    expect(revived.goal()).toEqual({
      required: [{ typeId: 'atk_pct', min: 9.4 }],
      set: { atLeast: 1, stats: [{ typeId: 'energy' }] },
    });
  });

  it('reads a goal saved before sets existed', () => {
    localStorage.clear();
    localStorage.setItem('wuwa-echo-sim.goal.v1', JSON.stringify([{ typeId: 'crit_rate' }]));
    expect(revive().goal()).toEqual(plainGoal([{ typeId: 'crit_rate' }]));
  });

  it('survives malformed storage', () => {
    localStorage.setItem('wuwa-echo-sim.goal.v2', '{"required":"nope"');
    expect(revive().goal()).toEqual(EMPTY_GOAL);
  });

  it('set replaces the whole goal and persists it', () => {
    store.toggle('energy');
    store.set(plainGoal([{ typeId: 'crit_rate' }, { typeId: 'crit_dmg', min: 13.8 }]));
    expect(store.goal().required).toEqual([
      { typeId: 'crit_rate' },
      { typeId: 'crit_dmg', min: 13.8 },
    ]);
    expect(revive().goal()).toEqual(store.goal());
  });

  it('clear empties the goal', () => {
    store.toggle('energy');
    store.toggleInSet('atk_pct');
    store.clear();
    expect(store.goal()).toEqual(EMPTY_GOAL);
  });

  describe('the at-least set', () => {
    it('a set takes N slots, however many stats it offers', () => {
      store.toggle('crit_rate');
      store.toggleInSet('atk_pct');
      store.toggleInSet('energy');
      store.toggleInSet('skill_pct');
      expect(store.size()).toBe(2);
      expect(store.ids().size).toBe(4);
    });

    it('moves a stat in and out, keeping its minimum', () => {
      store.toggle('crit_rate');
      store.setMin('crit_rate', 8.1);
      store.moveToSet('crit_rate');
      expect(store.goal()).toEqual({
        required: [],
        set: { atLeast: 1, stats: [{ typeId: 'crit_rate', min: 8.1 }] },
      });
      store.moveToRequired('crit_rate');
      expect(store.goal()).toEqual(plainGoal([{ typeId: 'crit_rate', min: 8.1 }]));
    });

    it('sets a minimum on a set stat', () => {
      store.toggleInSet('energy');
      store.setMin('energy', 9.2);
      expect(store.goal().set?.stats).toEqual([{ typeId: 'energy', min: 9.2 }]);
    });

    it('keeps N in range as the set shrinks', () => {
      store.toggleInSet('atk_pct');
      store.toggleInSet('energy');
      store.setAtLeast(2);
      expect(store.size()).toBe(2);
      store.remove('energy');
      expect(store.goal().set?.atLeast).toBe(1);
    });

    it('keeps N inside the free slots', () => {
      for (const id of ['hp', 'atk', 'def']) store.toggle(id);
      for (const id of ['atk_pct', 'energy', 'skill_pct']) store.toggleInSet(id);
      store.setAtLeast(3);
      expect(store.goal().set?.atLeast).toBe(2);
    });

    it('disappears with its last stat', () => {
      store.toggleInSet('energy');
      store.remove('energy');
      expect(store.goal().set).toBeNull();
    });

    it('caps the stats it offers', () => {
      for (const id of ['hp', 'atk', 'def', 'hp_pct', 'atk_pct', 'def_pct', 'energy']) {
        store.toggleInSet(id);
      }
      expect(store.goal().set?.stats).toHaveLength(6);
      expect(store.setIsFull()).toBe(true);
    });

    it('refuses to make a stat required when the goal would not fit', () => {
      for (const id of ['hp', 'atk', 'def', 'hp_pct']) store.toggle(id);
      store.toggleInSet('atk_pct');
      store.toggleInSet('energy');
      expect(store.size()).toBe(5);
      expect(store.canMoveToRequired('atk_pct')).toBe(false);
      store.moveToRequired('atk_pct');
      expect(store.goal().required).toHaveLength(4);
    });

    it('the last set stat can become required, because the set then goes away', () => {
      for (const id of ['hp', 'atk', 'def', 'hp_pct']) store.toggle(id);
      store.toggleInSet('atk_pct');
      store.moveToRequired('atk_pct');
      expect(store.goal().required).toHaveLength(5);
      expect(store.goal().set).toBeNull();
    });
  });
});
