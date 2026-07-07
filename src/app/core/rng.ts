import { RollBucket } from './models';

/** Random source: returns a float in [0, 1). Defaults to Math.random. */
export type Rng = () => number;

/**
 * Deterministic, seedable PRNG (mulberry32). Handy for reproducible sims/tests.
 * Not cryptographic — statistical quality is fine for weighted sampling.
 */
export function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Pick an index from `weights` (need not sum to 1) proportional to each weight.
 * Returns -1 only if the list is empty or all weights are non-positive.
 */
export function weightedIndex(weights: readonly number[], rng: Rng = Math.random): number {
  const total = weights.reduce((a, w) => a + (w > 0 ? w : 0), 0);
  if (total <= 0) return -1;
  let r = rng() * total;
  for (let i = 0; i < weights.length; i++) {
    r -= Math.max(0, weights[i]);
    if (r < 0) return i;
  }
  return weights.length - 1; // float safety net
}

/** Draw a value from a substat's roll distribution. */
export function rollValue(rolls: readonly RollBucket[], rng: Rng = Math.random): number {
  const i = weightedIndex(
    rolls.map((b) => b.weight),
    rng,
  );
  return rolls[i < 0 ? 0 : i].value;
}

/** Uniformly pick one element of a non-empty array. */
export function pickOne<T>(items: readonly T[], rng: Rng = Math.random): T {
  return items[Math.floor(rng() * items.length)];
}
