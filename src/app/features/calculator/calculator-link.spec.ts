import { decodeCalcLink, encodeCalcLink } from './calculator-link';

describe('encodeCalcLink', () => {
  it('emits no params for an untouched calculator', () => {
    expect(encodeCalcLink({ chosen: [], advanced: false })).toEqual({});
  });

  it('joins wanted stat ids into one param', () => {
    expect(
      encodeCalcLink({ chosen: [{ typeId: 'crit_rate' }, { typeId: 'crit_dmg' }], advanced: false }),
    ).toEqual({ want: 'crit_rate,crit_dmg' });
  });

  it('carries min thresholds and the adv flag while advanced is on', () => {
    expect(
      encodeCalcLink({
        chosen: [{ typeId: 'crit_rate', min: 8.1 }, { typeId: 'atk_pct' }],
        advanced: true,
      }),
    ).toEqual({ want: 'crit_rate:8.1,atk_pct', adv: '1' });
  });

  it('strips mins while advanced is off — the URL is the effective goal', () => {
    expect(encodeCalcLink({ chosen: [{ typeId: 'crit_rate', min: 8.1 }], advanced: false })).toEqual(
      { want: 'crit_rate' },
    );
  });
});

describe('decodeCalcLink', () => {
  it('roundtrips an advanced selection', () => {
    const state = {
      chosen: [{ typeId: 'crit_rate', min: 8.1 }, { typeId: 'crit_dmg' }],
      advanced: true,
    };
    expect(decodeCalcLink(encodeCalcLink(state))).toEqual(state);
  });

  it('returns defaults for missing or non-string params', () => {
    expect(decodeCalcLink({})).toEqual({ chosen: [], advanced: false });
    expect(decodeCalcLink({ want: ['crit_rate'], adv: 1 })).toEqual({
      chosen: [],
      advanced: false,
    });
  });

  it('drops unknown ids and duplicates', () => {
    expect(decodeCalcLink({ want: 'crit_rate,bogus,crit_rate,,atk_pct' })).toEqual({
      chosen: [{ typeId: 'crit_rate' }, { typeId: 'atk_pct' }],
      advanced: false,
    });
  });

  it('caps the selection at the substat slot count', () => {
    const { chosen } = decodeCalcLink({
      want: 'hp,atk,def,hp_pct,atk_pct,def_pct,crit_rate',
    });
    expect(chosen.map((c) => c.typeId)).toEqual(['hp', 'atk', 'def', 'hp_pct', 'atk_pct']);
  });

  it('snaps mins to the roll ladder and implies advanced', () => {
    expect(decodeCalcLink({ want: 'crit_rate:8' })).toEqual({
      chosen: [{ typeId: 'crit_rate', min: 8.1 }],
      advanced: true,
    });
  });

  it('ignores non-numeric mins', () => {
    expect(decodeCalcLink({ want: 'crit_rate:high' })).toEqual({
      chosen: [{ typeId: 'crit_rate' }],
      advanced: false,
    });
  });
});
