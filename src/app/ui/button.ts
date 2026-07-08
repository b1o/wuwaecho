import { Directive, input } from '@angular/core';

/**
 * Pill button — the ivory primary with the detached outline ring, or the
 * translucent ghost. A directive, not a component: it skins the native
 * element, so semantics, routing and disabled behaviour stay native.
 *
 * ```html
 * <button ww-button>Tune substat</button>
 * <button ww-button variant="ghost" size="sm">Undo</button>
 * <a ww-button routerLink="/simulator">Open</a>
 * ```
 * Skin: src/styles.css → `[ww-button]`.
 */
@Directive({
  selector: 'button[ww-button], a[ww-button]',
  host: {
    '[attr.data-variant]': 'variant()',
    '[attr.data-size]': 'size()',
  },
})
export class WwButton {
  readonly variant = input<'primary' | 'ghost'>('primary');
  readonly size = input<'md' | 'sm'>('md');
}

/**
 * Round icon button.
 *
 * ```html
 * <button ww-icon-button aria-label="Info">i</button>
 * <button ww-icon-button variant="ghost" size="sm" aria-label="Remove">−</button>
 * ```
 * Skin: src/styles.css → `[ww-icon-button]`.
 */
@Directive({
  selector: 'button[ww-icon-button], a[ww-icon-button]',
  host: {
    '[attr.data-variant]': 'variant()',
    '[attr.data-size]': 'size()',
  },
})
export class WwIconButton {
  readonly variant = input<'solid' | 'ghost'>('ghost');
  readonly size = input<'md' | 'sm'>('md');
}
