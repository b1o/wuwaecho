import type { Goal, ValueConstraint } from '../../src/app/core/models';
import type { ProbabilityResult } from '../../src/app/core/probability';
import { formatOneIn, formatPercent, formatSecondsAsSpan } from '../../src/app/core/format';
import { formatStatValue, statById } from '../../src/app/data/substats.data';

/** The pip color of each substat category. Only this card uses them. */
const CATEGORY_COLORS: Record<string, string> = {
  crit: '#e6cb85',
  amplify: '#e8a06c',
  percent: '#8ec7dd',
  flat: '#7c8ea0',
  utility: '#9fb4e8',
};

/**
 * 1200×630 Open Graph card, as satori-flavoured HTML (flex layouts and
 * inline styles only). Palette and type mirror the site's design system
 * (src/styles/tokens.css). All text comes from our own stat data and
 * formatted numbers — nothing user-typed is interpolated.
 */
export function buildCard(goal: Goal, result: ProbabilityResult): string {
  const setStats = goal.set?.stats ?? [];
  // A required list and a set can reach 11 rows, and the longest label ("Resonance
  // Liberation DMG Bonus") must not wrap: shrink the type instead of breaking the layout.
  const rowCount = goal.required.length + setStats.length;
  const labelSize = rowCount <= 3 ? 30 : rowCount <= 5 ? 24 : rowCount <= 8 ? 20 : 17;
  const gap = rowCount <= 5 ? 14 : 7;
  const headingStyle = `color: #b9c6d2; font-size: ${rowCount <= 5 ? 24 : 18}px; letter-spacing: 2px; white-space: nowrap;`;
  const statRows = (stats: readonly ValueConstraint[]) =>
    stats
      .map((c) => {
        const stat = statById(c.typeId);
        const threshold =
          c.min !== undefined
            ? `<span style="color: #e6cb85; font-size: ${labelSize - 4}px; font-weight: 700; margin-left: 18px; white-space: nowrap;">≥ ${formatStatValue(stat, c.min)}</span>`
            : '';
        return `
        <div style="display: flex; align-items: center; margin-top: ${gap}px;">
          <div style="display: flex; width: 14px; height: 14px; border-radius: 7px; background: ${CATEGORY_COLORS[stat.category]}; margin-right: 18px;"></div>
          <span style="color: #f2f6fa; font-size: ${labelSize}px; white-space: nowrap;">${stat.label}</span>
          ${threshold}
        </div>`;
      })
      .join('');
  const requiredBlock = goal.required.length
    ? `<span style="${headingStyle}">ROLLED FROM +0 TO +25, ALL OF</span>${statRows(goal.required)}`
    : '';
  const setHeading = goal.required.length
    ? `AND AT LEAST ${goal.set?.atLeast} OF`
    : `ROLLED FROM +0 TO +25, AT LEAST ${goal.set?.atLeast} OF`;
  const setBlock = goal.set
    ? `<span style="${headingStyle} margin-top: ${goal.required.length ? gap * 2 : 0}px;">${setHeading}</span>${statRows(setStats)}`
    : '';

  // Rare goals produce headlines like "0.00000007%" — scale so the number
  // stays inside its half of the card.
  const headline = formatPercent(result.probability);
  const headlineSize = headline.length <= 6 ? 130 : headline.length <= 9 ? 96 : 68;

  // One-roll-per-second wait — only insane odds (a year and up) earn the line.
  // Satori can't colour part of a text run, so the sentence is split into
  // spans laid out as flex rows.
  const wait = formatSecondsAsSpan(result.oneIn);
  const waitLines = wait
    ? `
        <span style="color: #7c8ea0; font-size: 22px; font-style: italic; margin-top: 24px;">If you could roll one every single second, nonstop,</span>
        <div style="display: flex; align-items: baseline; margin-top: 4px;">
          <span style="color: #7c8ea0; font-size: 22px; font-style: italic;">you'd expect a hit after about </span>
          <span style="color: #e6cb85; font-size: 24px; font-weight: 700;">${wait}</span>
          <span style="color: #7c8ea0; font-size: 22px; font-style: italic;">.</span>
        </div>`
    : '';

  return `
  <div style="display: flex; flex-direction: column; width: 1200px; height: 630px; padding: 52px 64px; font-family: Lato; background: linear-gradient(135deg, #05080f 0%, #081222 55%, #0d2237 100%);">
    <div style="display: flex; align-items: center;">
      <div style="display: flex; width: 16px; height: 16px; background: #e6cb85; transform: rotate(45deg); margin-right: 20px;"></div>
      <span style="color: #f2f6fa; font-size: 30px; font-weight: 900; letter-spacing: 4px;">WUWA ECHO</span>
      <span style="color: #7c8ea0; font-size: 24px; margin-left: auto;">WuWa substat odds</span>
    </div>

    <div style="display: flex; flex: 1; align-items: center;">
      <div style="display: flex; flex-direction: column; flex: 1; padding-right: 40px;">
        ${requiredBlock}
        ${setBlock}
      </div>
      <div style="display: flex; flex-direction: column; align-items: flex-end;">
        <span style="color: #f7e7ae; font-size: ${headlineSize}px; font-weight: 900;">${headline}</span>
        <span style="color: #b9c6d2; font-size: 36px; white-space: nowrap;">≈ 1 in ${formatOneIn(result.oneIn)} echoes</span>${waitLines}
      </div>
    </div>

    <div style="display: flex; justify-content: space-between;">
      <span style="color: #7c8ea0; font-size: 22px;">wuwaecho.com</span>
    </div>
  </div>`;
}

/** Fallback card for a share URL with no (valid) stats in it. */
export function buildEmptyCard(): string {
  return `
  <div style="display: flex; flex-direction: column; align-items: center; justify-content: center; width: 1200px; height: 630px; font-family: Lato; background: linear-gradient(135deg, #05080f 0%, #081222 55%, #0d2237 100%);">
    <div style="display: flex; align-items: center;">
      <div style="display: flex; width: 20px; height: 20px; background: #e6cb85; transform: rotate(45deg); margin-right: 26px;"></div>
      <span style="color: #f2f6fa; font-size: 56px; font-weight: 900; letter-spacing: 6px;">WUWA ECHO</span>
    </div>
    <span style="color: #b9c6d2; font-size: 30px; margin-top: 26px;">WuWa echo simulator + substat calculator</span>
  </div>`;
}
