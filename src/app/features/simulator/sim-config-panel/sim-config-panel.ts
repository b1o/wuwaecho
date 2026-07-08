import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { SimConfig } from '../../../services/sim-config';
import { WwButton } from '../../../ui';

/**
 * Dev-only playground for the {@link SimConfig} knobs — rendered by the simulator
 * page only when the URL carries `?dev`. Plain controls, no styling ambitions.
 */
@Component({
  selector: 'app-sim-config-panel',
  imports: [WwButton],
  template: `
    <div class="pane flex flex-col gap-3">
      <div class="flex items-center justify-between gap-3">
        <span class="pane-title">Dev · SimConfig</span>
        <button ww-button variant="ghost" size="sm" (click)="config.reset()">Reset</button>
      </div>

      <label class="flex items-center justify-between gap-3 text-xs">
        <span class="text-ink-dim">Tube policy</span>
        <select
          class="num"
          [value]="config.tubePolicy()"
          (change)="config.setTubePolicy($any($event.target).value)"
        >
          <option value="smallest-exact">Smallest / cheapest</option>
          <option value="premium-only">Premium only</option>
        </select>
      </label>

      <label class="flex items-center justify-between gap-3 text-xs">
        <span class="text-ink-dim">Run cap (echoes)</span>
        <input
          type="number"
          class="num w-28"
          min="1"
          [value]="config.runCap()"
          (change)="config.setRunCap(+$any($event.target).value)"
        />
      </label>

      <label class="flex items-center justify-between gap-3 text-xs">
        <span class="text-ink-dim">Warn threshold</span>
        <input
          type="number"
          class="num w-28"
          min="1"
          [value]="config.warnThreshold()"
          (change)="config.setWarnThreshold(+$any($event.target).value)"
        />
      </label>

      <label class="flex items-center justify-between gap-3 text-xs">
        <span class="text-ink-dim">MC trials</span>
        <input
          type="number"
          class="num w-28"
          min="1"
          [value]="config.mcTrials()"
          (change)="config.setMcTrials(+$any($event.target).value)"
        />
      </label>

      <label class="flex items-center justify-between gap-3 text-xs">
        <span class="text-ink-dim">Chunk size</span>
        <input
          type="number"
          class="num w-28"
          min="1"
          [value]="config.chunkSize()"
          (change)="config.setChunkSize(+$any($event.target).value)"
        />
      </label>

      <label class="flex items-center justify-between gap-3 text-xs">
        <span class="text-ink-dim">Seed override</span>
        <input
          type="number"
          class="num w-28"
          placeholder="random"
          [value]="config.seedOverride() ?? ''"
          (change)="onSeed($any($event.target).value)"
        />
      </label>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SimConfigPanel {
  protected readonly config = inject(SimConfig);

  protected onSeed(raw: string): void {
    const trimmed = raw.trim();
    this.config.setSeedOverride(trimmed === '' ? null : +trimmed >>> 0);
  }
}
