import { Service, signal } from '@angular/core';
import { TubePolicy } from '../data/economy.config';
import { DEFAULT_MC_TRIALS, EXTREME_ECHOES, WARN_ECHOES } from '../core/estimate';

const STORAGE_KEY = 'wuwa-echo-sim.config.v1';

interface ConfigShape {
  tubePolicy: TubePolicy;
  runCap: number;
  warnThreshold: number;
  mcTrials: number;
  chunkSize: number;
  seedOverride: number | null;
}

const DEFAULTS: ConfigShape = {
  tubePolicy: 'smallest-exact',
  runCap: EXTREME_ECHOES,
  warnThreshold: WARN_ECHOES,
  mcTrials: DEFAULT_MC_TRIALS,
  chunkSize: 500,
  seedOverride: null,
};

/**
 * Dev-only tuning knobs (tube policy, run cap, warn threshold, MC trials, chunk
 * size, seed) shared by the store, estimates, and runner. Defaults are today's
 * shipped constants; persisted so a playground session survives reloads.
 */
@Service()
export class SimConfig {
  private readonly initial = this.load();

  readonly tubePolicy = signal<TubePolicy>(this.initial.tubePolicy);
  readonly runCap = signal(this.initial.runCap);
  readonly warnThreshold = signal(this.initial.warnThreshold);
  readonly mcTrials = signal(this.initial.mcTrials);
  readonly chunkSize = signal(this.initial.chunkSize);
  readonly seedOverride = signal<number | null>(this.initial.seedOverride);

  setTubePolicy(policy: TubePolicy): void {
    this.tubePolicy.set(policy);
    this.persist();
  }

  setRunCap(n: number): void {
    this.runCap.set(Math.max(1, n));
    this.persist();
  }

  setWarnThreshold(n: number): void {
    this.warnThreshold.set(Math.max(1, n));
    this.persist();
  }

  setMcTrials(n: number): void {
    this.mcTrials.set(Math.max(1, n));
    this.persist();
  }

  setChunkSize(n: number): void {
    this.chunkSize.set(Math.max(1, n));
    this.persist();
  }

  setSeedOverride(seed: number | null): void {
    this.seedOverride.set(seed);
    this.persist();
  }

  reset(): void {
    this.tubePolicy.set(DEFAULTS.tubePolicy);
    this.runCap.set(DEFAULTS.runCap);
    this.warnThreshold.set(DEFAULTS.warnThreshold);
    this.mcTrials.set(DEFAULTS.mcTrials);
    this.chunkSize.set(DEFAULTS.chunkSize);
    this.seedOverride.set(DEFAULTS.seedOverride);
    this.persist();
  }

  private snapshot(): ConfigShape {
    return {
      tubePolicy: this.tubePolicy(),
      runCap: this.runCap(),
      warnThreshold: this.warnThreshold(),
      mcTrials: this.mcTrials(),
      chunkSize: this.chunkSize(),
      seedOverride: this.seedOverride(),
    };
  }

  private persist(): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.snapshot()));
    } catch {
      /* storage unavailable — ignore */
    }
  }

  private load(): ConfigShape {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return { ...DEFAULTS, ...(JSON.parse(raw) as Partial<ConfigShape>) };
    } catch {
      /* ignore malformed */
    }
    return { ...DEFAULTS };
  }
}
