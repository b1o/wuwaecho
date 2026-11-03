import { DOCUMENT, DestroyRef, Directive, ElementRef, inject } from '@angular/core';

/** Wheel distance for one option: one mouse notch, or a deliberate trackpad swipe. */
const STEP_PX = 50;
const LINE_PX = 33;
/** A pause this long starts a new gesture. */
const IDLE_MS = 300;
/** The page moved this recently, so the pointer only happened to land on the select. */
const PAGE_SCROLL_MS = 250;

/**
 * Lets the mouse wheel step through a closed `<select>` under the pointer, and
 * reports each step through the select's own `change` event.
 *
 * A page that is already scrolling keeps scrolling: without that check, a select
 * passing under the pointer would change its value by accident.
 *
 * ```html
 * <select wwWheelSelect (change)="…">…</select>
 * ```
 */
@Directive({
  selector: 'select[wwWheelSelect]',
  host: { '(wheel)': 'onWheel($event)' },
})
export class WwWheelSelect {
  private readonly select = inject<ElementRef<HTMLSelectElement>>(ElementRef).nativeElement;

  private travel = 0;
  private lastWheelAt = -Infinity;
  private lastPageScrollAt = -Infinity;

  constructor() {
    const doc = inject(DOCUMENT);
    const onScroll = (event: Event) => (this.lastPageScrollAt = event.timeStamp);
    doc.addEventListener('scroll', onScroll, { capture: true, passive: true });
    inject(DestroyRef).onDestroy(() =>
      doc.removeEventListener('scroll', onScroll, { capture: true }),
    );
  }

  protected onWheel(event: WheelEvent): void {
    if (this.select.disabled) return;
    if (event.timeStamp - this.lastPageScrollAt < PAGE_SCROLL_MS) return;
    event.preventDefault();

    const delta =
      event.deltaMode === WheelEvent.DOM_DELTA_LINE ? event.deltaY * LINE_PX : event.deltaY;
    if (
      event.timeStamp - this.lastWheelAt > IDLE_MS ||
      Math.sign(delta) !== Math.sign(this.travel)
    ) {
      this.travel = 0;
    }
    this.lastWheelAt = event.timeStamp;
    this.travel += delta;
    if (Math.abs(this.travel) < STEP_PX) return;

    const next = this.select.selectedIndex + Math.sign(this.travel);
    this.travel = 0;
    if (next < 0 || next >= this.select.options.length) return;
    this.select.selectedIndex = next;
    this.select.dispatchEvent(new Event('change', { bubbles: true }));
  }
}
