/** Format a probability (0..1) as a readable percentage string. */
export function formatPercent(p: number): string {
  if (p <= 0) return '0%';
  if (p < 0.0001) return (p * 100).toExponential(2) + '%';
  if (p < 0.01) return (p * 100).toFixed(4) + '%';
  if (p < 1) return (p * 100).toFixed(2) + '%';
  return (p * 100).toFixed(2) + '%';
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
