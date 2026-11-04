import { Component, DOCUMENT } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Router, RouterOutlet, provideRouter } from '@angular/router';
import { CalculatorPage } from './calculator-page';
import { ShareGoal } from '../share-goal/share-goal';
import { GoalStore } from '../../../services/goal-store';

@Component({ imports: [RouterOutlet], template: '<router-outlet />' })
class TestHost {}

const GOAL = '/calculator?want=crit_rate:8.1,crit_dmg';

/** The test document, as served from another origin than the test window. */
function documentOn(origin: string): Document {
  return new Proxy(document, {
    get(doc, key) {
      if (key === 'location') return { origin } as Location;
      const value = Reflect.get(doc, key);
      return typeof value === 'function' ? value.bind(doc) : value;
    },
    set: (doc, key, value) => Reflect.set(doc, key, value),
  });
}

describe('CalculatorPage share link', () => {
  beforeEach(() => localStorage.clear());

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
   * The server render has no window. It has the document Angular injects, whose
   * location is the request URL, so the link takes its origin from there.
   */
  it('builds the link on the origin of the document it renders in', async () => {
    TestBed.configureTestingModule({
      providers: [{ provide: DOCUMENT, useValue: documentOn('https://wuwaecho.com') }],
    });
    const { harness } = await mount();
    const share: ShareGoal = harness.debugElement.query(By.directive(ShareGoal)).componentInstance;
    expect(share.link()).toBe(`https://wuwaecho.com${GOAL}`);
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

describe('CalculatorPage slots', () => {
  beforeEach(() => localStorage.clear());

  async function mount(url: string) {
    TestBed.configureTestingModule({
      providers: [provideRouter([{ path: 'calculator', component: CalculatorPage }])],
    });
    const harness = TestBed.createComponent(TestHost);
    await TestBed.inject(Router).navigateByUrl(url);
    harness.detectChanges();
    await harness.whenStable();
    const root = harness.nativeElement as HTMLElement;
    const settle = async () => {
      harness.detectChanges();
      await harness.whenStable();
    };
    return { root, settle };
  }

  const text = (el: Element | null) => el?.textContent?.trim() ?? '';
  /** A part of the odds face on show: the readout keeps all its faces in the page. */
  const shownOdds = (root: HTMLElement, part: 'big' | 'sub' | 'label') =>
    root.querySelector(`.odds-face.is-shown .odds-${part}`);
  const option = (root: HTMLElement, label: string) =>
    [...root.querySelectorAll<HTMLButtonElement>('.stat-option')].find((b) =>
      text(b).startsWith(label),
    )!;
  const filledLabels = (root: HTMLElement) =>
    [...root.querySelectorAll('.slot-filled .slot-label')].map(text);
  const mode = (root: HTMLElement, label: string) =>
    [...root.querySelectorAll<HTMLButtonElement>('ww-segmented button')]
      .find((b) => text(b) === label)!
      .click();
  /** The heading that folds the routes, or undefined in Data Modify, which has none. */
  const routesHeading = (root: HTMLElement) =>
    [...root.querySelectorAll<HTMLButtonElement>('ww-collapsible .collapsible-head')].find((b) =>
      text(b).startsWith('Total cost by route'),
    );
  const toggleRoutes = async (root: HTMLElement, settle: () => Promise<void>) => {
    routesHeading(root)!.click();
    await settle();
  };

  it('the next slot opens the list beside it, and the list closes from outside', async () => {
    const { root, settle } = await mount('/calculator');
    const next = () => root.querySelector<HTMLButtonElement>('.slot-next')!;
    const sheet = () => root.querySelector('.stat-sheet')!;
    expect(next().getAttribute('aria-expanded')).toBe('false');
    expect(sheet().classList.contains('is-open')).toBe(false);

    next().click();
    await settle();
    expect(next().getAttribute('aria-expanded')).toBe('true');
    expect(sheet().classList.contains('is-open')).toBe(true);

    option(root, 'Crit. Rate').click();
    await settle();
    expect(sheet().classList.contains('is-open')).toBe(true); // stays open for more picks

    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    await settle();
    expect(sheet().classList.contains('is-open')).toBe(false);
  });

  it('the next slot closes the list again', async () => {
    const { root, settle } = await mount('/calculator');
    const next = () => root.querySelector<HTMLButtonElement>('.slot-next')!;
    next().click();
    await settle();
    next().click();
    await settle();
    expect(root.querySelector('.stat-sheet')!.classList.contains('is-open')).toBe(false);
  });

  it('closes the list when the last slot fills', async () => {
    const { root, settle } = await mount('/calculator?want=crit_rate,crit_dmg,atk_pct,hp_pct');
    root.querySelector<HTMLButtonElement>('.slot-next')!.click();
    await settle();
    option(root, 'DEF%').click();
    await settle();
    expect(root.querySelector('.stat-sheet')!.classList.contains('is-open')).toBe(false);
    expect(filledLabels(root)).toHaveLength(5);
  });

  it('asks for a stat instead of showing odds on an empty echo', async () => {
    const { root } = await mount('/calculator');
    expect(text(shownOdds(root, 'sub'))).toBe('Choose a stat to see the odds');
    expect(shownOdds(root, 'big')).toBeNull();
    expect(root.querySelectorAll('.slot-next')).toHaveLength(1);
    expect(root.querySelectorAll('.slot-empty')).toHaveLength(4);
  });

  it('fills a slot from the list, and the list removes it again', async () => {
    const { root, settle } = await mount('/calculator');
    option(root, 'Crit. Rate').click();
    await settle();
    expect(filledLabels(root)).toEqual(['Crit. Rate']);
    expect(option(root, 'Crit. Rate').getAttribute('aria-pressed')).toBe('true');

    option(root, 'Crit. Rate').click();
    await settle();
    expect(filledLabels(root)).toEqual([]);
  });

  it('stops adding at five stats', async () => {
    const { root } = await mount('/calculator?want=crit_rate,crit_dmg,atk_pct,hp_pct,def_pct');
    expect(option(root, 'Energy Regen').disabled).toBe(true);
    expect(option(root, 'Crit. Rate').disabled).toBe(false);
  });

  it('a full goal keeps its row, so the same list can swap a stat', async () => {
    const { root, settle } = await mount(
      '/calculator?want=crit_rate,crit_dmg,atk_pct,hp_pct,def_pct',
    );
    const row = root.querySelector<HTMLButtonElement>('.slot-next')!;
    expect(text(row)).toBe('Change stats'); // no plus: a full goal adds nothing

    row.click();
    await settle();
    expect(root.querySelector('.stat-sheet')!.classList.contains('is-open')).toBe(true);
    option(root, 'ATK%').click();
    await settle();
    option(root, 'Energy Regen').click();
    await settle();
    expect(filledLabels(root)).toEqual(['Crit. Rate', 'Crit. DMG', 'HP%', 'DEF%', 'Energy Regen']);
  });

  it('keeps the list open when a press takes a spare set stat off a full goal', async () => {
    // the set asks for 1 of 2, so the goal stays full without Energy Regen
    const { root, settle } = await mount(
      '/calculator?want=crit_rate,crit_dmg,hp_pct,def_pct&any=1~atk_pct,energy',
    );
    root.querySelector<HTMLButtonElement>('.slot-next')!.click();
    await settle();
    option(root, 'Energy Regen').click();
    await settle();
    expect(filledLabels(root)).not.toContain('Energy Regen');
    expect(root.querySelector('.stat-sheet')!.classList.contains('is-open')).toBe(true);
  });

  it('keeps Share and Clear in place, disabled until there is a stat, and Share only for a fresh goal', async () => {
    const { root, settle } = await mount('/calculator');
    const share = () => root.querySelector<HTMLButtonElement>('.share-button');
    const clearButton = () =>
      [...root.querySelectorAll<HTMLButtonElement>('[stageMain] button')].find(
        (b) => text(b) === 'Clear',
      )!;
    expect(share()!.disabled).toBe(true);
    expect(clearButton().disabled).toBe(true);

    option(root, 'Crit. Rate').click();
    await settle();
    expect(share()!.disabled).toBe(false);
    expect(clearButton().disabled).toBe(false);

    mode(root, 'Data Modify');
    await settle();
    expect(share()).toBeNull();
    expect(clearButton().disabled).toBe(false);
  });

  it('Share opens the card of the goal on the page', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: () => Promise.resolve() },
    });
    const { root, settle } = await mount('/calculator?want=crit_rate:8.1,crit_dmg');
    root.querySelector<HTMLButtonElement>('.share-button')!.click();
    await settle();
    const card = root.querySelector<HTMLImageElement>('.share-frame img')!;
    expect(card.getAttribute('src')).toContain('/og.png?want=crit_rate%3A8.1%2Ccrit_dmg&v=');
    expect(card.alt).toContain('Crit. Rate and Crit. DMG');
  });

  it('folds the routes under their heading, closed at first, and the heading toggles them', async () => {
    const { root, settle } = await mount('/calculator?want=crit_rate');
    expect(routesHeading(root)!.getAttribute('aria-expanded')).toBe('false');
    expect(root.querySelector('.route-row')).toBeNull();

    await toggleRoutes(root, settle);
    expect(routesHeading(root)!.getAttribute('aria-expanded')).toBe('true');
    expect(root.querySelectorAll('.route-row')).toHaveLength(3);

    await toggleRoutes(root, settle);
    expect(root.querySelector('.route-row')).toBeNull();
  });

  it('lists the routes under the stats, and prices the chosen one under them', async () => {
    const { root, settle } = await mount('/calculator?want=crit_rate');
    const main = () => root.querySelector('[stageMain]')!;
    await toggleRoutes(root, settle);
    expect(main().querySelectorAll('.route-row')).toHaveLength(3);
    expect(root.querySelector('[stageDetail]')).toBeNull();
    const tubes = () => text(main().querySelector('.cost-tile b'));
    const maxEveryEcho = tubes();

    main().querySelectorAll<HTMLButtonElement>('.route-row')[1].click();
    await settle();
    expect(tubes()).not.toBe(maxEveryEcho);
  });

  it('renders the detail area only when it has something to show', async () => {
    const { root, settle } = await mount('/calculator?want=crit_rate');
    expect(root.querySelector('[stageDetail]')).toBeNull();
    mode(root, 'Data Modify');
    await settle();
    expect(root.querySelector('.stage-detail > [stageDetail] .pane')).not.toBeNull();
  });

  it('keeps the cost heading on an empty echo, and has no routes there or in Data Modify', async () => {
    const { root, settle } = await mount('/calculator');
    await toggleRoutes(root, settle);
    expect(root.querySelector('.route-row')).toBeNull();
    expect(text(root.querySelector('ww-collapsible .collapsible-body'))).toBe(
      'Choose a stat to see the costs.',
    );
    option(root, 'Crit. Rate').click();
    await settle();
    expect(root.querySelectorAll('.route-row')).toHaveLength(3);
    mode(root, 'Data Modify');
    await settle();
    expect(routesHeading(root)).toBeUndefined();
    expect(root.querySelector('.route-row')).toBeNull();
  });

  it('keeps the goal in the URL in Data Modify', async () => {
    const { root, settle } = await mount('/calculator?want=crit_rate,crit_dmg');
    mode(root, 'Data Modify');
    await settle();
    expect(TestBed.inject(Router).url).toBe('/calculator?want=crit_rate,crit_dmg');
  });

  it('prices the three routes for the goal', async () => {
    const { root, settle } = await mount('/calculator?want=crit_rate,crit_dmg,atk_pct');
    await toggleRoutes(root, settle);
    const rows = [...root.querySelectorAll('.route-row')].map(text);
    expect(rows).toHaveLength(3);
    expect(rows[0]).toContain('Fewest echoes');
    expect(rows[0]).toContain('226 tubes');
    expect(rows[1]).toContain('Fewest tubes');
    expect(rows[1]).toContain('143 tubes');
  });

  it('Data Modify: the lock moves a stat from wanted to kept and changes the odds', async () => {
    const { root, settle } = await mount('/calculator?want=crit_rate,crit_dmg,atk_pct');
    mode(root, 'Data Modify');
    await settle();
    expect(text(shownOdds(root, 'big'))).toBe('3.50%');

    root.querySelector<HTMLButtonElement>('[aria-label="Keep Crit. Rate"]')!.click();
    await settle();
    // 2 wanted stats in 4 open slots of a pool of 12
    expect(text(shownOdds(root, 'big'))).toBe('9.09%');
    expect(filledLabels(root)).toEqual(['Crit. Rate', 'Crit. DMG', 'ATK%']);
    expect(root.querySelector('[aria-label="Keep Crit. Rate"]')!.getAttribute('aria-pressed')).toBe(
      'true',
    );

    root.querySelector<HTMLButtonElement>('[aria-label="Keep Crit. Rate"]')!.click();
    await settle();
    expect(text(shownOdds(root, 'big'))).toBe('3.50%');
  });

  it('keeps at most four stats', async () => {
    const { root, settle } = await mount(
      '/calculator?want=crit_rate,crit_dmg,atk_pct,hp_pct,def_pct',
    );
    mode(root, 'Data Modify');
    await settle();
    for (const label of ['Crit. Rate', 'Crit. DMG', 'ATK%', 'HP%']) {
      root.querySelector<HTMLButtonElement>(`[aria-label="Keep ${label}"]`)!.click();
      await settle();
    }
    expect(root.querySelector<HTMLButtonElement>('[aria-label="Keep DEF%"]')!.disabled).toBe(true);
  });

  describe('the shared goal', () => {
    const store = () => TestBed.inject(GoalStore);

    it('shows the goal the Simulator set, and writes it to the link', async () => {
      localStorage.setItem(
        'wuwa-echo-sim.goal.v2',
        JSON.stringify({ required: [{ typeId: 'crit_rate' }], set: null }),
      );
      const { root } = await mount('/calculator');
      expect(filledLabels(root)).toEqual(['Crit. Rate']);
      expect(TestBed.inject(Router).url).toBe('/calculator?want=crit_rate');
    });

    it('edits reach the shared store', async () => {
      const { root, settle } = await mount('/calculator');
      option(root, 'Crit. Rate').click();
      await settle();
      expect(store().ids().has('crit_rate')).toBe(true);
    });

    it('a shared link replaces the goal the player had', async () => {
      localStorage.setItem(
        'wuwa-echo-sim.goal.v2',
        JSON.stringify({ required: [{ typeId: 'hp' }], set: null }),
      );
      const { root } = await mount('/calculator?want=crit_dmg&any=1~atk_pct,energy');
      expect(filledLabels(root)).toEqual(['Crit. DMG', 'ATK%', 'Energy Regen']);
      expect(store().size()).toBe(2);
    });

    it('builds a set from the rows, and the odds and the link follow', async () => {
      const { root, settle } = await mount('/calculator?want=crit_rate,crit_dmg,atk_pct,energy');
      expect(text(shownOdds(root, 'big'))).toBe('0.699%'); // 9 of 1,287 draws

      root.querySelector<HTMLButtonElement>('[aria-label="Make ATK% one of a set"]')!.click();
      await settle();
      root
        .querySelector<HTMLButtonElement>('[aria-label="Make Energy Regen one of a set"]')!
        .click();
      await settle();

      // 81 of 1,287 draws: both crits, and atk or energy
      expect(text(shownOdds(root, 'big'))).toBe('6.29%');
      expect(text(root.querySelector('.goal-set-head'))).toContain('At least');
      expect(TestBed.inject(Router).url).toBe(
        '/calculator?want=crit_rate,crit_dmg&any=1~atk_pct,energy',
      );
    });

    it('says the odds roll a whole echo, and counts them in echoes', async () => {
      const { root } = await mount('/calculator?want=crit_rate');
      expect(text(shownOdds(root, 'label'))).toBe('Chance rolling one echo from +0 to +25');
      expect(text(shownOdds(root, 'sub'))).toContain('echoes');
      expect(text(root.querySelector('.echo-level'))).toContain('+0 → +25');
    });

    describe('Data Modify locks in a set', () => {
      const SET_LINK = '/calculator?want=crit_rate,crit_dmg&any=1~atk_pct,energy';
      const keep = (root: HTMLElement, label: string) =>
        root.querySelector<HTMLButtonElement>(`[aria-label="Keep ${label}"]`)!.click();
      const note = (root: HTMLElement) => text(root.querySelector('.modify-note'));
      const pane = (root: HTMLElement) => text(root.querySelector('[stageDetail] .pane'));

      it('warns about a lock past N, and the odds show why', async () => {
        const { root, settle } = await mount(SET_LINK);
        mode(root, 'Data Modify');
        await settle();
        keep(root, 'ATK%');
        await settle();
        expect(note(root)).toBe('');
        expect(text(shownOdds(root, 'big'))).toBe('9.09%');

        keep(root, 'Energy Regen');
        await settle();
        expect(note(root)).toBe(
          'Your goal only needs 1 stat from its set. Keeping another lowers the odds.',
        );
        expect(text(shownOdds(root, 'big'))).toBe('5.45%');

        keep(root, 'Energy Regen');
        await settle();
        expect(note(root)).toBe('');
      });

      it('has nothing to warn about when no other stat is left to land', async () => {
        const { root, settle } = await mount(SET_LINK);
        mode(root, 'Data Modify');
        await settle();
        for (const label of ['Crit. Rate', 'Crit. DMG', 'ATK%', 'Energy Regen']) {
          keep(root, label);
          await settle();
        }
        expect(note(root)).toBe('');
      });

      it('says the goal is kept when nothing is left to land', async () => {
        const { root, settle } = await mount(SET_LINK);
        mode(root, 'Data Modify');
        await settle();
        for (const label of ['Crit. Rate', 'Crit. DMG', 'ATK%']) {
          keep(root, label);
          await settle();
        }
        expect(text(shownOdds(root, 'big'))).toBe('100.00%');
        expect(pane(root)).toContain('already finishes your goal');
        expect(pane(root)).not.toContain('Choose what');
      });

      it('asks for what you want when the goal is empty', async () => {
        const { root, settle } = await mount('/calculator');
        mode(root, 'Data Modify');
        await settle();
        expect(pane(root)).toContain('Choose what the reroll should land.');
        expect(text(shownOdds(root, 'sub'))).toBe('Add what you want to see the odds');
      });

      it('keeps a stat you do not want, and leaves the goal alone', async () => {
        const { root, settle } = await mount('/calculator?want=crit_rate,crit_dmg');
        mode(root, 'Data Modify');
        await settle();
        root.querySelector<HTMLButtonElement>('.modify-add-keep')!.click();
        await settle();
        option(root, 'DEF%').click();
        await settle();
        // a filler lock: both crits in 4 slots of 12
        expect(text(shownOdds(root, 'big'))).toBe('9.09%');
        expect(store().ids().has('def_pct')).toBe(false);
      });

      it('lists the goal flat, and says what still finishes it', async () => {
        const { root, settle } = await mount(SET_LINK);
        mode(root, 'Data Modify');
        await settle();
        expect(root.querySelector('.goal-set')).toBeNull();
        expect(root.querySelector('.slot-move')).toBeNull();
        expect(text(root.querySelector('.modify-goal'))).toBe(
          'One Modify finishes your goal if it lands Crit. Rate, Crit. DMG, and at least 1 of ATK% or Energy Regen.',
        );

        keep(root, 'Crit. Rate');
        await settle();
        keep(root, 'Crit. DMG');
        await settle();
        expect(text(root.querySelector('.modify-goal'))).toBe(
          'One Modify finishes your goal if it lands at least 1 of ATK% or Energy Regen.',
        );
        // 3 slots of 11: 81 of 165 draws hold at least one of the two
        expect(text(shownOdds(root, 'big'))).toBe('49.09%');
      });

      it('says a set of one as a plain required stat', async () => {
        const { root, settle } = await mount(
          '/calculator?want=crit_rate,crit_dmg,atk_pct,energy&any=1~hp_pct',
        );
        mode(root, 'Data Modify');
        await settle();
        keep(root, 'Crit. Rate');
        await settle();
        keep(root, 'Crit. DMG');
        await settle();
        expect(text(root.querySelector('.modify-goal'))).toBe(
          'One Modify finishes your goal if it lands ATK%, Energy Regen, and HP%.',
        );
        // 3 slots of 11, all three wanted: 1 of 165 draws, the same figure as the ladder's "All 3"
        expect(text(shownOdds(root, 'big'))).toBe('0.606%');
        expect(pane(root)).toContain('All 3');
      });

      it('ladders the common case: two kept, three stats wanted', async () => {
        const { root, settle } = await mount(
          '/calculator?want=crit_rate,crit_dmg,atk_pct,skill_pct',
        );
        mode(root, 'Data Modify');
        await settle();
        keep(root, 'Crit. Rate');
        await settle();
        keep(root, 'Crit. DMG');
        await settle();
        const rows = pane(root);
        // 3 slots of 11, wanting 2 stats: both in 9 of 165 draws, at least one in 81
        expect(rows).toContain('At least 1 of 2');
        expect(rows).toContain('49.09%');
        expect(rows).toContain('All 2');
        expect(rows).toContain('5.45%');
      });
    });

    it('Data Modify: a kept set stat satisfies the set', async () => {
      const { root, settle } = await mount(
        '/calculator?want=crit_rate,crit_dmg&any=1~atk_pct,energy',
      );
      mode(root, 'Data Modify');
      await settle();
      root.querySelector<HTMLButtonElement>('[aria-label="Keep ATK%"]')!.click();
      await settle();
      // both crits in 4 slots of 12
      expect(text(shownOdds(root, 'big'))).toBe('9.09%');
    });
  });
});
