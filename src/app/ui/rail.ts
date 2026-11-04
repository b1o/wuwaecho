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

const GLIDE_MS = 520;
/** Keyframes sampled per glide; the curves below are smooth at this count. */
const FRAMES = 40;
/** The leading edge lands at this share of the glide, and the pop follows. */
const LEAD_SHARE = 0.65;
const DEFAULT_DOT_PX = 8;
const DEFAULT_STREAK_PX = 3;
const TRAIL_PX = 2;

/** Lands with a small overshoot, then settles. */
const easeOutBack = (t: number, s = 1.3): number => 1 + (s + 1) * (t - 1) ** 3 + s * (t - 1) ** 2;
const easeInOutCubic = (t: number): number => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
const easeOutCubic = (t: number): number => 1 - (1 - t) ** 3;
const easeInCubic = (t: number): number => t ** 3;
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/**
 * The nav's rail: a hairline track along the list's edge and a marker that glides to the
 * active item. The marker stretches toward its destination, lands with a pop, and leaves
 * a fading trail. Items know nothing about it: the list says which index is active.
 *
 * ```html
 * <nav wwRail [railActive]="activeIndex()">…</nav>
 * ```
 * A column keeps the rail on its right edge; a row keeps it on its top edge. The list
 * decides which it is by how its items are laid out, so a breakpoint needs no input.
 *
 * Looks are CSS variables on the list or an ancestor, with defaults in src/styles/rail.css:
 * `--rail-dot`, `--rail-streak`, `--rail-marker`, `--rail-glow`, `--rail-track`,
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

    this.glide?.cancel();
    this.trailGlide?.cancel();
    const dot = this.readPx('--rail-dot', DEFAULT_DOT_PX);
    const rest = centered(next.span, dot);
    this.style(this.marker!, next.orientation, rest, dot);

    const glides =
      mode === 'glide' &&
      !!last?.span &&
      last.orientation === next.orientation &&
      last.item !== next.item &&
      typeof this.marker!.animate === 'function' &&
      !prefersReducedMotion();
    if (glides) this.animateGlide(next.orientation, centered(last.span!, dot), rest, dot);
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
   * The edge facing the destination leads and lands first with an overshoot; the other
   * edge catches up, so the dot stretches to a streak and squeezes back. The trail is a
   * comet tail from where the dot was, fading as it is drawn in.
   */
  private animateGlide(o: RailOrientation, from: Span, to: Span, dot: number): void {
    const streak = this.readPx('--rail-streak', DEFAULT_STREAK_PX);
    const forward = to.start > from.start;
    const fromCenter = (from.start + from.end) / 2;
    const toCenter = (to.start + to.end) / 2;

    const marker: Keyframe[] = [];
    const trail: Keyframe[] = [];
    for (let i = 0; i < FRAMES; i++) {
      const t = i / (FRAMES - 1);
      const lead = easeOutBack(Math.min(1, t / LEAD_SHARE));
      const follow = easeInOutCubic(t);
      const edges = forward
        ? { start: lerp(from.start, to.start, follow), end: lerp(from.end, to.end, lead) }
        : { start: lerp(from.start, to.start, lead), end: lerp(from.end, to.end, follow) };
      const landing =
        t > LEAD_SHARE ? Math.sin((Math.PI * (t - LEAD_SHARE)) / (1 - LEAD_SHARE)) : 0;
      const thickness = dot - (dot - streak) * Math.sin(Math.PI * t) + dot * 0.25 * landing;
      marker.push(this.frame(o, edges, thickness));

      const tailEnd = lerp(fromCenter, toCenter, easeInCubic(t));
      const tailHead = lerp(fromCenter, toCenter, easeOutCubic(t));
      trail.push({
        ...this.frame(
          o,
          { start: Math.min(tailEnd, tailHead), end: Math.max(tailEnd, tailHead) },
          TRAIL_PX,
        ),
        opacity: 0.6 * (1 - easeInCubic(t)),
      });
    }

    const toward = o === 'vertical' ? (forward ? 'bottom' : 'top') : forward ? 'right' : 'left';
    this.trail!.style.maskImage = `linear-gradient(to ${toward}, transparent, #000)`;
    this.glide = this.marker!.animate(marker, { duration: GLIDE_MS, easing: 'linear' });
    this.trailGlide = this.trail!.animate(trail, { duration: GLIDE_MS, easing: 'linear' });
  }

  private frame(o: RailOrientation, span: Span, thickness: number): Keyframe {
    const size = `${Math.max(0, span.end - span.start)}px`;
    const thick = `${thickness}px`;
    return o === 'vertical'
      ? { transform: `translateY(${span.start}px)`, height: size, width: thick }
      : { transform: `translateX(${span.start}px)`, width: size, height: thick };
  }

  private style(part: HTMLElement, o: RailOrientation, span: Span, thickness: number): void {
    const { transform, width, height } = this.frame(o, span, thickness);
    part.style.transform = String(transform);
    part.style.width = String(width);
    part.style.height = String(height);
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

/** A column unless the items spread further sideways than down; null with one item. */
function readOrientation(items: Element[]): RailOrientation | null {
  if (items.length < 2) return null;
  const first = items[0].getBoundingClientRect();
  const last = items[items.length - 1].getBoundingClientRect();
  return Math.abs(last.left - first.left) > Math.abs(last.top - first.top)
    ? 'horizontal'
    : 'vertical';
}

/** The dot's rest box: `size` wide, centered on the item. */
function centered(span: Span, size: number): Span {
  const center = (span.start + span.end) / 2;
  return { start: center - size / 2, end: center + size / 2 };
}

function samePlacement(a: Placement, b: Placement): boolean {
  return (
    a.orientation === b.orientation &&
    a.item === b.item &&
    a.span?.start === b.span?.start &&
    a.span?.end === b.span?.end
  );
}
