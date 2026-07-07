import { Rarity } from '../core/models';

/**
 * Echo leveling economy — OFFICIAL values.
 * Source: Wuthering Waves Wiki · Echo/Leveling.
 *
 * These are exact in-game numbers. Isolated here so they can be corrected in one
 * place if the game rebalances. (Substat *probabilities* live in substats.data.ts.)
 */

/** Echo EXP items ("Sealed Tubes"). Shell cost of use = 0.1 × EXP. */
export interface SealedTube {
  readonly id: string;
  readonly label: string;
  readonly exp: number;
  readonly shell: number;
}

export const SEALED_TUBES: readonly SealedTube[] = [
  { id: 'basic', label: 'Basic Sealed Tube', exp: 500, shell: 50 },
  { id: 'medium', label: 'Medium Sealed Tube', exp: 1_000, shell: 100 },
  { id: 'advanced', label: 'Advanced Sealed Tube', exp: 2_000, shell: 200 },
  { id: 'premium', label: 'Premium Sealed Tube', exp: 5_000, shell: 500 },
];

/** Shell Credit spent per point of Echo EXP fed (baked into each tube's cost of use). */
export const SHELL_PER_EXP = 0.1;

/** Flat Shell Credit cost each time a substat is tuned (revealed) at a +5 milestone. */
export const TUNE_SHELL_COST = 2_000;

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
  33_900, 39_600, 46_000, 53_100, 60_900, 69_600, 79_100, 89_600, 101_100, 113_700, 127_500, 142_600,
];
const EXP_4: readonly number[] = [
  0, 320, 800, 1_520, 2_400, 3_520, 4_880, 6_480, 8_400, 10_640, 13_200, 16_080, 19_360, 23_040,
  27_120, 31_680, 36_800, 42_480, 48_720, 55_680, 63_380,
];
const EXP_3: readonly number[] = [
  0, 160, 400, 760, 1_200, 1_760, 2_440, 3_240, 4_200, 5_320, 6_600, 8_040, 9_680, 11_520, 13_560, 15_840,
];
const EXP_2: readonly number[] = [
  0, 100, 250, 475, 750, 1_100, 1_525, 2_025, 2_625, 3_325, 4_125,
];

export const RARITIES: Readonly<Record<Rarity, RarityConfig>> = {
  5: { stars: 5, maxLevel: 25, substatSlots: 5, cumulativeExp: EXP_5 },
  4: { stars: 4, maxLevel: 20, substatSlots: 4, cumulativeExp: EXP_4 },
  3: { stars: 3, maxLevel: 15, substatSlots: 3, cumulativeExp: EXP_3 },
  2: { stars: 2, maxLevel: 10, substatSlots: 2, cumulativeExp: EXP_2 },
};

export const DEFAULT_RARITY: Rarity = 5;
