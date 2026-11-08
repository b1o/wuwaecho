import { Goal, ValueConstraint } from '../../core/models';
import { goalProbability } from '../../core/probability';
import { formatOneIn, formatPercent } from '../../core/format';
import { formatStatValue, statById } from '../../data/substats.data';
import {
  CORAL_PER_PULL,
  TRANSDUCER_CORAL,
  TRANSDUCER_DISCOUNT_CORAL,
} from '../../data/economy.config';

/**
 * The guides: one page for each question that players search for, such as "double crit
 * odds". Each page answers with a number from the same math as the calculator, so a
 * change to the game data changes the answer too.
 *
 * This file holds only what the router and the link lists need. The text of each page is
 * in `guide-content.ts`, which loads with the page.
 */
export interface GuideEntry {
  /** The last part of the URL: /guides/<slug>. */
  slug: string;
  /** The question as the player asks it. The page heading and the link text. */
  question: string;
  /** The browser and search title. */
  title: string;
  /** The meta description, with the answer in it. */
  description: string;
  /**
   * The goal of the answer. The page shows its odds, the "Open in the calculator" link
   * opens it, and the share card (`/og.png`) shows it.
   */
  goal: Goal;
}

const stat = (typeId: string): ValueConstraint => ({ typeId });

/** The stat at the top value of its roll table, the rarest roll. */
export function topRoll(typeId: string): ValueConstraint {
  const { rolls } = statById(typeId);
  return { typeId, min: rolls[rolls.length - 1].value };
}

/** "10.5%": the value of a constraint's minimum, as the game prints it. */
export function minText(c: ValueConstraint): string {
  return c.min === undefined ? '' : formatStatValue(statById(c.typeId), c.min);
}

export const DOUBLE_CRIT: Goal = { required: [stat('crit_rate'), stat('crit_dmg')], set: null };

export const DOUBLE_CRIT_ATK: Goal = {
  required: [stat('crit_rate'), stat('crit_dmg'), stat('atk_pct')],
  set: null,
};

export const MAX_CRIT: Goal = { required: [topRoll('crit_rate'), topRoll('crit_dmg')], set: null };

/** A damage dealer's five stats, each at the top of its roll table. */
export const PERFECT_ECHO: Goal = {
  required: ['crit_rate', 'crit_dmg', 'atk_pct', 'energy', 'lib_pct'].map(topRoll),
  set: null,
};

/** "12.82% (about 1 in 7.80)". */
export function oddsInWords(goal: Goal): string {
  const { probability, oneIn } = goalProbability(goal);
  return `${formatPercent(probability)} (about 1 in ${formatOneIn(oneIn)})`;
}

/** "1 in 1,287": the odds of the goal's stat types, whatever they roll. */
export function typeOddsInWords(goal: Goal): string {
  return `1 in ${formatOneIn(1 / goalProbability(goal).typeProbability)}`;
}

const [maxRate, maxDmg] = MAX_CRIT.required.map(minText);

const SITE = 'Wuwa Echo';

export const GUIDES: readonly GuideEntry[] = [
  {
    slug: 'double-crit-odds',
    question: 'What are the odds of double crit on a WuWa echo?',
    title: `Double Crit Odds on a WuWa Echo: ${formatPercent(goalProbability(DOUBLE_CRIT).probability)} · ${SITE}`,
    description: `Double crit on a 5★ WuWa echo: ${oddsInWords(DOUBLE_CRIT)}. The math, echoes needed, and Tuner and tube cost.`,
    goal: DOUBLE_CRIT,
  },
  {
    slug: 'double-crit-atk-odds',
    question: 'What are the odds of double crit plus ATK% on one echo?',
    title: `Double Crit + ATK% Odds on a WuWa Echo · ${SITE}`,
    description: `Crit. Rate, Crit. DMG, and ATK% on one 5★ echo: ${oddsInWords(DOUBLE_CRIT_ATK)}. Similar goals, echoes needed, and cost.`,
    goal: DOUBLE_CRIT_ATK,
  },
  {
    slug: 'max-crit-roll-odds',
    question: 'How rare are max crit rolls on a WuWa echo?',
    title: `Max Crit Roll Odds in Wuthering Waves · ${SITE}`,
    description: `Both crits at top roll (${maxRate} and ${maxDmg}) on one echo: ${oddsInWords(MAX_CRIT)}. The crit roll table and the odds at each roll value.`,
    goal: MAX_CRIT,
  },
  {
    slug: 'perfect-echo-odds',
    question: 'What are the odds of a perfect echo in Wuthering Waves?',
    title: `Perfect Echo Odds in Wuthering Waves · ${SITE}`,
    description: `5 chosen substats on one echo: ${typeOddsInWords(PERFECT_ECHO)}. All 5 at top roll: ${oddsInWords(PERFECT_ECHO)}. The top-roll chance of each stat.`,
    goal: PERFECT_ECHO,
  },
  {
    slug: 'data-modify-transducers',
    question: 'Are Transducers worth it for Data Modify?',
    title: `Are Transducers Worth It? Data Modify Cost in Pulls · ${SITE}`,
    description: `Usually not: a Transducer costs ${TRANSDUCER_DISCOUNT_CORAL}–${TRANSDUCER_CORAL} Afterglow Coral, ${TRANSDUCER_DISCOUNT_CORAL / CORAL_PER_PULL}–${TRANSDUCER_CORAL / CORAL_PER_PULL} limited pulls. The cost of double crit, the echoes worth it, and who should use them.`,
    goal: DOUBLE_CRIT,
  },
  {
    slug: 'tune-and-scrap',
    question: 'Should you scrap an echo after a bad tune?',
    title: `Tune & Scrap vs Max Every Echo · ${SITE}`,
    description:
      'Tune & scrap vs max every echo in WuWa: echoes, Tuners, Sealed Tubes, and days of Waveplates for double crit and other goals. Scrapping runs out of Tuners first.',
    goal: DOUBLE_CRIT,
  },
];

/** The route `data` key that names the guide of a route. */
export const GUIDE_ROUTE_KEY = 'guide';

export function guidePath(slug: string): string {
  return `/guides/${slug}`;
}

export function guideBySlug(slug: string): GuideEntry | undefined {
  return GUIDES.find((g) => g.slug === slug);
}
