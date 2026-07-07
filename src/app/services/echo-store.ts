import { computed, Service, signal } from '@angular/core';
import { EchoState, Rarity, SubstatRoll } from '../core/models';
import {
  canTune,
  createEcho,
  feedShellCost,
  feedToNextMilestone,
  feedXp,
  isMaxLevel,
  levelOf,
  maxLevel,
  nextMilestoneLevel,
  tuneNext,
  unlockedSlots,
  xpForLevel,
  xpToNextLevel,
} from '../core/echo-engine';
import { RARITIES } from '../data/economy.config';

/** A full, undoable snapshot of a crafting session. */
interface Snapshot {
  echo: EchoState;
  shellSpent: number;
  expFed: number;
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
  readonly canUndo = computed(() => this.history().length > 0);
  /** True when fully leveled and every slot tuned — nothing left to do. */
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

  /** Feed Echo EXP; shell cost is derived from the amount actually absorbed. */
  feed(exp: number): void {
    const cur = this.state();
    const next = feedXp(cur.echo, exp);
    const absorbed = next.xp - cur.echo.xp;
    if (absorbed <= 0) return;
    this.push({
      echo: next,
      shellSpent: cur.shellSpent + feedShellCost(absorbed),
      expFed: cur.expFed + absorbed,
    });
  }

  /** Feed exactly enough to reach the next substat milestone. */
  feedToMilestone(): void {
    const cur = this.state();
    const target = feedToNextMilestone(cur.echo);
    const absorbed = target.xp - cur.echo.xp;
    if (absorbed <= 0) return;
    this.push({
      echo: target,
      shellSpent: cur.shellSpent + feedShellCost(absorbed),
      expFed: cur.expFed + absorbed,
    });
  }

  /** Reveal the next substat (throws-safe: no-op if nothing to tune). */
  tune(): void {
    const cur = this.state();
    if (!canTune(cur.echo)) return;
    const res = tuneNext(cur.echo);
    this.lastReveal.set(res.revealed);
    this.push({
      echo: res.echo,
      shellSpent: cur.shellSpent + res.shellSpent,
      expFed: cur.expFed,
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
        cur = {
          echo: res.echo,
          shellSpent: cur.shellSpent + res.shellSpent,
          expFed: cur.expFed,
        };
        continue;
      }
      // otherwise advance to the next milestone
      const target = feedToNextMilestone(cur.echo);
      const absorbed = target.xp - cur.echo.xp;
      if (absorbed <= 0) {
        // no more milestones but not maxed → top off to max level
        const maxed = feedXp(cur.echo, xpForLevel(cur.echo.rarity, maxLevel(cur.echo)) - cur.echo.xp);
        const topOff = maxed.xp - cur.echo.xp;
        if (topOff <= 0) break;
        cur = {
          echo: maxed,
          shellSpent: cur.shellSpent + feedShellCost(topOff),
          expFed: cur.expFed + topOff,
        };
        continue;
      }
      cur = {
        echo: target,
        shellSpent: cur.shellSpent + feedShellCost(absorbed),
        expFed: cur.expFed + absorbed,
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
    return { echo: createEcho(rarity), shellSpent: 0, expFed: 0 };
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
      if (s?.echo && [2, 3, 4, 5].includes(s.echo.rarity)) return s;
    } catch {
      /* ignore malformed */
    }
    return null;
  }
}
