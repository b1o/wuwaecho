import type { ValueConstraint } from '../../src/app/core/models';
import type { ProbabilityResult } from '../../src/app/core/probability';
import { formatOneIn, formatPercent } from '../../src/app/core/format';
import { formatStatValue, statById } from '../../src/app/data/substats.data';

/** Substat category pip colours — mirrors :root --cat-* in src/styles.css. */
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
 * (src/styles.css @theme). All text comes from our own stat data and
 * formatted numbers — nothing user-typed is interpolated.
 */
export function buildCard(chosen: readonly ValueConstraint[], result: ProbabilityResult): string {
  // Five rows with the longest labels ("Resonance Liberation DMG%") must not
  // wrap: shrink the type instead of letting satori break the layout.
  const labelSize = chosen.length >= 5 ? 28 : 34;
  const rows = chosen
    .map((c) => {
      const stat = statById(c.typeId);
      const threshold =
        c.min !== undefined
          ? `<span style="color: #e6cb85; font-size: ${labelSize - 4}px; font-weight: 700; margin-left: 18px; white-space: nowrap;">≥ ${formatStatValue(stat, c.min)}</span>`
          : '';
      return `
        <div style="display: flex; align-items: center; margin-top: 14px;">
          <div style="display: flex; width: 14px; height: 14px; border-radius: 7px; background: ${CATEGORY_COLORS[stat.category]}; margin-right: 18px;"></div>
          <span style="color: #f2f6fa; font-size: ${labelSize}px; white-space: nowrap;">${stat.label}</span>
          ${threshold}
        </div>`;
    })
    .join('');

  // Rare goals produce headlines like "0.00000007%" — scale so the number
  // stays inside its half of the card.
  const headline = formatPercent(result.probability);
  const headlineSize = headline.length <= 6 ? 130 : headline.length <= 9 ? 96 : 68;

  const hasMins = chosen.some((c) => c.min !== undefined);
  const breakdown = hasMins
    ? `<div style="display: flex; color: #7c8ea0; font-size: 24px; margin-top: 14px;">
         types ${formatPercent(result.typeProbability)} · values ${formatPercent(result.valueProbability)}</div>`
    : '';

  return `
  <div style="display: flex; flex-direction: column; width: 1200px; height: 630px; padding: 52px 64px; font-family: Lato; background: linear-gradient(135deg, #05080f 0%, #081222 55%, #0d2237 100%);">
    <div style="display: flex; align-items: center;">
      <div style="display: flex; width: 16px; height: 16px; background: #e6cb85; transform: rotate(45deg); margin-right: 20px;"></div>
      <span style="color: #f2f6fa; font-size: 30px; font-weight: 900; letter-spacing: 4px;">ECHO TERMINAL</span>
      <span style="color: #7c8ea0; font-size: 24px; margin-left: auto;">WuWa substat odds</span>
    </div>

    <div style="display: flex; flex: 1; align-items: center;">
      <div style="display: flex; flex-direction: column; flex: 1; padding-right: 40px;">
        <span style="color: #b9c6d2; font-size: 24px; letter-spacing: 2px; white-space: nowrap;">A +25 ECHO ROLLING ALL OF</span>
        ${rows}
      </div>
      <div style="display: flex; flex-direction: column; align-items: flex-end;">
        <span style="color: #f7e7ae; font-size: ${headlineSize}px; font-weight: 900;">${headline}</span>
        <span style="color: #b9c6d2; font-size: 36px; white-space: nowrap;">≈ 1 in ${formatOneIn(result.oneIn)} echoes</span>
        ${breakdown}
      </div>
    </div>

    <div style="display: flex; justify-content: space-between;">
      <span style="color: #7c8ea0; font-size: 22px;">b1o.github.io/wuwa-echo-sim</span>
      <span style="color: #7c8ea0; font-size: 22px;">official Kuro probabilities</span>
    </div>
  </div>`;
}

/** Fallback card for a share URL with no (valid) stats in it. */
export function buildEmptyCard(): string {
  return `
  <div style="display: flex; flex-direction: column; align-items: center; justify-content: center; width: 1200px; height: 630px; font-family: Lato; background: linear-gradient(135deg, #05080f 0%, #081222 55%, #0d2237 100%);">
    <div style="display: flex; align-items: center;">
      <div style="display: flex; width: 20px; height: 20px; background: #e6cb85; transform: rotate(45deg); margin-right: 26px;"></div>
      <span style="color: #f2f6fa; font-size: 56px; font-weight: 900; letter-spacing: 6px;">ECHO TERMINAL</span>
    </div>
    <span style="color: #b9c6d2; font-size: 30px; margin-top: 26px;">WuWa echo simulator + substat calculator</span>
  </div>`;
}
