import { computed, inject, Service, signal } from '@angular/core';
import { EchoState, SubstatRoll } from '../core/models';
import { SimConfig } from './sim-config';
import {
  canTune,
  createEcho,
  feedShellCost,
  feedToNextMilestone,
  feedXp,
  isFullyTuned,
  isMaxLevel,
  levelOf,
  nextMilestoneLevel,
  rerollEcho,
  tuneNext,
  unlockedSlots,
  xpForLevel,
  xpToNextLevel,
} from '../core/echo-engine';
import { addTubes } from '../core/cost';
import { TUNE_TUNER_COST, tubeCounts, tubesExp } from '../data/economy.config';
import { LocalStorage } from './local-storage';

/** A full, undoable snapshot of a crafting session. */
interface Snapshot {
  echo: EchoState;
  shellSpent: number;
  /** Sealed tubes consumed this session, by tube id. */
  tubes: Readonly<Record<string, number>>;
  /** Transducers consumed on Data-Modify rerolls this session. */
  transducers: number;
}

const STORAGE_KEY = 'wuwa-echo-sim.session.v1';

/**
 * Reactive state for the echo simulator. Wraps the pure {@link echo-engine}
 * reducers, tracks spend, keeps an undo stack, and persists to localStorage.
 */
@Service()
export class EchoStore {
  private readonly config = inject(SimConfig);
  private readonly storage = inject(LocalStorage);
  private readonly state = signal<Snapshot>(this.load() ?? this.fresh());
  private readonly history = signal<Snapshot[]>([]);

  /** Most recently revealed substat, for reveal animations. */
  readonly lastReveal = signal<SubstatRoll | null>(null);

  // ---- derived, read-only views ----
  readonly echo = computed(() => this.state().echo);
  readonly level = computed(() => levelOf(this.echo()));
  readonly isMaxLevel = computed(() => isMaxLevel(this.echo()));
  readonly unlockedSlots = computed(() => unlockedSlots(this.echo()));
  readonly canTune = computed(() => canTune(this.echo()));
  readonly xpToNext = computed(() => xpToNextLevel(this.echo()));
  readonly nextMilestone = computed(() => nextMilestoneLevel(this.echo()));
  readonly shellSpent = computed(() => this.state().shellSpent);
  /** Sealed tubes consumed this session, by tube id. */
  readonly tubesSpent = computed(() => this.state().tubes);
  /** Premium Tuners consumed — derived: every revealed substat cost one tune. */
  readonly tunersSpent = computed(() => this.echo().substats.length * TUNE_TUNER_COST);
  /** Transducers consumed on Data-Modify rerolls this session. */
  readonly transducersSpent = computed(() => this.state().transducers);
  readonly canUndo = computed(() => this.history().length > 0);
  /** True when fully leveled and every slot tuned — Data Modify becomes available. */
  readonly isComplete = computed(() => this.isMaxLevel() && !this.canTune());
  /** XP progress toward the next level, 0..1 (1 when maxed). */
  readonly levelProgress = computed(() => {
    if (this.isMaxLevel()) return 1;
    const base = xpForLevel(this.level());
    const next = xpForLevel(this.level() + 1);
    return (this.echo().xp - base) / (next - base);
  });

  // ---- mutations ----

  /** Start a fresh echo (clears history + spend). */
  reset(): void {
    this.state.set(this.fresh());
    this.history.set([]);
    this.lastReveal.set(null);
    this.persist();
  }

  /**
   * Feed a set of sealed tubes (`tubeId → count`), like the game: leftover XP
   * carries into the next level, and XP past the cap is wasted (the tubes are
   * still spent; shell is only charged on what's absorbed).
   */
  feedTubes(counts: Readonly<Record<string, number>>): void {
    const cur = this.state();
    const next = this.withTubes(cur, counts);
    if (next !== cur) this.push(next);
  }

  /**
   * Data-Modify reroll: keep the locked substats, redraw the rest.
   * No-op unless the echo is fully tuned.
   */
  reroll(lockedIds: ReadonlySet<string>): void {
    const cur = this.state();
    if (!isFullyTuned(cur.echo) || lockedIds.size >= cur.echo.substats.length) return;
    const res = rerollEcho(cur.echo, lockedIds);
    this.lastReveal.set(null); // several slots change at once — skip the single-reveal animation
    this.push({
      ...cur,
      echo: res.echo,
      transducers: cur.transducers + res.transducersSpent,
    });
  }

  /**
   * The game splits these across two menus; here they are one action: feed to the
   * next milestone and tune the slot it unlocks, undone as a single step.
   */
  upgradeAndTune(): void {
    const cur = this.state();
    const next = this.upgradeStep(cur);
    if (next !== cur) this.push(next);
  }

  /** One-click: repeat {@link upgradeAndTune} until fully complete, undone as a single step. */
  levelAndTuneToMax(): void {
    const start = this.state();
    let cur = start;
    while (!isFullyTuned(cur.echo)) {
      const next = this.upgradeStep(cur);
      if (next === cur) break; // no step left: never spin on a malformed saved session
      cur = next;
    }
    if (cur === start) return; // nothing happened
    this.push(cur);
  }

  levelAndTuneToTargetLevel(target: number): void {
    const start = this.state();
    let cur = start;
    while (levelOf(cur.echo) < target) {
      const fed = this.withTubes(
        cur,
        tubeCounts(xpToNextLevel(cur.echo), this.config.tubePolicy()),
      );
      if (fed === cur) break; // the echo takes no more XP: never spin
      cur = canTune(fed.echo) ? this.tuned(fed) : fed;
    }
    if (cur === start) return; // nothing happened
    this.push(cur);
  }

  undo(): void {
    const hist = this.history();
    if (!hist.length) return;
    this.state.set(hist[hist.length - 1]);
    this.history.set(hist.slice(0, -1));
    this.lastReveal.set(null);
    this.persist();
  }

  // ---- internals ----

  /**
   * One step from where the echo is now: tune a slot that is already unlocked
   * (hand-fed XP), else feed only the tubes the next milestone still needs and
   * tune what it unlocks. Returns `cur` itself when nothing is left to do.
   */
  private upgradeStep(cur: Snapshot): Snapshot {
    if (canTune(cur.echo)) return this.tuned(cur);
    const needed = feedToNextMilestone(cur.echo).xp - cur.echo.xp;
    if (needed <= 0) return cur;
    return this.tuned(this.withTubes(cur, tubeCounts(needed, this.config.tubePolicy())));
  }

  /** `cur` with these tubes fed, or `cur` itself when the echo can absorb nothing. */
  private withTubes(cur: Snapshot, counts: Readonly<Record<string, number>>): Snapshot {
    const echo = feedXp(cur.echo, tubesExp(counts));
    const absorbed = echo.xp - cur.echo.xp;
    if (absorbed <= 0) return cur;
    return {
      ...cur,
      echo,
      shellSpent: cur.shellSpent + feedShellCost(absorbed),
      tubes: addTubes(cur.tubes, counts),
    };
  }

  /** `cur` with its next unlocked slot revealed. */
  private tuned(cur: Snapshot): Snapshot {
    const res = tuneNext(cur.echo);
    this.lastReveal.set(res.revealed);
    return { ...cur, echo: res.echo, shellSpent: cur.shellSpent + res.shellSpent };
  }

  private fresh(): Snapshot {
    return { echo: createEcho(), shellSpent: 0, tubes: {}, transducers: 0 };
  }

  /** Commit a new snapshot, pushing the previous one onto the undo stack. */
  private push(next: Snapshot): void {
    this.history.set([...this.history(), this.state()]);
    this.state.set(next);
    this.persist();
  }

  private persist(): void {
    this.storage.write(STORAGE_KEY, this.state());
  }

  private load(): Snapshot | null {
    return this.storage.read(STORAGE_KEY, parseSnapshot);
  }
}

/**
 * Older sessions can name a lower rarity, which the app no longer models, and can predate
 * the tube and transducer ledgers.
 */
function parseSnapshot(raw: unknown): Snapshot | null {
  const s = raw as (Partial<Snapshot> & { echo?: EchoState & { rarity?: number } }) | null;
  if (!s?.echo || (s.echo.rarity !== undefined && s.echo.rarity !== 5)) return null;
  return {
    echo: s.echo,
    shellSpent: s.shellSpent ?? 0,
    tubes: s.tubes ?? {},
    transducers: s.transducers ?? 0,
  };
}
