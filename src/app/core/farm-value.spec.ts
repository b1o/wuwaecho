import { EMPTY_LEDGER } from './cost';
import { farmValue, pullsUsd } from './farm-value';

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

describe('pullsUsd', () => {
  it('prices a pull at 160 Astrite from the $99.99 pack: about $1.98', () => {
    expect(pullsUsd(1)).toBeCloseTo(1.98, 2);
  });
});
