import { TestBed } from '@angular/core/testing';
import { StrategyBuilder } from './strategy-builder';
import { plainGoal } from '../../../core/goal';

describe('StrategyBuilder custom rules', () => {
  async function mount() {
    const fixture = TestBed.createComponent(StrategyBuilder);
    fixture.componentRef.setInput(
      'goal',
      plainGoal([{ typeId: 'crit_rate' }, { typeId: 'crit_dmg' }]),
    );
    fixture.detectChanges();
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    const settle = async () => {
      fixture.detectChanges();
      await fixture.whenStable();
    };
    const button = (text: string, within: ParentNode = root) =>
      [...within.querySelectorAll<HTMLButtonElement>('button')].find((b) =>
        b.textContent!.includes(text),
      )!;
    const rules = () => [...root.querySelectorAll('li')];
    return { root, settle, button, rules };
  }

  function choosePool(rule: Element, mode: 'goal' | 'custom'): void {
    const select = rule.querySelectorAll('select')[1];
    select.value = mode;
    select.dispatchEvent(new Event('change'));
  }

  it('keeps an open picker with its rule when an earlier rule goes', async () => {
    const { settle, button, rules } = await mount();
    button('Custom').click();
    await settle();
    button('Add rule').click();
    button('Add rule').click();
    await settle();
    expect(rules()).toHaveLength(3);

    choosePool(rules()[1], 'custom');
    choosePool(rules()[2], 'custom');
    await settle();
    button('picked', rules()[2]).click(); // close the third rule's picker
    await settle();

    rules()[0].querySelector<HTMLButtonElement>('[aria-label="Remove rule"]')!.click();
    await settle();

    // the second rule moved up and keeps its open picker; the third stays closed
    expect(rules()).toHaveLength(2);
    expect(rules()[0].querySelector('app-substat-picker')).not.toBeNull();
    expect(rules()[1].querySelector('app-substat-picker')).toBeNull();
  });
});
