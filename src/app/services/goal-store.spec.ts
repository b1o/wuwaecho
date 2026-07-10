import { TestBed } from '@angular/core/testing';
import { GoalStore } from './goal-store';

describe('GoalStore', () => {
  let store: GoalStore;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({});
    store = TestBed.inject(GoalStore);
  });

  it('starts empty', () => {
    expect(store.goal()).toEqual([]);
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

  it('sets and clears a per-stat threshold', () => {
    store.toggle('crit_dmg');
    store.setMin('crit_dmg', 21.0);
    expect(store.goal()).toEqual([{ typeId: 'crit_dmg', min: 21.0 }]);
    store.setMin('crit_dmg', null);
    expect(store.goal()).toEqual([{ typeId: 'crit_dmg' }]);
  });

  it('persists across instances', () => {
    store.toggle('atk_pct');
    store.setMin('atk_pct', 9.4);
    // a fresh store reads the same persisted goal
    const revived = new GoalStore();
    expect(revived.goal()).toEqual([{ typeId: 'atk_pct', min: 9.4 }]);
  });

  it('set replaces the whole goal and persists it', () => {
    store.toggle('energy');
    store.set([{ typeId: 'crit_rate' }, { typeId: 'crit_dmg', min: 13.8 }]);
    expect(store.goal()).toEqual([{ typeId: 'crit_rate' }, { typeId: 'crit_dmg', min: 13.8 }]);
    expect(new GoalStore().goal()).toEqual(store.goal());
  });

  it('clear empties the goal', () => {
    store.toggle('energy');
    store.clear();
    expect(store.goal()).toEqual([]);
  });
});
