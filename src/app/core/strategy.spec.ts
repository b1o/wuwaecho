import { plainGoal } from './goal';
import { evaluateRules, ruleProblem, STRATEGY_PRESETS, Strategy } from './strategy';
import { SubstatRoll } from './models';

const R = (typeId: string): SubstatRoll => ({ typeId, value: 0 });
const preset = (id: string) => STRATEGY_PRESETS.find((p) => p.id === id)!;

describe('evaluateRules', () => {
  it('continues when no rule targets the current tune count', () => {
    const s: Strategy = [{ afterTune: 2, pool: 'goal', atLeast: 1 }];
    expect(evaluateRules(s, [R('hp')], new Set(['crit_rate']))).toBe('continue');
  });

  it('crit-hardcore: keep with a crit in the first two, else scrap', () => {
    const s = preset('crit-hardcore').build(plainGoal([]));
    expect(evaluateRules(s, [R('crit_rate'), R('hp')], new Set())).toBe('continue');
    expect(evaluateRules(s, [R('hp'), R('crit_dmg')], new Set())).toBe('continue');
    expect(evaluateRules(s, [R('hp'), R('atk')], new Set())).toBe('discard');
  });

  it('counts stat types only, ignoring value thresholds', () => {
    const s: Strategy = [{ afterTune: 1, pool: ['crit_rate'], atLeast: 1 }];
    expect(evaluateRules(s, [{ typeId: 'crit_rate', value: 6.3 }], new Set())).toBe('continue');
  });

  it('applies every rule for the same tune, whatever their order', () => {
    const goal = new Set(['a', 'b']);
    const loose = { afterTune: 2, pool: 'goal', atLeast: 1 } as const;
    const tight = { afterTune: 2, pool: 'goal', atLeast: 2 } as const;
    expect(evaluateRules([loose, tight], [R('a'), R('x')], goal)).toBe('discard');
    expect(evaluateRules([tight, loose], [R('a'), R('x')], goal)).toBe('discard');
    expect(evaluateRules([loose, tight], [R('a'), R('b')], goal)).toBe('continue');
  });

  it('scraps when one of two rules for the same tune fails on its own pool', () => {
    const goal = new Set(['a']);
    const s: Strategy = [
      { afterTune: 2, pool: 'goal', atLeast: 1 },
      { afterTune: 2, pool: ['crit_rate', 'crit_dmg'], atLeast: 1 },
    ];
    expect(evaluateRules(s, [R('a'), R('hp')], goal)).toBe('discard');
    expect(evaluateRules(s, [R('a'), R('crit_rate')], goal)).toBe('continue');
  });
});

describe('STRATEGY_PRESETS.strict', () => {
  it('builds one rule per tune, capped at the goal size', () => {
    const s = preset('strict').build(
      plainGoal([{ typeId: 'a' }, { typeId: 'b' }, { typeId: 'c' }]),
    );
    expect(s).toEqual([
      { afterTune: 1, pool: 'goal', atLeast: 1 },
      { afterTune: 2, pool: 'goal', atLeast: 2 },
      { afterTune: 3, pool: 'goal', atLeast: 3 },
    ]);
  });

  it('scraps the instant a tune misses the goal', () => {
    const goal = new Set(['a', 'b', 'c']);
    const s = preset('strict').build(plainGoal([...goal].map((typeId) => ({ typeId }))));
    expect(evaluateRules(s, [R('x')], goal)).toBe('discard');
    expect(evaluateRules(s, [R('a'), R('b')], goal)).toBe('continue');
    expect(evaluateRules(s, [R('a'), R('x')], goal)).toBe('discard');
  });
});

describe('ruleProblem', () => {
  const goal = plainGoal([{ typeId: 'crit_rate' }, { typeId: 'crit_dmg' }]);

  it('accepts a rule that can pass', () => {
    expect(ruleProblem({ afterTune: 2, pool: 'goal', atLeast: 2 }, goal)).toBe('');
  });

  it('counts the goal stats for a goal pool', () => {
    expect(ruleProblem({ afterTune: 3, pool: 'goal', atLeast: 3 }, goal)).toBe(
      'Only 2 stats in the pool.',
    );
  });

  it('names a rule that can never pass', () => {
    expect(ruleProblem({ afterTune: 1, pool: 'goal', atLeast: 2 }, goal)).toBe(
      "Can't need 2 hits in only 1 tunes.",
    );
    expect(ruleProblem({ afterTune: 2, pool: [], atLeast: 1 }, goal)).toBe(
      'Only 0 stats in the pool.',
    );
    expect(ruleProblem({ afterTune: 2, pool: ['hp'], atLeast: 2 }, goal)).toBe(
      'Only 1 stat in the pool.',
    );
  });
});
