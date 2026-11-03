import { expInPremiumTubes, premiumTubes, tubeCounts, tubesForXp } from './economy.config';
import { fullCraftPlan } from '../core/echo-engine';

describe('Premium tube equivalents', () => {
  it('count every tier in units of 5,000 EXP', () => {
    expect(expInPremiumTubes(12_500)).toBe(2.5);
    expect(premiumTubes({ premium: 25, advanced: 7, medium: 2, basic: 4 })).toBe(28.6);
  });
});

describe('tubesForXp — premium-only policy', () => {
  it('rounds any amount up to whole Premium tubes', () => {
    expect(tubesForXp(1, 'premium-only')).toEqual([expect.objectContaining({ count: 1 })]);
    expect(tubesForXp(5_001, 'premium-only')).toEqual([expect.objectContaining({ count: 2 })]);
  });

  it('uses exact counts on multiples of 5,000', () => {
    expect(tubeCounts(10_000, 'premium-only')).toEqual({ premium: 2 });
    expect(tubeCounts(25_000, 'premium-only')).toEqual({ premium: 5 });
  });

  it('is empty for non-positive xp', () => {
    expect(tubesForXp(0, 'premium-only')).toEqual([]);
  });

  it('smallest-exact remains the default and is unchanged', () => {
    expect(tubeCounts(4_400)).toEqual({ advanced: 2, basic: 1 });
  });
});

describe('fullCraftPlan under premium-only', () => {
  it('a fresh 5★ max-out costs exactly 29 Premium tubes', () => {
    expect(fullCraftPlan('premium-only').tubes).toEqual({ premium: 29 });
  });

  it('smallest-exact keeps the pinned mixed ledger', () => {
    expect(fullCraftPlan().tubes).toEqual({ premium: 25, advanced: 7, medium: 2, basic: 4 });
  });
});
