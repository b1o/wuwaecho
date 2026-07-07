import { formatOneIn, formatPercent } from './format';

describe('formatPercent', () => {
  it('never uses scientific notation for tiny odds', () => {
    const out = formatPercent(1 / 42896);
    expect(out).not.toMatch(/e/i);
    expect(out).toBe('0.0023%');
  });

  it('keeps significant digits instead of collapsing to 0%', () => {
    expect(formatPercent(1 / 1_000_000)).toBe('0.0001%');
    expect(formatPercent(1 / 1287)).toBe('0.0777%');
  });

  it('uses two decimals at or above 1%', () => {
    expect(formatPercent(45 / 1287)).toBe('3.50%');
    expect(formatPercent(5 / 13)).toBe('38.46%');
    expect(formatPercent(1)).toBe('100.00%');
  });

  it('handles zero', () => {
    expect(formatPercent(0)).toBe('0%');
  });
});

describe('formatOneIn', () => {
  it('rounds large odds with separators', () => {
    expect(formatOneIn(42896)).toBe('42,896');
  });
  it('keeps two decimals under 10 and dashes infinity', () => {
    expect(formatOneIn(2.6)).toBe('2.60');
    expect(formatOneIn(Infinity)).toBe('—');
  });
});
