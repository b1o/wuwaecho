import {
  DestroyRef,
  Directive,
  ElementRef,
  Renderer2,
  afterRenderEffect,
  inject,
  input,
  untracked,
} from '@angular/core';
import { prefersReducedMotion } from './motion';
import {
  type BallPath,
  type BallState,
  ballAt,
  ballScale,
  ballTrail,
  flyBall,
  restingBall,
} from './rail-ball';

export type RailOrientation = 'vertical' | 'horizontal';

/** Where an item sits along the rail, measured from the list's start edge. */
interface Span {
  start: number;
  end: number;
}

interface Placement {
  orientation: RailOrientation;
  item: Element | null;
  span: Span | null;
}

const DEFAULT_DOT_PX = 8;
/** The tail's width as a share of the ball's width across the rail. */
const TRAIL_WIDTH = 0.85;

/**
 * The nav's rail: a hairline track along the list's edge and a soft ball that rolls to the
 * active item. The ball stretches as it flies, goes flat when it lands, and wobbles round
 * again, and a comet tail grows behind it with its speed (see ./rail-ball.ts). A new
 * choice in flight turns the ball from where it is, at the speed it has. Both parts move
 * by transform and opacity only, so the browser runs the flight off the main thread.
 * Items know nothing about the rail: the list says which index is active.
 *
 * ```html
 * <nav wwRail [railActive]="activeIndex()">…</nav>
 * ```
 * A column keeps the rail on its right edge; a row keeps it on its top edge. The list
 * decides which it is by how its items are laid out, so a breakpoint needs no input.
 *
 * Looks are CSS variables on the list or an ancestor, with defaults in src/styles/rail.css:
 * `--rail-dot`, `--rail-marker`, `--rail-glow`, `--rail-trail`, `--rail-track`,
 * `--rail-track-size`.
 */
@Directive({ selector: '[wwRail]' })
export class WwRail {
  private readonly list = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly renderer = inject(Renderer2);

  /** The index of the active item among the list's children, or null for none. */
  readonly railActive = input.required<number | null>();

  // The parts exist only in the browser. A prerendered page must hold only the template's
  // nodes, or hydration finds a part where it expects the list's first item.
  private track?: HTMLElement;
  private marker?: HTMLElement;
  private trail?: HTMLElement;
  private resizes: ResizeObserver | null = null;
  private placed: Placement | null = null;
  private glide: Animation | null = null;
  private trailGlide: Animation | null = null;
  private path: BallPath | null = null;

  constructor() {
    afterRenderEffect(() => {
      const active = this.railActive();
      untracked(() => {
        if (!this.marker) this.mount();
        this.place(active, this.placed ? 'glide' : 'jump');
      });
    });

    inject(DestroyRef).onDestroy(() => {
      this.resizes?.disconnect();
      this.glide?.cancel();
      this.trailGlide?.cancel();
      this.track?.remove();
      this.trail?.remove();
      this.marker?.remove();
    });
  }

  private mount(): void {
    this.track = this.addPart('ww-rail-track');
    this.trail = this.addPart('ww-rail-trail');
    this.marker = this.addPart('ww-rail-marker');
    if (getComputedStyle(this.list).position === 'static') {
      this.renderer.setStyle(this.list, 'position', 'relative');
    }
    if (typeof ResizeObserver === 'undefined') return;
    // A resize moves the items, so the marker jumps to the same item's new place.
    this.resizes = new ResizeObserver(() => this.place(this.railActive(), 'jump'));
    this.resizes.observe(this.list);
    for (const item of this.items()) this.resizes.observe(item);
  }

  /** The parts go in before the items, so the items keep their child positions. */
  private addPart(className: string): HTMLElement {
    const inList = this.list.tagName === 'UL' || this.list.tagName === 'OL';
    const part: HTMLElement = this.renderer.createElement(inList ? 'li' : 'div');
    this.renderer.addClass(part, className);
    this.renderer.setAttribute(part, 'aria-hidden', 'true');
    this.renderer.insertBefore(this.list, part, this.items()[0] ?? null);
    return part;
  }

  private items(): Element[] {
    return [...this.list.children].filter(
      (el) => el !== this.track && el !== this.marker && el !== this.trail,
    );
  }

  private place(index: number | null, mode: 'glide' | 'jump'): void {
    const next = this.measure(index);
    const last = this.placed;
    if (last && samePlacement(last, next)) return;
    this.placed = next;
    this.list.setAttribute('data-rail-orientation', next.orientation);
    this.list.toggleAttribute('data-rail-empty', !next.span);
    if (!next.span) return;

    // Read where the ball is before its flight stops: a new flight starts from there.
    const inFlight = this.ballInFlight();
    this.glide?.cancel();
    this.trailGlide?.cancel();
    this.glide = this.trailGlide = null;
    const dot = this.readPx('--rail-dot', DEFAULT_DOT_PX);
    const target = middle(next.span);
    const marker = this.marker!;
    const trail = this.trail!;
    for (const part of [marker, trail]) {
      part.style.width = `${dot}px`;
      part.style.height = `${dot}px`;
    }
    marker.style.transform = ballTransform(next.orientation, restingBall(target), dot);
    trail.style.transform = trailTransform(next.orientation, restingBall(target), dot);

    const glides =
      mode === 'glide' &&
      !!last?.span &&
      last.orientation === next.orientation &&
      last.item !== next.item &&
      typeof marker.animate === 'function' &&
      !prefersReducedMotion();
    if (!glides) return;

    const start = inFlight ?? restingBall(middle(last.span!));
    this.path = flyBall(start, target, dot);
    const { frames, frameMs } = this.path;
    const timing = { duration: (frames.length - 1) * frameMs, easing: 'linear' };
    this.glide = marker.animate(
      frames.map((ball) => ({ transform: ballTransform(next.orientation, ball, dot) })),
      timing,
    );
    this.trailGlide = trail.animate(
      frames.map((ball) => ({
        transform: trailTransform(next.orientation, ball, dot),
        opacity: ballTrail(ball, dot).strength,
      })),
      timing,
    );
  }

  /** The ball of the running flight at this moment, or null when it is at rest. */
  private ballInFlight(): BallState | null {
    const elapsed = this.glide?.currentTime;
    if (!this.path || this.glide?.playState !== 'running' || typeof elapsed !== 'number') {
      return null;
    }
    return ballAt(this.path, elapsed);
  }

  private measure(index: number | null): Placement {
    const items = this.items();
    const orientation = readOrientation(items) ?? this.placed?.orientation ?? 'vertical';
    const item = index === null ? null : (items[index] ?? null);
    if (!item) return { orientation, item: null, span: null };
    const box = item.getBoundingClientRect();
    const frame = this.list.getBoundingClientRect();
    const start =
      orientation === 'vertical'
        ? box.top - frame.top - this.list.clientTop + this.list.scrollTop
        : box.left - frame.left - this.list.clientLeft + this.list.scrollLeft;
    const size = orientation === 'vertical' ? box.height : box.width;
    return { orientation, item, span: { start, end: start + size } };
  }

  /**
   * A length variable in px, in any unit (px, rem, calc, --spacing). A custom property is
   * plain text until a real property uses it, so the marker's outline offset resolves it:
   * that property computes to px with no layout, and the marker draws no outline.
   */
  private readPx(variable: string, fallback: number): number {
    const marker = this.marker!;
    marker.style.outlineOffset = `var(${variable}, ${fallback}px)`;
    const px = parseFloat(getComputedStyle(marker).outlineOffset);
    marker.style.outlineOffset = '';
    return Number.isFinite(px) ? px : fallback;
  }
}

/**
 * The ball's box moved so its center is on `ball.center`, and scaled about that center:
 * longer along the rail and thinner across it, or the reverse.
 */
function ballTransform(o: RailOrientation, ball: BallState, dot: number): string {
  const offset = ball.center - dot / 2;
  const { along, across } = ballScale(ball);
  return o === 'vertical'
    ? `translateY(${offset}px) scale(${across}, ${along})`
    : `translateX(${offset}px) scale(${along}, ${across})`;
}

/**
 * The tail's box starts on the ball's center (its head edge, the CSS transform origin) and
 * is scaled out to the tail's length. A negative scale flips it to trail the other way.
 */
function trailTransform(o: RailOrientation, ball: BallState, dot: number): string {
  const { length, behind } = ballTrail(ball, dot);
  const along = (behind * length) / dot;
  const across = ballScale(ball).across * TRAIL_WIDTH;
  return o === 'vertical'
    ? `translateY(${ball.center}px) scale(${across}, ${along})`
    : `translateX(${ball.center}px) scale(${along}, ${across})`;
}

/** A column unless the items spread further sideways than down; null with one item. */
function readOrientation(items: Element[]): RailOrientation | null {
  if (items.length < 2) return null;
  const first = items[0].getBoundingClientRect();
  const last = items[items.length - 1].getBoundingClientRect();
  return Math.abs(last.left - first.left) > Math.abs(last.top - first.top)
    ? 'horizontal'
    : 'vertical';
}

function middle(span: Span): number {
  return (span.start + span.end) / 2;
}

function samePlacement(a: Placement, b: Placement): boolean {
  return (
    a.orientation === b.orientation &&
    a.item === b.item &&
    a.span?.start === b.span?.start &&
    a.span?.end === b.span?.end
  );
}
