import { TestBed } from '@angular/core/testing';
import { RunConsole } from './run-console';
import { plainGoal } from '../../../core/goal';
import { GoalStore } from '../../../services/goal-store';
import { SimRunner } from '../../../services/sim-runner';

describe('RunConsole', () => {
  afterEach(() => localStorage.clear());

  async function mount() {
    TestBed.inject(GoalStore).set(plainGoal([{ typeId: 'crit_rate' }, { typeId: 'crit_dmg' }]));
    const fixture = TestBed.createComponent(RunConsole);
    fixture.detectChanges();
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    const settle = async () => {
      fixture.detectChanges();
      await fixture.whenStable();
    };
    const button = (text: string) =>
      [...root.querySelectorAll<HTMLButtonElement>('button')].find((b) =>
        b.textContent!.includes(text),
      )!;
    return { root, settle, button };
  }

  it('does not start a run that a rule makes endless', async () => {
    const { root, settle, button } = await mount();
    button('Tune & scrap').click();
    await settle();
    button('Custom').click();
    await settle();
    const pool = root.querySelectorAll<HTMLSelectElement>('app-strategy-builder li select')[1];
    pool.value = 'custom'; // an empty pool: every echo is scrapped at tune 1
    pool.dispatchEvent(new Event('change'));
    await settle();

    expect(button('Run until hit').disabled).toBe(true);
    expect(root.textContent).toContain('A rule above can never pass');
    // the forecast says the goal is out of reach, instead of printing Infinity
    button('Costs').click();
    await settle();
    expect(root.textContent).not.toContain('Infinity');
    expect(root.querySelector('app-estimate-readout')!.textContent).toContain(
      'No echo reaches your goal',
    );
    button('Run until hit').click();
    expect(TestBed.inject(SimRunner).status()).toBe('idle');

    pool.value = 'goal';
    pool.dispatchEvent(new Event('change'));
    await settle();
    expect(button('Run until hit').disabled).toBe(false);
  });
});
