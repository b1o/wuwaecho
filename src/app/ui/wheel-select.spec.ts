import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { WwWheelSelect } from './wheel-select';

@Component({
  imports: [WwWheelSelect],
  template: `
    <select wwWheelSelect (change)="changes = changes + 1">
      <option>Any roll</option>
      <option>Low</option>
      <option>High</option>
    </select>
  `,
})
class Host {
  changes = 0;
}

describe('WwWheelSelect', () => {
  function mount() {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const select = (fixture.nativeElement as HTMLElement).querySelector('select')!;
    const wheel = (deltaY: number) => {
      const event = new WheelEvent('wheel', { deltaY, cancelable: true, bubbles: true });
      select.dispatchEvent(event);
      return event;
    };
    return { fixture, select, wheel };
  }

  it('steps down the list on wheel down and up on wheel up, and reports each step', () => {
    const { fixture, select, wheel } = mount();
    wheel(100);
    expect(select.selectedIndex).toBe(1);
    wheel(100);
    expect(select.selectedIndex).toBe(2);
    wheel(-100);
    expect(select.selectedIndex).toBe(1);
    expect(fixture.componentInstance.changes).toBe(3);
  });

  it('keeps the page still while it changes the value', () => {
    const { wheel } = mount();
    expect(wheel(100).defaultPrevented).toBe(true);
  });

  it('stops at both ends without reporting a change', () => {
    const { fixture, select, wheel } = mount();
    wheel(-100);
    expect(select.selectedIndex).toBe(0);
    expect(fixture.componentInstance.changes).toBe(0);
  });

  it('adds up small trackpad movements before it takes a step', () => {
    const { select, wheel } = mount();
    wheel(20);
    wheel(20);
    expect(select.selectedIndex).toBe(0);
    wheel(20);
    expect(select.selectedIndex).toBe(1);
  });

  it('leaves the wheel alone while the page is scrolling past the select', () => {
    const { select, wheel } = mount();
    document.dispatchEvent(new Event('scroll'));
    const event = wheel(100);
    expect(event.defaultPrevented).toBe(false);
    expect(select.selectedIndex).toBe(0);
  });

  it('ignores a disabled select', () => {
    const { select, wheel } = mount();
    select.disabled = true;
    expect(wheel(100).defaultPrevented).toBe(false);
    expect(select.selectedIndex).toBe(0);
  });
});
