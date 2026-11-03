import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { WwRail } from './rail';

let rectReads = 0;

/**
 * Fake layout, in place before anything renders: list and items report the rect
 * named by `rects`, by test id ("host" is the list).
 */
function useLayout(rects: Record<string, Partial<DOMRect>>): void {
  Element.prototype.getBoundingClientRect = function (this: Element) {
    rectReads++;
    const id = this.hasAttribute('wwRail') ? 'host' : this.getAttribute('data-testid');
    const { top = 0, left = 0, width = 0, height = 0 } = (id && rects[id]) || {};
    return { top, left, width, height } as DOMRect;
  };
}

function getById(root: HTMLElement, id: string): HTMLElement {
  return root.querySelector<HTMLElement>(`[data-testid="${id}"]`)!;
}

const COLUMN = {
  host: { top: 100, left: 50, width: 80, height: 300 },
  a: { top: 100, left: 50, width: 80, height: 40 },
  b: { top: 150, left: 50, width: 80, height: 60 },
};
const ROW = {
  host: { top: 100, left: 50, width: 300, height: 40 },
  a: { top: 100, left: 50, width: 90, height: 40 },
  b: { top: 100, left: 160, width: 70, height: 40 },
};

@Component({
  imports: [WwRail],
  template: `
    <nav wwRail>
      <a data-testid="a" [class.is-active]="active() === 'a'">A</a>
      <a data-testid="b" [class.is-active]="active() === 'b'">B</a>
    </nav>
  `,
})
class ClassList {
  readonly active = signal<string | null>(null);
}

@Component({
  imports: [WwRail],
  template: `
    <ul wwRail railActive="[aria-selected='true']">
      <li data-testid="a" [attr.aria-selected]="active() === 'a'">A</li>
      <li data-testid="b" [attr.aria-selected]="active() === 'b'">B</li>
    </ul>
  `,
})
class SelectorList {
  readonly active = signal<string | null>('a');
}

describe('WwRail', () => {
  const realRect = Element.prototype.getBoundingClientRect;
  afterEach(() => {
    Element.prototype.getBoundingClientRect = realRect;
  });

  async function mount<T extends ClassList | SelectorList>(
    type: new () => T,
    rects: Record<string, Partial<DOMRect>>,
    active: string | null,
  ) {
    useLayout(rects);
    const fixture = TestBed.createComponent(type);
    fixture.componentInstance.active.set(active);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
    const select = async (next: string | null) => {
      fixture.componentInstance.active.set(next);
      fixture.detectChanges();
      await fixture.whenStable();
      await Promise.resolve(); // MutationObserver callbacks run as microtasks
    };
    return {
      fixture,
      root,
      select,
      host: root.querySelector<HTMLElement>('[wwRail]')!,
      marker: root.querySelector<HTMLElement>('.ww-rail-marker')!,
    };
  }

  const position = (marker: HTMLElement) => {
    const start = parseFloat(marker.style.getPropertyValue('--rail-item-start'));
    const end = parseFloat(marker.style.getPropertyValue('--rail-item-end'));
    return { pos: `${start}px`, size: `${end - start}px` };
  };
  const microtask = () => Promise.resolve();

  it('adds itself to the list without the items knowing', async () => {
    const { host, root } = await mount(ClassList, COLUMN, 'a');
    expect(host.querySelector('.ww-rail-track')).not.toBeNull();
    expect(host.querySelector('.ww-rail-marker')!.getAttribute('aria-hidden')).toBe('true');
    expect(getById(root, 'a').querySelector('.ww-rail-marker')).toBeNull();
  });

  it('keeps a list valid: inside a ul the parts are li elements', async () => {
    const { host } = await mount(SelectorList, COLUMN, 'a');
    expect(host.querySelector('.ww-rail-marker')!.tagName).toBe('LI');
  });

  it('places one marker on the active item, measured from the list', async () => {
    const { marker } = await mount(ClassList, COLUMN, 'b');
    expect(position(marker)).toEqual({ pos: '50px', size: '60px' });
  });

  it('moves the same marker when the active item changes', async () => {
    const { marker, select, host } = await mount(ClassList, COLUMN, 'a');
    expect(position(marker)).toEqual({ pos: '0px', size: '40px' });

    await select('b');

    expect(host.querySelector('.ww-rail-marker')).toBe(marker);
    expect(position(marker)).toEqual({ pos: '50px', size: '60px' });
  });

  it('animates moves, but not the first placement', async () => {
    const { host, select } = await mount(ClassList, COLUMN, 'a');
    expect(host.hasAttribute('data-rail-instant')).toBe(true);
    await new Promise((resolve) => setTimeout(resolve, 40));
    expect(host.hasAttribute('data-rail-instant')).toBe(false);

    await select('b');

    expect(host.hasAttribute('data-rail-instant')).toBe(false);
  });

  it('works out the orientation from how the items are laid out', async () => {
    const column = await mount(ClassList, COLUMN, 'b');
    expect(column.host.getAttribute('data-rail-orientation')).toBe('vertical');
    TestBed.resetTestingModule();

    const row = await mount(ClassList, ROW, 'b');
    expect(row.host.getAttribute('data-rail-orientation')).toBe('horizontal');
    expect(position(row.marker)).toEqual({ pos: '110px', size: '70px' });
  });

  it('follows any active marker through a selector', async () => {
    const { marker, select } = await mount(SelectorList, COLUMN, 'a');
    await select('b');
    expect(position(marker)).toEqual({ pos: '50px', size: '60px' });
  });

  it('hides the marker when nothing is active', async () => {
    const { host, select } = await mount(ClassList, COLUMN, 'a');
    expect(host.hasAttribute('data-rail-empty')).toBe(false);
    await select(null);
    expect(host.hasAttribute('data-rail-empty')).toBe(true);
  });

  it('measures once per change of active item', async () => {
    const { select } = await mount(ClassList, COLUMN, 'a');
    rectReads = 0;
    await select('b');
    expect(rectReads).toBe(4); // first item, last item, active item, list
  });

  it('does no measuring when an unrelated class changes', async () => {
    const { root } = await mount(ClassList, COLUMN, 'a');
    rectReads = 0;
    getById(root, 'a').classList.add('unrelated');
    getById(root, 'b').classList.add('unrelated');
    await microtask();
    expect(rectReads).toBe(0);
  });

  it('writes nothing when a measurement changes nothing', async () => {
    const { host, marker } = await mount(ClassList, COLUMN, 'a');
    const writes: string[] = [];
    const observer = new MutationObserver((records) =>
      records.forEach((r) => writes.push(r.attributeName!)),
    );
    observer.observe(host, { attributes: true });
    observer.observe(marker, { attributes: true });
    const extra = document.createElement('a');
    host.append(extra); // triggers a measure, and the fake layout has not moved
    await new Promise((resolve) => setTimeout(resolve));
    observer.disconnect();
    expect(writes).toEqual([]);
  });

  it('reports the direction of travel, in either orientation', async () => {
    const { host, select } = await mount(ClassList, COLUMN, 'a');
    await select('b');
    expect(host.getAttribute('data-rail-direction')).toBe('forward');
    await select('a');
    expect(host.getAttribute('data-rail-direction')).toBe('backward');
    TestBed.resetTestingModule();

    const row = await mount(ClassList, ROW, 'a');
    await row.select('b');
    expect(row.host.getAttribute('data-rail-direction')).toBe('forward');
  });

  it('marks the marker as moving until its edges arrive', async () => {
    const { host, marker, select } = await mount(ClassList, COLUMN, 'a');
    await select('b');
    expect(host.hasAttribute('data-rail-moving')).toBe(true);
    const edgeEnded = () =>
      marker.dispatchEvent(
        Object.assign(new Event('transitionend'), { propertyName: '--_rail-end' }),
      );

    // the leading edge has landed, the trailing edge is still on its way
    marker.getAnimations = () =>
      [{ transitionProperty: '--_rail-start' }] as unknown as Animation[];
    edgeEnded();
    expect(host.hasAttribute('data-rail-moving')).toBe(true);

    marker.getAnimations = () => [];
    edgeEnded();
    expect(host.hasAttribute('data-rail-moving')).toBe(false);
  });

  it('stops counting as moving even if the transitions never end', async () => {
    const { host, select } = await mount(ClassList, COLUMN, 'a');
    await select('b');
    expect(host.hasAttribute('data-rail-moving')).toBe(true);
    await new Promise((resolve) => setTimeout(resolve, 850));
    expect(host.hasAttribute('data-rail-moving')).toBe(false);
  });

  it('jumps instead of gliding when the layout moves under the same item', async () => {
    const { host, marker } = await mount(ClassList, COLUMN, 'b');
    await new Promise((resolve) => setTimeout(resolve, 40));
    useLayout({ ...COLUMN, b: { top: 170, left: 50, width: 80, height: 60 } });
    host.append(document.createElement('a'));
    await microtask();
    expect(position(marker)).toEqual({ pos: '70px', size: '60px' });
    expect(host.hasAttribute('data-rail-instant')).toBe(true);
    expect(host.hasAttribute('data-rail-moving')).toBe(false);
  });

  it('removes its parts when the list goes away', async () => {
    const { fixture, host } = await mount(ClassList, COLUMN, 'a');
    fixture.destroy();
    expect(host.querySelector('.ww-rail-marker')).toBeNull();
    expect(host.querySelector('.ww-rail-track')).toBeNull();
  });
});
