import { Directive, input } from '@angular/core';

/**
 * Pill button: the ivory primary with the detached outline ring, or the
 * translucent ghost. A directive, not a component: it skins the native
 * element, so semantics, routing and disabled behaviour stay native.
 * On a `form`, it draws one pill around a field and its submit button.
 * For a round icon button, put the `icon-button` class on a plain `button`.
 *
 * ```html
 * <button ww-button>Tune substat</button>
 * <button ww-button variant="ghost" size="sm">Undo</button>
 * <a ww-button routerLink="/simulator">Open</a>
 * ```
 * Skin: src/styles/buttons.css.
 */
@Directive({
  selector: 'button[ww-button], a[ww-button], form[ww-button]',
  host: {
    '[attr.data-variant]': 'variant()',
    '[attr.data-size]': 'size()',
  },
})
export class WwButton {
  readonly variant = input<'primary' | 'ghost'>('primary');
  readonly size = input<'md' | 'sm'>('md');
}
