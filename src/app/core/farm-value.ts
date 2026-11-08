import { CostLedger } from './cost';
import {
  ASTRITE_PER_PULL,
  LUNITE_SUBSCRIPTION,
  SOLVENT_PACK,
  REFILL_ASTRITE,
  REFILL_WAVEPLATES,
  TACET_FIELD_RUN,
  USD_PER_ASTRITE,
  WAVEPLATES_PER_DAY,
  tubesExp,
} from '../data/economy.config';

/** What a cost takes to farm: Tacet Field runs, their Waveplates, and their money value. */
export interface FarmValue {
  /** Tacet Field runs for the tubes and the Tuners. */
  runs: number;
  /** True when the Tuners set the run count, false when the tubes do. */
  tunerBound: boolean;
  waveplates: number;
  /** Days of Waveplate regeneration. */
  days: number;
  /** The Waveplates bought with Astrite refills, in US dollars. */
  usd: number;
}

/**
 * The Tacet Field runs that a cost needs. One run drops tubes and Tuners together, so the
 * scarcer of the two sets the count: the other one has spare. Echoes, Shell, and
 * Transducers are left out, because Tacet Fields do not drop them.
 */
export function farmValue(ledger: CostLedger): FarmValue {
  const forTubes = tubesExp(ledger.tubes) / TACET_FIELD_RUN.echoExp;
  const forTuners = ledger.tuners / TACET_FIELD_RUN.premiumTuners;
  const runs = Math.max(forTubes, forTuners);
  const waveplates = runs * TACET_FIELD_RUN.waveplates;
  return {
    runs,
    tunerBound: forTuners > forTubes,
    waveplates,
    days: waveplates / WAVEPLATES_PER_DAY,
    usd: (waveplates / REFILL_WAVEPLATES) * REFILL_ASTRITE * USD_PER_ASTRITE,
  };
}

/** The US dollar value of this many pulls, at the best regular Lunite pack. */
export function pullsUsd(pulls: number): number {
  return pulls * ASTRITE_PER_PULL * USD_PER_ASTRITE;
}

/**
 * 60 Waveplates in US dollars, by each way to buy them: the Astrite refill at the best
 * regular Lunite pack (the price that {@link farmValue} uses), Sage's Solvent Aid when the
 * shop offers it, and the refill with Lunite Subscription Astrite (3,000 a month at most).
 */
export function refillUsd(): { topUp: number; solventPack: number; subscription: number } {
  const astritePerWaveplate = REFILL_ASTRITE / REFILL_WAVEPLATES;
  const sixty = 60;
  return {
    topUp: sixty * astritePerWaveplate * USD_PER_ASTRITE,
    solventPack: (sixty * SOLVENT_PACK.usd) / (SOLVENT_PACK.solvents * SOLVENT_PACK.waveplatesEach),
    subscription:
      sixty * astritePerWaveplate * (LUNITE_SUBSCRIPTION.usd / LUNITE_SUBSCRIPTION.astrite),
  };
}

/** One pull in US dollars with Lunite Subscription Astrite. */
export function subscriptionPullUsd(): number {
  return ASTRITE_PER_PULL * (LUNITE_SUBSCRIPTION.usd / LUNITE_SUBSCRIPTION.astrite);
}
