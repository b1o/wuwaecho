/**
 * WuWa Echo Sim UI kit — atoms only.
 *
 * Atoms add typed variants and behaviour; skins are token-driven CSS. The
 * directive atoms (buttons) are skinned in src/styles.css because a directive
 * can't own a stylesheet. Component atoms colocate their skin (stat-row.css,
 * meter.css, currency.css) via ViewEncapsulation.None inside
 * `@layer components`, so the cascade matches the global sheet. Micro-atoms
 * with no behaviour (panes, `.sec` headers, `.ww-switch`) stay as global
 * classes in src/styles.css.
 */
export { WwButton, WwIconButton } from './button';
export {
  WwIntPipe,
  WwIntTitlePipe,
  WwOneInPipe,
  WwPercentPipe,
  WwQtyPipe,
} from './format-pipes';
export { WwCurrency, CURRENCY, type CurrencyKind } from './currency';
export { WwStatRow } from './stat-row';
export { WwMeter } from './meter';
export { WwSegmented, type WwSegOption } from './segmented';
