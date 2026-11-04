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
  /** What the directive reads back; a test moves the clock to stop a flight midway. */
  handle: { currentTime: number | null; playState: AnimationPlayState };
}

/** jsdom has no Web Animations: record each `animate()` call instead. */
function recordAnimations(): FakeAnimation[] {
  const animations: FakeAnimation[] = [];
  HTMLElement.prototype.animate = function (frames: Keyframe[] | PropertyIndexedKeyframes | null) {
    const animation: FakeAnimation = {
      frames: frames as Keyframe[],
      cancelled: false,
      handle: { currentTime: 0, playState: 'running' },
    };
    animations.push(animation);
    return Object.assign(animation.handle, {
      cancel: () => {
        animation.cancelled = true;
        animation.handle.playState = 'idle';
      },
      finished: Promise.resolve(),
    }) as unknown as Animation;
  };
  return animations;
}

/** A keyframe's transform: the offset along the rail and the scale along and across it. */
function ballFrame(frame: Keyframe, axis: 'x' | 'y') {
  const match = /translate[XY]\((-?[\d.e-]+)px\) scale\(([\d.e-]+), ([\d.e-]+)\)/.exec(
    String(frame['transform']),
  );
  if (!match) throw new Error(`not a ball transform: ${frame['transform']}`);
  const [x, y] = [Number(match[2]), Number(match[3])];
  return {
    offset: Number(match[1]),
    along: axis === 'y' ? y : x,
    across: axis === 'y' ? x : y,
  };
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
    expect(animations).toHaveLength(2); // the ball and its tail
    const frames = animations[0].frames.map((frame) => ballFrame(frame, 'y'));
    expect(frames[0]).toEqual({ offset: 16, along: 1, across: 1 });
    expect(frames.at(-1)).toEqual({ offset: 76, along: 1, across: 1 });
  });

  it('draws a tail behind the ball that fades out as it stops', async () => {
    const { select } = await mount(NavHost, COLUMN, 0);
    await select(1);
    const tail = animations[1].frames;
    const fastest = tail.reduce((a, b) => (Number(b['opacity']) > Number(a['opacity']) ? b : a));
    // the ball flies down, so the tail flips up from the ball's center
    expect(ballFrame(fastest, 'y').along).toBeLessThan(-1);
    expect(Number(fastest['opacity'])).toBeGreaterThan(0.5);
    expect(tail.at(-1)!['opacity']).toBe(0);
  });

  it('flies long and thin, then lands flat and wide', async () => {
    const { select } = await mount(NavHost, COLUMN, 0);
    await select(1);
    const frames = animations[0].frames.map((frame) => ballFrame(frame, 'y'));
    const longest = frames.reduce((a, b) => (b.along > a.along ? b : a));
    const flattest = frames.reduce((a, b) => (b.along < a.along ? b : a));
    expect(longest.along).toBeGreaterThan(1.2);
    expect(longest.across).toBeLessThan(1);
    expect(flattest.along).toBeLessThan(0.9);
    expect(flattest.across).toBeGreaterThan(1);
    expect(frames.indexOf(flattest)).toBeGreaterThan(frames.indexOf(longest));
  });

  it('turns a ball in flight from where it is, not from the item it left', async () => {
    const { select } = await mount(NavHost, COLUMN, 0);
    await select(1);
    animations[0].handle.currentTime = 100;

    await select(0);

    // each flight animates the ball, then its tail
    expect(animations[0].cancelled).toBe(true);
    expect(animations[1].cancelled).toBe(true);
    expect(animations[2].cancelled).toBe(false);
    const turn = ballFrame(animations[2].frames[0], 'y');
    expect(turn.offset).toBeGreaterThan(16);
    expect(turn.offset).toBeLessThan(76);
    expect(turn.along).not.toBe(1); // still deformed by its speed
    expect(ballFrame(animations[2].frames.at(-1)!, 'y').offset).toBe(16);
  });

  it('starts from the item it left when the last flight is over', async () => {
    const { select } = await mount(NavHost, COLUMN, 0);
    await select(1);
    animations[0].handle.playState = 'finished';

    await select(0);

    expect(ballFrame(animations[2].frames[0], 'y')).toEqual({ offset: 76, along: 1, across: 1 });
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
