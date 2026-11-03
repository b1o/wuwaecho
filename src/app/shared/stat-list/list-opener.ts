import { Directive, ElementRef, Injector, afterNextRender, inject, signal } from '@angular/core';

/**
 * The open state of a stat list inside a host component, with what the list adds to
 * (`T`). The list takes focus when it opens, gives focus back when it closes, and closes
 * on Escape or on a press outside the host. Use it through `hostDirectives`.
 */
@Directive({
  host: {
    '(document:pointerdown)': 'closeOnOutsidePress($event)',
    '(keydown.escape)': 'close()',
  },
})
export class ListOpener<T> {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly injector = inject(Injector);

  readonly isOpen = signal(false);
  /** What a press in the list adds to. */
  readonly target = signal<T | null>(null);
  /** Where focus goes back to when the list closes. */
  private opener: HTMLElement | null = null;

  /** Opens the list for this target, or closes it when it is already open for this target. */
  toggle(target: T): void {
    if (this.isOpen() && this.target() === target) {
      this.close();
      return;
    }
    this.target.set(target);
    this.open();
  }

  close(): void {
    if (!this.isOpen()) return;
    this.isOpen.set(false);
    if (this.opener?.isConnected) this.opener.focus();
  }

  /** Close with no focus move, when the row that opened the list goes away. */
  closeWithoutFocus(): void {
    this.opener = null;
    this.close();
  }

  protected closeOnOutsidePress(event: Event): void {
    if (this.isOpen() && !this.host.contains(event.target as Node)) {
      this.closeWithoutFocus(); // the press already put focus where the player wants it
    }
  }

  private open(): void {
    if (!this.isOpen()) this.opener = document.activeElement as HTMLElement | null;
    this.isOpen.set(true);
    afterNextRender(() => this.host.querySelector<HTMLElement>('.stat-option:enabled')?.focus(), {
      injector: this.injector,
    });
  }
}
