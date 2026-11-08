import { Goal, ValueConstraint } from '../../core/models';
import { nCr } from '../../core/combinatorics';
import { describeConstraint, describeGoal } from '../../core/goal';
import {
  goalProbability,
  rerollGoalProbability,
  valueConstraintProbability,
} from '../../core/probability';
import { echoesQuantile, estimateMaxOut, maxOutPerEcho } from '../../core/estimate';
import { estimateAdaptiveReroll } from '../../core/reroll-estimate';
import { GoalRoute, goalRoutes } from '../../core/routes';
import { CostLedger } from '../../core/cost';
import { farmValue, pullsUsd, refillUsd, subscriptionPullUsd } from '../../core/farm-value';
import { formatInt, formatOneIn, formatPercent, formatQty, formatUsd } from '../../core/format';
import { MAX_SUBSTATS, TOTAL_STAT_TYPES, statById, statLabel } from '../../data/substats.data';
import {
  ASTRITE_PER_PULL,
  CORAL_PER_PULL,
  DISCARD_EXP_REFUND,
  DISCARD_TUNER_REFUND,
  LUNITE_SUBSCRIPTION,
  REFILL_ASTRITE,
  SOLVENT_PACK,
  REFILL_WAVEPLATES,
  TACET_FIELD_RUN,
  TRANSDUCER_CORAL,
  TRANSDUCER_DISCOUNT_CORAL,
  TRANSDUCER_DISCOUNT_STOCK,
  USD_PER_ASTRITE,
  WAVEPLATES_PER_DAY,
  expInPremiumTubes,
  premiumTubes,
  transducerCost,
} from '../../data/economy.config';
import {
  DOUBLE_CRIT,
  DOUBLE_CRIT_ATK,
  MAX_CRIT,
  PERFECT_ECHO,
  minText,
  topRoll,
  typeOddsInWords,
} from './guide-list';

/**
 * The text of each guide page: short facts and tables, not prose. Every number comes
 * from `core/`, the same math as the calculator, so the text stays true when the game
 * data changes. The claims that compare two numbers ("saves tubes", "costs more") have a
 * test in `guide-content.spec.ts`.
 */

export interface GuideTable {
  /** What the table shows, for screen readers. */
  caption: string;
  head: readonly string[];
  rows: readonly (readonly string[])[];
}

export interface GuideSection {
  title: string;
  /** One short fact each, before the table. */
  lines: readonly string[];
  table?: GuideTable;
  /** One short fact each, after the table. */
  notes?: readonly string[];
}

export interface GuideBody {
  /** The answer, number first. */
  answer: string;
  sections: readonly GuideSection[];
}

const T = TOTAL_STAT_TYPES;
const SLOTS = MAX_SUBSTATS;
const ALL_SETS = nCr(T, SLOTS);

const pct = (goal: Goal) => formatPercent(goalProbability(goal).probability);
const oneIn = (goal: Goal) => formatOneIn(goalProbability(goal).oneIn);
const percentOf = (share: number) => `${Math.round(share * 100)}%`;
const stat = (typeId: string): ValueConstraint => ({ typeId });
const plain = (...required: ValueConstraint[]): Goal => ({ required, set: null });

/** The stat at one value of its roll table, from 0 (the lowest) up. */
function rung(typeId: string, index: number): ValueConstraint {
  return { typeId, min: statById(typeId).rolls[index].value };
}

/** The goal in words, with each minimum: "Crit. Rate ≥ 8.1% and Crit. DMG ≥ 16.2%". */
const goalText = (goal: Goal) => describeGoal(goal, describeConstraint);

/** "At least 1 of …": a goal's words start in lowercase, and a row label starts a line. */
const capitalized = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** One row of an odds table: the goal, its chance, and "1 in N". */
function oddsRow(label: string, goal: Goal): string[] {
  return [capitalized(label), pct(goal), `1 in ${oneIn(goal)}`];
}

const ODDS_HEAD = ['Goal', 'Chance per echo', 'Echoes per hit'];

/** Under each piece of advice: the numbers are averages, and accounts differ. */
const ADVICE_DISCLAIMER =
  'This is what the numbers show. Every account needs different things, so weigh it against your own.';

/** The echo count: the average, and where half and 9 in 10 of players finish. */
function echoesSection(goal: Goal): GuideSection {
  const p = goalProbability(goal).probability;
  return {
    title: 'Echoes needed',
    lines: [],
    table: {
      caption: 'How many echoes the goal takes.',
      head: ['', 'Echoes'],
      rows: [
        ['Average', formatQty(1 / p)],
        ['Half of players', `${formatInt(echoesQuantile(p, 0.5))} or fewer`],
        ['9 in 10 players', `${formatInt(echoesQuantile(p, 0.9))} or fewer`],
      ],
    },
    notes: ['Each echo is a new roll. Misses do not raise the odds of the next echo.'],
  };
}

const ROUTE_ROW_LABELS: Readonly<Record<GoalRoute['id'], string>> = {
  max: 'Max every echo',
  scrap: 'Tune & scrap (strict)',
  modify: 'One echo + Data Modify',
};

function costRow(route: GoalRoute): string[] {
  return [
    ROUTE_ROW_LABELS[route.id],
    formatQty(route.expectedEchoes),
    formatInt(route.ledger.tuners),
    formatQty(premiumTubes(route.ledger.tubes)),
    route.ledger.transducers ? formatQty(route.ledger.transducers) : '—',
  ];
}

const COST_HEAD = ['Route', 'Echoes', 'Tuners', 'Premium Tubes', 'Transducers'];

const ROUTE_NOTES = [
  'Max every echo: tune every echo to +25, keep the first hit.',
  'Tune & scrap (strict): scrap at the first tune that misses a goal stat.',
  'Data Modify: reroll one +25 echo until it hits.',
];

/** The money of a cost: its Waveplate refills, plus its Transducers at their pulls. */
export function routeUsd(ledger: CostLedger): { low: number; full: number } {
  const refills = farmValue(ledger).usd;
  const pulls = transducerPulls(ledger.transducers);
  return { low: refills + pullsUsd(pulls.low), full: refills + pullsUsd(pulls.full) };
}

/** "$12", or "$41–$71" when Transducers give a low and a full price. */
function usdText(ledger: CostLedger): string {
  const { low, full } = routeUsd(ledger);
  return low === full ? formatUsd(low) : `${formatUsd(low)}–${formatUsd(full)}`;
}

/** The facts behind each Waveplate, day, and dollar on a page. */
const VALUE_NOTES = [
  `1 Tacet Field run (${TACET_FIELD_RUN.waveplates} Waveplates): about ${formatInt(TACET_FIELD_RUN.echoExp)} Echo EXP (${formatQty(expInPremiumTubes(TACET_FIELD_RUN.echoExp))} Premium Tubes) and ${TACET_FIELD_RUN.premiumTuners} Premium Tuners. ${WAVEPLATES_PER_DAY} Waveplates per day.`,
  'One run drops tubes and Tuners together, so the scarcer one sets the runs. Echo drops are not counted.',
  `Money: a ${REFILL_WAVEPLATES}-Waveplate refill costs ${REFILL_ASTRITE} Astrite (the first 2 each day). 1 pull = ${ASTRITE_PER_PULL} Astrite. At the $99.99 Lunite pack, 1 Astrite ≈ $${USD_PER_ASTRITE.toFixed(4)}, 60 Waveplates ≈ ${formatUsd(refillUsd().topUp)}, and 1 pull ≈ ${formatUsd(pullsUsd(1))}.`,
  `Other ways to buy Waveplates: Sage's Solvent Aid, ${formatUsd(SOLVENT_PACK.usd)} for ${SOLVENT_PACK.solvents} Crystal Solvent, is ${formatUsd(refillUsd().solventPack)} per 60 when the shop offers it. The Lunite Subscription, ${formatUsd(LUNITE_SUBSCRIPTION.usd)} for ${formatInt(LUNITE_SUBSCRIPTION.astrite)} Astrite, is ${formatUsd(refillUsd().subscription)} per 60, for up to ${formatInt(LUNITE_SUBSCRIPTION.astrite)} Astrite a month.`,
  'Shops: a Premium Sealed Tube also sells for 250 Monnaie (Averardo Bank) or 50 Data Sets (Simulation Training Store, 25 max).',
  'Drop data: community drop sheet, 1,697 Tacet Field runs at SOL3 Phase 8, versions 2.0–2.5.',
];

function valueRow(route: GoalRoute): string[] {
  const farm = farmValue(route.ledger);
  return [
    ROUTE_ROW_LABELS[route.id],
    formatQty(farm.runs),
    formatQty(farm.days),
    usdText(route.ledger),
  ];
}

/** The expected cost of the goal on each of the calculator's three routes, then its value. */
function costSections(goal: Goal): GuideSection[] {
  const routes = goalRoutes(goal).filter((r) => r.viable);
  return [
    {
      title: 'Cost',
      lines: [
        `Averages for the whole goal, after discard refunds (${percentOf(DISCARD_EXP_REFUND)} of EXP, ${percentOf(DISCARD_TUNER_REFUND)} of Tuners).`,
      ],
      table: {
        caption: `The expected cost of ${goalText(goal)}, for each route.`,
        head: COST_HEAD,
        rows: routes.map(costRow),
      },
      notes: ROUTE_NOTES,
    },
    {
      title: 'In Waveplates and money',
      lines: [],
      table: {
        caption: `The Tacet Field runs, days of Waveplates, and money value of ${goalText(goal)}, for each route.`,
        head: ['Route', 'Tacet runs', 'Days', 'Money value'],
        rows: routes.map(valueRow),
      },
      notes: VALUE_NOTES,
    },
  ];
}

function doubleCrit(): GuideBody {
  const atLeastOneCrit: Goal = {
    required: [],
    set: { atLeast: 1, stats: [stat('crit_rate'), stat('crit_dmg')] },
  };
  const goodCrits = plain(rung('crit_rate', 3), rung('crit_dmg', 3));
  const both = nCr(T - 2, SLOTS - 2);
  return {
    answer: `${pct(DOUBLE_CRIT)}, about 1 in ${oneIn(DOUBLE_CRIT)} echoes (5★, +0 to +25).`,
    sections: [
      {
        title: 'The math',
        lines: [
          `A +25 echo has ${SLOTS} of the ${T} substat types. No repeats, all types equally likely.`,
          `Possible sets: C(${T}, ${SLOTS}) = ${formatInt(ALL_SETS)}.`,
          `Sets with both crits: C(${T - 2}, ${SLOTS - 2}) = ${formatInt(both)}.`,
          `${formatInt(both)} / ${formatInt(ALL_SETS)} = ${pct(DOUBLE_CRIT)}.`,
        ],
      },
      {
        title: 'Other crit goals',
        lines: [],
        table: {
          caption: 'The odds of crit goals on one echo.',
          head: ODDS_HEAD,
          rows: [
            oddsRow(statLabel('crit_rate'), plain(stat('crit_rate'))),
            oddsRow(goalText(atLeastOneCrit), atLeastOneCrit),
            oddsRow(goalText(DOUBLE_CRIT), DOUBLE_CRIT),
            oddsRow(goalText(goodCrits), goodCrits),
          ],
        },
        notes: ['Roll values are separate rolls, so a minimum value multiplies the odds.'],
      },
      echoesSection(DOUBLE_CRIT),
      ...costSections(DOUBLE_CRIT),
    ],
  };
}

function doubleCritAtk(): GuideBody {
  const rest = nCr(T - 3, SLOTS - 3);
  const eitherUtility: Goal = {
    required: [stat('crit_rate'), stat('crit_dmg')],
    set: { atLeast: 1, stats: [stat('atk_pct'), stat('energy')] },
  };
  const fourStats = plain(stat('crit_rate'), stat('crit_dmg'), stat('atk_pct'), stat('energy'));
  const ratio =
    goalProbability(eitherUtility).probability / goalProbability(DOUBLE_CRIT_ATK).probability;
  return {
    answer: `${pct(DOUBLE_CRIT_ATK)}, about 1 in ${oneIn(DOUBLE_CRIT_ATK)} echoes (5★, +0 to +25).`,
    sections: [
      {
        title: 'The math',
        lines: [
          `Possible sets of ${SLOTS} substat types: ${formatInt(ALL_SETS)}.`,
          `Sets with all three: C(${T - 3}, ${SLOTS - 3}) = ${formatInt(rest)}.`,
          `${formatInt(rest)} / ${formatInt(ALL_SETS)} = ${pct(DOUBLE_CRIT_ATK)}.`,
        ],
      },
      {
        title: 'Similar goals',
        lines: [],
        table: {
          caption: 'The odds of double crit goals with a third and a fourth stat.',
          head: ODDS_HEAD,
          rows: [DOUBLE_CRIT, eitherUtility, DOUBLE_CRIT_ATK, fourStats].map((g) =>
            oddsRow(goalText(g), g),
          ),
        },
        notes: [
          `"${goalText(eitherUtility)}" is ${ratio.toFixed(1)}× as likely as both crits and ATK%.`,
        ],
      },
      echoesSection(DOUBLE_CRIT_ATK),
      ...costSections(DOUBLE_CRIT_ATK),
    ],
  };
}

function maxCritRolls(): GuideBody {
  const [rate, dmg] = MAX_CRIT.required;
  const rateRolls = statById('crit_rate').rolls;
  const ranks = [3, 5];
  return {
    answer: `${pct(MAX_CRIT)}, about 1 in ${oneIn(MAX_CRIT)} echoes. Crit. Rate ${minText(rate)} and Crit. DMG ${minText(dmg)} on the same echo.`,
    sections: [
      {
        title: 'Crit roll table',
        lines: ['Crit. Rate and Crit. DMG use the same weights (official disclosure).'],
        table: {
          caption:
            'The crit roll values, the chance of each, and the chance of that value or better.',
          head: ['Crit. Rate', 'Crit. DMG', 'Exactly this', 'This or better'],
          rows: rateRolls.map((bucket, i) => [
            minText(rung('crit_rate', i)),
            minText(rung('crit_dmg', i)),
            formatPercent(bucket.weight),
            formatPercent(valueConstraintProbability(rung('crit_rate', i))),
          ]),
        },
        notes: [
          `This or better: the chance that a crit substat rolls at least this value. A goal such as ${describeConstraint(rung('crit_rate', 3))} uses this column: ${formatPercent(valueConstraintProbability(rung('crit_rate', 3)))}.`,
        ],
      },
      {
        title: 'Both crits at or above a value',
        lines: [
          `Both crits: ${pct(DOUBLE_CRIT)}. Top rolls: × ${formatPercent(valueConstraintProbability(rate))} × ${formatPercent(valueConstraintProbability(dmg))} = ${pct(MAX_CRIT)}.`,
        ],
        table: {
          caption: 'The odds of both crits at or above each roll value.',
          head: ODDS_HEAD,
          rows: [
            oddsRow(`${goalText(DOUBLE_CRIT)}, any roll`, DOUBLE_CRIT),
            ...ranks.map((i) => {
              const g = plain(rung('crit_rate', i), rung('crit_dmg', i));
              return oddsRow(goalText(g), g);
            }),
            oddsRow(goalText(MAX_CRIT), MAX_CRIT),
          ],
        },
      },
      echoesSection(MAX_CRIT),
      ...costSections(MAX_CRIT),
    ],
  };
}

function perfectEcho(): GuideBody {
  const anyRolls = plain(...PERFECT_ECHO.required.map((c) => stat(c.typeId)));
  const transducers = estimateAdaptiveReroll(anyRolls, new Set());
  return {
    answer: `5 chosen substats: ${typeOddsInWords(PERFECT_ECHO)}. All 5 at top roll: about 1 in ${oneIn(PERFECT_ECHO)} (${pct(PERFECT_ECHO)}).`,
    sections: [
      {
        title: 'Any rolls',
        lines: [
          `Only 1 of the ${formatInt(ALL_SETS)} possible sets of ${SLOTS} substat types matches.`,
          'The odds are the same for any 5 stats.',
        ],
      },
      {
        title: 'Top rolls',
        lines: [`Example: ${goalText(anyRolls)}.`],
        table: {
          caption: 'The top roll of each stat in the example, and its chance.',
          head: ['Substat', 'Top roll', 'Chance'],
          rows: PERFECT_ECHO.required.map((c) => [
            statLabel(c.typeId),
            minText(c),
            formatPercent(valueConstraintProbability(c)),
          ]),
        },
        notes: [
          `${typeOddsInWords(PERFECT_ECHO)} × the 5 top-roll chances = ${pct(PERFECT_ECHO)}.`,
        ],
      },
      {
        title: 'With Data Modify',
        lines: [
          `Same 5 stats, any rolls, from one +25 echo: about ${formatQty(transducers)} Transducers on average.`,
          'Lock each goal stat when it lands.',
        ],
      },
      ...costSections(PERFECT_ECHO),
    ],
  };
}

/** Pulls' worth of Afterglow Coral for this many Transducers, at the low and the full price. */
export function transducerPulls(transducers: number): { low: number; full: number } {
  return {
    low: (transducers * TRANSDUCER_DISCOUNT_CORAL) / CORAL_PER_PULL,
    full: (transducers * TRANSDUCER_CORAL) / CORAL_PER_PULL,
  };
}

/** "15–30": the pulls at the low and the full Transducer price. */
function pullNumbers(transducers: number): string {
  const { low, full } = transducerPulls(transducers);
  return `${formatInt(low)}–${formatInt(full)}`;
}

/** "15–30 pulls". */
const pullRange = (transducers: number) => `${pullNumbers(transducers)} pulls`;

/** "$29–$59": the pulls of these Transducers in money. */
function pullUsdRange(transducers: number): string {
  const { low, full } = transducerPulls(transducers);
  return `${formatUsd(pullsUsd(low))}–${formatUsd(pullsUsd(full))}`;
}

/** "Farming it: about 16 Tacet Field runs, 4 days of Waveplates, or $12 in refills." */
function farmingLine(ledger: CostLedger): string {
  const farm = farmValue(ledger);
  return `Farming it: about ${formatQty(farm.runs)} Tacet Field runs, ${formatQty(farm.days)} days of Waveplates, or ${formatUsd(farm.usd)} in refills. Echo drops not counted.`;
}

/** The order in which the lock table adds goal stats. */
const LOCK_ORDER = ['crit_rate', 'crit_dmg', 'atk_pct', 'energy', 'lib_pct'];

/**
 * One row of the lock table: an echo with the first `locks` goal stats locked, that needs
 * the next one. The price per reroll rises at 3 locks, so this shows where Data Modify is
 * cheap and where it is not.
 */
export function needOneMore(locks: number, min?: number) {
  const ids = LOCK_ORDER.slice(0, locks + 1);
  const missing: ValueConstraint =
    min === undefined ? stat(ids[locks]) : { typeId: ids[locks], min };
  const goal = plain(...ids.slice(0, locks).map(stat), missing);
  const locked = new Set(ids.slice(0, locks));
  return {
    missing,
    chance: rerollGoalProbability(goal, locked).probability,
    perReroll: transducerCost(locks),
    expected: estimateAdaptiveReroll(goal, locked),
  };
}

/** Double crit with Crit. Rate kept, and the same with one stat locked that the goal does not need. */
export const EXTRA_LOCK = {
  without: new Set(['crit_rate']),
  with: new Set(['crit_rate', 'atk_pct']),
};

/**
 * Farming the goal from scratch against Data Modify on one echo that keeps `locked`: the
 * averages of each, and what Data Modify saves. A locked stat keeps its value, so a kept
 * rare roll is part of what farming would have to find again.
 */
export function farmVsModify(goal: Goal, locked: ReadonlySet<string>) {
  const farm = estimateMaxOut(goal);
  const echo = maxOutPerEcho();
  const transducers = estimateAdaptiveReroll(goal, locked);
  return {
    farm,
    transducers,
    savedEchoes: farm.expectedEchoes - 1,
    savedTuners: farm.expectedNet.tuners - echo.tuners,
    savedTubes: premiumTubes(farm.expectedNet.tubes) - premiumTubes(echo.tubes),
    table: (caption: string): GuideTable => ({
      caption,
      head: ['Route', 'Echoes', 'Tuners', 'Premium Tubes', 'Pulls of Coral'],
      rows: [
        [
          ROUTE_ROW_LABELS.max,
          formatQty(farm.expectedEchoes),
          formatInt(farm.expectedNet.tuners),
          formatQty(premiumTubes(farm.expectedNet.tubes)),
          '0',
        ],
        [
          ROUTE_ROW_LABELS.modify,
          '1',
          formatInt(echo.tuners),
          formatQty(premiumTubes(echo.tubes)),
          pullNumbers(transducers),
        ],
      ],
    }),
  };
}

/** The best case for Data Modify: a top Crit. DMG roll to keep, and Crit. Rate missing. */
export const RARE_ROLL = {
  goal: plain(topRoll('crit_dmg'), stat('crit_rate')),
  locked: new Set(['crit_dmg']),
};

function dataModify(): GuideBody {
  const fresh = estimateAdaptiveReroll(DOUBLE_CRIT, new Set());
  const doubleCrit = farmVsModify(DOUBLE_CRIT, new Set());
  const rare = farmVsModify(RARE_ROLL.goal, RARE_ROLL.locked);
  const [rareRoll] = RARE_ROLL.goal.required;
  const lowPulls = TRANSDUCER_DISCOUNT_CORAL / CORAL_PER_PULL;
  const fullPulls = TRANSDUCER_CORAL / CORAL_PER_PULL;
  const lockRows = [1, 2, 3, 4].map((locks) => ({ locks, ...needOneMore(locks) }));
  const goodCritDmg = needOneMore(1, statById('crit_dmg').rolls[3].value);
  const extraChance = (locked: ReadonlySet<string>) =>
    formatPercent(rerollGoalProbability(DOUBLE_CRIT, locked).probability);
  return {
    answer: `Usually not. A Transducer costs the Afterglow Coral of ${lowPulls}–${fullPulls} limited pulls. Double crit from an echo with no crit takes about ${formatQty(fresh)} Transducers: ${pullRange(fresh)}, about ${pullUsdRange(fresh)}.`,
    sections: [
      {
        title: 'The price',
        lines: [
          `Transducer: ${TRANSDUCER_DISCOUNT_CORAL} Afterglow Coral for the first ${TRANSDUCER_DISCOUNT_STOCK} each version, then ${TRANSDUCER_CORAL}.`,
          `Radiant Tide (1 limited pull): ${CORAL_PER_PULL} Afterglow Coral.`,
          `1 Transducer = ${lowPulls} pulls (first ${TRANSDUCER_DISCOUNT_STOCK} each version), then ${fullPulls} pulls.`,
          `1 pull ≈ ${formatUsd(pullsUsd(1))} at the $99.99 Lunite pack, so 1 Transducer ≈ ${pullUsdRange(1)}.`,
          `With Lunite Subscription Astrite, 1 pull ≈ ${formatUsd(subscriptionPullUsd())}, for up to ${Math.floor(LUNITE_SUBSCRIPTION.astrite / ASTRITE_PER_PULL)} pulls a month.`,
          'Afterglow Coral only comes from pulls: 3 per 4★, 15 per 5★ Resonator, and 30 more when the 5★ is off-banner.',
          'No refund: a discarded echo, or a reroll that you do not keep, returns no Transducers.',
        ],
      },
      {
        title: 'Farming vs Transducers, double crit',
        lines: [],
        table: doubleCrit.table('The average cost of double crit by farming and by Data Modify.'),
        notes: [
          'Echoes, Tuners, and tubes come back from farming. Pulls do not.',
          `Data Modify saves about ${formatQty(doubleCrit.savedEchoes)} echoes, ${formatInt(doubleCrit.savedTuners)} Tuners, and ${formatQty(doubleCrit.savedTubes)} Premium Tubes: ${formatQty(doubleCrit.savedEchoes / doubleCrit.transducers)} echoes per Transducer.`,
          farmingLine(doubleCrit.farm.expectedNet),
          `Data Modify: ${pullUsdRange(doubleCrit.transducers)} in pulls.`,
        ],
      },
      {
        title: 'The best case: keep a rare roll',
        lines: [
          'A lock keeps the value too. So the best echo is one that already rolled a rare value.',
          `Example: ${describeConstraint(rareRoll)} on the echo (a ${formatPercent(valueConstraintProbability(rareRoll))} roll), ${statLabel('crit_rate')} missing.`,
        ],
        table: rare.table(
          `The average cost of ${goalText(RARE_ROLL.goal)} by farming, and by Data Modify on an echo that keeps the ${statLabel('crit_dmg')} roll.`,
        ),
        notes: [
          `Data Modify saves about ${formatInt(rare.savedEchoes)} echoes: ${formatQty(rare.savedEchoes / rare.transducers)} echoes per Transducer, against ${formatQty(doubleCrit.savedEchoes / doubleCrit.transducers)} for plain double crit.`,
          farmingLine(rare.farm.expectedNet),
          `Data Modify: ${pullUsdRange(rare.transducers)} in pulls.`,
        ],
      },
      {
        title: 'Locks',
        lines: [
          'Best: 1 or 2 locks, with 1 goal stat missing.',
          'Worst: 3 or 4 locks. Each reroll costs more, and fewer slots reroll.',
        ],
        table: {
          caption: 'Transducers to land 1 missing goal stat, by the goal stats that are locked.',
          head: [
            'Goal stats locked',
            'Chance per reroll',
            'Per reroll',
            'Expected',
            'Pulls of Coral',
          ],
          rows: lockRows.map((r) => [
            String(r.locks),
            formatPercent(r.chance),
            String(r.perReroll),
            formatQty(r.expected),
            pullRange(r.expected),
          ]),
        },
        notes: [
          `Values reroll too. With 1 lock and ${describeConstraint(goodCritDmg.missing)} as the missing stat: ${formatPercent(goodCritDmg.chance)} per reroll, ${formatQty(goodCritDmg.expected)} Transducers, ${pullRange(goodCritDmg.expected)}.`,
          `Lock only goal stats. With ${statLabel('crit_rate')} kept, the chance for ${statLabel('crit_dmg')} is ${extraChance(EXTRA_LOCK.without)}. Lock ${statLabel('atk_pct')} too, and it falls to ${extraChance(EXTRA_LOCK.with)}.`,
        ],
      },
      {
        title: 'Who should use them',
        lines: [
          'Most players: skip them, and spend Afterglow Coral on pulls.',
          `Endgame players: the ${TRANSDUCER_DISCOUNT_STOCK} cheap Transducers each version, on an echo with a rare roll to keep that needs 1 more stat.`,
          `The ${TRANSDUCER_CORAL}-Coral price: only when farming time is worth more to you than pulls.`,
          'Never to chase a top roll on a stat that rerolls. Top rolls are rare, and each reroll rolls the values again.',
        ],
        notes: [ADVICE_DISCLAIMER],
      },
    ],
  };
}

/** The expected cost of max every echo and of strict tune & scrap, for one goal. */
export function farmRoutes(goal: Goal): { max: GoalRoute; scrap: GoalRoute } {
  const routes = goalRoutes(goal);
  return {
    max: routes.find((r) => r.id === 'max')!,
    scrap: routes.find((r) => r.id === 'scrap')!,
  };
}

/** The goals that the tune & scrap guide compares. */
export const SCRAP_GOALS: readonly Goal[] = [
  DOUBLE_CRIT,
  {
    required: [stat('crit_rate'), stat('crit_dmg')],
    set: { atLeast: 1, stats: [stat('atk_pct'), stat('energy')] },
  },
  DOUBLE_CRIT_ATK,
];

function tuneAndScrap(): GuideBody {
  const tubes = (r: GoalRoute) => formatQty(premiumTubes(r.ledger.tubes));
  const days = (r: GoalRoute) => formatQty(farmValue(r.ledger).days);
  const { max, scrap } = farmRoutes(DOUBLE_CRIT);
  const runs = (r: GoalRoute) => formatQty(farmValue(r.ledger).runs);
  return {
    answer: `Usually max every echo. Tacet Fields drop tubes and Tuners together, and scrapping runs out of Tuners first: double crit takes about ${runs(scrap)} Tacet Field runs by scrapping, against ${runs(max)} by maxing.`,
    sections: [
      {
        title: 'The two methods',
        lines: [
          'Max every echo: tune every echo to +25, keep the first hit.',
          'Tune & scrap (strict): every tune must hit a goal stat until the goal is done. Scrap at the first miss.',
        ],
      },
      ...SCRAP_GOALS.map((goal): GuideSection => {
        const routes = farmRoutes(goal);
        return {
          title: capitalized(goalText(goal)),
          lines: [],
          table: {
            caption: `The expected cost of ${goalText(goal)}, with each method.`,
            head: ['Method', 'Echoes', 'Tuners', 'Premium Tubes', 'Days'],
            rows: [routes.max, routes.scrap].map((r) => [
              ROUTE_ROW_LABELS[r.id],
              formatQty(r.expectedEchoes),
              formatInt(r.ledger.tuners),
              tubes(r),
              days(r),
            ]),
          },
        };
      }),
      {
        title: 'Why',
        lines: [
          `Fewer tubes: scrapped echoes stop early (often +5 or +10), and discards refund ${percentOf(DISCARD_EXP_REFUND)} of EXP.`,
          `More Tuners: far more echoes get tuned, and discards refund only ${percentOf(DISCARD_TUNER_REFUND)} of Tuners.`,
          `More Waveplates: 1 Tacet Field run drops about ${formatQty(expInPremiumTubes(TACET_FIELD_RUN.echoExp))} Premium Tubes and ${TACET_FIELD_RUN.premiumTuners} Tuners. Scrapping needs the runs for its Tuners, and the tubes from those runs go spare.`,
          'Scrap only when you have spare Tuners and few tubes.',
          'The Simulator compares both methods, and your own scrap rules, on any goal.',
        ],
        notes: [
          `Days: days of Waveplates (${WAVEPLATES_PER_DAY} per day) in Tacet Fields. Drop data: community drop sheet, 1,697 runs, versions 2.0–2.5. Echo drops not counted.`,
          ADVICE_DISCLAIMER,
        ],
      },
    ],
  };
}

const BODIES: Readonly<Record<string, () => GuideBody>> = {
  'double-crit-odds': doubleCrit,
  'double-crit-atk-odds': doubleCritAtk,
  'max-crit-roll-odds': maxCritRolls,
  'perfect-echo-odds': perfectEcho,
  'data-modify-transducers': dataModify,
  'tune-and-scrap': tuneAndScrap,
};

/** The text of one guide, or undefined for an unknown slug. */
export function guideBody(slug: string): GuideBody | undefined {
  return BODIES[slug]?.();
}
