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

/** Format a "1 in N" odds value. */
export function formatOneIn(n: number): string {
  if (!isFinite(n)) return '—';
  if (n < 10) return n.toFixed(2);
  return Math.round(n).toLocaleString('en-US');
}

/** Format an integer with thousands separators. */
export function formatInt(n: number): string {
  return Math.round(n).toLocaleString('en-US');
}
