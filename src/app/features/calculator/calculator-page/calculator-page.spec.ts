import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, RouterOutlet, provideRouter } from '@angular/router';
import { CalculatorPage } from './calculator-page';

@Component({ imports: [RouterOutlet], template: '<router-outlet />' })
class TestHost {}

const GOAL = '/calculator?want=crit_rate:8.1,crit_dmg';

describe('CalculatorPage share link', () => {
  async function mount() {
    TestBed.configureTestingModule({
      providers: [provideRouter([{ path: 'calculator', component: CalculatorPage }])],
    });
    const harness = TestBed.createComponent(TestHost);
    const router = TestBed.inject(Router);
    await router.navigateByUrl(GOAL);
    harness.detectChanges();
    await harness.whenStable();
    return { harness, router };
  }

  it('mirrors the incoming goal back into the URL', async () => {
    const { router } = await mount();
    expect(router.url).toBe(GOAL);
  });

  /**
   * The regression: clicking "Calculator" in the nav while already on the page
   * is a same-route navigation that only drops the query. It changes none of
   * the picker's signals, so the mirroring effect used to sit idle — leaving a
   * bare URL on a filled-in calculator, and Copy link handing out a link with
   * no goal in it.
   */
  it('re-asserts the goal when a navigation drops the query', async () => {
    const { harness, router } = await mount();

    await router.navigateByUrl('/calculator');
    harness.detectChanges();
    await harness.whenStable();

    expect(router.url).toBe(GOAL);
  });

  it('settles instead of looping', async () => {
    const { harness, router } = await mount();

    await router.navigateByUrl('/calculator');
    harness.detectChanges();
    await harness.whenStable();

    let navigations = 0;
    router.events.subscribe(() => navigations++);
    harness.detectChanges();
    await harness.whenStable();

    expect(navigations).toBe(0);
    expect(router.url).toBe(GOAL);
  });
});
