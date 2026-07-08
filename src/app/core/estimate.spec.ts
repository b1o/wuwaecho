import {
  estimateAdaptiveReroll,
  estimateFullSend,
  EXTREME_ECHOES,
  fullSendPerEcho,
  WARN_ECHOES,
  warningFor,
} from './estimate';
import { canTune, createEcho, rerollEcho, tuneNext, feedXp, xpForLevel } from './echo-engine';
import { mulberry32 } from './rng';
import { ValueConstraint } from './models';

describe('fullSendPerEcho', () => {
  it('spends the pinned deterministic tube ledger for a 5★ max-out', () => {
    const per = fullSendPerEcho();
    expect(per.tubes).toEqual({ premium: 25, advanced: 7, medium: 2, basic: 4 });
    expect(per.tuners).toBe(50); // 5 tunes × 10
    // shell = 0.1 × 142,600 EXP + 5 tunes × 2,000
    expect(per.shell).toBe(142_600 * 0.1 + 5 * 2_000);
    expect(per.echoes).toBe(1);
  });
});

describe('estimateFullSend', () => {
  it('a 5-stat types-only goal expects 1,287 echoes', () => {
    const goal = ['crit_rate', 'crit_dmg', 'atk_pct', 'energy', 'skill_pct'].map((typeId) => ({
      typeId,
    }));
    const est = estimateFullSend(goal);
    expect(est.expectedEchoes).toBeCloseTo(1_287, 6);
    expect(est.warning).toBe('none');
    // expected tubes scale linearly off perEcho
    expect(est.expected.tuners).toBeCloseTo(50 * 1_287, 6);
  });

  it('adding tight thresholds pushes it past the warning line', () => {
    const goal = ['crit_rate', 'crit_dmg', 'atk_pct', 'energy', 'skill_pct'].map((typeId) => ({
      typeId,
      min: typeId === 'crit_dmg' ? 21.0 : undefined,
    }));
    const est = estimateFullSend(goal);
    expect(est.expectedEchoes).toBeGreaterThan(WARN_ECHOES);
    expect(est.warning).not.toBe('none');
  });
});

describe('warningFor thresholds', () => {
  it('trips exactly at the boundaries', () => {
    expect(warningFor(WARN_ECHOES)).toBe('none');
    expect(warningFor(WARN_ECHOES + 1)).toBe('long');
    expect(warningFor(EXTREME_ECHOES)).toBe('long');
    expect(warningFor(EXTREME_ECHOES + 1)).toBe('extreme');
  });
});

describe('estimateAdaptiveReroll', () => {
  it('4 locks hunting 1 more stat: 3 transducers × 9 tries = 27', () => {
    const goal: ValueConstraint[] = [{ typeId: 'crit_rate' }];
    const locked = new Set(['crit_dmg', 'atk_pct', 'energy', 'skill_pct']);
    expect(estimateAdaptiveReroll(goal, locked)).toBeCloseTo(27, 10);
  });

  it('an already-secured goal costs nothing', () => {
    expect(estimateAdaptiveReroll([{ typeId: 'crit_rate' }], new Set(['crit_rate']))).toBe(0);
  });

  it('matches a seeded Monte-Carlo run (2 wanted, no locks)', () => {
    const goalIds = ['crit_rate', 'crit_dmg'];
    const goal: ValueConstraint[] = goalIds.map((typeId) => ({ typeId }));
    const analytic = estimateAdaptiveReroll(goal, new Set());
    const mc = monteCarloAdaptive(goalIds, new Set(), mulberry32(2024), 100_000);
    expect(mc).toBeCloseTo(analytic, 0); // within ~2% (tolerance loosened for MC noise)
    expect(Math.abs(mc - analytic) / analytic).toBeLessThan(0.02);
  });
});

/** Build a fully-tuned 5★ echo (values irrelevant — the sim rerolls all open slots). */
function fullEcho(rng: () => number): ReturnType<typeof createEcho> {
  let e = feedXp(createEcho(5), xpForLevel(5, 25));
  while (canTune(e)) e = tuneNext(e, rng).echo;
  return e;
}

/** Simulate the relock strategy: reroll, lock every new goal hit, repeat. */
function monteCarloAdaptive(
  goalIds: string[],
  initialLocked: ReadonlySet<string>,
  rng: () => number,
  trials: number,
): number {
  let total = 0;
  for (let t = 0; t < trials; t++) {
    let echo = fullEcho(rng);
    const locked = new Set(initialLocked);
    let transducers = 0;
    while (!goalIds.every((id) => locked.has(id))) {
      const res = rerollEcho(echo, locked, rng);
      echo = res.echo;
      transducers += res.transducersSpent;
      for (const s of echo.substats) if (goalIds.includes(s.typeId)) locked.add(s.typeId);
    }
    total += transducers;
  }
  return total / trials;
}
