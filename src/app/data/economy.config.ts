import { Rarity } from '../core/models';

/**
 * Echo leveling economy — OFFICIAL values.
 * Source: game data (Dimbreath/WutheringData · ConfigDB/PhantomLevel.json and
 * PhantomExpItem.json); EXP ladders below are the per-level values summed.
 *
 * These are exact in-game numbers. Isolated here so they can be corrected in one
 * place if the game rebalances. (Substat *probabilities* live in substats.data.ts.)
 */

/** Echo EXP items ("Sealed Tubes"). Shell cost of use = 0.1 × EXP. */
export interface SealedTube {
  readonly id: string;
  readonly label: string;
  /** Short name for compact cost lines, e.g. "2 Premium · 1 Basic". */
  readonly short: string;
  readonly exp: number;
  readonly shell: number;
}

export const SEALED_TUBES: readonly SealedTube[] = [
  { id: 'basic', label: 'Basic Sealed Tube', short: 'Basic', exp: 500, shell: 50 },
  { id: 'medium', label: 'Medium Sealed Tube', short: 'Medium', exp: 1_000, shell: 100 },
  { id: 'advanced', label: 'Advanced Sealed Tube', short: 'Advanced', exp: 2_000, shell: 200 },
  { id: 'premium', label: 'Premium Sealed Tube', short: 'Premium', exp: 5_000, shell: 500 },
];

export interface TubeCount {
  readonly tube: SealedTube;
  readonly count: number;
}

/**
 * How a required XP amount is turned into concrete tubes.
 * - `smallest-exact`: the cheapest combo (greedy largest-first, sub-Basic rounds up).
 * - `premium-only`: `ceil(xp / 5000)` Premium tubes — inventory-realistic bulk feeding
 *   that deliberately wastes carryover XP.
 */
export type TubePolicy = 'smallest-exact' | 'premium-only';

const PREMIUM = SEALED_TUBES.find((t) => t.id === 'premium')!;

/**
 * The tubes covering `xp` under a {@link TubePolicy} (default `smallest-exact`).
 * Tubes convert by their XP ratios (1 Premium = 2.5 Advanced = 5 Medium = 10
 * Basic), so the smallest combo is also the cheapest.
 */
export function tubesForXp(xp: number, policy: TubePolicy = 'smallest-exact'): TubeCount[] {
  if (xp <= 0) return [];
  if (policy === 'premium-only') {
    return [{ tube: PREMIUM, count: Math.ceil(xp / PREMIUM.exp) }];
  }
  const out: TubeCount[] = [];
  let left = xp;
  for (const tube of [...SEALED_TUBES].reverse()) {
    const count = Math.floor(left / tube.exp);
    if (count > 0) {
      out.push({ tube, count });
      left -= count * tube.exp;
    }
  }
  if (left > 0) {
    const basic = SEALED_TUBES[0];
    const last = out.find((t) => t.tube === basic);
    if (last) out[out.indexOf(last)] = { tube: basic, count: last.count + 1 };
    else out.push({ tube: basic, count: 1 });
  }
  return out;
}

/** {@link tubesForXp} as a `tubeId → count` record, for feeding. */
export function tubeCounts(
  xp: number,
  policy: TubePolicy = 'smallest-exact',
): Record<string, number> {
  return Object.fromEntries(tubesForXp(xp, policy).map((t) => [t.tube.id, t.count]));
}

/** Total Echo EXP a `tubeId → count` record provides. */
export function tubesExp(counts: Readonly<Record<string, number>>): number {
  return SEALED_TUBES.reduce((sum, t) => sum + t.exp * (counts[t.id] ?? 0), 0);
}

/** Shell Credit spent per point of Echo EXP fed (baked into each tube's cost of use). */
export const SHELL_PER_EXP = 0.1;

/** Flat Shell Credit cost each time a substat is tuned (revealed) at a +5 milestone. */
export const TUNE_SHELL_COST = 2_000;

/**
 * Premium Tuners consumed per tune on a 5★ echo (a full 5-substat echo costs 50).
 * Lower tuner tiers synthesize upward 5:1 (5 Medium → 1 Advanced → ×5 → 1 Premium).
 */
export const TUNE_TUNER_COST = 10;

/**
 * Fraction of a leveled echo's Echo EXP returned when it is discarded or fed into
 * another echo — reclaimed as reusable tubes (in-game rounds the EXP down).
 * Source: WuWa echo leveling — discard returns 75% EXP, 30% tuners; Shell is lost.
 */
export const DISCARD_EXP_REFUND = 0.75;
/** Fraction of the Premium Tuners spent that a discard returns. */
export const DISCARD_TUNER_REFUND = 0.3;

/**
 * Echo EXP returned when discarding an echo that absorbed `absorbedExp`: 75% of
 * it, materialised as tubes and so floored to Basic-tube (500 EXP) granularity —
 * which is exactly why the in-game round-down loss caps at 499.
 */
export function discardExpRefund(absorbedExp: number): number {
  const basic = SEALED_TUBES[0].exp; // 500
  return Math.floor((DISCARD_EXP_REFUND * absorbedExp) / basic) * basic;
}

/**
 * Transducers consumed by one Data-Modify reroll, by locked-substat count:
 * ≤2 locks → 1, 3 locks → 2, 4 locks → 3. (Only fully-tuned 5★ echoes.)
 *
 * Transducers are the scarcest echo currency: bought only with Afterglow Corals
 * (the 4★/5★ Resonator dupe-refund) from a per-patch-limited shop — effectively
 * pull-gated, unlike tubes/tuners which farm freely and refund on discard.
 */
export function transducerCost(lockedCount: number): number {
  if (lockedCount >= 4) return 3;
  if (lockedCount === 3) return 2;
  return 1;
}

/** A substat slot unlocks every this-many levels. */
export const LEVELS_PER_SUBSTAT = 5;

export interface RarityConfig {
  readonly stars: Rarity;
  readonly maxLevel: number;
  /** Max substats a fully-leveled echo of this rarity can hold. */
  readonly substatSlots: number;
  /**
   * Cumulative Echo EXP required to *reach* each level.
   * Index === level; index 0 === 0 EXP. Length === maxLevel + 1.
   */
  readonly cumulativeExp: readonly number[];
}

// Cumulative EXP-to-reach-level ladders, transcribed from the official leveling table.
const EXP_5: readonly number[] = [
  0, 400, 1_000, 1_900, 3_000, 4_400, 6_100, 8_100, 10_500, 13_300, 16_500, 20_100, 24_200, 28_800,
  33_900, 39_600, 46_000, 53_100, 60_900, 69_600, 79_100, 89_600, 101_100, 113_700, 127_500,
  142_600,
];
const EXP_4: readonly number[] = [
  0, 320, 800, 1_520, 2_400, 3_520, 4_880, 6_480, 8_400, 10_640, 13_200, 16_080, 19_360, 23_040,
  27_120, 31_680, 36_800, 42_480, 48_720, 55_680, 63_280,
];
const EXP_3: readonly number[] = [
  0, 160, 400, 760, 1_200, 1_760, 2_440, 3_240, 4_200, 5_320, 6_600, 8_040, 9_680, 11_520, 13_560,
  15_840,
];
const EXP_2: readonly number[] = [0, 100, 250, 475, 750, 1_100, 1_525, 2_025, 2_625, 3_325, 4_125];

export const RARITIES: Readonly<Record<Rarity, RarityConfig>> = {
  5: { stars: 5, maxLevel: 25, substatSlots: 5, cumulativeExp: EXP_5 },
  4: { stars: 4, maxLevel: 20, substatSlots: 4, cumulativeExp: EXP_4 },
  3: { stars: 3, maxLevel: 15, substatSlots: 3, cumulativeExp: EXP_3 },
  2: { stars: 2, maxLevel: 10, substatSlots: 2, cumulativeExp: EXP_2 },
};

export const DEFAULT_RARITY: Rarity = 5;
