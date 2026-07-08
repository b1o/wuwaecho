import { TestBed } from '@angular/core/testing';
import { EchoStore } from './echo-store';
import { RARITIES, TUNE_SHELL_COST, TUNE_TUNER_COST } from '../data/economy.config';

describe('EchoStore', () => {
  let store: EchoStore;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({});
    store = TestBed.inject(EchoStore);
    store.setRarity(5); // ensure a clean 5★ session regardless of persisted state
  });

  it('starts at level 0 with no substats', () => {
    expect(store.level()).toBe(0);
    expect(store.echo().substats).toHaveLength(0);
    expect(store.canTune()).toBe(false);
  });

  it('feeding XP raises the level and tracks spend', () => {
    store.feed(4_400); // exactly +5 for a 5★
    expect(store.level()).toBe(5);
    expect(store.expFed()).toBe(4_400);
    expect(store.shellSpent()).toBe(440); // 0.1 × exp
    expect(store.canTune()).toBe(true);
  });

  it('feedToMilestone reaches the next +5 and unlocks a tune', () => {
    store.feedToMilestone();
    expect(store.level()).toBe(5);
    expect(store.unlockedSlots()).toBe(1);
  });

  it('feeds discrete tubes with carryover, like the game', () => {
    store.feedToMilestone(); // needs 4,400 → smallest combo is 2 Advanced + 1 Basic = 4,500
    expect(store.tubesSpent()).toEqual({ advanced: 2, basic: 1 });
    expect(store.expFed()).toBe(4_500); // the 100 XP overshoot carries toward +6
    expect(store.level()).toBe(5);
    store.undo();
    expect(store.tubesSpent()).toEqual({});
  });

  it('tune reveals a substat and charges the flat tune fee', () => {
    store.feedToMilestone();
    const before = store.shellSpent();
    store.tune();
    expect(store.echo().substats).toHaveLength(1);
    expect(store.shellSpent()).toBe(before + TUNE_SHELL_COST);
    expect(store.lastReveal()).not.toBeNull();
  });

  it('tracks Premium Tuners per tune (and undo rolls them back)', () => {
    store.feedToMilestone();
    store.tune();
    expect(store.tunersSpent()).toBe(TUNE_TUNER_COST);
    store.undo();
    expect(store.tunersSpent()).toBe(0);
  });

  it('levelAndTuneToMax fully completes a 5★ echo with 5 distinct substats', () => {
    store.levelAndTuneToMax();
    expect(store.level()).toBe(25);
    expect(store.isComplete()).toBe(true);
    const subs = store.echo().substats;
    expect(subs).toHaveLength(5);
    expect(new Set(subs.map((s) => s.typeId)).size).toBe(5);
    // final shell = 0.1 × total EXP + 5 tunes × 2000, per the official table (24,260)
    const expShell = RARITIES[5].cumulativeExp[25] * 0.1 + 5 * TUNE_SHELL_COST;
    expect(store.shellSpent()).toBe(expShell);
    expect(store.expFed()).toBe(RARITIES[5].cumulativeExp[25]);
  });

  it('undo reverts the last action', () => {
    store.feedToMilestone();
    store.tune();
    expect(store.echo().substats).toHaveLength(1);
    store.undo();
    expect(store.echo().substats).toHaveLength(0);
    expect(store.canUndo()).toBe(true); // the feed is still undoable
    store.undo();
    expect(store.level()).toBe(0);
    expect(store.canUndo()).toBe(false);
  });

  it('undo reverts an entire levelAndTuneToMax in one step', () => {
    store.levelAndTuneToMax();
    expect(store.isComplete()).toBe(true);
    store.undo();
    expect(store.level()).toBe(0);
    expect(store.echo().substats).toHaveLength(0);
  });

  it('lower rarities cap at their own max level and slots', () => {
    store.setRarity(3);
    store.levelAndTuneToMax();
    expect(store.level()).toBe(15);
    expect(store.echo().substats).toHaveLength(3);
  });

  it('target toggles are tracked', () => {
    store.toggleTarget('crit_rate');
    store.toggleTarget('crit_dmg');
    expect(store.targetIds().size).toBe(2);
    store.toggleTarget('crit_rate');
    expect(store.targetIds().has('crit_rate')).toBe(false);
  });
});
