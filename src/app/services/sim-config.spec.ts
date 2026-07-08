import { TestBed } from '@angular/core/testing';
import { SimConfig } from './sim-config';
import { EXTREME_ECHOES, WARN_ECHOES, DEFAULT_MC_TRIALS } from '../core/estimate';

describe('SimConfig', () => {
  let config: SimConfig;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({});
    config = TestBed.inject(SimConfig);
  });

  it('starts at the shipped defaults', () => {
    expect(config.tubePolicy()).toBe('smallest-exact');
    expect(config.runCap()).toBe(EXTREME_ECHOES);
    expect(config.warnThreshold()).toBe(WARN_ECHOES);
    expect(config.mcTrials()).toBe(DEFAULT_MC_TRIALS);
    expect(config.seedOverride()).toBeNull();
  });

  it('persists edits across instances', () => {
    config.setTubePolicy('premium-only');
    config.setRunCap(1_000);
    config.setSeedOverride(42);
    const revived = new SimConfig();
    expect(revived.tubePolicy()).toBe('premium-only');
    expect(revived.runCap()).toBe(1_000);
    expect(revived.seedOverride()).toBe(42);
  });

  it('reset restores defaults', () => {
    config.setTubePolicy('premium-only');
    config.reset();
    expect(config.tubePolicy()).toBe('smallest-exact');
  });
});
