import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/**
 * Thin gold progress meter.
 *
 * ```html
 * <ww-meter [value]="store.levelProgress()" />   <!-- 0..1 -->
 * <ww-meter [value]="xp()" [max]="xpCap()" />
 * ```
 * Skin: src/styles.css → `ww-meter`.
 */
@Component({
  selector: 'ww-meter',
  template: `<span class="fill" [style.width.%]="pct()"></span>`,
  host: {
    role: 'progressbar',
    'aria-valuemin': '0',
    '[attr.aria-valuemax]': 'max()',
    '[attr.aria-valuenow]': 'value()',
  },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WwMeter {
  readonly value = input.required<number>();
  readonly max = input(1);
  protected readonly pct = computed(() => {
    const max = this.max() || 1;
    return Math.min(100, Math.max(0, (this.value() / max) * 100));
  });
}
