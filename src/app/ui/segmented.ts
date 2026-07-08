import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';

export interface WwSegOption<T> {
  label: string;
  value: T;
}

/**
 * Segmented pill picker — one value out of a few (the game's
 * Mainstat / Substat tabs). Two-way bind the value, or listen to
 * `(valueChange)` when the source of truth lives in a store.
 *
 * ```html
 * <ww-segmented [options]="modes" [(value)]="mode" />
 * ```
 * Skin: src/styles.css → `.tab`.
 */
@Component({
  selector: 'ww-segmented',
  template: `
    @for (opt of options(); track opt.value) {
      <button
        type="button"
        class="tab num"
        [class.is-active]="opt.value === value()"
        [attr.aria-pressed]="opt.value === value()"
        (click)="value.set(opt.value)"
      >
        {{ opt.label }}
      </button>
    }
  `,
  host: {
    class: 'inline-flex items-center gap-2',
    role: 'group',
  },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WwSegmented<T> {
  readonly options = input.required<readonly WwSegOption<T>[]>();
  readonly value = model.required<T>();
}
