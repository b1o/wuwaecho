import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { WwRail } from './rail';

/** Fake layout: the list and its items report the rect named by test id ("host" is the list). */
function useLayout(rects: Record<string, Partial<DOMRect>>): void {
  Element.prototype.getBoundingClientRect = function (this: Element) {
    const id = this.hasAttribute('wwRail') ? 'host' : this.getAttribute('data-testid');
    const { top = 0, left = 0, width = 0, height = 0 } = (id && rects[id]) || {};
    return { top, left, width, height } as DOMRect;
  };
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

interface FakeAnimation {
  frames: Keyframe[];
  cancelled: boolean;
}

/** jsdom has no Web Animations: record each `animate()` call instead. */
function recordAnimations(): FakeAnimation[] {
  const animations: FakeAnimation[] = [];
  HTMLElement.prototype.animate = function (frames: Keyframe[] | PropertyIndexedKeyframes | null) {
    const animation = { frames: frames as Keyframe[], cancelled: false };
    animations.push(animation);
    return {
      cancel: () => (animation.cancelled = true),
      finished: Promise.resolve(),
    } as unknown as Animation;
  };
  return animations;
}

@Component({
  imports: [WwRail],
  template: `
    <nav wwRail [railActive]="active()">
      <a data-testid="a">A</a>
      <a data-testid="b">B</a>
    </nav>
  `,
})
class NavHost {
  readonly active = signal<number | null>(null);
}

@Component({
  imports: [WwRail],
  template: `
    <ul wwRail [railActive]="active()">
      <li data-testid="a">A</li>
      <li data-testid="b">B</li>
    </ul>
  `,
})
class ListHost {
  readonly active = signal<number | null>(0);
}

describe('WwRail', () => {
  const realRect = Element.prototype.getBoundingClientRect;
  const realAnimate = HTMLElement.prototype.animate;
  const realResizeObserver = globalThis.ResizeObserver;
  let animations: FakeAnimation[];

  beforeEach(() => {
    animations = recordAnimations();
  });
  afterEach(() => {
    Element.prototype.getBoundingClientRect = realRect;
    HTMLElement.prototype.animate = realAnimate;
    globalThis.ResizeObserver = realResizeObserver;
  });

  async function mount<T extends NavHost | ListHost>(
    type: new () => T,
    rects: Record<string, Partial<DOMRect>>,
    active: number | null,
  ) {
    useLayout(rects);
    const fixture = TestBed.createComponent(type);
    fixture.componentInstance.active.set(active);
    fixture.detectChanges();
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    const select = async (next: number | null) => {
      fixture.componentInstance.active.set(next);
      fixture.detectChanges();
      await fixture.whenStable();
    };
    return {
      fixture,
      root,
      select,
      host: root.querySelector<HTMLElement>('[wwRail]')!,
      marker: root.querySelector<HTMLElement>('.ww-rail-marker')!,
    };
  }

  /** Where the marker rests: its offset along the rail and its size on that axis. */
  function resting(marker: HTMLElement, axis: 'x' | 'y') {
    const offset = parseFloat(marker.style.transform.replace(/translate[XY]\(/, ''));
    const size = parseFloat(axis === 'y' ? marker.style.height : marker.style.width);
    return { offset, size };
  }

  it('adds its parts to the list without the items knowing', async () => {
    const { host, root } = await mount(NavHost, COLUMN, 0);
    expect(host.querySelector('.ww-rail-track')).not.toBeNull();
    expect(host.querySelector('.ww-rail-trail')).not.toBeNull();
    expect(host.querySelector('.ww-rail-marker')!.getAttribute('aria-hidden')).toBe('true');
    expect(root.querySelector('[data-testid="a"] .ww-rail-marker')).toBeNull();
  });

  it('keeps a list valid: inside a ul the parts are li elements', async () => {
    const { host } = await mount(ListHost, COLUMN, 0);
    expect(host.querySelector('.ww-rail-marker')!.tagName).toBe('LI');
  });

  it('rests the dot on the middle of the active item, measured from the list', async () => {
    const { marker } = await mount(NavHost, COLUMN, 1);
    // item b spans 50..110 inside the list, and the default dot is 8px wide
    expect(resting(marker, 'y')).toEqual({ offset: 76, size: 8 });
    expect(animations).toHaveLength(0);
  });

  it('glides to a new item and rests there', async () => {
    const { marker, select } = await mount(NavHost, COLUMN, 0);
    expect(resting(marker, 'y')).toEqual({ offset: 16, size: 8 });

    await select(1);

    expect(resting(marker, 'y')).toEqual({ offset: 76, size: 8 });
    expect(animations).toHaveLength(2); // the marker and its trail
    const [first, last] = [animations[0].frames[0], animations[0].frames.at(-1)!];
    expect(first['transform']).toBe('translateY(16px)');
    expect(last['transform']).toBe('translateY(76px)');
  });

  it('stretches on the way: the leading edge is ahead of the trailing edge mid-glide', async () => {
    const { select } = await mount(NavHost, COLUMN, 0);
    await select(1);
    const frames = animations[0].frames;
    const mid = frames[Math.floor(frames.length / 2)];
    expect(parseFloat(String(mid['height']))).toBeGreaterThan(8);
    expect(parseFloat(String(mid['width']))).toBeLessThan(8);
  });

  it('cancels a glide that a new one interrupts', async () => {
    const { select } = await mount(NavHost, COLUMN, 0);
    await select(1);
    await select(0);
    expect(animations[0].cancelled).toBe(true);
    expect(animations[2].cancelled).toBe(false);
  });

  it('works out the orientation from how the items are laid out', async () => {
    const column = await mount(NavHost, COLUMN, 1);
    expect(column.host.getAttribute('data-rail-orientation')).toBe('vertical');
    TestBed.resetTestingModule();

    const row = await mount(NavHost, ROW, 1);
    expect(row.host.getAttribute('data-rail-orientation')).toBe('horizontal');
    expect(resting(row.marker, 'x')).toEqual({ offset: 141, size: 8 });
  });

  it('hides the marker when nothing is active', async () => {
    const { host, select } = await mount(NavHost, COLUMN, 0);
    expect(host.hasAttribute('data-rail-empty')).toBe(false);
    await select(null);
    expect(host.hasAttribute('data-rail-empty')).toBe(true);
  });

  it('jumps when the layout moves under the same item', async () => {
    let onResize: () => void = () => {};
    globalThis.ResizeObserver = class {
      constructor(callback: () => void) {
        onResize = callback;
      }
      observe() {}
      disconnect() {}
      unobserve() {}
    } as unknown as typeof ResizeObserver;
    const { marker } = await mount(NavHost, COLUMN, 1);

    useLayout({ ...COLUMN, b: { top: 170, left: 50, width: 80, height: 60 } });
    onResize();

    expect(resting(marker, 'y')).toEqual({ offset: 96, size: 8 });
    expect(animations).toHaveLength(0);
  });

  it('jumps instead of gliding when the player prefers reduced motion', async () => {
    const realMatchMedia = window.matchMedia;
    window.matchMedia = () => ({ matches: true }) as MediaQueryList;
    try {
      const { marker, select } = await mount(NavHost, COLUMN, 0);
      await select(1);
      expect(resting(marker, 'y')).toEqual({ offset: 76, size: 8 });
      expect(animations).toHaveLength(0);
    } finally {
      window.matchMedia = realMatchMedia;
    }
  });

  it('removes its parts when the list goes away', async () => {
    const { fixture, host } = await mount(NavHost, COLUMN, 0);
    fixture.destroy();
    expect(host.querySelector('.ww-rail-marker')).toBeNull();
    expect(host.querySelector('.ww-rail-track')).toBeNull();
    expect(host.querySelector('.ww-rail-trail')).toBeNull();
  });
});
