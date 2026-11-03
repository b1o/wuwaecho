import { STAT_TYPES } from '../data/substats.data';
import { transducerCost } from '../data/economy.config';
import { plainGoal } from './goal';
import { applyDiscardRefund, echoesQuantile, estimateMaxOut, maxOutPerEcho } from './estimate';
import { estimateAdaptiveReroll } from './reroll-estimate';
import { goalRoutes, ROUTE_LABELS } from './routes';
import { estimateStrategy } from './strategy-estimate';
import { tubesExp } from '../data/economy.config';
import { canTune, createEcho, rerollEcho, tuneNext, feedXp, xpForLevel } from './echo-engine';
import { runCrafts } from './bulk-runner';
import { STRATEGY_PRESETS, Strategy } from './strategy';
import { nCr } from './combinatorics';
import { mulberry32 } from './rng';
import { Goal, ValueConstraint } from './models';

const strictFor = (goal: ValueConstraint[]): Strategy =>
  STRATEGY_PRESETS.find((p) => p.id === 'strict')!.build(plainGoal(goal));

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

describe('maxOutPerEcho', () => {
  it('spends the pinned deterministic tube ledger for a 5★ max-out', () => {
    const per = maxOutPerEcho();
    expect(per.tubes).toEqual({ premium: 25, advanced: 7, medium: 2, basic: 4 });
    expect(per.tuners).toBe(50); // 5 tunes × 10
    // shell = 0.1 × 142,600 EXP + 5 tunes × 2,000
    expect(per.shell).toBe(142_600 * 0.1 + 5 * 2_000);
    expect(per.echoes).toBe(1);
  });
});

describe('estimateMaxOut', () => {
  it('a 5-stat types-only goal expects 1,287 echoes', () => {
    const goal = ['crit_rate', 'crit_dmg', 'atk_pct', 'energy', 'skill_pct'].map((typeId) => ({
      typeId,
    }));
    const est = estimateMaxOut(plainGoal(goal));
    expect(est.expectedEchoes).toBeCloseTo(1_287, 6);
    // expected tubes scale linearly off perEcho
    expect(est.expected.tuners).toBeCloseTo(50 * 1_287, 6);
  });

  it('adding tight thresholds makes it far rarer', () => {
    const goal = ['crit_rate', 'crit_dmg', 'atk_pct', 'energy', 'skill_pct'].map((typeId) => ({
      typeId,
      min: typeId === 'crit_dmg' ? 21.0 : undefined,
    }));
    const est = estimateMaxOut(plainGoal(goal));
    expect(est.expectedEchoes).toBeGreaterThan(40_000);
  });
});

describe('discard refunds (expectedNet)', () => {
  const goal: ValueConstraint[] = [{ typeId: 'crit_rate' }, { typeId: 'crit_dmg' }];

  it('returns 75% of discarded EXP and 30% of discarded tuners', () => {
    const est = estimateMaxOut(plainGoal(goal));
    const gross = est.expected;
    const net = est.expectedNet!;
    const keptExp = tubesExp(maxOutPerEcho().tubes);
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

describe('estimateAdaptiveReroll', () => {
  it('4 locks hunting 1 more stat: 3 transducers × 9 tries = 27', () => {
    const goal: ValueConstraint[] = [{ typeId: 'crit_rate' }];
    const locked = new Set(['crit_dmg', 'atk_pct', 'energy', 'skill_pct']);
    expect(estimateAdaptiveReroll(plainGoal(goal), locked)).toBeCloseTo(27, 10);
  });

  it('an already-secured goal costs nothing', () => {
    expect(
      estimateAdaptiveReroll(plainGoal([{ typeId: 'crit_rate' }]), new Set(['crit_rate'])),
    ).toBe(0);
  });

  it('matches a seeded Monte-Carlo run (2 wanted, no locks)', () => {
    const goalIds = ['crit_rate', 'crit_dmg'];
    const goal: ValueConstraint[] = goalIds.map((typeId) => ({ typeId }));
    const analytic = estimateAdaptiveReroll(plainGoal(goal), new Set());
    const mc = monteCarloAdaptive(goalIds, new Set(), mulberry32(2024), 100_000);
    expect(mc).toBeCloseTo(analytic, 0); // within ~2% (tolerance loosened for MC noise)
    expect(Math.abs(mc - analytic) / analytic).toBeLessThan(0.02);
  }, 60_000);
});

describe('tune & scrap survival', () => {
  it('crit-hardcore survives iff a crit lands in the first two tunes', () => {
    const strategy = STRATEGY_PRESETS.find((p) => p.id === 'crit-hardcore')!.build(plainGoal([]));
    const goal: ValueConstraint[] = [{ typeId: 'atk_pct' }]; // survival is goal-independent here
    // 1 − C(11,2)/C(13,2) = 23/78
    const est = estimateStrategy(plainGoal(goal), strategy);
    const scrapped = est.expectedDiscards! / est.expectedEchoes;
    expect(1 - scrapped).toBeCloseTo(1 - nCr(11, 2) / nCr(13, 2), 12);
  });
});

describe('estimateStrategy', () => {
  it('strict on a 2-crit goal expects the first two tunes to be crits (1/78)', () => {
    const goal: ValueConstraint[] = [{ typeId: 'crit_rate' }, { typeId: 'crit_dmg' }];
    const est = estimateStrategy(plainGoal(goal), strictFor(goal));
    expect(est.method).toBe('analytic');
    expect(est.pHit).toBeCloseTo(1 / 78, 12);
    expect(est.expectedEchoes).toBeCloseTo(78, 9);
  });

  it('spends far less per attempt than max every echo but discards most echoes', () => {
    const goal: ValueConstraint[] = [{ typeId: 'crit_rate' }, { typeId: 'crit_dmg' }];
    const est = estimateStrategy(plainGoal(goal), strictFor(goal));
    const full = maxOutPerEcho();
    expect(est.perEcho.tuners).toBeLessThan(full.tuners); // early scraps ⇒ few tunes
    expect(est.perEcho.shell).toBeLessThan(full.shell);
    expect(est.expectedDiscards).toBeGreaterThan(0);
  });

  it('analytic matches a seeded Monte-Carlo run for a single-pool config', () => {
    const goal: ValueConstraint[] = [{ typeId: 'crit_rate' }, { typeId: 'crit_dmg' }];
    const strategy = strictFor(goal);
    const analytic = estimateStrategy(plainGoal(goal), strategy);

    const gen = runCrafts(plainGoal(goal), strategy, mulberry32(777));
    let hits = 0;
    const trials = 40_000;
    for (let i = 0; i < trials; i++) if (gen.next().value!.hit) hits++;
    const mcPHit = hits / trials;
    expect(Math.abs(mcPHit - analytic.pHit) / analytic.pHit).toBeLessThan(0.15);
  });

  it('empty strategy is exactly max every echo', () => {
    const goal: ValueConstraint[] = [{ typeId: 'crit_rate' }];
    expect(estimateStrategy(plainGoal(goal), []).expectedEchoes).toBeCloseTo(
      estimateMaxOut(plainGoal(goal)).expectedEchoes,
      9,
    );
  });
});

/** Build a fully-tuned 5★ echo (values irrelevant — the sim rerolls all open slots). */
function fullEcho(rng: () => number): ReturnType<typeof createEcho> {
  let e = feedXp(createEcho(), xpForLevel(25));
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

describe('goalRoutes', () => {
  it('every route has its display name', () => {
    expect(ROUTE_LABELS).toEqual({
      max: 'Max every echo',
      scrap: 'Tune & scrap',
      modify: 'Transducers',
    });
  });

  const goal = [{ typeId: 'crit_rate' }, { typeId: 'crit_dmg' }, { typeId: 'atk_pct' }];
  const route = (id: string) => goalRoutes(plainGoal(goal)).find((r) => r.id === id)!;
  const premiumTubes = (id: string) => tubesExp(route(id).ledger.tubes) / 5000;

  it('prices max every echo like the calculator: 28.6 echoes, 226 tubes, 1,016 tuners', () => {
    expect(route('max').expectedEchoes).toBeCloseTo(1287 / 45, 6);
    expect(Math.round(premiumTubes('max'))).toBe(226);
    expect(Math.round(route('max').ledger.tuners)).toBe(1016);
  });

  it('prices strict tune & scrap: 286 echoes, 143 tubes, 2,570 tuners', () => {
    expect(route('scrap').expectedEchoes).toBeCloseTo(286, 6);
    expect(Math.round(premiumTubes('scrap'))).toBe(143);
    expect(Math.round(route('scrap').ledger.tuners)).toBe(2570);
    expect(route('scrap').expectedDiscards).toBeCloseTo(285, 6);
  });

  it('prices the Modify route as one crafted echo plus Transducers', () => {
    expect(route('modify').expectedEchoes).toBe(1);
    expect(route('modify').ledger.tuners).toBe(50);
    expect(route('modify').ledger.transducers).toBeGreaterThan(0);
  });

  it('flags each farmable winner separately and never the Modify route', () => {
    expect(route('scrap').fewestTubes).toBe(true);
    expect(route('scrap').fewestEchoes).toBe(false);
    expect(route('max').fewestEchoes).toBe(true);
    expect(route('max').fewestTubes).toBe(false);
    expect(route('modify').fewestTubes).toBe(false);
    expect(route('modify').fewestEchoes).toBe(false);
  });

  it('flags no echo winner when a goal fills every slot, because both routes then tie', () => {
    // every slot must be a goal stat, so strict scraps only echoes that would miss anyway
    const full = plainGoal(
      ['crit_rate', 'crit_dmg', 'atk_pct', 'energy', 'heavy_pct'].map((typeId) => ({ typeId })),
    );
    const routes = goalRoutes(full);
    const of = (id: string) => routes.find((r) => r.id === id)!;
    expect(of('scrap').expectedEchoes / of('max').expectedEchoes).toBeCloseTo(1, 9);
    expect(of('max').fewestEchoes).toBe(false);
    expect(of('scrap').fewestEchoes).toBe(false);
    expect(of('scrap').fewestTubes).toBe(true);
  });
});

describe('a goal with an "at least N of" set', () => {
  const CRITS = [{ typeId: 'crit_rate' }, { typeId: 'crit_dmg' }];
  const goal: Goal = {
    required: CRITS,
    set: { atLeast: 1, stats: [{ typeId: 'atk_pct' }, { typeId: 'energy' }] },
  };

  /** A seeded Monte-Carlo run through the real craft loop, as an independent check. */
  function simulate(g: Goal, strategy: Strategy, trials: number) {
    const crafts = runCrafts(g, strategy, mulberry32(0x51ed));
    let hits = 0;
    let scrapped = 0;
    let tuners = 0;
    for (let i = 0; i < trials; i++) {
      const r = crafts.next().value!;
      if (r.hit) hits++;
      if (r.echo.substats.length < 5) scrapped++;
      tuners += r.ledger.tuners;
    }
    return { pHit: hits / trials, pScrap: scrapped / trials, tuners: tuners / trials };
  }

  it('prices maxing every echo from the exact odds: 81 of 1,287 draws', () => {
    expect(estimateMaxOut(goal).pHit).toBeCloseTo(81 / 1287, 12);
  });

  it('tune & scrap agrees with a simulation of the same rules', () => {
    const strict = STRATEGY_PRESETS.find((p) => p.id === 'strict')!.build(goal);
    expect(strict).toHaveLength(3); // the goal needs 3 slots, however many stats the set offers
    const exact = estimateStrategy(goal, strict);
    const sim = simulate(goal, strict, 200_000);
    expect(exact.method).toBe('analytic');
    expect(exact.pHit).toBeCloseTo(sim.pHit, 3);
    expect(exact.perEcho.tuners).toBeCloseTo(sim.tuners, 1);
  }, 60_000);

  it('tune & scrap agrees with a simulation when the set has thresholds', () => {
    const strict: Goal = {
      required: [{ typeId: 'crit_rate' }],
      set: {
        atLeast: 2,
        stats: [
          { typeId: 'crit_dmg', min: 18.6 },
          { typeId: 'atk_pct' },
          { typeId: 'energy', min: 9.2 },
        ],
      },
    };
    const lenient = STRATEGY_PRESETS.find((p) => p.id === 'lenient')!.build(strict);
    expect(estimateStrategy(strict, lenient).pHit).toBeCloseTo(
      simulate(strict, lenient, 400_000).pHit,
      3,
    );
  }, 60_000);

  it('a plain goal costs the same whether or not it is written as a set of one', () => {
    const asSet: Goal = { required: [CRITS[0]], set: { atLeast: 1, stats: [CRITS[1]] } };
    const strict = STRATEGY_PRESETS.find((p) => p.id === 'strict')!;
    const plain = estimateStrategy(plainGoal(CRITS), strict.build(plainGoal(CRITS)));
    const inSet = estimateStrategy(asSet, strict.build(asSet));
    expect(inSet.pHit).toBeCloseTo(plain.pHit, 12);
    expect(inSet.perEcho.tuners).toBeCloseTo(plain.perEcho.tuners, 10);
    expect(estimateAdaptiveReroll(asSet, new Set())).toBeCloseTo(
      estimateAdaptiveReroll(plainGoal(CRITS), new Set()),
      10,
    );
  });

  it('wanting more of a set costs more Transducers, and more choice costs fewer', () => {
    const rerolls = (atLeast: number, ids: string[]) =>
      estimateAdaptiveReroll(
        { required: CRITS, set: { atLeast, stats: ids.map((typeId) => ({ typeId })) } },
        new Set(),
      );
    expect(rerolls(1, ['atk_pct', 'energy'])).toBeLessThan(rerolls(2, ['atk_pct', 'energy']));
    expect(rerolls(1, ['atk_pct', 'energy', 'skill_pct'])).toBeLessThan(
      rerolls(1, ['atk_pct', 'energy']),
    );
  });

  it('Transducers agree with a simulation that locks only what the goal still needs', () => {
    const rng = mulberry32(0x7a11);
    const pool = STAT_TYPES.map((t) => t.id);
    const rollStats = (kept: string[]) => {
      const left = pool.filter((id) => !kept.includes(id));
      const drawn: string[] = [];
      while (drawn.length < 5 - kept.length) {
        drawn.push(...left.splice(Math.floor(rng() * left.length), 1));
      }
      return drawn;
    };
    let spent = 0;
    const trials = 60_000;
    for (let t = 0; t < trials; t++) {
      const kept: string[] = [];
      let setKept = 0;
      while (!kept.includes('crit_rate') || !kept.includes('crit_dmg') || setKept < 1) {
        spent += transducerCost(kept.length);
        const drawn = rollStats(kept);
        for (const id of ['crit_rate', 'crit_dmg']) if (drawn.includes(id)) kept.push(id);
        for (const id of ['atk_pct', 'energy']) {
          if (drawn.includes(id) && setKept < 1) {
            kept.push(id);
            setKept++;
          }
        }
      }
    }
    expect(estimateAdaptiveReroll(goal, new Set())).toBeCloseTo(spent / trials, 1);
  }, 60_000);

  it('keeps a lock past N for the whole hunt, like any other stat the echo keeps', () => {
    const locked = new Set(['atk_pct', 'energy']);
    expect(estimateAdaptiveReroll(goal, locked)).toBeCloseTo(
      estimateAdaptiveReroll(plainGoal(CRITS), locked),
      10,
    );
  });

  it('a lock past N costs more than the one lock the set needs', () => {
    expect(estimateAdaptiveReroll(goal, new Set(['atk_pct', 'energy']))).toBeGreaterThan(
      estimateAdaptiveReroll(goal, new Set(['atk_pct'])),
    );
  });

  it('keeps three locks past N too, which raises the price of every reroll', () => {
    const wide: Goal = {
      required: CRITS,
      set: {
        atLeast: 1,
        stats: [{ typeId: 'atk_pct' }, { typeId: 'energy' }, { typeId: 'hp_pct' }],
      },
    };
    const locked = new Set(['atk_pct', 'energy', 'hp_pct']);
    expect(estimateAdaptiveReroll(wide, locked)).toBeCloseTo(
      estimateAdaptiveReroll(plainGoal(CRITS), locked),
      10,
    );
  });

  it('prices all three routes', () => {
    const routes = goalRoutes(goal);
    expect(routes.map((r) => r.id)).toEqual(['max', 'scrap', 'modify']);
    expect(routes.every((r) => r.viable)).toBe(true);
    expect(routes[0].expectedEchoes).toBeCloseTo(1287 / 81, 8);
  });
});
