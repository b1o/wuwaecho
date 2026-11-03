import { TestBed } from '@angular/core/testing';
import { EchoStore } from './echo-store';
import { SimConfig } from './sim-config';
import { CUMULATIVE_EXP, TUNE_SHELL_COST, TUNE_TUNER_COST, tubesExp } from '../data/economy.config';
import { createEcho } from '../core/echo-engine';

describe('EchoStore', () => {
  let store: EchoStore;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({});
    store = TestBed.inject(EchoStore);
  });

  /** A store whose saved session already has this XP, with no tubes on the ledger. */
  function storeWithXp(xp: number): EchoStore {
    localStorage.setItem(
      'wuwa-echo-sim.session.v1',
      JSON.stringify({ echo: { ...createEcho(), xp }, shellSpent: 0, tubes: {}, transducers: 0 }),
    );
    TestBed.resetTestingModule();
    return TestBed.inject(EchoStore);
  }

  it('starts at level 0 with no substats', () => {
    expect(store.level()).toBe(0);
    expect(store.echo().substats).toHaveLength(0);
    expect(store.canTune()).toBe(false);
  });

  it('discards a saved session of a lower rarity, and keeps an older 5★ one', () => {
    const saved = (rarity: number) =>
      JSON.stringify({ echo: { rarity, xp: 400, substats: [] }, shellSpent: 0 });
    localStorage.setItem('wuwa-echo-sim.session.v1', saved(3));
    TestBed.resetTestingModule();
    expect(TestBed.inject(EchoStore).echo().xp).toBe(0);

    localStorage.setItem('wuwa-echo-sim.session.v1', saved(5));
    TestBed.resetTestingModule();
    const old = TestBed.inject(EchoStore);
    expect(old.echo().xp).toBe(400);
    expect(old.tubesSpent()).toEqual({});
  });

  it('feeding tubes raises the level and tracks spend', () => {
    store.feedTubes({ advanced: 2, basic: 1 }); // 4,500 XP: past +5 for a 5★
    expect(store.level()).toBe(5);
    expect(store.echo().xp).toBe(4_500);
    expect(store.shellSpent()).toBe(450); // 0.1 × exp
    expect(store.canTune()).toBe(true);
  });

  describe('upgradeAndTune', () => {
    it('feeds to the next milestone and tunes its slot', () => {
      store.upgradeAndTune();
      expect(store.level()).toBe(5);
      expect(store.echo().substats).toHaveLength(1);
      expect(store.tunersSpent()).toBe(TUNE_TUNER_COST);
      expect(store.revealed()).toEqual([store.echo().substats[0]]);
    });

    it('undoes the feed and the tune as one step', () => {
      store.upgradeAndTune();
      store.undo();
      expect(store.level()).toBe(0);
      expect(store.echo().substats).toHaveLength(0);
      expect(store.canUndo()).toBe(false);
    });

    it('only tunes when hand-fed XP already unlocked the slot', () => {
      const fed = storeWithXp(4_400);
      fed.upgradeAndTune();
      expect(fed.echo().xp).toBe(4_400);
      expect(fed.echo().substats).toHaveLength(1);
    });

    it('does nothing on a finished echo', () => {
      for (let i = 0; i < 5; i++) store.upgradeAndTune();
      expect(store.isComplete()).toBe(true);
      const echo = store.echo();
      store.upgradeAndTune();
      expect(store.echo()).toBe(echo);
    });
  });

  it('feeds discrete tubes with carryover, like the game', () => {
    store.upgradeAndTune(); // needs 4,400 → smallest combo is 2 Advanced + 1 Basic = 4,500
    expect(store.tubesSpent()).toEqual({ advanced: 2, basic: 1 });
    expect(store.echo().xp).toBe(4_500); // the 100 XP overshoot carries toward +6
    expect(store.level()).toBe(5);
    store.undo();
    expect(store.tubesSpent()).toEqual({});
  });

  it('a tune reveals a substat and charges the flat tune fee', () => {
    const fed = storeWithXp(4_400);
    fed.upgradeAndTune();
    expect(fed.echo().substats).toHaveLength(1);
    expect(fed.shellSpent()).toBe(TUNE_SHELL_COST);
    expect(fed.revealed()).toHaveLength(1);
  });

  it('reports what the last action revealed, so only those rows animate', () => {
    store.levelAndTuneToMax();
    expect(store.revealed()).toEqual(store.echo().substats);

    const kept = store.echo().substats[0];
    store.reroll(new Set([kept.typeId]));
    expect(store.revealed()).toHaveLength(4);
    expect(store.revealed()).not.toContain(kept);

    store.undo();
    expect(store.revealed()).toEqual([]);
  });

  it('tracks Premium Tuners per tune (and undo rolls them back)', () => {
    store.upgradeAndTune();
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
    const expShell = CUMULATIVE_EXP[25] * 0.1 + 5 * TUNE_SHELL_COST;
    expect(store.shellSpent()).toBe(expShell);
    expect(store.echo().xp).toBe(CUMULATIVE_EXP[25]);
  });

  describe('levelAndTuneToMax on a partly leveled echo', () => {
    const FULL_PLAN = { premium: 25, advanced: 7, medium: 2, basic: 4 };

    it('charges only the remaining tubes, so the total equals one full plan', () => {
      store.upgradeAndTune();
      store.upgradeAndTune();
      store.levelAndTuneToMax();
      expect(store.isComplete()).toBe(true);
      expect(store.tubesSpent()).toEqual(FULL_PLAN);
      expect(store.echo().xp).toBe(CUMULATIVE_EXP[25]);
      expect(store.tunersSpent()).toBe(5 * TUNE_TUNER_COST);
    });

    it('does not charge tubes for XP the echo already has', () => {
      const fed = storeWithXp(CUMULATIVE_EXP[20]);
      fed.levelAndTuneToMax();
      expect(fed.isComplete()).toBe(true);
      expect(tubesExp(fed.tubesSpent())).toBe(63_500);
    });

    it('tunes every slot that hand-fed XP already unlocked', () => {
      const fed = storeWithXp(CUMULATIVE_EXP[15]);
      fed.levelAndTuneToMax();
      expect(fed.echo().substats).toHaveLength(5);
      // the saved session had spent no shell on its first 15 levels
      const absorbed = CUMULATIVE_EXP[25] - CUMULATIVE_EXP[15];
      expect(fed.shellSpent()).toBe(absorbed * 0.1 + 5 * TUNE_SHELL_COST);
    });

    it('undoes back to the partly leveled echo in one step', () => {
      store.upgradeAndTune();
      store.upgradeAndTune();
      const before = store.echo();
      store.levelAndTuneToMax();
      store.undo();
      expect(store.echo()).toBe(before);
    });
  });

  it('undo reverts the last action', () => {
    store.feedTubes({ advanced: 2, basic: 1 });
    store.upgradeAndTune();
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

  describe('levelAndTuneToTargetLevel', () => {
    it('levels to the target and tunes every slot on the way, as one undo step', () => {
      store.levelAndTuneToTargetLevel(15);
      expect(store.level()).toBe(15);
      expect(store.echo().substats).toHaveLength(3);
      expect(store.tunersSpent()).toBe(3 * TUNE_TUNER_COST);
      expect(tubesExp(store.tubesSpent())).toBeGreaterThanOrEqual(CUMULATIVE_EXP[15]);
      store.undo();
      expect(store.level()).toBe(0);
      expect(store.canUndo()).toBe(false);
    });

    it('does nothing at or past the target', () => {
      store.levelAndTuneToTargetLevel(5);
      const echo = store.echo();
      store.levelAndTuneToTargetLevel(5);
      expect(store.echo()).toBe(echo);
    });
  });

  it('reroll keeps locks, charges transducers, and is undoable', () => {
    store.levelAndTuneToMax();
    const before = store.echo().substats;
    const locked = new Set(before.slice(0, 3).map((s) => s.typeId));
    store.reroll(locked);
    expect(store.transducersSpent()).toBe(2); // 3 locks → 2 transducers
    const after = store.echo().substats;
    expect(after.slice(0, 3)).toEqual(before.slice(0, 3));
    expect(new Set(after.map((s) => s.typeId)).size).toBe(5);
    store.undo();
    expect(store.echo().substats).toEqual(before);
    expect(store.transducersSpent()).toBe(0);
  });

  it('max-out spends the same deterministic tube ledger as stepping manually', () => {
    for (let i = 0; i < 5; i++) store.upgradeAndTune();
    const stepwise = store.tubesSpent();
    store.reset();
    store.levelAndTuneToMax();
    expect(store.tubesSpent()).toEqual(stepwise);
    // milestones 4,400 / 16,500 / 39,600 / 79,100 / 142,600 with tube carryover
    expect(store.tubesSpent()).toEqual({ premium: 25, advanced: 7, medium: 2, basic: 4 });
    expect(store.echo().xp).toBe(142_600);
  });

  it('max-out honors the premium-only tube policy', () => {
    TestBed.inject(SimConfig).setTubePolicy('premium-only');
    store.levelAndTuneToMax();
    expect(store.tubesSpent()).toEqual({ premium: 29 });
    expect(store.echo().xp).toBe(142_600); // still fully leveled; only the tube mix changed
  });

  it('reroll is a no-op before the echo is fully tuned', () => {
    store.upgradeAndTune();
    const before = store.echo();
    store.reroll(new Set());
    expect(store.echo()).toBe(before);
    expect(store.transducersSpent()).toBe(0);
  });
});
