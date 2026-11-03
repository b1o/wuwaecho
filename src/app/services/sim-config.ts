import { inject, Service, signal } from '@angular/core';
import { TubePolicy } from '../data/economy.config';
import { DEFAULT_MC_TRIALS } from '../core/estimate';
import { LocalStorage } from './local-storage';

const STORAGE_KEY = 'wuwa-echo-sim.config.v1';

interface ConfigShape {
  tubePolicy: TubePolicy;
  mcTrials: number;
  chunkSize: number;
  seedOverride: number | null;
}

const DEFAULTS: ConfigShape = {
  tubePolicy: 'smallest-exact',
  mcTrials: DEFAULT_MC_TRIALS,
  chunkSize: 500,
  seedOverride: null,
};

/**
 * Dev-only tuning knobs (tube policy, MC trials, chunk size, seed) shared by
 * the store, estimates, and runner. Defaults are today's shipped constants;
 * persisted so a playground session survives reloads.
 */
@Service()
export class SimConfig {
  private readonly storage = inject(LocalStorage);
  private readonly initial = this.load();

  readonly tubePolicy = signal<TubePolicy>(this.initial.tubePolicy);
  readonly mcTrials = signal(this.initial.mcTrials);
  readonly chunkSize = signal(this.initial.chunkSize);
  readonly seedOverride = signal<number | null>(this.initial.seedOverride);

  setTubePolicy(policy: TubePolicy): void {
    this.tubePolicy.set(policy);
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
    this.mcTrials.set(DEFAULTS.mcTrials);
    this.chunkSize.set(DEFAULTS.chunkSize);
    this.seedOverride.set(DEFAULTS.seedOverride);
    this.persist();
  }

  private snapshot(): ConfigShape {
    return {
      tubePolicy: this.tubePolicy(),
      mcTrials: this.mcTrials(),
      chunkSize: this.chunkSize(),
      seedOverride: this.seedOverride(),
    };
  }

  private persist(): void {
    this.storage.write(STORAGE_KEY, this.snapshot());
  }

  private load(): ConfigShape {
    const saved = this.storage.read(STORAGE_KEY, (raw) => raw as Partial<ConfigShape>);
    return { ...DEFAULTS, ...saved };
  }
}
