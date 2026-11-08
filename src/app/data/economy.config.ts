/**
 * Echo leveling economy — OFFICIAL values.
 * Source: game data (Dimbreath/WutheringData · ConfigDB/PhantomLevel.json and
 * PhantomExpItem.json); EXP ladders below are the per-level values summed.
 *
 * These are exact in-game numbers. Isolated here so they can be corrected in one
 * place if the game rebalances. (Substat *probabilities* live in substats.data.ts.)
 */

/** Echo EXP items ("Sealed Tubes"). */
export interface SealedTube {
  readonly id: string;
  /** The tube's name beside its stepper. */
  readonly short: string;
  readonly exp: number;
}

export const SEALED_TUBES: readonly SealedTube[] = [
  { id: 'basic', short: 'Basic', exp: 500 },
  { id: 'medium', short: 'Medium', exp: 1_000 },
  { id: 'advanced', short: 'Advanced', exp: 2_000 },
  { id: 'premium', short: 'Premium', exp: 5_000 },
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

/** Echo EXP as a count of Premium Sealed Tubes. */
export function expInPremiumTubes(exp: number): number {
  return exp / PREMIUM.exp;
}

/** A `tubeId → count` record as its Premium Sealed Tube equivalent. */
export function premiumTubes(counts: Readonly<Record<string, number>>): number {
  return expInPremiumTubes(tubesExp(counts));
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

/**
 * Transducer price in the Item Exchange shop, in Afterglow Coral: the first
 * {@link TRANSDUCER_DISCOUNT_STOCK} of each version cost {@link TRANSDUCER_DISCOUNT_CORAL}
 * each, and the rest (up to 99) cost {@link TRANSDUCER_CORAL}. The stock resets each version.
 * Source: Game8, "Substat Reroll Item: How to Use Transducer", updated 2026-11-06.
 */
export const TRANSDUCER_DISCOUNT_STOCK = 2;
export const TRANSDUCER_DISCOUNT_CORAL = 30;
export const TRANSDUCER_CORAL = 60;

/**
 * Afterglow Coral for one Radiant Tide, the pull of the limited banner. The shop has no
 * stock limit on it. Source: Fandom wiki, "Store/Afterglow Coral/Permanent".
 */
export const CORAL_PER_PULL = 8;

/**
 * One Tacet Field run at SOL3 Phase 8, the farm for Sealed Tubes and Tuners. Average
 * drops: 24,155 Echo EXP (3.23 Premium and 4 Advanced Sealed Tubes) and 20 Premium Tuners.
 * Sources: the community "Wuthering Waves – Drop Rates" sheet, TACET FIELDS tab, 1,697 runs
 * in versions 2.0–2.5 (no later samples; the rate did not change across those versions).
 * The 60-Waveplate cost: Game8 454091, updated 2026-08-27. The Tuner count has one source.
 */
export const TACET_FIELD_RUN = { waveplates: 60, echoExp: 24_155, premiumTuners: 20 } as const;

/** 1 Waveplate every 6 minutes. Source: Game8 454091, updated 2026-08-27. */
export const WAVEPLATES_PER_DAY = 240;

/**
 * A Waveplate refill: 60 Waveplates for 60 Astrite. Sources agree on this price for the
 * first 2 refills each day; they disagree on the rest (60 or 120 Astrite). Sources: Game8
 * 454091 (2026-08-27) and 454235 (2026-05-26).
 */
export const REFILL_WAVEPLATES = 60;
export const REFILL_ASTRITE = 60;

/** One pull (a Radiant or Lustrous Tide) in Astrite. Source: allthings.how, version 3.7. */
export const ASTRITE_PER_PULL = 160;

/**
 * US dollars per Astrite at the best regular Lunite pack: $99.99 for 8,080 Lunite (6,480
 * and a 1,600 bonus), and 1 Lunite converts to 1 Astrite. First-time bonuses are left out:
 * they are one per pack. Sources: animonlifeofficial.com (2026-10-30), buffget.com
 * (2026-10-05), Game8 454235.
 */
export const USD_PER_ASTRITE = 99.99 / 8_080;

/**
 * The Lunite Subscription: $4.99 for 300 Lunite and 90 Astrite a day for 30 days, 3,000
 * Astrite in all. The cheapest Astrite, but only 3,000 a month. Sources: Game8 578047
 * (updated 2026-10-22), PlayStation Store US listing.
 */
export const LUNITE_SUBSCRIPTION = { usd: 4.99, astrite: 3_000 } as const;

/**
 * Sage's Solvent Aid: $4.99 for 7 Crystal Solvent (60 Waveplates each) and 60,000 Shell
 * Credits. One purchase each time the shop offers it, which is not on a fixed schedule. No
 * shop sells Crystal Solvent for an in-game currency. Sources: Kuro press release on
 * gamespress.com (version 2.3), Game8 457559 (updated 2026-10-23).
 */
export const SOLVENT_PACK = { usd: 4.99, solvents: 7, waveplatesEach: 60 } as const;

/** A substat slot unlocks every this-many levels. */
export const LEVELS_PER_SUBSTAT = 5;

/** The level an echo stops at. The app models 5★ echoes only. */
export const MAX_LEVEL = 25;

/**
 * Cumulative Echo EXP to reach each level of a 5★ echo, from the official leveling table.
 * Index === level.
 */
export const CUMULATIVE_EXP: readonly number[] = [
  0, 400, 1_000, 1_900, 3_000, 4_400, 6_100, 8_100, 10_500, 13_300, 16_500, 20_100, 24_200, 28_800,
  33_900, 39_600, 46_000, 53_100, 60_900, 69_600, 79_100, 89_600, 101_100, 113_700, 127_500,
  142_600,
];
