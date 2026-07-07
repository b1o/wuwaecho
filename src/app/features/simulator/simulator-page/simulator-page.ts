import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { EchoStore } from '../../../services/echo-store';
import { Rarity, StatType } from '../../../core/models';
import { formatInt } from '../../../core/format';
import { EchoCard } from '../echo-card/echo-card';
import { XpFeeder } from '../xp-feeder/xp-feeder';
import { TunePanel } from '../tune-panel/tune-panel';
import { SubstatPicker } from '../../../shared/substat-picker/substat-picker';

@Component({
  selector: 'app-simulator-page',
  imports: [EchoCard, XpFeeder, TunePanel, SubstatPicker],
  templateUrl: './simulator-page.html',
  styleUrl: './simulator-page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SimulatorPage {
  protected readonly store = inject(EchoStore);
  protected readonly fmt = formatInt;
  protected readonly rarities: Rarity[] = [5, 4, 3, 2];

  /** Whether the "target build" picker overlay is expanded. */
  protected readonly showTargets = signal(false);

  protected setRarity(r: Rarity): void {
    this.store.setRarity(r);
  }

  protected onTargetPick(stat: StatType): void {
    this.store.toggleTarget(stat.id);
  }
}
