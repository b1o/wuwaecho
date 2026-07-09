import { TestBed } from '@angular/core/testing';
import { SimRunner } from './sim-runner';
import { ValueConstraint } from '../core/models';

const FIVE_STAT: ValueConstraint[] = [
  'crit_rate',
  'crit_dmg',
  'atk_pct',
  'energy',
  'skill_pct',
].map((typeId) => ({ typeId }));

const TWO_STAT: ValueConstraint[] = [{ typeId: 'crit_rate' }, { typeId: 'crit_dmg' }];

describe('SimRunner', () => {
  let runner: SimRunner;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    runner = TestBed.inject(SimRunner);
  });

  it('aborts at the cap with partial totals and no winner', async () => {
    const status = await runner.start(FIVE_STAT, [], { cap: 50, chunk: 10, seed: 1 });
    expect(status).toBe('capped');
    expect(runner.echoesUsed()).toBe(50);
    expect(runner.totals().echoes).toBe(50);
    expect(runner.totals().tuners).toBeGreaterThan(0);
    expect(runner.winner()).toBeNull();
  });

  it('stops between chunks when asked', async () => {
    const pending = runner.start(FIVE_STAT, [], { cap: 100_000, chunk: 1, seed: 2 });
    runner.stop();
    expect(await pending).toBe('stopped');
  });

  it('finds a winner for an easy goal', async () => {
    const status = await runner.start(TWO_STAT, [], { seed: 5, chunk: 500 });
    expect(status).toBe('done');
    expect(runner.winner()).not.toBeNull();
    // the winner carries both goal stats
    const ids = new Set(runner.winner()!.substats.map((s) => s.typeId));
    expect(ids.has('crit_rate') && ids.has('crit_dmg')).toBe(true);
  });

  it('tracks EXP recovered from the scrapped (non-winning) echoes', async () => {
    await runner.start(TWO_STAT, [], { seed: 5, chunk: 500 });
    // Full send: every non-winner is a completed +25 echo (142,600 EXP), each
    // refunding floor(0.75 × 142,600 / 500) × 500 = 106,500 EXP. The kept winner
    // refunds nothing.
    const nonWinners = runner.echoesUsed() - 1;
    expect(runner.returnedExp()).toBe(nonWinners * 106_500);
  });

  it('is reproducible for a fixed seed', async () => {
    await runner.start(TWO_STAT, [], { seed: 42, chunk: 500 });
    const echoes = runner.echoesUsed();
    const shell = runner.totals().shell;
    const winner = runner.winner();
    await runner.start(TWO_STAT, [], { seed: 42, chunk: 500 });
    expect(runner.echoesUsed()).toBe(echoes);
    expect(runner.totals().shell).toBe(shell);
    expect(runner.winner()).toEqual(winner);
  });
});
