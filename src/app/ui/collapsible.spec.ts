import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { WwCollapsible } from './collapsible';

@Component({
  imports: [WwCollapsible],
  template: `<ww-collapsible look="section" title="Costs"><p>tiles</p></ww-collapsible>`,
})
class FoldHost {}

interface Scroll {
  element: Element;
  options: ScrollIntoViewOptions;
}

/** Records each `scrollIntoView` call instead of the setup file's no-op. */
function recordScrolls(): Scroll[] {
  const scrolls: Scroll[] = [];
  vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation(function (
    this: Element,
    options?: boolean | ScrollIntoViewOptions,
  ) {
    scrolls.push({ element: this, options: options as ScrollIntoViewOptions });
  });
  return scrolls;
}

async function render() {
  const fixture = TestBed.createComponent(FoldHost);
  fixture.detectChanges();
  await fixture.whenStable();
  const root = fixture.nativeElement as HTMLElement;
  const toggle = async () => {
    root.querySelector<HTMLButtonElement>('.collapsible-head')!.click();
    fixture.detectChanges();
    await fixture.whenStable();
  };
  return { root, toggle };
}

describe('WwCollapsible', () => {
  afterEach(() => vi.restoreAllMocks());

  it('opens on the header, and scrolls the page to the section that opened', async () => {
    const scrolls = recordScrolls();
    const { root, toggle } = await render();
    expect(root.querySelector('p')).toBeNull();

    await toggle();
    expect(root.querySelector('p')).not.toBeNull();
    expect(scrolls).toHaveLength(1);
    expect(scrolls[0].element).toBe(root.querySelector('ww-collapsible'));
    expect(scrolls[0].options).toEqual({ block: 'start', behavior: 'smooth' });
  });

  it('closes without a scroll', async () => {
    const scrolls = recordScrolls();
    const { root, toggle } = await render();
    await toggle();
    await toggle();
    expect(root.querySelector('p')).toBeNull();
    expect(scrolls).toHaveLength(1);
  });

  it('jumps instead of gliding when the player asks for less motion', async () => {
    const scrolls = recordScrolls();
    vi.stubGlobal('matchMedia', () => ({ matches: true }) as MediaQueryList);
    const { toggle } = await render();
    await toggle();
    vi.unstubAllGlobals();
    expect(scrolls[0].options.behavior).toBe('auto');
  });
});
