/** Binomial coefficient "n choose k" (exact for the small n used here). */
export function nCr(n: number, k: number): number {
  if (k < 0 || k > n) return 0;
  k = Math.min(k, n - k);
  let result = 1;
  for (let i = 0; i < k; i++) {
    result = (result * (n - i)) / (i + 1);
  }
  return Math.round(result);
}

/** How many bits of `n` are set. A set of stats is a bitmask in the exact math. */
export function popcount(n: number): number {
  let c = 0;
  while (n) {
    n &= n - 1;
    c++;
  }
  return c;
}

/**
 * Poisson-binomial: given independent chances, `result[j]` is P(exactly j succeed).
 */
export function successCountDistribution(chances: readonly number[]): number[] {
  let dist = [1];
  for (const p of chances) {
    const next = new Array<number>(dist.length + 1).fill(0);
    for (let j = 0; j < dist.length; j++) {
      next[j] += dist[j] * (1 - p);
      next[j + 1] += dist[j] * p;
    }
    dist = next;
  }
  return dist;
}

/** P(at least `need`) from a distribution of counts. */
export function atLeastCount(dist: readonly number[], need: number): number {
  return dist.slice(need).reduce((sum, p) => sum + p, 0);
}
