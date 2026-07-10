import {
  applyDiscardRefund,
  echoesQuantile,
  estimateAdaptiveReroll,
  estimateFullSend,
  estimateStrategy,
  EXTREME_ECHOES,
  fullSendPerEcho,
  strategySurvival,
  WARN_ECHOES,
  warningFor,
} from './estimate';
import { tubesExp } from '../data/economy.config';
import { canTune, createEcho, rerollEcho, tuneNext, feedXp, xpForLevel } from './echo-engine';
import { runCrafts } from './bulk-runner';
import { STRATEGY_PRESETS, Strategy } from './strategy';
import { nCr } from './probability';
import { mulberry32 } from './rng';
import { ValueConstraint } from './models';

const strictFor = (goal: ValueConstraint[]): Strategy =>
  STRATEGY_PRESETS.find((p) => p.id === 'strict')!.build(new Set(goal.map((c) => c.typeId)));

describe('echoesQuantile', () => {
  it('is the smallest n whose geometric CDF reaches q', () => {
    for (const p of [0.001, 0.02, 0.13, 0.5]) {
      for (const q of [0.5, 0.9, 0.99]) {
        const n = echoesQuantile(p, q);
        const cdf = (k: number) => 1 - Math.pow(1 - p, k);
        expect(cdf(n)).toBeGreaterThanOrEqual(q);
        expect(cdf(n - 1)).toBeLessThan(q);
      }
    }
  });

  it('pins known values: pHit 10% → median 7, 90% by 22, 99% by 44', () => {
    expect(echoesQuantile(0.1, 0.5)).toBe(7);
    expect(echoesQuantile(0.1, 0.9)).toBe(22);
    expect(echoesQuantile(0.1, 0.99)).toBe(44);
  });

  it('handles the edges: impossible goals never finish, sure goals take one echo', () => {
    expect(echoesQuantile(0, 0.9)).toBe(Infinity);
    expect(echoesQuantile(1, 0.99)).toBe(1);
    expect(echoesQuantile(0.3, 0)).toBe(1);
  });
});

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

describe('discard refunds (expectedNet)', () => {
  const goal: ValueConstraint[] = [{ typeId: 'crit_rate' }, { typeId: 'crit_dmg' }];

  it('returns 75% of discarded EXP and 30% of discarded tuners', () => {
    const est = estimateFullSend(goal);
    const gross = est.expected;
    const net = est.expectedNet!;
    const keptExp = tubesExp(fullSendPerEcho().tubes);
    const keptTuners = 50;

    const grossExp = tubesExp(gross.tubes);
    const expectedNetExp = grossExp - 0.75 * (grossExp - keptExp);
    const expectedNetTuners = gross.tuners - 0.3 * (gross.tuners - keptTuners);

    expect(tubesExp(net.tubes)).toBeCloseTo(expectedNetExp, 4);
    expect(net.tuners).toBeCloseTo(expectedNetTuners, 6);
    // net is strictly cheaper than gross in materials, but Shell is untouched
    expect(net.tuners).toBeLessThan(gross.tuners);
    expect(tubesExp(net.tubes)).toBeLessThan(grossExp);
    expect(net.shell).toBe(gross.shell);
  });

  it('a single-echo run refunds nothing (you keep it)', () => {
    const single = { echoes: 1, tubes: { premium: 25 }, tuners: 50, transducers: 0, shell: 100 };
    expect(applyDiscardRefund(single).tuners).toBe(50);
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

describe('strategySurvival', () => {
  it('crit-hardcore survives iff a crit lands in the first two tunes', () => {
    const strategy = STRATEGY_PRESETS.find((p) => p.id === 'crit-hardcore')!.build(new Set());
    const goal: ValueConstraint[] = [{ typeId: 'atk_pct' }]; // survival is goal-independent here
    // 1 − C(11,2)/C(13,2) = 23/78
    expect(strategySurvival(goal, strategy)).toBeCloseTo(1 - nCr(11, 2) / nCr(13, 2), 12);
  });
});

describe('estimateStrategy', () => {
  it('strict on a 2-crit goal expects the first two tunes to be crits (1/78)', () => {
    const goal: ValueConstraint[] = [{ typeId: 'crit_rate' }, { typeId: 'crit_dmg' }];
    const est = estimateStrategy(goal, strictFor(goal));
    expect(est.method).toBe('analytic');
    expect(est.pHit).toBeCloseTo(1 / 78, 12);
    expect(est.expectedEchoes).toBeCloseTo(78, 9);
  });

  it('spends far less per attempt than full send but discards most echoes', () => {
    const goal: ValueConstraint[] = [{ typeId: 'crit_rate' }, { typeId: 'crit_dmg' }];
    const est = estimateStrategy(goal, strictFor(goal));
    const full = fullSendPerEcho();
    expect(est.perEcho.tuners).toBeLessThan(full.tuners); // early scraps ⇒ few tunes
    expect(est.perEcho.shell).toBeLessThan(full.shell);
    expect(est.expectedDiscards).toBeGreaterThan(0);
  });

  it('analytic matches a seeded Monte-Carlo run for a single-pool config', () => {
    const goal: ValueConstraint[] = [{ typeId: 'crit_rate' }, { typeId: 'crit_dmg' }];
    const strategy = strictFor(goal);
    const analytic = estimateStrategy(goal, strategy);

    const gen = runCrafts(goal, strategy, mulberry32(777));
    let hits = 0;
    const trials = 40_000;
    for (let i = 0; i < trials; i++) if (gen.next().value!.hit) hits++;
    const mcPHit = hits / trials;
    expect(Math.abs(mcPHit - analytic.pHit) / analytic.pHit).toBeLessThan(0.15);
  });

  it('empty strategy is exactly full send', () => {
    const goal: ValueConstraint[] = [{ typeId: 'crit_rate' }];
    expect(estimateStrategy(goal, []).expectedEchoes).toBeCloseTo(
      estimateFullSend(goal).expectedEchoes,
      9,
    );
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
