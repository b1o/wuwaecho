import { Pipe, PipeTransform } from '@angular/core';
import { formatInt, formatIntTitle, formatOneIn, formatPercent, formatQty } from '../core/format';

/** `{{ n | wwInt }}` — thousands separators, compacting from a billion up. */
@Pipe({ name: 'wwInt' })
export class WwIntPipe implements PipeTransform {
  transform = formatInt;
}

/**
 * `[attr.title]="n | wwIntTitle"` — the exact figure behind a compacted
 * {@link WwIntPipe}/{@link WwOneInPipe}/{@link WwQtyPipe} display, or null
 * (no tooltip) when the display already shows it in full.
 */
@Pipe({ name: 'wwIntTitle' })
export class WwIntTitlePipe implements PipeTransform {
  transform = formatIntTitle;
}

/** `{{ n | wwOneIn }}` — a "1 in N" odds value. */
@Pipe({ name: 'wwOneIn' })
export class WwOneInPipe implements PipeTransform {
  transform = formatOneIn;
}

/** `{{ n | wwQty }}` — a currency quantity (fractional below 100). */
@Pipe({ name: 'wwQty' })
export class WwQtyPipe implements PipeTransform {
  transform = formatQty;
}

/** `{{ p | wwPercent }}` — a probability (0..1) as a readable percentage. */
@Pipe({ name: 'wwPercent' })
export class WwPercentPipe implements PipeTransform {
  transform = formatPercent;
}
