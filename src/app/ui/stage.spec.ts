import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { WwStage } from './stage';

@Component({
  imports: [WwStage],
  template: `
    <ww-stage>
      <div stageMain><button type="button">Open</button></div>
      <div stageOdds>odds</div>
    </ww-stage>
  `,
})
class StageHost {}

/** jsdom has no layout: the column reports this height, and its content `content.height`. */
function fakeLayout(root: HTMLElement, columnHeight: number) {
  const column = root.querySelector<HTMLElement>('.stage-main')!;
  const content = { height: 0, reads: 0 };
  Object.defineProperty(column, 'clientHeight', { configurable: true, get: () => columnHeight });
  Object.defineProperty(column.firstElementChild, 'offsetHeight', {
    configurable: true,
    get: () => {
      content.reads++;
      return content.height;
    },
  });
  return { column, content };
}

async function render() {
  const fixture = TestBed.createComponent(StageHost);
  fixture.detectChanges();
  await fixture.whenStable();
  const root = fixture.nativeElement as HTMLElement;
  const settle = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
  };
  const press = async () => {
    root.querySelector('button')!.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    await settle();
  };
  return { root, settle, press };
}

describe('WwStage', () => {
  it('centers the column with CSS until the first input', async () => {
    const { root } = await render();
    const column = root.querySelector<HTMLElement>('.stage-main')!;
    expect(column.classList.contains('is-held')).toBe(false);
    expect(column.style.paddingTop).toBe('');
  });

  it('holds the centered top at the first press, so content that grows does not move it', async () => {
    const { root, press } = await render();
    const { column, content } = fakeLayout(root, 700);
    content.height = 300;
    await press();
    expect(column.classList.contains('is-held')).toBe(true);
    expect(column.style.paddingTop).toBe('200px');

    // the press opened something: the top stays, and the content grows downward
    content.height = 500;
    await press();
    expect(column.style.paddingTop).toBe('200px');
  });

  it('reads the layout once per hold, not on every input', async () => {
    const { root, press } = await render();
    const { content } = fakeLayout(root, 700);
    content.height = 300;
    await press();
    await press();
    root.querySelector('button')!.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true }));
    expect(content.reads).toBe(1);
  });

  it('holds at the top a column taller than its room', async () => {
    const { root, press } = await render();
    const { column, content } = fakeLayout(root, 700);
    content.height = 900;
    await press();
    expect(column.style.paddingTop).toBe('0px');
  });

  it('a window resize releases the hold, and the next input holds the new center', async () => {
    const { root, settle, press } = await render();
    const { column, content } = fakeLayout(root, 700);
    content.height = 300;
    await press();

    window.dispatchEvent(new Event('resize'));
    await settle();
    expect(column.classList.contains('is-held')).toBe(false);
    expect(column.style.paddingTop).toBe('');

    content.height = 500;
    await press();
    expect(column.style.paddingTop).toBe('100px');
  });
});
