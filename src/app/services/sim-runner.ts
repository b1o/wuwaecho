import { Service, signal } from '@angular/core';
import { EchoState, ValueConstraint } from '../core/models';
import { addLedgers, CostLedger, EMPTY_LEDGER } from '../core/cost';
import { runCrafts } from '../core/bulk-runner';
import { Strategy } from '../core/strategy';
import { mulberry32 } from '../core/rng';
import { EXTREME_ECHOES } from '../core/estimate';
import { discardExpRefund, TubePolicy } from '../data/economy.config';

export type RunStatus = 'idle' | 'running' | 'done' | 'capped' | 'stopped';

export interface RunOptions {
  /** Abort after this many echoes with partial totals. */
  cap?: number;
  /** Echoes crafted per time slice (UI liveness knob). */
  chunk?: number;
  /** Fixed seed for reproducibility; defaults to a time-based seed. */
  seed?: number;
  /** How XP is converted to tubes for the cost ledger. */
  policy?: TubePolicy;
}

/**
 * Drives a bulk {@link runCrafts} run off the UI thread: drains the generator in
 * `chunk`-sized slices scheduled with `setTimeout(0)`, publishing signals once per
 * slice so long runs never freeze the page. `stop()` flips a flag checked between
 * slices; hitting the cap ends the run 'capped' with partial totals.
 */
@Service()
export class SimRunner {
  readonly status = signal<RunStatus>('idle');
  readonly totals = signal<CostLedger>(EMPTY_LEDGER);
  readonly echoesUsed = signal(0);
  /** Reveal counts by stat type across the whole run (the stat-frequency block). */
  readonly statCounts = signal<Readonly<Record<string, number>>>({});
  readonly winner = signal<EchoState | null>(null);
  readonly seed = signal(0);
  readonly elapsedMs = signal(0);
  /** Echo EXP recovered by discarding every non-winning echo (75%, tube-floored). */
  readonly returnedExp = signal(0);

  private cancelled = false;

  /** True while a run is in flight. */
  get running(): boolean {
    return this.status() === 'running';
  }

  /**
   * Start a fresh run. Resolves with the terminal status when the run ends
   * (hit → 'done', cap → 'capped', {@link stop} → 'stopped').
   */
  start(
    goal: readonly ValueConstraint[],
    strategy: Strategy,
    opts: RunOptions = {},
  ): Promise<RunStatus> {
    const cap = opts.cap ?? EXTREME_ECHOES;
    const chunk = opts.chunk ?? 500;
    const seed = opts.seed ?? Date.now() >>> 0;

    this.cancelled = false;
    this.seed.set(seed);
    this.status.set('running');
    this.winner.set(null);

    const gen = runCrafts(goal, strategy, mulberry32(seed), opts.policy);
    const t0 = performance.now();
    let echoes = 0;
    let totals: CostLedger = EMPTY_LEDGER;
    const counts: Record<string, number> = {};
    let winner: EchoState | null = null;
    let returnedExp = 0;

    return new Promise<RunStatus>((resolve) => {
      const publish = () => {
        this.echoesUsed.set(echoes);
        this.totals.set(totals);
        this.statCounts.set({ ...counts });
        this.returnedExp.set(returnedExp);
        this.elapsedMs.set(performance.now() - t0);
      };
      const finish = (status: RunStatus) => {
        this.winner.set(winner);
        publish();
        this.status.set(status);
        resolve(status);
      };
      const step = () => {
        if (this.cancelled) return finish('stopped');
        for (let i = 0; i < chunk; i++) {
          const res = gen.next().value!;
          echoes++;
          totals = addLedgers(totals, res.ledger);
          for (const r of res.reveals) counts[r.typeId] = (counts[r.typeId] ?? 0) + 1;
          if (res.hit) {
            winner = res.echo;
            return finish('done'); // the winner is kept, so it refunds nothing
          }
          returnedExp += discardExpRefund(res.echo.xp); // this echo gets scrapped
          if (echoes >= cap) return finish('capped');
          if (echoes >= cap) return finish('capped');
        }
        publish();
        setTimeout(step, 0);
      };
      setTimeout(step, 0);
    });
  }

  stop(): void {
    this.cancelled = true;
  }
}
