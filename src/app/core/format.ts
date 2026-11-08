/**
 * Format a probability (0..1) as a readable percentage string — always plain
 * decimal, never scientific notation. Small values keep a few significant
 * digits (e.g. 0.0000233 → "0.0023%") rather than collapsing to "0%".
 */
export function formatPercent(p: number): string {
  if (p <= 0) return '0%';
  const pct = p * 100;
  if (pct >= 1) return pct.toFixed(2) + '%';
  // Below 1%, show 2–3 significant figures in standard (non-exponential) notation.
  return (
    pct.toLocaleString('en-US', {
      maximumSignificantDigits: pct >= 0.01 ? 3 : 2,
      notation: 'standard',
    }) + '%'
  );
}

export function formatOneIn(n: number): string {
  if (!isFinite(n)) return '—';
  if (n < 10) return n.toFixed(2);
  return formatInt(n);
}

/** Values at or above a billion switch to compact suffix notation. */
const COMPACT_THRESHOLD = 1e9;

/** Short-scale suffixes for successive ×1000 steps starting at 10^9. */
const COMPACT_SUFFIXES = ['B', 'T', 'Qa', 'Qi', 'Sx', 'Sp'];

/**
 * Format an integer with thousands separators. Billion-scale and larger
 * values compact to 3 significant figures with a short-scale suffix
 * ("57.9B", "2.03T", "1.4Qa") so they stay readable at any magnitude.
 */
export function formatInt(n: number): string {
  if (n >= COMPACT_THRESHOLD) return formatCompact(n);
  return Math.round(n).toLocaleString('en-US');
}

/**
 * Hover title for a {@link formatInt}/{@link formatOneIn} rendering: the
 * exact comma-separated figure when the display was compacted, or null when
 * the display already shows it in full.
 */
export function formatIntTitle(n: number): string | null {
  if (!isFinite(n) || n < COMPACT_THRESHOLD) return null;
  return Math.round(n).toLocaleString('en-US');
}

/**
 * Currency quantity: whole numbers stay whole, small fractional amounts
 * (expected values) keep one decimal, large ones round (and compact from a
 * billion up, like {@link formatInt}).
 */
export function formatQty(n: number): string {
  if (n >= 100) return formatInt(n);
  const rounded = Math.round(n * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

/** US dollars: cents under $10, whole dollars up to a billion, then compact like {@link formatInt}. */
export function formatUsd(n: number): string {
  return `$${n < 10 ? n.toFixed(2) : formatInt(n)}`;
}

const YEAR_SECONDS = 31_557_600; // Julian year
const YEAR_WORDS = ['million', 'billion', 'trillion', 'quadrillion', 'quintillion', 'sextillion'];

/**
 * A duration in round years at 2 significant figures — "1,800 years",
 * "130 million years" — or null under a year, where the one-roll-per-second
 * whimsy doesn't hit hard enough to earn a mention.
 */
export function formatSecondsAsSpan(seconds: number): string | null {
  if (!isFinite(seconds) || seconds < YEAR_SECONDS) return null;
  const years = Number((seconds / YEAR_SECONDS).toPrecision(2));
  if (years < 1e6) return spanUnit(years, 'year');
  const tier = Math.floor(Math.log10(years) / 3);
  const word = YEAR_WORDS[tier - 2];
  if (!word) return years.toExponential(1).replace('e+', 'e') + ' years';
  return `${Number((years / 1000 ** tier).toPrecision(2))} ${word} years`;
}

function spanUnit(n: number, word: string): string {
  const rounded = Number(n.toPrecision(2));
  return `${rounded.toLocaleString('en-US')} ${rounded === 1 ? word : word + 's'}`;
}

function formatCompact(n: number): string {
  let tier = Math.floor(Math.log10(n) / 3) - 3;
  let scaled = Number(n.toPrecision(3)) / 1000 ** (tier + 3);
  if (scaled >= 1000) {
    // 3-sig-fig rounding carried into the next suffix (999.7B → 1T).
    scaled /= 1000;
    tier += 1;
  }
  if (tier >= COMPACT_SUFFIXES.length) return n.toExponential(2).replace('e+', 'e');
  return scaled.toLocaleString('en-US', { maximumSignificantDigits: 3 }) + COMPACT_SUFFIXES[tier];
}
