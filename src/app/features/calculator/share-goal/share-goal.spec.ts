import { TestBed } from '@angular/core/testing';
import { ShareGoal } from './share-goal';

const LINK_A = 'https://wuwaecho.com/calculator?want=crit_rate';
const CARD_A = '/og.png?want=crit_rate&v=4';
const CARD_B = '/og.png?want=crit_dmg&v=4';

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe('ShareGoal', () => {
  let writeText: (text: string) => Promise<void>;
  let copiedTexts: string[];

  beforeEach(() => {
    copiedTexts = [];
    writeText = async (text) => void copiedTexts.push(text);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: (text: string) => writeText(text) },
    });
  });

  async function mount() {
    const fixture = TestBed.createComponent(ShareGoal);
    fixture.componentRef.setInput('link', LINK_A);
    fixture.componentRef.setInput('image', CARD_A);
    fixture.componentRef.setInput('alt', 'Share card');
    fixture.detectChanges();
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    const settle = async () => {
      await wait(0); // the clipboard call is a promise
      fixture.detectChanges();
      await fixture.whenStable();
    };
    const button = () => root.querySelector<HTMLButtonElement>('.share-button')!;
    const card = () => root.querySelector<HTMLImageElement>('.share-frame img');
    const note = () => root.querySelector('.share-note')?.textContent ?? '';
    const share = async () => {
      button().click();
      await settle();
    };
    return { fixture, root, settle, button, card, note, share };
  }

  it('loads no card until the player shares', async () => {
    const { card, button } = await mount();
    expect(card()).toBeNull();
    expect(button().getAttribute('aria-expanded')).toBe('false');
    expect(button().textContent).toContain('Share');
  });

  it('copies the link, confirms it, and opens the card', async () => {
    const { share, button, root, card, note } = await mount();
    await share();
    expect(copiedTexts).toEqual([LINK_A]);
    expect(button().textContent).toContain('Copied');
    expect(button().getAttribute('aria-expanded')).toBe('true');
    expect(root.querySelector('[role="status"]')!.textContent).toBe('Link copied');
    expect(card()!.getAttribute('src')).toBe(CARD_A);
    expect(note()).toContain('Link copied.');
    expect(note()).toContain('They show this card');
  });

  it('closes from its button, and sharing again copies and reopens', async () => {
    const { share, root, settle, card } = await mount();
    await share();
    root.querySelector<HTMLButtonElement>('.share-close')!.click();
    await settle();
    expect(card()).toBeNull();

    await share();
    expect(card()).not.toBeNull();
    expect(copiedTexts).toHaveLength(2);
  });

  it('closes on Escape', async () => {
    const { share, fixture, settle, card } = await mount();
    await share();
    (fixture.nativeElement as HTMLElement).dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape' }),
    );
    await settle();
    expect(card()).toBeNull();
  });

  it('gives the link to select by hand when the browser blocks the copy', async () => {
    writeText = () => Promise.reject(new Error('denied'));
    const { share, button, root } = await mount();
    await share();
    expect(button().textContent).toContain('Share');
    expect(root.querySelector<HTMLInputElement>('.share-link')!.value).toBe(LINK_A);
  });

  it('says that the copied link is old when the goal changes', async () => {
    const { fixture, share, button, note, settle } = await mount();
    await share();
    fixture.componentRef.setInput('link', `${LINK_A},crit_dmg`);
    await settle();
    expect(button().textContent).toContain('Share');
    expect(note()).toContain('Press Share to copy the new link');
    expect(note()).not.toContain('Link copied');
  });

  it('waits for the goal to settle before it asks for a new card, and dims the old card', async () => {
    const { fixture, root, share, card, settle } = await mount();
    await share();
    card()!.dispatchEvent(new Event('load'));
    await settle();
    expect(root.querySelector('.share-frame')!.classList.contains('is-stale')).toBe(false);

    fixture.componentRef.setInput('image', CARD_B);
    await settle();
    await wait(100);
    await settle();
    expect(card()!.getAttribute('src')).toBe(CARD_A);
    expect(root.querySelector('.share-frame')!.classList.contains('is-stale')).toBe(true);

    await wait(450);
    await settle();
    expect(card()!.getAttribute('src')).toBe(CARD_B);
  });

  it('says so when the card fails, and tries again for the next goal', async () => {
    const { fixture, root, share, card, note, settle } = await mount();
    await share();
    card()!.dispatchEvent(new Event('error'));
    await settle();
    expect(card()).toBeNull();
    expect(root.querySelector('.share-failed')!.textContent).toContain('still opens this goal');
    expect(note()).not.toContain('They show this card');

    fixture.componentRef.setInput('image', CARD_B);
    await settle();
    await wait(450);
    await settle();
    expect(card()!.getAttribute('src')).toBe(CARD_B);
  });
});
