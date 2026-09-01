import { ChangeDetectionStrategy, Component, ViewEncapsulation } from '@angular/core';
import { StatBadge } from '../../../shared/stat-badge/stat-badge';
import { STAT_TYPES, TOTAL_STAT_TYPES, formatStatValue } from '../../../data/substats.data';

/** One roll bucket of one substat type. */
interface RollCell {
  /** The magnitude, already formatted ("7.9%", "40"). */
  value: string;
  /** Chance of this bucket once the type is drawn ("20.39%"). */
  chance: string;
}

/** One substat type: its buckets padded out to the widest ladder. */
interface RollRow {
  id: string;
  cells: (RollCell | null)[];
}

/** Widest value ladder — 8 tiers; flat ATK and DEF only fill 4. */
const TIER_COUNT = Math.max(...STAT_TYPES.map((s) => s.rolls.length));

/**
 * The official probability disclosure, rendered in full: every substat type
 * with its value ladder and the chance of each roll.
 *
 * Built from {@link STAT_TYPES}, so the page can never drift from the numbers
 * the calculator and simulator actually run on.
 */
@Component({
  selector: 'app-roll-table',
  imports: [StatBadge],
  templateUrl: './roll-table.html',
  // ViewEncapsulation.None keeps the table skin under @layer components.
  styleUrl: './roll-table.css',
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RollTable {
  /** Column headers: the roll tier, lowest value first. */
  protected readonly tiers = Array.from({ length: TIER_COUNT }, (_, i) => i + 1);

  /** Chance of any one type on a fresh reveal, as a percentage ("7.6923"). */
  protected readonly typeChance = (100 / TOTAL_STAT_TYPES).toFixed(4);

  protected readonly rows: RollRow[] = STAT_TYPES.map((s) => ({
    id: s.id,
    cells: Array.from({ length: TIER_COUNT }, (_, i) => {
      const bucket = s.rolls[i];
      if (!bucket) return null;
      return {
        value: formatStatValue(s, bucket.value),
        chance: `${(bucket.weight * 100).toFixed(2)}%`,
      };
    }),
  }));
}
