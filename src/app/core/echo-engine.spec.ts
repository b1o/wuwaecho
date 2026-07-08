import {
  canTune,
  createEcho,
  feedToNextMilestone,
  feedXp,
  levelOf,
  nextMilestoneLevel,
  rerollEcho,
  tuneNext,
  unlockedSlots,
  xpForLevel,
} from './echo-engine';
import { mulberry32 } from './rng';
import { statById } from '../data/substats.data';

describe('levelOf / feedXp', () => {
  it('derives level from cumulative XP (5★ ladder)', () => {
    let e = createEcho(5);
    expect(levelOf(e)).toBe(0);
    e = feedXp(e, 400);
    expect(levelOf(e)).toBe(1);
    e = feedXp(e, 4_000); // 4,400 total → level 5
    expect(levelOf(e)).toBe(5);
  });

  it('clamps XP at the rarity max', () => {
    const e = feedXp(createEcho(5), 10_000_000);
    expect(e.xp).toBe(xpForLevel(5, 25));
    expect(levelOf(e)).toBe(25);
  });
});

describe('milestones & slots', () => {
  it('unlocks one slot every 5 levels, capped at rarity', () => {
    const e = feedToNextMilestone(createEcho(5)); // → level 5
    expect(levelOf(e)).toBe(5);
    expect(unlockedSlots(e)).toBe(1);
    expect(canTune(e)).toBe(true);
    expect(nextMilestoneLevel(e)).toBe(10);
  });

  it('a maxed 5★ has 5 unlockable milestones then null', () => {
    let e = createEcho(5);
    const milestones: number[] = [];
    let m = nextMilestoneLevel(e);
    while (m != null) {
      milestones.push(m);
      e = feedXp(e, xpForLevel(5, m) - e.xp);
      m = nextMilestoneLevel(e);
    }
    expect(milestones).toEqual([5, 10, 15, 20, 25]);
  });
});

describe('tuneNext', () => {
  it('never repeats a type and fills exactly the rarity’s slots', () => {
    const rng = mulberry32(12345);
    let e = createEcho(5);
    for (let i = 0; i < 5; i++) {
      e = feedToNextMilestone(e);
      const res = tuneNext(e, rng);
      e = res.echo;
    }
    expect(e.substats).toHaveLength(5);
    const ids = e.substats.map((s) => s.typeId);
    expect(new Set(ids).size).toBe(5); // all distinct
    // revealed values are valid buckets of their type
    for (const s of e.substats) {
      const valid = statById(s.typeId).rolls.map((b) => b.value);
      expect(valid).toContain(s.value);
    }
    expect(canTune(e)).toBe(false);
  });

  it('throws when no slot is unlocked', () => {
    expect(() => tuneNext(createEcho(5), mulberry32(1))).toThrow();
  });
});

describe('Monte Carlo — empirical frequencies match the sheet', () => {
  it('first-substat type distribution is ~uniform (1/13)', () => {
    const rng = mulberry32(99);
    const counts = new Map<string, number>();
    const N = 200_000;
    for (let i = 0; i < N; i++) {
      const e = feedToNextMilestone(createEcho(5));
      const { revealed } = tuneNext(e, rng);
      counts.set(revealed.typeId, (counts.get(revealed.typeId) ?? 0) + 1);
    }
    expect(counts.size).toBe(13);
    for (const c of counts.values()) {
      expect(c / N).toBeCloseTo(1 / 13, 2); // within ~0.005
    }
  });

  it('crit rate value distribution matches its weights', () => {
    const rng = mulberry32(7);
    // Tune a fresh single-substat echo repeatedly; keep only crit_rate reveals.
    const hits = new Map<number, number>();
    let total = 0;
    for (let i = 0; i < 400_000 && total < 60_000; i++) {
      const e = feedToNextMilestone(createEcho(5));
      const { revealed } = tuneNext(e, rng);
      if (revealed.typeId === 'crit_rate') {
        hits.set(revealed.value, (hits.get(revealed.value) ?? 0) + 1);
        total++;
      }
    }
    const rolls = statById('crit_rate').rolls;
    for (const b of rolls) {
      expect((hits.get(b.value) ?? 0) / total).toBeCloseTo(b.weight, 1);
    }
  });
});

describe('rerollEcho (Data Modify)', () => {
  /** Build a fully-tuned 5★ echo with a seeded rng. */
  function fullEcho(seed = 1): ReturnType<typeof createEcho> {
    const rng = mulberry32(seed);
    let e = feedXp(createEcho(5), xpForLevel(5, 25));
    while (canTune(e)) e = tuneNext(e, rng).echo;
    return e;
  }

  it('rejects echoes that are not fully tuned', () => {
    expect(() => rerollEcho(createEcho(5), new Set())).toThrow();
    expect(() => rerollEcho(feedXp(createEcho(5), xpForLevel(5, 25)), new Set())).toThrow();
  });

  it('rejects locking every slot and locks not on the echo', () => {
    const e = fullEcho();
    expect(() => rerollEcho(e, new Set(e.substats.map((s) => s.typeId)))).toThrow();
    expect(() => rerollEcho(e, new Set(['nonexistent']))).toThrow();
  });

  it('keeps locked substats in place, redraws the rest distinctly', () => {
    const e = fullEcho();
    const locked = new Set(e.substats.slice(0, 2).map((s) => s.typeId));
    const res = rerollEcho(e, locked, mulberry32(7));
    expect(res.echo.substats).toHaveLength(5);
    expect(res.echo.substats[0]).toEqual(e.substats[0]); // type AND value kept
    expect(res.echo.substats[1]).toEqual(e.substats[1]);
    expect(new Set(res.echo.substats.map((s) => s.typeId)).size).toBe(5);
    expect(res.rerolled).toHaveLength(3);
    expect(res.transducersSpent).toBe(1);
    for (const roll of res.rerolled) {
      expect(locked.has(roll.typeId)).toBe(false);
      expect(statById(roll.typeId).rolls.some((b) => b.value === roll.value)).toBe(true);
    }
  });
});
