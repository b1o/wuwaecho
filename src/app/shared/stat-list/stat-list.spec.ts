import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { StatList } from './stat-list';

@Component({
  imports: [StatList],
  template: `<div style="position: relative"><app-stat-list [open]="open()" /></div>`,
})
class ListHost {
  readonly open = signal(false);
}

/**
 * jsdom has no layout and no media queries: fake the panel's box, and the position that
 * the desktop stylesheet gives it.
 */
function fakePanel(position: 'absolute' | 'fixed', box: { top: number; height: number }) {
  const real = window.getComputedStyle;
  vi.spyOn(window, 'getComputedStyle').mockImplementation((el, pseudo) => {
    const style = real(el, pseudo);
    return el instanceof HTMLElement && el.classList.contains('stat-sheet')
      ? ({ ...style, position } as CSSStyleDeclaration)
      : style;
  });
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(box as DOMRect);
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(400);
}

async function openList() {
  const fixture = TestBed.createComponent(ListHost);
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.componentInstance.open.set(true);
  fixture.detectChanges();
  await fixture.whenStable();
  return (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('.stat-sheet')!;
}

describe('StatList panel height', () => {
  afterEach(() => vi.restoreAllMocks());

  it('writes where the open panel starts, so its stylesheet can end it above the band', async () => {
    fakePanel('absolute', { top: 300, height: 400 });
    const sheet = await openList();
    expect(sheet.style.getPropertyValue('--_panel-top')).toBe('300px');
  });

  it('writes the start in page pixels when the page is zoomed', async () => {
    // 480 window pixels for a 400px box: the page is zoomed by 1.2
    fakePanel('absolute', { top: 360, height: 480 });
    const sheet = await openList();
    expect(sheet.style.getPropertyValue('--_panel-top')).toBe('300px');
  });

  it('leaves the phone sheet alone: it has a height of its own', async () => {
    fakePanel('fixed', { top: 300, height: 400 });
    const sheet = await openList();
    expect(sheet.style.getPropertyValue('--_panel-top')).toBe('');
  });
});
