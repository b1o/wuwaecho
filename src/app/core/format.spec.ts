import {
  formatInt,
  formatIntTitle,
  formatOneIn,
  formatPercent,
  formatQty,
  formatSecondsAsSpan,
  formatUsd,
} from './format';

describe('formatUsd', () => {
  it('keeps cents under $10, whole dollars above, and compacts from a billion', () => {
    expect(formatUsd(1.9802)).toBe('$1.98');
    expect(formatUsd(11.88)).toBe('$12');
    expect(formatUsd(9115.4)).toBe('$9,115');
    expect(formatUsd(5_120_000_000)).toBe('$5.12B');
  });
});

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
  it('compacts billion-scale odds', () => {
    expect(formatOneIn(57_874_869_876)).toBe('57.9B');
  });
});

describe('formatInt', () => {
  it('keeps exact figures below a billion', () => {
    expect(formatInt(999_999_999)).toBe('999,999,999');
    expect(formatInt(133_261_812)).toBe('133,261,812');
  });
  it('compacts at 3 significant figures from a billion up', () => {
    expect(formatInt(1e9)).toBe('1B');
    expect(formatInt(40_115_802_880)).toBe('40.1B');
    expect(formatInt(2_025_620_445_689)).toBe('2.03T');
    expect(formatInt(1_404_044_343_201_454)).toBe('1.4Qa');
  });
  it('carries rounding into the next suffix', () => {
    expect(formatInt(999_700_000_000)).toBe('1T');
  });
  it('falls back to scientific past the suffix table', () => {
    expect(formatInt(1e28)).toBe('1.00e28');
  });
});

describe('formatIntTitle', () => {
  it('returns the exact figure only when the display compacts', () => {
    expect(formatIntTitle(42_896)).toBeNull();
    expect(formatIntTitle(999_999_999)).toBeNull();
    expect(formatIntTitle(57_874_869_876)).toBe('57,874,869,876');
    expect(formatIntTitle(Infinity)).toBeNull();
  });
});

describe('formatSecondsAsSpan', () => {
  it('stays quiet under a year', () => {
    expect(formatSecondsAsSpan(3600)).toBeNull();
    expect(formatSecondsAsSpan(45 * 86_400)).toBeNull();
    expect(formatSecondsAsSpan(Infinity)).toBeNull();
  });
  it('rounds years to two significant figures', () => {
    expect(formatSecondsAsSpan(57_874_869_876)).toBe('1,800 years');
    expect(formatSecondsAsSpan(31_557_600)).toBe('1 year');
  });
  it('words the millions and beyond', () => {
    expect(formatSecondsAsSpan(4e15)).toBe('130 million years');
    expect(formatSecondsAsSpan(6e19)).toBe('1.9 trillion years');
  });
});

describe('formatQty', () => {
  it('keeps one decimal for small quantities', () => {
    expect(formatQty(3.94)).toBe('3.9');
    expect(formatQty(12)).toBe('12');
  });
  it('rounds large quantities and compacts huge ones', () => {
    expect(formatQty(1287.6)).toBe('1,288');
    expect(formatQty(2_025_620_445_689)).toBe('2.03T');
  });
});
