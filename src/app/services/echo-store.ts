import { computed, Service, signal } from '@angular/core';
import { EchoState, Rarity, SubstatRoll } from '../core/models';
import {
  canTune,
  createEcho,
  feedShellCost,
  feedToNextMilestone,
  feedXp,
  isFullyTuned,
  isMaxLevel,
  levelOf,
  maxLevel,
  nextMilestoneLevel,
  rerollEcho,
  tuneNext,
  unlockedSlots,
  xpForLevel,
  xpToNextLevel,
} from '../core/echo-engine';
import { RARITIES, SEALED_TUBES, TUNE_TUNER_COST, tubeCounts } from '../data/economy.config';

/** A full, undoable snapshot of a crafting session. */
interface Snapshot {
  echo: EchoState;
  shellSpent: number;
  expFed: number;
  /** Sealed tubes consumed this session, by tube id. */
  tubes: Readonly<Record<string, number>>;
  /** Transducers consumed on Data-Modify rerolls this session. */
  transducers: number;
}

/** Total XP a set of tubes provides. */
function tubesExp(counts: Readonly<Record<string, number>>): number {
  return SEALED_TUBES.reduce((sum, t) => sum + t.exp * (counts[t.id] ?? 0), 0);
}

/** Merge two tube-count records. */
function addTubes(
  a: Readonly<Record<string, number>>,
  b: Readonly<Record<string, number>>,
): Record<string, number> {
  const out: Record<string, number> = { ...a };
  for (const [id, n] of Object.entries(b)) {
    if (n > 0) out[id] = (out[id] ?? 0) + n;
  }
  return out;
}

const STORAGE_KEY = 'wuwa-echo-sim.session.v1';

/**
 * Reactive state for the echo simulator. Wraps the pure {@link echo-engine}
 * reducers, tracks spend, keeps an undo stack, and persists to localStorage.
 */
@Service()
export class EchoStore {
  private readonly state = signal<Snapshot>(this.load() ?? this.fresh(5));
  private readonly history = signal<Snapshot[]>([]);

  /** Most recently revealed substat, for reveal animations. */
  readonly lastReveal = signal<SubstatRoll | null>(null);
  /** Desired substats for the optional "target build" overlay. */
  readonly targetIds = signal<ReadonlySet<string>>(new Set());

  // ---- derived, read-only views ----
  readonly echo = computed(() => this.state().echo);
  readonly rarity = computed(() => this.echo().rarity);
  readonly level = computed(() => levelOf(this.echo()));
  readonly maxLevel = computed(() => maxLevel(this.echo()));
  readonly isMaxLevel = computed(() => isMaxLevel(this.echo()));
  readonly substatSlots = computed(() => RARITIES[this.rarity()].substatSlots);
  readonly unlockedSlots = computed(() => unlockedSlots(this.echo()));
  readonly canTune = computed(() => canTune(this.echo()));
  readonly xpToNext = computed(() => xpToNextLevel(this.echo()));
  readonly nextMilestone = computed(() => nextMilestoneLevel(this.echo()));
  readonly shellSpent = computed(() => this.state().shellSpent);
  readonly expFed = computed(() => this.state().expFed);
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
    const echo = this.echo();
    const lvl = this.level();
    if (lvl >= this.maxLevel()) return 1;
    const base = xpForLevel(echo.rarity, lvl);
    const next = xpForLevel(echo.rarity, lvl + 1);
    return next > base ? (echo.xp - base) / (next - base) : 0;
  });

  // ---- mutations ----

  /** Start a fresh echo of the given rarity (clears history + spend). */
  setRarity(rarity: Rarity): void {
    this.state.set(this.fresh(rarity));
    this.history.set([]);
    this.lastReveal.set(null);
    this.persist();
  }

  reset(): void {
    this.setRarity(this.rarity());
  }

  /**
   * Feed raw Echo EXP; shell cost is derived from the amount actually absorbed.
   * Bypasses the tube ledger — UI paths should feed discrete tubes instead.
   */
  feed(exp: number): void {
    const cur = this.state();
    const next = feedXp(cur.echo, exp);
    const absorbed = next.xp - cur.echo.xp;
    if (absorbed <= 0) return;
    this.push({
      ...cur,
      echo: next,
      shellSpent: cur.shellSpent + feedShellCost(absorbed),
      expFed: cur.expFed + absorbed,
    });
  }

  /**
   * Feed a set of sealed tubes (`tubeId → count`), like the game: leftover XP
   * carries into the next level, and XP past the cap is wasted (the tubes are
   * still spent; shell is only charged on what's absorbed).
   */
  feedTubes(counts: Readonly<Record<string, number>>): void {
    const cur = this.state();
    const next = feedXp(cur.echo, tubesExp(counts));
    const absorbed = next.xp - cur.echo.xp;
    if (absorbed <= 0) return;
    this.push({
      ...cur,
      echo: next,
      shellSpent: cur.shellSpent + feedShellCost(absorbed),
      expFed: cur.expFed + absorbed,
      tubes: addTubes(cur.tubes, counts),
    });
  }

  /** Feed the smallest tube combo that reaches the next substat milestone. */
  feedToMilestone(): void {
    const cur = this.state();
    const target = feedToNextMilestone(cur.echo);
    const needed = target.xp - cur.echo.xp;
    if (needed <= 0) return;
    this.feedTubes(tubeCounts(needed));
  }

  /** Reveal the next substat (throws-safe: no-op if nothing to tune). */
  tune(): void {
    const cur = this.state();
    if (!canTune(cur.echo)) return;
    const res = tuneNext(cur.echo);
    this.lastReveal.set(res.revealed);
    this.push({
      ...cur,
      echo: res.echo,
      shellSpent: cur.shellSpent + res.shellSpent,
    });
  }

  /**
   * Data-Modify reroll: keep the locked substats, redraw the rest.
   * No-op unless the echo is fully tuned (throws-safe like {@link tune}).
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

  /** One-click: level to each milestone and tune, until fully complete. */
  levelAndTuneToMax(): void {
    const start = this.state();
    let cur = start;
    let guard = 0;
    while (guard++ < 50 && !(isMaxLevel(cur.echo) && !canTune(cur.echo))) {
      // fill any unlocked-but-empty slot first
      if (canTune(cur.echo)) {
        const res = tuneNext(cur.echo);
        this.lastReveal.set(res.revealed);
        cur = { ...cur, echo: res.echo, shellSpent: cur.shellSpent + res.shellSpent };
        continue;
      }
      // otherwise feed tubes up to the next milestone
      const target = feedToNextMilestone(cur.echo);
      let needed = target.xp - cur.echo.xp;
      // no more milestones but not maxed → top off to max level
      if (needed <= 0) needed = xpForLevel(cur.echo.rarity, maxLevel(cur.echo)) - cur.echo.xp;
      if (needed <= 0) break;
      const counts = tubeCounts(needed);
      const next = feedXp(cur.echo, tubesExp(counts));
      const absorbed = next.xp - cur.echo.xp;
      if (absorbed <= 0) break;
      cur = {
        ...cur,
        echo: next,
        shellSpent: cur.shellSpent + feedShellCost(absorbed),
        expFed: cur.expFed + absorbed,
        tubes: addTubes(cur.tubes, counts),
      };
    }
    if (cur === start) return; // nothing happened
    this.history.set([...this.history(), start]);
    this.state.set(cur);
    this.persist();
  }

  undo(): void {
    const hist = this.history();
    if (!hist.length) return;
    this.state.set(hist[hist.length - 1]);
    this.history.set(hist.slice(0, -1));
    this.lastReveal.set(null);
    this.persist();
  }

  toggleTarget(id: string): void {
    const next = new Set(this.targetIds());
    next.has(id) ? next.delete(id) : next.add(id);
    this.targetIds.set(next);
  }

  clearTargets(): void {
    this.targetIds.set(new Set());
  }

  // ---- internals ----

  private fresh(rarity: Rarity): Snapshot {
    return { echo: createEcho(rarity), shellSpent: 0, expFed: 0, tubes: {}, transducers: 0 };
  }

  /** Commit a new snapshot, pushing the previous one onto the undo stack. */
  private push(next: Snapshot): void {
    this.history.set([...this.history(), this.state()]);
    this.state.set(next);
    this.persist();
  }

  private persist(): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state()));
    } catch {
      /* storage unavailable — ignore */
    }
  }

  private load(): Snapshot | null {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const s = JSON.parse(raw) as Snapshot;
      // The UI is 5★-only; discard sessions persisted before lower rarities were dropped.
      // Older sessions predate the tube/transducer ledgers — default them.
      if (s?.echo && s.echo.rarity === 5) {
        return { ...s, tubes: s.tubes ?? {}, transducers: s.transducers ?? 0 };
      }
    } catch {
      /* ignore malformed */
    }
    return null;
  }
}
