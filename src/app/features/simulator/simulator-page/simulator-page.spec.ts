import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { SimulatorPage } from './simulator-page';
import { ValueConstraint, SubstatRoll } from '../../../core/models';

const FULL_XP = 142_600;

/** Seeds what the stores load, then renders the page. */
async function render(goal: ValueConstraint[] | null, substats: SubstatRoll[], xp: number) {
  if (goal) localStorage.setItem('wuwa-echo-sim.goal.v1', JSON.stringify(goal));
  localStorage.setItem(
    'wuwa-echo-sim.session.v1',
    JSON.stringify({
      echo: { xp, substats },
      shellSpent: 0,
      tubes: {},
      transducers: 0,
    }),
  );
  TestBed.configureTestingModule({ providers: [provideRouter([])] });
  const fixture = TestBed.createComponent(SimulatorPage);
  fixture.detectChanges();
  await fixture.whenStable();
  const root = fixture.nativeElement as HTMLElement;
  return {
    root,
    settle: async () => {
      fixture.detectChanges();
      await fixture.whenStable();
    },
    // the readout keeps all its faces in the page, so read the one on show
    figure: root.querySelector('.odds-face.is-shown .odds-big')?.textContent?.trim() ?? null,
    label: root.querySelector('.odds-face.is-shown .odds-label')?.textContent?.trim() ?? null,
    title: root.querySelector('.odds-face.is-shown .odds-verdict')?.textContent?.trim() ?? null,
    detail: root.querySelector('.odds-face.is-shown .odds-sub')?.textContent?.trim() ?? null,
  };
}

const roll = (typeId: string, value = 10): SubstatRoll => ({ typeId, value });
/** The tune line with the chance to hit a target. It keeps its space, hidden, once none can. */
const hitLine = (root: HTMLElement) =>
  [...root.querySelectorAll('app-tune-controls p')].find((p) =>
    p.textContent?.includes('to hit a target'),
  )!;
/** The heading of a folding section in the working column, or undefined if it is not there. */
const sectionHeading = (root: HTMLElement, title: string) =>
  [
    ...root.querySelectorAll<HTMLButtonElement>('[stageMain] ww-collapsible .collapsible-head'),
  ].find((b) => b.textContent?.trim().startsWith(title));
const CRIT_GOAL = [{ typeId: 'crit_rate' }, { typeId: 'crit_dmg' }];

describe('SimulatorPage finished echo', () => {
  afterEach(() => localStorage.clear());

  const FINISHED = ['crit_rate', 'crit_dmg', 'hp', 'atk', 'def'];
  const finished = () =>
    render(
      CRIT_GOAL,
      FINISHED.map((id) => roll(id)),
      FULL_XP,
    );
  const keep = (root: HTMLElement, label: string) =>
    root.querySelector<HTMLButtonElement>(`app-echo-card [aria-label="Keep ${label}"]`)!;
  const statsOnEcho = (root: HTMLElement) =>
    [...root.querySelectorAll('app-echo-card .slot-label')].map((e) => e.textContent?.trim());

  it('locks stats on the echo itself, with no second list of them', async () => {
    const { root } = await finished();
    expect(root.querySelectorAll('app-echo-card .slot-keep')).toHaveLength(5);
    expect(root.querySelectorAll('app-reroll-panel [type="checkbox"]')).toHaveLength(0);
    expect(root.querySelectorAll('app-reroll-panel .slot-label')).toHaveLength(0);
  });

  it('the locks price the Modify, and stop one short of every stat', async () => {
    const { root, settle } = await finished();
    const panel = () => root.querySelector('app-reroll-panel')!.textContent;
    expect(panel()).toContain('0/4 locked');

    for (const label of ['Crit. Rate', 'Crit. DMG', 'HP', 'ATK']) {
      keep(root, label).click();
      await settle();
    }
    expect(panel()).toContain('4/4 locked');
    expect(keep(root, 'DEF').disabled).toBe(true);

    keep(root, 'HP').click();
    await settle();
    expect(panel()).toContain('3/4 locked');
    expect(keep(root, 'DEF').disabled).toBe(false);
  });

  it('Modify waits for at least one locked stat', async () => {
    const { root, settle } = await finished();
    const modify = () => root.querySelector<HTMLButtonElement>('app-reroll-panel button')!;
    expect(modify().disabled).toBe(true);

    keep(root, 'Crit. Rate').click();
    await settle();
    expect(modify().disabled).toBe(false);
  });

  it('Modify keeps the locked stats and rerolls the others', async () => {
    const { root, settle } = await finished();
    keep(root, 'Crit. Rate').click();
    await settle();
    root.querySelector<HTMLButtonElement>('app-reroll-panel button')!.click();
    await settle();
    expect(statsOnEcho(root)[0]).toBe('Crit. Rate');
    expect(keep(root, 'Crit. Rate').getAttribute('aria-pressed')).toBe('true');
  });

  it('drops what no longer applies: the repeated status and the forecast', async () => {
    const { root } = await finished();
    expect(root.querySelector('.banner-success')).toBeNull();
    expect(root.querySelector('app-echo-card')!.textContent).not.toContain('Max level reached');
    expect(sectionHeading(root, 'Crafting a new echo')).toBeUndefined();
    expect(root.querySelector('app-estimate-readout')).toBeNull();
  });

  it('an unfinished echo has no locks, and keeps its forecast in the column', async () => {
    const { root, settle } = await render(CRIT_GOAL, [roll('crit_rate')], 4_400);
    expect(root.querySelector('app-echo-card .slot-keep')).toBeNull();
    expect(root.querySelector('app-reroll-panel')).toBeNull();
    // folded at first: the heading shows that the forecast is there
    expect(root.querySelector('app-estimate-readout')).toBeNull();
    sectionHeading(root, 'Crafting a new echo')!.click();
    await settle();
    expect(root.querySelector('[stageMain] app-estimate-readout')).not.toBeNull();
    expect(root.querySelector('.odds app-estimate-readout')).toBeNull();
  });
});

describe('SimulatorPage goal', () => {
  afterEach(() => localStorage.clear());

  // the test browser has no real modal dialogs, so these only record the calls
  beforeEach(() => {
    HTMLDialogElement.prototype.showModal = function () {
      this.setAttribute('open', '');
    };
    HTMLDialogElement.prototype.close = function () {
      this.removeAttribute('open');
      this.dispatchEvent(new Event('close'));
    };
  });

  it('marks a target level the echo cannot level to', async () => {
    const { root, settle } = await render(CRIT_GOAL, [roll('crit_rate')], 4_400);
    const input = root.querySelector<HTMLInputElement>('.level-target')!;
    expect(input.classList.contains('is-invalid')).toBe(false); // +5, target +15

    input.value = '3';
    input.dispatchEvent(new Event('input'));
    await settle();
    expect(input.classList.contains('is-invalid')).toBe(true);

    input.value = '26';
    input.dispatchEvent(new Event('input'));
    await settle();
    expect(input.classList.contains('is-invalid')).toBe(true);
  });

  it('levels to the typed target from a form, with the input outside the button', async () => {
    const { root, settle } = await render(CRIT_GOAL, [roll('crit_rate')], 4_400);
    const input = root.querySelector<HTMLInputElement>('.level-target')!;
    expect(input.closest('button')).toBeNull(); // an input inside a button is invalid HTML

    input.value = '10';
    input.dispatchEvent(new Event('input'));
    input.closest('form')!.requestSubmit(); // what Enter in the input, or the button, does
    await settle();
    expect(root.querySelector('app-echo-card')!.textContent).toContain('+10');
  });

  it('renders only the working column and the odds', async () => {
    const { root } = await render(CRIT_GOAL, [roll('crit_rate')], 4_400);
    expect(root.querySelector('[stageDetail]')).toBeNull();
    expect(root.querySelector('app-goal-slots')).toBeNull();
    expect(hitLine(root).classList.contains('invisible')).toBe(false);
  });

  it('the button says how much of the goal is set', async () => {
    const set = await render(CRIT_GOAL, [], 0);
    expect(set.root.querySelector('.goal-open')!.textContent).toContain('Goal 2/5');
  });

  it('adds to the set from the list when that row is chosen', async () => {
    const { root, settle } = await render(CRIT_GOAL, [], 0);
    root.querySelector<HTMLButtonElement>('.goal-open')!.click();
    await settle();
    const dialog = root.querySelector('dialog.goal-dialog')!;
    const heading = () => dialog.querySelector('.stat-sheet-head')!.textContent;
    expect(heading()).toContain('Choose a stat');
    expect(dialog.querySelector('.stat-sheet')!.classList.contains('for-set')).toBe(false);

    dialog.querySelector<HTMLButtonElement>('.goal-set-start')!.click();
    await settle();
    expect(heading()).toContain('Start an "at least 1 of" set');
    expect(dialog.querySelector('.stat-sheet')!.classList.contains('for-set')).toBe(true);
    const pick = (label: string) =>
      [...dialog.querySelectorAll<HTMLButtonElement>('.stat-option')]
        .find((o) => o.textContent?.includes(label))!
        .click();
    pick('ATK%');
    await settle();
    pick('Energy Regen');
    await settle();
    expect(dialog.querySelector('.goal-set')!.textContent).toContain('ATK%');
    expect(dialog.querySelector('.goal-set')!.textContent).toContain('Energy Regen');
    expect(heading()).toContain('Add to "at least 1 of"');
    const inSet = [...dialog.querySelectorAll('.stat-option.is-in-set')].map((o) =>
      o.textContent?.trim(),
    );
    expect(inSet).toEqual(['ATK%', 'Energy Regen']);

    dialog.querySelector<HTMLButtonElement>('.goal-add')!.click();
    await settle();
    expect(heading()).toContain('Choose a stat');
    expect(dialog.querySelector('.stat-sheet')!.classList.contains('for-set')).toBe(false);
    expect(root.querySelector('.goal-open')!.textContent).toContain('Goal 3/5');
  });

  it('counts a set stat as landed on a finished echo', async () => {
    localStorage.setItem(
      'wuwa-echo-sim.goal.v2',
      JSON.stringify({
        required: CRIT_GOAL,
        set: { atLeast: 1, stats: [{ typeId: 'atk_pct' }, { typeId: 'energy' }] },
      }),
    );
    const state = await render(
      null,
      ['crit_rate', 'crit_dmg', 'energy', 'atk', 'def'].map((id) => roll(id)),
      FULL_XP,
    );
    expect(state.title).toBe('Goal reached');
    expect(state.detail).toBe('All 3 goal stats landed');
  });

  it('asks for a goal when none is set', async () => {
    const empty = await render([], [], 0);
    expect(empty.root.querySelector('.goal-open')!.textContent).toContain('Set a goal');
    expect(empty.detail).toBe('Set a goal to see the odds');
  });

  it('edits the goal in the popup, with the stat list open beside the slots', async () => {
    const { root, settle } = await render(CRIT_GOAL, [], 0);
    const button = () => root.querySelector<HTMLButtonElement>('.goal-open')!;
    button().click();
    await settle();
    const dialog = root.querySelector('dialog.goal-dialog')!;
    expect(dialog.hasAttribute('open')).toBe(true);
    expect(dialog.querySelectorAll('.slot-filled')).toHaveLength(2);
    expect(dialog.querySelectorAll('.slot-empty')).toHaveLength(2);

    [...dialog.querySelectorAll<HTMLButtonElement>('.stat-option')]
      .find((o) => o.textContent?.includes('ATK%'))!
      .click();
    await settle();
    expect(dialog.querySelectorAll('.slot-filled')).toHaveLength(3);
    expect(button().textContent).toContain('Goal 3/5');

    dialog.querySelector<HTMLButtonElement>('.goal-done')!.click();
    await settle();
    expect(dialog.hasAttribute('open')).toBe(false);
    expect(dialog.querySelector('app-goal-slots')).toBeNull();
  });
});

describe('SimulatorPage verdict', () => {
  afterEach(() => localStorage.clear());

  it('calls a finished echo that has every goal stat reached', async () => {
    const state = await render(
      CRIT_GOAL,
      ['crit_rate', 'crit_dmg', 'hp', 'atk', 'def'].map((id) => roll(id)),
      FULL_XP,
    );
    expect(state.title).toBe('Goal reached');
    expect(state.detail).toBe('All 2 goal stats landed');
    expect(state.figure).toBeNull();
  });

  it('calls a finished echo missing goal stats missed, not 0%', async () => {
    const state = await render(
      CRIT_GOAL,
      ['crit_rate', 'atk_pct', 'hp', 'atk', 'def'].map((id) => roll(id)),
      FULL_XP,
    );
    expect(state.title).toBe('Goal missed');
    expect(state.label).toBeNull(); // a chance label would contradict the verdict
    expect(state.detail).toContain('1 of 2 goal stats landed');
    expect(state.detail).toContain('Data Modify');
    expect(state.figure).toBeNull();
  });

  it('counts a roll below its minimum as not landed', async () => {
    const state = await render(
      [{ typeId: 'crit_rate', min: 8.1 }],
      ['hp', 'atk', 'def', 'atk_pct'].map((id) => roll(id)).concat(roll('crit_rate', 6.3)),
      FULL_XP,
    );
    expect(state.title).toBe('Goal missed');
    expect(state.detail).toContain('0 of 1 goal stats landed');
  });

  it('says why an unfinished echo can no longer reach the goal', async () => {
    const state = await render(
      [...CRIT_GOAL, { typeId: 'atk_pct' }],
      ['hp', 'atk', 'def'].map((id) => roll(id)),
      39_600,
    );
    expect(state.title).toBe('Out of reach');
    expect(state.detail).toBe('3 goal stats missing, but only 2 slots left');
  });

  it('hides the chance to hit a target once the goal is out of reach, and keeps its space', async () => {
    const state = await render(
      [...CRIT_GOAL, { typeId: 'atk_pct' }],
      ['hp', 'atk', 'def'].map((id) => roll(id)),
      39_600,
    );
    expect(hitLine(state.root).classList.contains('invisible')).toBe(true);
  });

  it('keeps the spent heading and the scrap line in place before the first tune', async () => {
    const { root } = await render(CRIT_GOAL, [], 0);
    expect(sectionHeading(root, 'Spent on this echo')).toBeDefined();
    const scrap = [...root.querySelectorAll<HTMLButtonElement>('[stageMain] .link-action')].find(
      (b) => b.textContent?.includes('Scrap it'),
    )!;
    expect(scrap.classList.contains('invisible')).toBe(true);
    expect(scrap.disabled).toBe(true);
  });

  it('says when a low roll put the goal out of reach', async () => {
    const state = await render(
      [{ typeId: 'crit_rate', min: 8.1 }],
      [roll('crit_rate', 6.3)],
      4_400,
    );
    expect(state.title).toBe('Out of reach');
    expect(state.detail).toBe('1 goal stat rolled below the minimum');
  });

  it('keeps showing the chance while the echo can still get there', async () => {
    const state = await render(CRIT_GOAL, [roll('crit_rate')], 4_400);
    expect(state.title).toBeNull();
    expect(state.figure).toBe('33.33%');
    expect(state.label).toBe('Chance this echo reaches your goal');
  });
});
