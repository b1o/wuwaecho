import { evaluateRules, STRATEGY_PRESETS, Strategy } from './strategy';
import { SubstatRoll } from './models';

const R = (typeId: string): SubstatRoll => ({ typeId, value: 0 });
const preset = (id: string) => STRATEGY_PRESETS.find((p) => p.id === id)!;

describe('evaluateRules', () => {
  it('continues when no rule targets the current tune count', () => {
    const s: Strategy = [{ afterTune: 2, pool: 'goal', atLeast: 1 }];
    expect(evaluateRules(s, [R('hp')], new Set(['crit_rate']))).toBe('continue');
  });

  it('crit-hardcore: keep with a crit in the first two, else scrap', () => {
    const s = preset('crit-hardcore').build(new Set());
    expect(evaluateRules(s, [R('crit_rate'), R('hp')], new Set())).toBe('continue');
    expect(evaluateRules(s, [R('hp'), R('crit_dmg')], new Set())).toBe('continue');
    expect(evaluateRules(s, [R('hp'), R('atk')], new Set())).toBe('discard');
  });

  it('counts stat types only, ignoring value thresholds', () => {
    const s: Strategy = [{ afterTune: 1, pool: ['crit_rate'], atLeast: 1 }];
    expect(evaluateRules(s, [{ typeId: 'crit_rate', value: 6.3 }], new Set())).toBe('continue');
  });
});

describe('STRATEGY_PRESETS.strict', () => {
  it('builds one rule per tune, capped at the goal size', () => {
    const s = preset('strict').build(new Set(['a', 'b', 'c']));
    expect(s).toEqual([
      { afterTune: 1, pool: 'goal', atLeast: 1 },
      { afterTune: 2, pool: 'goal', atLeast: 2 },
      { afterTune: 3, pool: 'goal', atLeast: 3 },
    ]);
  });

  it('scraps the instant a tune misses the goal', () => {
    const goal = new Set(['a', 'b', 'c']);
    const s = preset('strict').build(goal);
    expect(evaluateRules(s, [R('x')], goal)).toBe('discard');
    expect(evaluateRules(s, [R('a'), R('b')], goal)).toBe('continue');
    expect(evaluateRules(s, [R('a'), R('x')], goal)).toBe('discard');
  });
});
