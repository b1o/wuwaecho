import { EMPTY_LEDGER } from './cost';
import { farmValue, pullsUsd, refillUsd, subscriptionPullUsd } from './farm-value';

describe('farmValue', () => {
  it('counts the runs for the tubes when the tubes are the scarcer drop', () => {
    // 2 runs of EXP (48,310), and Tuners for only 1 run
    const value = farmValue({ ...EMPTY_LEDGER, tubes: { premium: 9.662 }, tuners: 20 });
    expect(value.runs).toBeCloseTo(2, 6);
    expect(value.tunerBound).toBe(false);
    expect(value.waveplates).toBeCloseTo(120, 4);
    expect(value.days).toBeCloseTo(0.5, 6);
  });

  it('counts the runs for the Tuners when the Tuners are the scarcer drop', () => {
    const value = farmValue({ ...EMPTY_LEDGER, tubes: { premium: 1 }, tuners: 100 });
    expect(value.runs).toBe(5);
    expect(value.tunerBound).toBe(true);
    expect(value.days).toBe(1.25);
  });

  it('prices the Waveplates at 60 Astrite per 60-Waveplate refill', () => {
    const value = farmValue({ ...EMPTY_LEDGER, tuners: 20 });
    expect(value.usd).toBeCloseTo((60 * 99.99) / 8080, 6);
  });

  it('needs no runs for an empty cost', () => {
    expect(farmValue(EMPTY_LEDGER)).toMatchObject({ runs: 0, waveplates: 0, usd: 0 });
  });
});

describe('refillUsd', () => {
  it('prices 60 Waveplates by each way to buy them', () => {
    const usd = refillUsd();
    expect(usd.topUp).toBeCloseTo(0.7425, 4); // 60 Astrite at $99.99 / 8,080
    expect(usd.solventPack).toBeCloseTo(0.7129, 4); // $4.99 / 7 Crystal Solvent
    expect(usd.subscription).toBeCloseTo(0.0998, 4); // 60 Astrite at $4.99 / 3,000
  });

  it('agrees with farmValue on the price that the tables use', () => {
    const value = farmValue({ ...EMPTY_LEDGER, tuners: 20 }); // 1 run, 60 Waveplates
    expect(value.usd).toBeCloseTo(refillUsd().topUp, 10);
  });
});

describe('subscriptionPullUsd', () => {
  it('prices a pull with Lunite Subscription Astrite at about $0.27', () => {
    expect(subscriptionPullUsd()).toBeCloseTo(0.266, 3);
  });
});

describe('pullsUsd', () => {
  it('prices a pull at 160 Astrite from the $99.99 pack: about $1.98', () => {
    expect(pullsUsd(1)).toBeCloseTo(1.98, 2);
  });
});
