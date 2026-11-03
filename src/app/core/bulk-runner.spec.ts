import { matchesGoal, runCrafts } from './bulk-runner';
import { maxOutPerEcho } from './estimate';
import { STRATEGY_PRESETS } from './strategy';
import { mulberry32 } from './rng';
import { Goal, SubstatRoll } from './models';
import { plainGoal } from './goal';

describe('runCrafts — max every echo', () => {
  it('spends the deterministic max-every-echo ledger and reveals 5 substats per echo', () => {
    const gen = runCrafts(plainGoal([{ typeId: 'crit_rate' }]), [], mulberry32(1));
    const per = maxOutPerEcho();
    for (let i = 0; i < 20; i++) {
      const r = gen.next().value!;
      expect(r.reveals).toHaveLength(5);
      expect(r.echo.substats).toHaveLength(5);
      expect(r.ledger.echoes).toBe(1);
      expect(r.ledger.tubes).toEqual(per.tubes);
      expect(r.ledger.tuners).toBe(per.tuners);
      expect(r.ledger.shell).toBe(per.shell);
    }
  });

  it('converges on a single-stat goal within a handful of echoes (seeded)', () => {
    const gen = runCrafts(plainGoal([{ typeId: 'crit_rate' }]), [], mulberry32(7));
    let tries = 0;
    let hit = false;
    while (tries < 200 && !hit) {
      hit = gen.next().value!.hit;
      tries++;
    }
    expect(hit).toBe(true);
    expect(tries).toBeLessThan(100); // 5/13 per echo — a few tries
  });

  it('every reported hit truly satisfies the goal', () => {
    const goal = plainGoal([{ typeId: 'crit_rate' }, { typeId: 'crit_dmg', min: 18.6 }]);
    const gen = runCrafts(goal, [], mulberry32(3));
    let hits = 0;
    for (let i = 0; i < 800; i++) {
      const r = gen.next().value!;
      if (r.hit) {
        hits++;
        expect(matchesGoal(r.echo, goal)).toBe(true);
      }
    }
    expect(hits).toBeGreaterThan(0);
  });

  it('throws fast on an unknown goal stat id', () => {
    expect(() => runCrafts(plainGoal([{ typeId: 'nope' }]), [], mulberry32(1)).next()).toThrow();
  });
});

describe('runCrafts — tune & scrap', () => {
  const goal = plainGoal([{ typeId: 'crit_rate' }, { typeId: 'crit_dmg' }]);
  const strict = STRATEGY_PRESETS.find((p) => p.id === 'strict')!.build(goal);

  it('scraps echoes early with partial ledgers, yet eventually hits', () => {
    const gen = runCrafts(goal, strict, mulberry32(11));
    const per = maxOutPerEcho();
    let discards = 0;
    let hit = false;
    for (let i = 0; i < 3_000 && !hit; i++) {
      const r = gen.next().value!;
      if (r.hit) {
        hit = true;
        expect(r.echo.substats).toHaveLength(5); // a hit is always a completed echo
      } else if (r.echo.substats.length < 5) {
        discards++;
        expect(r.ledger.tuners).toBeLessThan(per.tuners); // paid for fewer tunes
        expect(r.ledger.shell).toBeLessThan(per.shell);
      }
    }
    expect(discards).toBeGreaterThan(0);
    expect(hit).toBe(true);
  });
});

describe('matchesGoal with a set', () => {
  const goal: Goal = {
    required: [{ typeId: 'crit_rate' }],
    set: { atLeast: 1, stats: [{ typeId: 'atk_pct', min: 9.4 }, { typeId: 'energy' }] },
  };
  const echo = (...substats: SubstatRoll[]) => ({ xp: 142_600, substats });
  const crit = { typeId: 'crit_rate', value: 6.3 };

  it('needs the required stat and one of the set', () => {
    expect(matchesGoal(echo(crit, { typeId: 'energy', value: 6.8 }), goal)).toBe(true);
    expect(matchesGoal(echo({ typeId: 'energy', value: 6.8 }), goal)).toBe(false);
    expect(matchesGoal(echo(crit), goal)).toBe(false);
  });

  it('does not count a set stat below its minimum', () => {
    expect(matchesGoal(echo(crit, { typeId: 'atk_pct', value: 6.4 }), goal)).toBe(false);
    expect(matchesGoal(echo(crit, { typeId: 'atk_pct', value: 10.1 }), goal)).toBe(true);
  });
});
