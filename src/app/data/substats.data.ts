import { RollBucket, StatCategory, StatType } from '../core/models';

/**
 * Official echo substat probabilities.
 * Source: Kuro Games probability disclosure (확률 정보).
 * https://wutheringwaves.kurogames.com/p/language_ko/product_info.html
 *
 * All 13 substat types are equally likely to appear (7.6923% each, drawn without
 * replacement into 5 slots). Each type then rolls a value from its own
 * distribution below. Weights are the official 4-decimal percentages.
 */

/** Weight ladder shared by every non-crit percentage stat — and flat HP. */
const PCT_WEIGHTS = [6.7961, 7.767, 20.3883, 24.2718, 17.4757, 14.5631, 5.8252, 2.9126] as const;
/** Weight ladder shared by Crit Rate & Crit DMG. */
const CRIT_WEIGHTS = [23.3333, 23.3333, 23.3333, 8, 8, 8, 3, 3] as const;

/** Zip a list of values with a list of percentage weights into normalized RollBuckets. */
function buckets(values: readonly number[], weightsPct: readonly number[]): RollBucket[] {
  if (values.length !== weightsPct.length) {
    throw new Error('substats.data: values/weights length mismatch');
  }
  const total = weightsPct.reduce((a, b) => a + b, 0);
  return values.map((value, i) => ({ value, weight: weightsPct[i] / total }));
}

function stat(
  id: string,
  label: string,
  category: StatCategory,
  percent: boolean,
  rolls: RollBucket[],
): StatType {
  return { id, label, category, percent, rolls };
}

export const STAT_TYPES: readonly StatType[] = [
  // ---- Flat stats (own value ladders & weights) ----
  stat('hp', 'HP', 'flat', false, buckets([320, 360, 390, 430, 470, 510, 540, 580], PCT_WEIGHTS)),
  stat('atk', 'ATK', 'flat', false, buckets([30, 40, 50, 60], [6.7961, 52.4272, 37.8641, 2.9126])),
  stat('def', 'DEF', 'flat', false, buckets([40, 50, 60, 70], [14.5631, 44.6602, 32.0388, 8.7379])),

  // ---- Percentage main-stat mirrors ----
  stat(
    'hp_pct',
    'HP%',
    'percent',
    true,
    buckets([6.4, 7.1, 7.9, 8.6, 9.4, 10.1, 10.9, 11.6], PCT_WEIGHTS),
  ),
  stat(
    'atk_pct',
    'ATK%',
    'percent',
    true,
    buckets([6.4, 7.1, 7.9, 8.6, 9.4, 10.1, 10.9, 11.6], PCT_WEIGHTS),
  ),
  stat(
    'def_pct',
    'DEF%',
    'percent',
    true,
    buckets([8.1, 9.0, 10.0, 10.9, 11.8, 12.8, 13.8, 14.7], PCT_WEIGHTS),
  ),

  // ---- Damage amplification stats ----
  stat(
    'basic_pct',
    'Basic Attack DMG Bonus',
    'amplify',
    true,
    buckets([6.4, 7.1, 7.9, 8.6, 9.4, 10.1, 10.9, 11.6], PCT_WEIGHTS),
  ),
  stat(
    'heavy_pct',
    'Heavy Attack DMG Bonus',
    'amplify',
    true,
    buckets([6.4, 7.1, 7.9, 8.6, 9.4, 10.1, 10.9, 11.6], PCT_WEIGHTS),
  ),
  stat(
    'skill_pct',
    'Resonance Skill DMG Bonus',
    'amplify',
    true,
    buckets([6.4, 7.1, 7.9, 8.6, 9.4, 10.1, 10.9, 11.6], PCT_WEIGHTS),
  ),
  stat(
    'lib_pct',
    'Resonance Liberation DMG Bonus',
    'amplify',
    true,
    buckets([6.4, 7.1, 7.9, 8.6, 9.4, 10.1, 10.9, 11.6], PCT_WEIGHTS),
  ),

  // ---- Crit stats (own weight ladder) ----
  stat(
    'crit_rate',
    'Crit. Rate',
    'crit',
    true,
    buckets([6.3, 6.9, 7.5, 8.1, 8.7, 9.3, 9.9, 10.5], CRIT_WEIGHTS),
  ),
  stat(
    'crit_dmg',
    'Crit. DMG',
    'crit',
    true,
    buckets([12.6, 13.8, 15.0, 16.2, 17.4, 18.6, 19.8, 21.0], CRIT_WEIGHTS),
  ),

  // ---- Utility ----
  stat(
    'energy',
    'Energy Regen',
    'utility',
    true,
    buckets([6.8, 7.6, 8.4, 9.2, 10.0, 10.8, 11.6, 12.4], PCT_WEIGHTS),
  ),
];

export interface StatGroup {
  category: StatCategory;
  label: string;
  stats: StatType[];
}

const GROUP_ORDER: StatCategory[] = ['crit', 'amplify', 'percent', 'flat', 'utility'];
const GROUP_LABELS: Record<StatCategory, string> = {
  crit: 'Crit',
  amplify: 'DMG Bonus',
  percent: 'Percentage',
  flat: 'Flat',
  utility: 'Utility',
};

/** The 13 substats in display order, grouped by category. */
export const STAT_GROUPS: readonly StatGroup[] = GROUP_ORDER.map((category) => ({
  category,
  label: GROUP_LABELS[category],
  stats: STAT_TYPES.filter((s) => s.category === category),
}));

export const TOTAL_STAT_TYPES = STAT_TYPES.length; // 13
/** Max substats a fully-tuned (+25) echo can hold. */
export const MAX_SUBSTATS = 5;

/** The game allows at most 4 locks on a Data Modify: one slot must always reroll. */
export const MAX_KEPT_STATS = MAX_SUBSTATS - 1;

const BY_ID = new Map(STAT_TYPES.map((s) => [s.id, s]));

export function statById(id: string): StatType {
  const s = BY_ID.get(id);
  if (!s) throw new Error(`Unknown stat id: ${id}`);
  return s;
}

export function statLabel(id: string): string {
  return statById(id).label;
}

/** Format a rolled value for display, e.g. 7.9 -> "7.9%", 40 -> "40". */
export function formatStatValue(stat: StatType, value: number): string {
  return stat.percent ? `${value.toFixed(1)}%` : `${value}`;
}
