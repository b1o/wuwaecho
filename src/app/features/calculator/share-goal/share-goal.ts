import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  signal,
} from '@angular/core';
import { WwButton } from '../../../ui';

/** How long "Copied ✓" stays on the button. */
const COPIED_MS = 1500;
/** Each new card is a billed render on the Worker, so wait for the goal to stop changing. */
const CARD_SETTLE_MS = 400;

/** Whether the clipboard holds the current link: not tried yet, done, or refused. */
type CopyState = 'none' | 'copied' | 'blocked';

/**
 * Sharing a goal. One button copies the link and opens the real card that the link
 * turns into when it is pasted, so the player sees what they are about to send. The
 * card loads only while the section is open. Anything projected sits at the end of
 * the button row. With nothing to share the button stays in place, disabled, so the
 * row does not appear and push the page when the first stat is chosen.
 */
@Component({
  selector: 'app-share-goal',
  imports: [WwButton],
  template: `
    <div class="flex flex-wrap items-center gap-1.5">
      <button
        ww-button
        variant="ghost"
        size="sm"
        class="share-button"
        [disabled]="disabled()"
        [attr.aria-expanded]="open()"
        (click)="share()"
      >
        {{ flash() ? 'Copied ✓' : 'Share' }}
      </button>
      <ng-content />
    </div>
    <span class="sr-only" role="status">{{ flash() ? 'Link copied' : '' }}</span>

    @if (open()) {
      <div class="share-panel">
        <div class="share-frame" [class.is-stale]="stale()" [attr.aria-busy]="stale()">
          @if (failed()) {
            <p class="share-failed">
              The card preview did not load. The link still opens this goal.
            </p>
          } @else if (shownImage(); as src) {
            <img
              [src]="src"
              [alt]="alt()"
              width="1200"
              height="630"
              (load)="loaded.set(src)"
              (error)="broken.set(src)"
            />
          }
        </div>
        <div class="share-foot">
          <div class="min-w-0 flex-1">
            @switch (copyState()) {
              @case ('copied') {
                <p class="share-note">
                  Link copied.
                  @if (!failed()) {
                    Paste it in Discord, X, or most chat apps. They show this card, and the link
                    opens this goal.
                  }
                </p>
              }
              @case ('blocked') {
                <label class="block text-sm text-ember">
                  Your browser blocked the copy. Select this link and copy it yourself.
                  <input
                    class="share-link num"
                    readonly
                    [value]="link()"
                    (focus)="$any($event.target).select()"
                  />
                </label>
              }
              @default {
                <p class="share-note">Your goal changed. Press Share to copy the new link.</p>
              }
            }
          </div>
          <!-- outside the frame: on the card, it would hide part of what the player sends -->
          <button
            type="button"
            class="icon-button share-close"
            aria-label="Close share card"
            (click)="open.set(false)"
          >
            ✕
          </button>
        </div>
      </div>
    }
  `,
  styleUrl: './share-goal.css',
  host: { '(keydown.escape)': 'open.set(false)' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ShareGoal {
  readonly link = input.required<string>();
  /** The card image for this link. */
  readonly image = input.required<string>();
  readonly alt = input.required<string>();
  /** Nothing to share yet: the button keeps its place but does nothing. */
  readonly disabled = input(false);

  /** The card of a goal that was cleared must not stay on show, so disabling closes it. */
  protected readonly open = linkedSignal<boolean, boolean>({
    source: this.disabled,
    computation: () => false,
  });
  /** What the clipboard held belonged to the old link, so a new link starts over. */
  protected readonly copyState = linkedSignal<string, CopyState>({
    source: this.link,
    computation: () => 'none',
  });
  /** The brief "Copied ✓" on the button, for the link that was copied. */
  protected readonly flash = linkedSignal<string, boolean>({
    source: this.link,
    computation: () => false,
  });

  /** The image the section asks for: {@link image}, once the goal has stopped changing. */
  protected readonly shownImage = signal('');
  protected readonly loaded = signal('');
  protected readonly broken = signal('');
  protected readonly failed = computed(
    () => !!this.broken() && this.broken() === this.shownImage(),
  );
  /** The picture on screen is not yet the card for the current goal. */
  protected readonly stale = computed(() => !this.failed() && this.loaded() !== this.image());

  private flashTimer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    effect((onCleanup) => {
      if (!this.open()) return;
      const image = this.image();
      if (!this.shownImage()) {
        this.shownImage.set(image);
        return;
      }
      const timer = setTimeout(() => this.shownImage.set(image), CARD_SETTLE_MS);
      onCleanup(() => clearTimeout(timer));
    });

    inject(DestroyRef).onDestroy(() => clearTimeout(this.flashTimer));
  }

  protected async share(): Promise<void> {
    this.open.set(true);
    const copied = await navigator.clipboard.writeText(this.link()).then(
      () => true,
      () => false, // permissions, or an insecure context
    );
    this.copyState.set(copied ? 'copied' : 'blocked');
    if (!copied) return;
    this.flash.set(true);
    clearTimeout(this.flashTimer);
    this.flashTimer = setTimeout(() => this.flash.set(false), COPIED_MS);
  }
}
