import { atLeastCount, nCr, popcount, successCountDistribution } from './combinatorics';

describe('nCr', () => {
  it('computes binomial coefficients', () => {
    expect(nCr(13, 5)).toBe(1287);
    expect(nCr(10, 2)).toBe(45);
    expect(nCr(8, 0)).toBe(1);
    expect(nCr(5, 6)).toBe(0);
  });
});

describe('popcount', () => {
  it('counts the set bits', () => {
    expect(popcount(0)).toBe(0);
    expect(popcount(0b10110)).toBe(3);
  });
});

describe('successCountDistribution', () => {
  it('is certain of zero with no chances', () => {
    expect(successCountDistribution([])).toEqual([1]);
  });

  it('combines independent chances', () => {
    const dist = successCountDistribution([0.5, 0.25]);
    expect(dist[0]).toBeCloseTo(0.375, 12);
    expect(dist[1]).toBeCloseTo(0.5, 12);
    expect(dist[2]).toBeCloseTo(0.125, 12);
    expect(atLeastCount(dist, 1)).toBeCloseTo(0.625, 12);
  });
});
