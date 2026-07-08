import { matchesGoal, runCrafts } from './bulk-runner';
import { fullSendPerEcho } from './estimate';
import { mulberry32 } from './rng';
import { ValueConstraint } from './models';

describe('runCrafts — full send', () => {
  it('spends the deterministic full-send ledger and reveals 5 substats per echo', () => {
    const gen = runCrafts([{ typeId: 'crit_rate' }], [], mulberry32(1));
    const per = fullSendPerEcho();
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
    const gen = runCrafts([{ typeId: 'crit_rate' }], [], mulberry32(7));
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
    const goal: ValueConstraint[] = [{ typeId: 'crit_rate' }, { typeId: 'crit_dmg', min: 18.6 }];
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
    expect(() => runCrafts([{ typeId: 'nope' }], [], mulberry32(1)).next()).toThrow();
  });
});
