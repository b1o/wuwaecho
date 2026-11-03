import {
  DestroyRef,
  Directive,
  ElementRef,
  Renderer2,
  afterNextRender,
  effect,
  inject,
  input,
} from '@angular/core';

export type RailOrientation = 'vertical' | 'horizontal';

/** Which side of the list the rail runs along: left/right when vertical, top/bottom when horizontal. */
export type RailEdge = 'start' | 'end';

/** What counts as "active" unless a list says otherwise. */
const DEFAULT_ACTIVE =
  '.is-active, [aria-current]:not([aria-current="false"]), [aria-selected="true"], [aria-pressed="true"]';

/**
 * Longest a move may stay marked as moving, well past the skin's slowest edge.
 * Transitions freeze in a tab that isn't painting, so their end event can't be
 * the only way out of the moving state.
 */
const MAX_MOVE_MS = 800;

/** Everything the rail last put on screen; a measurement that matches it changes nothing. */
interface Placement {
  orientation: RailOrientation;
  edge: RailEdge;
  active: Element | null;
  start: number;
  end: number;
}

/**
 * Adds a rail to any list: a track along one edge (`.ww-rail-track`) and a single
 * marker (`.ww-rail-marker`) that travels to the active item. It is an addition,
 * not a feature of the list. The items know nothing about it; it finds the active
 * one by selector, measures it, and follows whatever changes (selection, added
 * items, resizes, a new layout).
 *
 * ```html
 * <nav wwRail>…</nav>
 * <ul wwRail railActive="[aria-selected='true']" railVerticalEdge="start">…</ul>
 * ```
 * The orientation comes from how the items are laid out, so a list that goes from
 * a column to a row at a breakpoint needs nothing else.
 *
 * Behaviour is set with inputs. Looks are set with CSS variables on the list, or
 * any ancestor (defaults in src/styles/rail.css):
 *
 * | Variable            | Controls                                    | Default         |
 * | ------------------- | ------------------------------------------- | --------------- |
 * | `--rail-dot`        | Marker size at rest                         | `8px`           |
 * | `--rail-length`     | Marker length at rest, if not round         | `--rail-dot`    |
 * | `--rail-fill`       | How much of the item it spans at rest (0-1) | `0`             |
 * | `--rail-streak`     | Marker thickness while it travels           | `3px`           |
 * | `--rail-marker`     | Marker background                           | gold            |
 * | `--rail-glow`       | Marker `box-shadow`                         | soft gold halo  |
 * | `--rail-track`      | Track background                            | hairline colour |
 * | `--rail-track-size` | Track thickness                             | `1px`           |
 * | `--rail-lead-time`  | How fast the leading edge moves             | `0.2s`          |
 * | `--rail-trail-time` | How fast the trailing edge catches up       | `0.42s`         |
 * | `--rail-pop-time`   | How fast thickness changes on leave/arrival | `0.28s`         |
 *
 * `--rail-fill: 1` with `--rail-dot: 3px` gives a thin bar as long as the item. The
 * skin's own variables start with `--_rail-`, and aren't meant to be set.
 *
 * The directive only reports where the active item is and whether the marker is
 * moving (`data-rail-direction`, `data-rail-moving`). A change of item glides;
 * anything else that moves it jumps.
 */
@Directive({ selector: '[wwRail]' })
export class WwRail {
  private readonly list = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly renderer = inject(Renderer2);

  /** Selector for the active item, anywhere inside the list. */
  readonly railActive = input(DEFAULT_ACTIVE);
  readonly railVerticalEdge = input<RailEdge>('end');
  readonly railHorizontalEdge = input<RailEdge>('end');

  // The parts and the observers exist only in the browser. A prerendered page must
  // hold only the template's nodes, or hydration finds a part where it expects the
  // list's first item. Everything that reads them runs after afterNextRender.
  private track?: HTMLElement;
  private marker?: HTMLElement;
  private resizes: ResizeObserver | null = null;
  private mutations: MutationObserver | null = null;
  private placed: Placement | null = null;
  private instantTimer: ReturnType<typeof setTimeout> | undefined;
  private moveTimer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    afterNextRender(() => {
      this.track = this.addPart('ww-rail-track');
      this.marker = this.addPart('ww-rail-marker');
      this.marker.addEventListener('transitionend', this.settleIfArrived);
      this.resizes =
        typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => this.place());
      this.mutations = new MutationObserver((records) => {
        if (records.some((r) => r.type === 'childList')) {
          this.observeItemSizes();
          this.place();
        } else if (this.findActive() !== this.placed?.active) {
          this.place(); // a marker change only matters if it changed which item is active
        }
      });

      if (getComputedStyle(this.list).position === 'static') {
        this.renderer.setStyle(this.list, 'position', 'relative');
      }
      this.place();
      this.observeItemSizes();
      this.mutations.observe(this.list, {
        subtree: true,
        childList: true,
        attributes: true,
        attributeFilter: ['class', 'aria-current', 'aria-selected', 'aria-pressed'],
      });
    });

    // New inputs change what is active or where the rail runs.
    effect(() => {
      this.railActive();
      this.railVerticalEdge();
      this.railHorizontalEdge();
      if (this.placed) this.place();
    });

    inject(DestroyRef).onDestroy(() => {
      this.mutations?.disconnect();
      this.resizes?.disconnect();
      clearTimeout(this.instantTimer);
      clearTimeout(this.moveTimer);
      this.marker?.removeEventListener('transitionend', this.settleIfArrived);
      this.track?.remove();
      this.marker?.remove();
    });
  }

  /**
   * The parts are hidden from assistive tech, and stay valid children of a `ul` or `ol`.
   * They go in before the items, track first, so the items keep their child positions.
   */
  private addPart(className: string): HTMLElement {
    const inList = this.list.tagName === 'UL' || this.list.tagName === 'OL';
    const part: HTMLElement = this.renderer.createElement(inList ? 'li' : 'div');
    this.renderer.addClass(part, className);
    this.renderer.setAttribute(part, 'aria-hidden', 'true');
    const firstItem = this.items()[0] ?? null;
    this.renderer.insertBefore(this.list, part, firstItem);
    return part;
  }

  private items(): Element[] {
    return [...this.list.children].filter((el) => el !== this.track && el !== this.marker);
  }

  private findActive(): Element | null {
    return this.list.querySelector(this.railActive());
  }

  private observeItemSizes(): void {
    if (!this.resizes) return;
    this.resizes.disconnect();
    this.resizes.observe(this.list);
    for (const item of this.items()) this.resizes.observe(item);
  }

  /** A column unless the items spread further sideways than down. */
  private readOrientation(): RailOrientation {
    const items = this.items();
    if (items.length < 2) return this.placed?.orientation ?? 'vertical';
    const first = items[0].getBoundingClientRect();
    const last = items[items.length - 1].getBoundingClientRect();
    return Math.abs(last.left - first.left) > Math.abs(last.top - first.top)
      ? 'horizontal'
      : 'vertical';
  }

  /** Read everything first, then write only what changed, so one change costs one layout. */
  private place(): void {
    const next = this.measure();
    const last = this.placed;
    if (
      last &&
      last.orientation === next.orientation &&
      last.edge === next.edge &&
      last.active === next.active &&
      last.start === next.start &&
      last.end === next.end
    ) {
      return;
    }

    // Only a change of item in the same layout glides; anything else jumps.
    const glides =
      !!last &&
      !!last.active &&
      !!next.active &&
      last.active !== next.active &&
      last.orientation === next.orientation;

    this.setInstant(!glides);
    this.list.setAttribute('data-rail-orientation', next.orientation);
    this.list.setAttribute('data-rail-edge', next.edge);
    this.list.toggleAttribute('data-rail-empty', !next.active);
    if (glides) {
      this.list.setAttribute(
        'data-rail-direction',
        next.start < last.start ? 'backward' : 'forward',
      );
    }
    this.setMoving(glides);
    this.marker!.style.setProperty('--rail-item-start', `${next.start}px`);
    this.marker!.style.setProperty('--rail-item-end', `${next.end}px`);
    this.placed = next;
  }

  private measure(): Placement {
    const orientation = this.readOrientation();
    const edge = orientation === 'vertical' ? this.railVerticalEdge() : this.railHorizontalEdge();
    const active = this.findActive();
    if (!active) {
      return {
        orientation,
        edge,
        active,
        start: this.placed?.start ?? 0,
        end: this.placed?.end ?? 0,
      };
    }
    const box = active.getBoundingClientRect();
    const frame = this.list.getBoundingClientRect();
    const start =
      orientation === 'vertical'
        ? box.top - frame.top - this.list.clientTop + this.list.scrollTop
        : box.left - frame.left - this.list.clientLeft + this.list.scrollLeft;
    return {
      orientation,
      edge,
      active,
      start,
      end: start + (orientation === 'vertical' ? box.height : box.width),
    };
  }

  private setMoving(moving: boolean): void {
    clearTimeout(this.moveTimer);
    this.list.toggleAttribute('data-rail-moving', moving);
    if (moving) this.moveTimer = setTimeout(() => this.setMoving(false), MAX_MOVE_MS);
  }

  /** A jump has to paint without transitions before they come back on. */
  private setInstant(instant: boolean): void {
    clearTimeout(this.instantTimer);
    this.list.toggleAttribute('data-rail-instant', instant);
    if (instant) {
      this.instantTimer = setTimeout(() => this.list.removeAttribute('data-rail-instant'), 20);
    }
  }

  /** The edges land at different times; the marker has arrived once neither is still travelling. */
  private readonly settleIfArrived = (event: Event): void => {
    if (!(event as TransitionEvent).propertyName?.startsWith('--_rail-')) return;
    const travelling = this.marker!.getAnimations().some((a) =>
      (a as CSSTransition).transitionProperty?.startsWith('--_rail-'),
    );
    if (!travelling) this.setMoving(false);
  };
}
