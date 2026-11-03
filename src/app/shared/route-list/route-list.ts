import { ChangeDetectionStrategy, Component, computed, input, model } from '@angular/core';
import { GoalRoute, ROUTE_LABELS, RouteId } from '../../core/routes';
import { formatInt, formatQty } from '../../core/format';
import { premiumTubes } from '../../data/economy.config';

/** The routes to a goal as selectable rows; the selected route prices the cost tiles. */
@Component({
  selector: 'app-route-list',
  template: `
    <div class="route-list">
      @for (row of rows(); track row.id) {
        <button
          type="button"
          class="route-row"
          [class.is-on]="selected() === row.id"
          [attr.aria-pressed]="selected() === row.id"
          (click)="selected.set(row.id)"
        >
          <span class="min-w-0">
            @if (row.tag) {
              <small class="route-tag">{{ row.tag }}</small>
            }
            <b>{{ row.label }}</b>
          </span>
          <span class="num">{{ row.echoes }}</span>
          <span class="num"
            ><b>{{ row.tubes }}</b> tubes</span
          >
        </button>
      }
    </div>
  `,
  styleUrl: './route-list.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RouteList {
  readonly routes = input.required<readonly GoalRoute[]>();
  readonly selected = model.required<RouteId>();

  protected readonly rows = computed(() =>
    this.routes()
      .filter((r) => r.viable)
      .map((r) => ({
        id: r.id,
        label: ROUTE_LABELS[r.id],
        tag: tagFor(r),
        echoes: r.expectedEchoes === 1 ? '1 echo' : `${formatInt(r.expectedEchoes)} echoes`,
        tubes: formatQty(premiumTubes(r.ledger.tubes)),
      })),
  );
}

function tagFor(route: GoalRoute): string {
  if (route.premium) return `+ ≈ ${formatInt(route.ledger.transducers)} Transducers`;
  if (route.fewestTubes && route.fewestEchoes) return 'Fewest tubes and echoes';
  if (route.fewestTubes) return 'Fewest tubes';
  return route.fewestEchoes ? 'Fewest echoes' : '';
}
