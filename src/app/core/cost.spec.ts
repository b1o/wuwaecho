import { addLedgers, CostLedger, EMPTY_LEDGER, scaleLedger, splitRecycledTubes } from './cost';

const a: CostLedger = {
  echoes: 2,
  tubes: { premium: 10, basic: 4 },
  tuners: 100,
  transducers: 1,
  shell: 5_000,
};
const b: CostLedger = {
  echoes: 1,
  tubes: { premium: 5, advanced: 3 },
  tuners: 50,
  transducers: 0,
  shell: 2_000,
};

describe('addLedgers', () => {
  it('sums scalars and merges tube records', () => {
    const sum = addLedgers(a, b);
    expect(sum.echoes).toBe(3);
    expect(sum.tuners).toBe(150);
    expect(sum.transducers).toBe(1);
    expect(sum.shell).toBe(7_000);
    expect(sum.tubes).toEqual({ premium: 15, advanced: 3, basic: 4 });
  });

  it('has EMPTY_LEDGER as identity and does not mutate inputs', () => {
    expect(addLedgers(a, EMPTY_LEDGER)).toEqual(a);
    expect(a.tubes).toEqual({ premium: 10, basic: 4 }); // untouched
  });
});

describe('scaleLedger', () => {
  it('scales every quantity by the factor', () => {
    const scaled = scaleLedger(b, 3);
    expect(scaled.echoes).toBe(3);
    expect(scaled.tuners).toBe(150);
    expect(scaled.shell).toBe(6_000);
    expect(scaled.tubes).toEqual({ premium: 15, advanced: 9 });
  });

  it('× 1 round-trips', () => {
    expect(scaleLedger(a, 1)).toEqual(a);
  });
});

describe('splitRecycledTubes', () => {
  it('splits the tubes by the recovered EXP, and the parts sum back', () => {
    const split = splitRecycledTubes({ premium: 4 }, 5_000); // 5,000 of 20,000 EXP
    expect(split.hasRecycled).toBe(true);
    expect(split.recycledPct).toBe(25);
    expect(split.recycled.tubes).toEqual({ premium: 1 });
    expect(split.fromStock.tubes).toEqual({ premium: 3 });
  });

  it('never recycles more than was fed', () => {
    expect(splitRecycledTubes({ basic: 1 }, 10_000).recycledPct).toBe(100);
  });

  it('has nothing recycled with no tubes or no recovery', () => {
    expect(splitRecycledTubes({}, 500).hasRecycled).toBe(false);
    expect(splitRecycledTubes({ basic: 1 }, 0).hasRecycled).toBe(false);
  });
});
